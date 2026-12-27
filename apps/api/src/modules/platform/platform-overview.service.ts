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
const SEVERITY: PlatformOverview['attention'][number]['reason'][] = ['BLOCKED', 'OVERDUE', 'PENDING', 'IDLE', 'NO_PLAN'];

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
      academies: { total: academies.length, active: count('ACTIVE'), overdue: count('OVERDUE'), blocked: count('BLOCKED'), pending: count('PENDING') },
      recurringCents: sum(academies.filter((a) => a.situation !== 'BLOCKED').map((a) => a.priceCents ?? 0)),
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
        .sort((x, y) => SEVERITY.indexOf(x.reason) - SEVERITY.indexOf(y.reason) || (y.days ?? 0) - (x.days ?? 0)),
      upcoming: rows.filter((i) => i.state === 'OPEN' && i.dueDate <= addDays(today, UPCOMING_DAYS)),
      ranking: academies.map((a) => ({ academyId: a.id, name: a.name, activeMembers: a.activeMembers, checkIns30d: checkIns.get(a.id) ?? 0 }))
        .sort((x, y) => y.activeMembers - x.activeMembers || y.checkIns30d - x.checkIns30d || x.name.localeCompare(y.name)).slice(0, 5),
    };
  }

  /** O aviso mais grave de cada academia, ou nada. */
  private attention(a: PlatformAcademy, today: string, oldest: string | undefined): PlatformOverview['attention'] {
    const base = { academyId: a.id, name: a.name, amountCents: a.overdueCents || null };
    const since = (instant: string) => diffDays(businessDateOf(new Date(instant), ZONE), today);
    if (a.situation === 'BLOCKED' || a.situation === 'OVERDUE') return [{ ...base, reason: a.situation, days: oldest ? diffDays(oldest, today) : null }];
    if (a.situation === 'PENDING') return [{ ...base, reason: 'PENDING', days: since(a.createdAt) }];
    const idle = since(a.lastAccessAt ?? a.createdAt);
    if (idle >= IDLE_DAYS) return [{ ...base, reason: 'IDLE', days: idle }];
    return a.priceCents === null ? [{ ...base, reason: 'NO_PLAN', days: null }] : [];
  }
}
