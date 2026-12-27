import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MODULE_CATALOG, OPTIONAL_MODULES, type AcademySituation, type ModuleKey, type PlatformAcademy, type PlatformInvoice } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { businessDateOf, dateColumnToBusinessDate } from '../../common/utils/business-time';
import { PrismaService } from '../../prisma/prisma.service';
import { standing } from './billing-rules';
import { ACTIVE_MEMBER } from './billing.service';
import { contractEnd, discountOf, inTrial, termsOf } from './contract-rules';

export const DAY_MS = 86_400_000;
export const CHECK_IN = ['access.check_in', 'access.manual_override'];

const include = {
  platformSubscription: { include: { plan: { select: { id: true, name: true } } } },
  platformInvoices: { where: { paidAt: null }, select: { dueDate: true, amountCents: true, paidAt: true } },
  modules: { where: { enabled: true }, select: { moduleKey: true } },
  users: {
    where: { deletedAt: null, role: { code: 'OWNER' } }, orderBy: { createdAt: 'asc' as const }, take: 1,
    select: { fullName: true, email: true, phone: true, status: true },
  },
} satisfies Prisma.OrganizationInclude;

type Row = Prisma.OrganizationGetPayload<{ include: typeof include }>;

export function invoiceView(row: { id: string; dueDate: Date; amountCents: number; paidAt: Date | null }, today: string): PlatformInvoice {
  const dueDate = dateColumnToBusinessDate(row.dueDate);
  return { id: row.id, dueDate, amountCents: row.amountCents, paidAt: row.paidAt?.toISOString() ?? null,
    state: row.paidAt ? 'PAID' : dueDate < today ? 'OVERDUE' : 'OPEN' };
}

const money = (cents: unknown) => (Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Uma linha legível do que mudou, para o histórico da academia no painel. */
export function historyDetail(action: string, metadata: Prisma.JsonValue): string | null {
  const m = (metadata ?? {}) as Record<string, unknown>;
  if (action === 'platform.renamed') return `De ${String(m.from)} para ${String(m.to)}`;
  if (action === 'platform.plan_changed') {
    const discount = m.discount as { type: string; value: number } | null | undefined;
    const date = (value: unknown) => String(value).split('-').reverse().join('/');
    return [m.plan !== undefined && `plano ${String(m.plan)}`, m.priceCents !== undefined && `mensalidade ${money(m.priceCents)}`,
      m.whatsapp !== undefined && `WhatsApp ${m.whatsapp ? 'incluído' : 'retirado'}`,
      discount !== undefined && (discount ? `desconto de ${discount.type === 'PERCENT' ? `${discount.value}%` : money(discount.value)}` : 'sem desconto'),
      m.memberLimit !== undefined && (m.memberLimit === null ? 'sem limite de alunos' : `até ${String(m.memberLimit)} alunos`),
      m.contractMonths !== undefined && `contrato de ${String(m.contractMonths)} ${m.contractMonths === 1 ? 'mês' : 'meses'}`,
      m.trialUntil !== undefined && (m.trialUntil ? `teste até ${date(m.trialUntil)}` : 'teste encerrado'), m.dueDay !== undefined && `vencimento dia ${String(m.dueDay)}`,
      m.graceDays !== undefined && `bloqueio após ${String(m.graceDays)} dias`].filter(Boolean).join(', ');
  }
  if (action.startsWith('platform.invoice_') && m.dueDate) {
    return `${money(m.amountCents)}, vencimento ${String(m.dueDate).split('-').reverse().join('/')}`;
  }
  if (action === 'organization.module_toggled' && Array.isArray(m.modules)) {
    return (m.modules as { moduleKey: string; enabled: boolean }[])
      .map((x) => `${MODULE_CATALOG.find((c) => c.key === x.moduleKey)?.name ?? x.moduleKey} ${x.enabled ? 'ligado' : 'desligado'}`).join(', ');
  }
  return null;
}

/** Leitura das academias para o painel admin, com poucas consultas seja qual for a quantidade. */
@Injectable()
export class AcademiesReader {
  constructor(private readonly prisma: PrismaService) {}

  all(): Promise<PlatformAcademy[]> { return this.read({}); }

  async one(id: string): Promise<PlatformAcademy> {
    const [academy] = await this.read({ id });
    if (!academy) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Academia não encontrada.');
    return academy;
  }

  private async read(filter: { id?: string }): Promise<PlatformAcademy[]> {
    const rows = await this.prisma.organization.findMany({ where: { ...filter, deletedAt: null }, include, orderBy: { name: 'asc' } });
    const where = { organizationId: { in: rows.map((r) => r.id) } };
    const [members, logins, sessions] = await Promise.all([
      this.prisma.member.groupBy({ by: ['organizationId'], where: { ...where, ...ACTIVE_MEMBER }, _count: { _all: true } }),
      this.prisma.user.groupBy({ by: ['organizationId'], where, _max: { lastLoginAt: true } }),
      // A sessão renova sozinha enquanto a pessoa usa: conta como acesso.
      this.prisma.refreshToken.groupBy({ by: ['organizationId'], where, _max: { createdAt: true } }),
    ]);
    const activeMembers = new Map(members.map((m) => [m.organizationId, m._count._all]));
    const access = new Map<string, number>();
    for (const [id, at] of [...logins.map((l) => [l.organizationId, l._max.lastLoginAt] as const),
      ...sessions.map((s) => [s.organizationId, s._max.createdAt] as const)]) {
      if (at) access.set(id, Math.max(access.get(id) ?? 0, at.getTime()));
    }
    const now = new Date();
    return rows.map((row) => this.view(row, now, activeMembers.get(row.id) ?? 0, access.get(row.id)));
  }

  private view(row: Row, now: Date, activeMembers: number, lastAccess: number | undefined): PlatformAcademy {
    const sub = row.platformSubscription;
    const owner = row.users[0];
    const today = businessDateOf(now, row.timezone);
    const open = row.platformInvoices.map((i) => ({ ...i, dueDate: dateColumnToBusinessDate(i.dueDate) }));
    const terms = sub && termsOf(sub);
    const trialUntil = terms && inTrial(terms.trialUntil, today) ? terms.trialUntil : null;
    const state = sub ? (trialUntil ? 'ACTIVE' : standing(open, sub.graceDays, today)) : null;
    const situation: AcademySituation = row.status !== 'ACTIVE' ? 'BLOCKED' : state && state !== 'ACTIVE' ? 'OVERDUE'
      : owner?.status === 'INVITED' ? 'PENDING' : trialUntil ? 'TRIAL' : 'ACTIVE';
    const enabled = new Set<string>(row.modules.map((m) => m.moduleKey));
    return {
      id: row.id, name: row.name, status: row.status, createdAt: row.createdAt.toISOString(),
      priceCents: sub?.priceCents ?? null, plan: sub?.plan ?? null, basePriceCents: sub ? sub.basePriceCents ?? sub.priceCents : null,
      whatsappCents: sub?.whatsappCents ?? 0, discount: terms && discountOf(terms), memberLimit: sub?.memberLimit ?? null,
      contract: terms?.contractMonths && terms.contractStart
        ? { months: terms.contractMonths, startsOn: terms.contractStart, endsOn: contractEnd(terms.contractStart, terms.contractMonths, today) } : null,
      trialUntil, dueDay: sub?.dueDay ?? null, graceDays: sub?.graceDays ?? null,
      manualBlock: sub?.manualBlock ?? false, standing: state, situation,
      owner: owner ? { name: owner.fullName, email: owner.email, phone: owner.phone, status: owner.status } : null,
      modules: OPTIONAL_MODULES.map((m) => m.key).filter((key: ModuleKey) => enabled.has(key)),
      activeMembers, lastAccessAt: lastAccess ? new Date(lastAccess).toISOString() : null,
      overdueCents: open.filter((i) => i.dueDate < today).reduce((sum, i) => sum + i.amountCents, 0),
    };
  }
}
