import { HttpStatus, Injectable } from '@nestjs/common';
import type { AcademyDetail, CreateAcademyInput, CreatedAcademy, InviteLink, PlatformAcademy } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InvitesService } from '../invites/invites.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import { dateColumnToBusinessDate } from '../../common/utils/business-time';
import { BillingService } from './billing.service';

const academyInclude = {
  platformSubscription: true,
  users: {
    where: { deletedAt: null, role: { code: 'OWNER' } }, orderBy: { createdAt: 'asc' as const }, take: 1,
    select: { fullName: true, email: true, status: true, accountId: true },
  },
};

const notFound = (what: string) => new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', what);

@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService, private readonly onboarding: OnboardingService,
    private readonly invites: InvitesService, private readonly audit: AuditService,
    private readonly billing: BillingService) {}

  async list(): Promise<{ items: PlatformAcademy[] }> {
    const rows = await this.prisma.organization.findMany({
      where: { deletedAt: null }, include: academyInclude, orderBy: { name: 'asc' },
    });
    return { items: await Promise.all(rows.map((row) => this.view(row))) };
  }

  async create(input: CreateAcademyInput): Promise<CreatedAcademy> {
    const { organizationId, accountId } = await this.onboarding.createAcademy(input);
    await this.prisma.platformSubscription.create({
      data: { organizationId, priceCents: input.priceCents, dueDay: input.dueDay, graceDays: input.graceDays },
    });
    const invite = await this.invites.create(accountId, organizationId);
    await this.billing.run();
    return { academy: await this.view(await this.find(organizationId)), invite };
  }

  async detail(organizationId: string): Promise<AcademyDetail> {
    const academy = await this.view(await this.find(organizationId));
    const invoices = await this.prisma.platformInvoice.findMany({ where: { organizationId }, orderBy: { dueDate: 'desc' } });
    return { academy, invoices: invoices.map((i) => ({ id: i.id, dueDate: dateColumnToBusinessDate(i.dueDate),
      amountCents: i.amountCents, paidAt: i.paidAt?.toISOString() ?? null })) };
  }

  /** Link novo para o dono que ainda não aceitou. */
  async inviteOwner(organizationId: string): Promise<InviteLink> {
    const owner = (await this.find(organizationId)).users[0];
    if (!owner) throw notFound('Esta academia não tem dono cadastrado.');
    if (owner.status !== 'INVITED') {
      throw new ApiException(HttpStatus.CONFLICT, 'CONFLICT', 'O dono já ativou o acesso. Use a redefinição de senha.');
    }
    return this.invites.create(owner.accountId, organizationId);
  }

  async setBlocked(organizationId: string, blocked: boolean): Promise<void> {
    await this.find(organizationId);
    await this.prisma.$transaction([
      this.prisma.organization.update({ where: { id: organizationId }, data: { status: blocked ? 'SUSPENDED' : 'ACTIVE' } }),
      this.prisma.platformSubscription.updateMany({ where: { organizationId }, data: { manualBlock: blocked } }),
    ]);
    // Reativar não perdoa atraso além do prazo: a cobrança decide de novo.
    if (!blocked) await this.billing.apply(organizationId);
    await this.audit.record({ organizationId, actorUserId: null,
      action: blocked ? 'platform.blocked' : 'platform.unblocked', resourceType: 'organization', resourceId: organizationId });
  }

  async resetLink(email: string): Promise<InviteLink> {
    const user = await this.prisma.user.findFirst({
      where: { account: { email }, deletedAt: null }, orderBy: { createdAt: 'asc' },
      select: { id: true, accountId: true, organizationId: true },
    });
    if (!user) throw notFound('Nenhum acesso com este e-mail.');
    const invite = await this.invites.create(user.accountId, user.organizationId, true);
    await this.audit.record({ organizationId: user.organizationId, actorUserId: null,
      action: 'platform.password_reset_link', resourceType: 'user', resourceId: user.id });
    return invite;
  }

  private async find(organizationId: string) {
    const row = await this.prisma.organization.findFirst({ where: { id: organizationId, deletedAt: null }, include: academyInclude });
    if (!row) throw notFound('Academia não encontrada.');
    return row;
  }

  private async view(row: Awaited<ReturnType<PlatformService['find']>>): Promise<PlatformAcademy> {
    const sub = row.platformSubscription;
    const owner = row.users[0];
    return {
      id: row.id, name: row.name, status: row.status, createdAt: row.createdAt.toISOString(),
      priceCents: sub?.priceCents ?? null, dueDay: sub?.dueDay ?? null, graceDays: sub?.graceDays ?? null,
      manualBlock: sub?.manualBlock ?? false,
      standing: (await this.billing.situation(row.id))?.standing ?? null,
      owner: owner ? { name: owner.fullName, email: owner.email, status: owner.status } : null,
    };
  }
}
