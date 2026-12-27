import { HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { BillingNotice } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { addDays, businessDateOf, businessDateToDateColumn, dateColumnToBusinessDate } from '../../common/utils/business-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { datesToIssue, standing } from './billing-rules';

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
      where: { organization: { deletedAt: null } }, select: { organizationId: true },
    });
    for (const { organizationId } of subscriptions) {
      // Uma academia com problema não pode parar a cobrança das outras.
      try {
        await this.runFor(organizationId, now);
      } catch (e) {
        this.logger.error(`cobrança de ${organizationId}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  async runFor(organizationId: string, now = new Date()): Promise<void> {
    const sub = await this.prisma.platformSubscription.findUnique({
      where: { organizationId }, include: { organization: { select: { timezone: true } } },
    });
    if (!sub) return;
    if (sub.priceCents > 0) {
      const zone = sub.organization.timezone;
      const issued = await this.prisma.platformInvoice.findMany({ where: { organizationId }, select: { dueDate: true } });
      const dates = datesToIssue({
        from: sub.billingFrom ? dateColumnToBusinessDate(sub.billingFrom) : businessDateOf(sub.createdAt, zone),
        until: addDays(businessDateOf(now, zone), AHEAD_DAYS), dueDay: sub.dueDay,
        issued: issued.map((i) => dateColumnToBusinessDate(i.dueDate)),
      });
      await this.prisma.platformInvoice.createMany({
        data: dates.map((date) => ({ organizationId, dueDate: businessDateToDateColumn(date), amountCents: sub.priceCents })),
        skipDuplicates: true,
      });
    }
    await this.apply(organizationId, now);
  }

  /** Muda o contrato. O que já venceu fica como estava; o resto segue o plano novo, sem cobrar meses passados. */
  async changePlan(organizationId: string, input: { priceCents?: number; dueDay?: number; graceDays?: number }, now = new Date()): Promise<void> {
    // Fecha as contas do plano antigo antes de trocar.
    await this.runFor(organizationId, now);
    const sub = await this.prisma.platformSubscription.findUnique({
      where: { organizationId }, include: { organization: { select: { timezone: true } } },
    });
    if (!sub) {
      if (input.priceCents === undefined || input.dueDay === undefined) {
        throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Informe a mensalidade e o dia do vencimento.');
      }
      await this.prisma.platformSubscription.create({
        data: { organizationId, priceCents: input.priceCents, dueDay: input.dueDay, graceDays: input.graceDays ?? 7 },
      });
    } else {
      const today = businessDateToDateColumn(businessDateOf(now, sub.organization.timezone));
      const priceCents = input.priceCents ?? sub.priceCents;
      const restart = (input.dueDay ?? sub.dueDay) !== sub.dueDay || (sub.priceCents === 0 && priceCents > 0);
      const notDue = { organizationId, paidAt: null, dueDate: { gt: today } };
      await this.prisma.$transaction([
        this.prisma.platformSubscription.update({ where: { organizationId }, data: {
          priceCents, dueDay: input.dueDay, graceDays: input.graceDays, ...(restart ? { billingFrom: today } : {}),
        } }),
        priceCents > 0
          ? this.prisma.platformInvoice.updateMany({ where: notDue, data: { amountCents: priceCents } })
          : this.prisma.platformInvoice.deleteMany({ where: notDue }),
      ]);
    }
    await this.runFor(organizationId, now);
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

  pay(invoiceId: string): Promise<void> { return this.setPaid(invoiceId, true); }
  /** Desfaz um pagamento marcado por engano. */
  unpay(invoiceId: string): Promise<void> { return this.setPaid(invoiceId, false); }

  private async setPaid(invoiceId: string, paid: boolean): Promise<void> {
    const invoice = await this.prisma.platformInvoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Cobrança não encontrada.');
    const { count } = await this.prisma.platformInvoice.updateMany({
      where: { id: invoiceId, paidAt: paid ? null : { not: null } }, data: { paidAt: paid ? new Date() : null } });
    if (!count) return;
    await this.audit.record({ organizationId: invoice.organizationId, actorUserId: null,
      action: paid ? 'platform.invoice_paid' : 'platform.invoice_unpaid', resourceType: 'platform_invoice', resourceId: invoiceId,
      metadata: { dueDate: dateColumnToBusinessDate(invoice.dueDate), amountCents: invoice.amountCents } });
    await this.apply(invoice.organizationId);
  }

  /** Cobrança vencida mais antiga, para avisar o dono. */
  async notice(organizationId: string): Promise<BillingNotice> {
    const current = await this.situation(organizationId);
    const oldest = current?.open.find((i) => i.dueDate < current.today);
    return { overdue: oldest ? { dueDate: oldest.dueDate, amountCents: oldest.amountCents } : null };
  }
}
