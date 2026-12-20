import { HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { BillingNotice } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { addDays, businessDateOf, businessDateToDateColumn, dateColumnToBusinessDate } from '../../common/utils/business-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { dueDatesBetween, standing } from './billing-rules';

const EVERY_MS = 60 * 60 * 1000;
const START_DELAY_MS = 30_000;
/** Com quantos dias de antecedência a cobrança aparece. */
const AHEAD_DAYS = 10;

@Injectable()
export class BillingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BillingService.name);
  private timer?: NodeJS.Timeout;
  private first?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

onModuleInit(): void {
    const tick = () => void this.run().catch((e: unknown) =>
      this.logger.error(`cobrança: ${e instanceof Error ? e.message : String(e)}`));
    // Também logo depois de subir: reinícios seguidos não podem adiar a cobrança para sempre.
    this.first = setTimeout(tick, START_DELAY_MS);
    this.timer = setInterval(tick, EVERY_MS);
    this.first.unref();
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** Gera as cobranças que faltam e bloqueia ou libera cada academia. Repetir não duplica nada. */
  async run(now = new Date()): Promise<void> {
    const subscriptions = await this.prisma.platformSubscription.findMany({
      where: { organization: { deletedAt: null } }, include: { organization: { select: { timezone: true } } },
    });
    for (const sub of subscriptions) {
      // Uma academia com problema não pode parar a cobrança das outras.
      try {
        const zone = sub.organization.timezone;
        if (sub.priceCents > 0) {
          const dates = dueDatesBetween(businessDateOf(sub.createdAt, zone), addDays(businessDateOf(now, zone), AHEAD_DAYS), sub.dueDay);
          await this.prisma.platformInvoice.createMany({
            data: dates.map((date) => ({ organizationId: sub.organizationId, dueDate: businessDateToDateColumn(date), amountCents: sub.priceCents })),
            skipDuplicates: true,
          });
        }
        await this.apply(sub.organizationId, now);
      } catch (e) {
        this.logger.error(`cobrança de ${sub.organizationId}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  /** Situação da cobrança hoje; null para academia sem assinatura. */
  async situation(organizationId: string, now = new Date()) {
    const sub = await this.prisma.platformSubscription.findUnique({
      where: { organizationId }, include: { organization: { select: { timezone: true, status: true } } },
    });
    if (!sub) return null;
    const open = await this.prisma.platformInvoice.findMany({
      where: { organizationId, paidAt: null }, orderBy: { dueDate: 'asc' },
    });
    const today = businessDateOf(now, sub.organization.timezone);
    const rows = open.map((i) => ({ dueDate: dateColumnToBusinessDate(i.dueDate), amountCents: i.amountCents, paidAt: i.paidAt }));
    return { sub, today, open: rows, standing: standing(rows, sub.graceDays, today) };
  }

  async apply(organizationId: string, now = new Date()): Promise<void> {
    const current = await this.situation(organizationId, now);
    if (!current) return;
    const status = current.sub.manualBlock || current.standing === 'BLOCKED' ? 'SUSPENDED' : 'ACTIVE';
    if (current.sub.organization.status === status) return;
    // Grava só se nada mudou desde a leitura: um bloqueio manual feito agora vence, e academia arquivada fica como está.
    const changed = await this.prisma.organization.updateMany({
      where: { id: organizationId, status: { in: ['ACTIVE', 'SUSPENDED'] },
        ...(status === 'ACTIVE' ? { platformSubscription: { is: { manualBlock: false } } } : {}) },
      data: { status },
    });
    if (!changed.count) return;
    await this.audit.record({ organizationId, actorUserId: null,
      action: status === 'SUSPENDED' ? 'platform.blocked' : 'platform.unblocked',
      resourceType: 'organization', resourceId: organizationId });
  }

  async pay(invoiceId: string): Promise<void> {
    const invoice = await this.prisma.platformInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Cobrança não encontrada.');
    await this.prisma.platformInvoice.updateMany({ where: { id: invoiceId, paidAt: null }, data: { paidAt: new Date() } });
    await this.audit.record({ organizationId: invoice.organizationId, actorUserId: null,
      action: 'platform.invoice_paid', resourceType: 'platform_invoice', resourceId: invoiceId });
    await this.apply(invoice.organizationId);
  }

  /** Cobrança vencida mais antiga, para avisar o dono. */
  async notice(organizationId: string): Promise<BillingNotice> {
    const current = await this.situation(organizationId);
    const oldest = current?.open.find((i) => i.dueDate < current.today);
    return { overdue: oldest ? { dueDate: oldest.dueDate, amountCents: oldest.amountCents } : null };
  }
}
