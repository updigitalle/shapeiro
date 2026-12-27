import { Injectable } from '@nestjs/common';
import { OPTIONAL_MODULES, type AcademySituation, type PlatformAcademy, type PlatformOverview } from '@shapeiro/contracts';
import { addDays, addMonths, businessDateOf, dateColumnToBusinessDate, diffDays, startOfBusinessDay } from '../../common/utils/business-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AcademiesReader, CHECK_IN, DAY_MS, invoiceView } from './academies.reader';

const ZONE = 'America/Sao_Paulo';
const MONTHS = 12;
/** Dias sem ninguém da equipe entrar até a academia virar um aviso. */
const IDLE_DAYS = 7;
const UPCOMING_DAYS = 10;
/** Quantos dias antes do fim do teste e do contrato o aviso aparece. */
const TRIAL_NOTICE_DAYS = 7;
const CONTRACT_NOTICE_DAYS = 30;
/** Contrato de um mês estaria sempre no aviso com 30 dias. */
const MONTHLY_NOTICE_DAYS = 7;
type Attention = PlatformOverview['attention'][number];
const SEVERITY: Attention['reason'][] = ['BLOCKED', 'OVERDUE', 'OVER_LIMIT', 'TRIAL_ENDING', 'PENDING', 'CONTRACT_ENDING', 'IDLE', 'NO_PLAN'];
/** Nestes o mais urgente é o que falta menos dias; nos outros, o que passou mais. */
const COUNTDOWN: Attention['reason'][] = ['TRIAL_ENDING', 'CONTRACT_ENDING'];

/** Números do negócio do vendedor: quanto entra, quem atrasa e quem está usando. */
@Injectable()
export class PlatformOverviewService {
  constructor(private readonly prisma: PrismaService, private readonly academies: AcademiesReader) {}

  async get(now = new Date()): Promise<PlatformOverview> {
    const today = businessDateOf(now, ZONE);
    const thisMonth = `${today.slice(0, 7)}-01`;
    const months = Array.from({ length: MONTHS }, (_, i) => addMonths(thisMonth, i - MONTHS + 1).slice(0, 7));
    const live = { organization: { deletedAt: null } };

    const [academies, paid, open, app, entries] = await Promise.all([
      this.academies.all(),
      this.prisma.platformInvoice.findMany({
        where: { ...live, paidAt: { gte: startOfBusinessDay(`${months[0]}-01`, ZONE) } }, select: { paidAt: true, amountCents: true } }),
      this.prisma.platformInvoice.findMany({
        where: { ...live, paidAt: null }, orderBy: [{ dueDate: 'asc' }, { id: 'asc' }], include: { organization: { select: { name: true } } } }),
      this.prisma.memberAppAccount.count({ where: { ...live, member: { deletedAt: null } } }),
      this.prisma.auditLog.groupBy({ by: ['organizationId'], _count: { _all: true },
        where: { ...live, action: { in: CHECK_IN }, createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) } } }),
    ]);

    const received = new Map<string, number>();
    for (const { paidAt, amountCents } of paid) {
      const month = businessDateOf(paidAt!, ZONE).slice(0, 7);
      received.set(month, (received.get(month) ?? 0) + amountCents);
    }
    const born = academies.map((a) => businessDateOf(new Date(a.createdAt), ZONE).slice(0, 7));
    const checkIns = new Map(entries.map((e) => [e.organizationId, e._count._all]));
    const rows = open.map((i) => ({ ...invoiceView(i, today), academyId: i.organizationId, academyName: i.organization.name }));
    const late = rows.filter((i) => i.state === 'OVERDUE');
    const count = (situation: AcademySituation) => academies.filter((a) => a.situation === situation).length;
    const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

    return {
      today,
      academies: { total: academies.length, active: count('ACTIVE'), overdue: count('OVERDUE'), blocked: count('BLOCKED'), pending: count('PENDING'), trial: count('TRIAL') },
      recurringCents: sum(academies.filter((a) => a.situation !== 'BLOCKED' && !a.trialUntil).map((a) => a.priceCents ?? 0)),
      receivedMonthCents: received.get(months[MONTHS - 1]!) ?? 0,
      receivedLastMonthCents: received.get(months[MONTHS - 2]!) ?? 0,
      overdueCents: sum(late.map((i) => i.amountCents)),
      overdueInvoices: late.length,
      members: { active: sum(academies.map((a) => a.activeMembers)), app },
      checkIns30d: sum([...checkIns.values()]),
      months: months.map((month) => ({ month, receivedCents: received.get(month) ?? 0,
        newAcademies: born.filter((b) => b === month).length, academies: born.filter((b) => b <= month).length })),
      modules: OPTIONAL_MODULES.map((m) => ({ key: m.key, academies: academies.filter((a) => a.modules.includes(m.key)).length })),
      attention: academies.flatMap((a) => this.attention(a, today, late.find((i) => i.academyId === a.id)?.dueDate))
        .sort((x, y) => SEVERITY.indexOf(x.reason) - SEVERITY.indexOf(y.reason) || ((y.days ?? 0) - (x.days ?? 0)) * (COUNTDOWN.includes(x.reason) ? -1 : 1)),
      upcoming: rows.filter((i) => i.state === 'OPEN' && i.dueDate <= addDays(today, UPCOMING_DAYS)),
      ranking: academies.map((a) => ({ academyId: a.id, name: a.name, activeMembers: a.activeMembers, checkIns30d: checkIns.get(a.id) ?? 0 }))
        .sort((x, y) => y.activeMembers - x.activeMembers || y.checkIns30d - x.checkIns30d || x.name.localeCompare(y.name)).slice(0, 5),
    };
  }

  /** A situação mais grave de cada academia, mais o que pede conversa sobre o contrato. */
  private attention(a: PlatformAcademy, today: string, oldest: string | undefined): Attention[] {
    const item = (reason: Attention['reason'], days: number | null, more: Partial<Attention> = {}): Attention =>
      ({ academyId: a.id, name: a.name, reason, days, amountCents: null, members: null, contact: null, ...more });
    const since = (instant: string) => diffDays(businessDateOf(new Date(instant), ZONE), today);
    const late = { amountCents: a.overdueCents || null };
    if (a.situation === 'BLOCKED') return [item('BLOCKED', oldest ? diffDays(oldest, today) : null, late)];

    const items: Attention[] = [];
    if (a.memberLimit && a.activeMembers > a.memberLimit) {
      items.push(item('OVER_LIMIT', null, { members: { active: a.activeMembers, limit: a.memberLimit },
        contact: a.owner && { name: a.owner.name, email: a.owner.email, phone: a.owner.phone } }));
    }
    const trialLeft = a.trialUntil ? diffDays(today, a.trialUntil) : null;
    if (trialLeft !== null && trialLeft <= TRIAL_NOTICE_DAYS) items.push(item('TRIAL_ENDING', trialLeft));
    const contractLeft = a.contract ? diffDays(today, a.contract.endsOn) : null;
    if (contractLeft !== null && a.contract!.startsOn <= today
      && contractLeft <= (a.contract!.months === 1 ? MONTHLY_NOTICE_DAYS : CONTRACT_NOTICE_DAYS)) items.push(item('CONTRACT_ENDING', contractLeft));

    const idle = since(a.lastAccessAt ?? a.createdAt);
    if (a.situation === 'OVERDUE') items.push(item('OVERDUE', oldest ? diffDays(oldest, today) : null, late));
    else if (a.situation === 'PENDING') items.push(item('PENDING', since(a.createdAt)));
    else if (idle >= IDLE_DAYS) items.push(item('IDLE', idle));
    if (!a.plan) items.push(item('NO_PLAN', null));
    return items;
  }
}
