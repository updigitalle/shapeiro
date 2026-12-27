import { HttpStatus, Injectable } from '@nestjs/common';
import {
  OPTIONAL_MODULES, type AcademyDetail, type CreateAcademyInput, type CreatedAcademy, type InviteLink, type ModuleKey,
  type PlatformAcademy, type PlatformInvoiceRow, type UpdateAcademyInput,
} from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InvitesService } from '../invites/invites.service';
import { ModulesService } from '../modules/modules.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import { businessDateOf } from '../../common/utils/business-time';
import { AcademiesReader, CHECK_IN, DAY_MS, historyDetail, invoiceView } from './academies.reader';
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
    private readonly billing: BillingService,
    private readonly modules: ModulesService, private readonly academies: AcademiesReader) {}

  async list(): Promise<{ items: PlatformAcademy[] }> {
    return { items: await this.academies.all() };
  }

  async create(input: CreateAcademyInput): Promise<CreatedAcademy> {
    const { priceCents, dueDay, graceDays, ...academy } = input;
    const { organizationId, accountId } = await this.onboarding.createAcademy({ ...academy, plan: { priceCents, dueDay, graceDays } });
    const invite = await this.invites.create(accountId, organizationId);
    await this.billing.runFor(organizationId);
    return { academy: await this.academies.one(organizationId), invite };
  }

  async detail(organizationId: string): Promise<AcademyDetail> {
    const academy = await this.academies.one(organizationId);
    const since = new Date(Date.now() - 30 * DAY_MS);
    const where = { organizationId };
    const [organization, invoices, members, appMembers, staff, checkIns30d, logs] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { platformNotes: true, timezone: true } }),
      this.prisma.platformInvoice.findMany({ where, orderBy: { dueDate: 'desc' } }),
      this.prisma.member.count({ where: { ...where, deletedAt: null, status: { not: 'LEAD' } } }),
      this.prisma.memberAppAccount.count({ where: { ...where, member: { deletedAt: null } } }),
      this.prisma.user.count({ where: { ...where, deletedAt: null, status: 'ACTIVE' } }),
      this.prisma.auditLog.count({ where: { ...where, action: { in: CHECK_IN }, createdAt: { gte: since } } }),
      this.prisma.auditLog.findMany({
        where: { ...where, OR: [{ action: { startsWith: 'platform.' } }, { action: { in: ['organization.onboarded', 'organization.module_toggled'] } }] },
        orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, action: true, metadata: true, createdAt: true },
      }),
    ]);
    const today = businessDateOf(new Date(), organization.timezone);
    return {
      academy, invoices: invoices.map((i) => invoiceView(i, today)),
      usage: { members, activeMembers: academy.activeMembers, appMembers, staff, checkIns30d },
      notes: organization.platformNotes,
      history: logs.map((l) => ({ id: l.id, action: l.action, detail: historyDetail(l.action, l.metadata), createdAt: l.createdAt.toISOString() })),
    };
  }

  /** Nome, contrato e anotação. O nome novo aparece para a equipe e para os alunos. */
  async update(organizationId: string, input: UpdateAcademyInput): Promise<AcademyDetail> {
    const current = await this.find(organizationId);
    const { name, notes, ...plan } = input;
    const changes = Object.entries(plan).filter(([key, value]) => value !== undefined
      && value !== current.platformSubscription?.[key as keyof typeof plan]);
    if (changes.length) {
      await this.billing.changePlan(organizationId, plan);
      await this.audit.record({ organizationId, actorUserId: null, action: 'platform.plan_changed',
        resourceType: 'organization', resourceId: organizationId, metadata: Object.fromEntries(changes) });
    }
    const renamed = name !== undefined && name !== current.name;
    if (renamed || notes !== undefined) {
      await this.prisma.$transaction([
        this.prisma.organization.update({ where: { id: organizationId }, data: { name, platformNotes: notes === '' ? null : notes } }),
        // A unidade principal nasce com o nome da academia: acompanha enquanto ninguém deu outro nome a ela.
        ...(renamed ? [this.prisma.unit.updateMany({ where: { organizationId, isDefault: true, name: current.name }, data: { name } })] : []),
      ]);
    }
    if (renamed) {
      await this.audit.record({ organizationId, actorUserId: null, action: 'platform.renamed',
        resourceType: 'organization', resourceId: organizationId, metadata: { from: current.name, to: name } });
    }
    return this.detail(organizationId);
  }

  async setModules(organizationId: string, keys: ModuleKey[]): Promise<AcademyDetail> {
    const current = await this.academies.one(organizationId);
    const modules = OPTIONAL_MODULES.map((m) => ({ moduleKey: m.key, enabled: keys.includes(m.key) }))
      .filter((m) => m.enabled !== current.modules.includes(m.moduleKey));
    if (modules.length) await this.modules.update(organizationId, null, { modules });
    return this.detail(organizationId);
  }

  async invoices(): Promise<{ items: PlatformInvoiceRow[] }> {
    const rows = await this.prisma.platformInvoice.findMany({
      where: { organization: { deletedAt: null } }, orderBy: [{ dueDate: 'desc' }, { id: 'asc' }], take: 1000,
      include: { organization: { select: { name: true, timezone: true } } },
    });
    const now = new Date();
    return { items: rows.map((row) => ({ ...invoiceView(row, businessDateOf(now, row.organization.timezone)),
      academyId: row.organizationId, academyName: row.organization.name })) };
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
}
