import { diffDays } from '../../common/utils/business-time';

export type Standing = 'ACTIVE' | 'OVERDUE' | 'BLOCKED';

/** Situação pela cobrança em aberto mais atrasada. Datas em AAAA-MM-DD, no fuso da academia. */
export function standing(invoices: ReadonlyArray<{ dueDate: string; paidAt: Date | null }>, graceDays: number, today: string): Standing {
  const late = Math.max(0, ...invoices.filter((i) => !i.paidAt).map((i) => diffDays(i.dueDate, today)));
  if (late <= 0) return 'ACTIVE';
  return late <= graceDays ? 'OVERDUE' : 'BLOCKED';
}

/** Vencimentos (dia 1 a 28) de `from` até `until`, inclusive. */
export function dueDatesBetween(from: string, until: string, dueDay: number): string[] {
  const dates: string[] = [];
  let [year, month] = from.split('-').map(Number) as [number, number];
  for (;;) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
    if (date > until) return dates;
    if (date >= from) dates.push(date);
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
}

/** Vencimentos que faltam emitir: um por mês, mesmo que o dia do vencimento tenha mudado. */
export function datesToIssue({ from, until, dueDay, issued }: { from: string; until: string; dueDay: number; issued: string[] }): string[] {
  const months = new Set(issued.map((date) => date.slice(0, 7)));
  return dueDatesBetween(from, until, dueDay).filter((date) => !months.has(date.slice(0, 7)));
}
