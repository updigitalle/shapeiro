import { describe, expect, it } from 'vitest';
import { dueDatesBetween, standing } from './billing-rules';

const open = (dueDate: string) => ({ dueDate, paidAt: null });

describe('situação da assinatura', () => {
  it('vence hoje: em dia', () => expect(standing([open('2026-03-10')], 7, '2026-03-10')).toBe('ACTIVE'));
  it('1 a 7 dias de atraso: avisa', () => {
    expect(standing([open('2026-03-10')], 7, '2026-03-11')).toBe('OVERDUE');
    expect(standing([open('2026-03-10')], 7, '2026-03-17')).toBe('OVERDUE');
  });
  it('8 dias: bloqueia', () => expect(standing([open('2026-03-10')], 7, '2026-03-18')).toBe('BLOCKED'));
  it('paga não conta; vale a mais antiga em aberto', () => {
    expect(standing([{ dueDate: '2026-01-10', paidAt: new Date() }], 7, '2026-03-18')).toBe('ACTIVE');
    expect(standing([open('2026-04-10'), open('2026-03-10')], 7, '2026-03-18')).toBe('BLOCKED');
  });
});

describe('vencimentos a cobrar', () => {
  it('começa depois do cadastro e nunca antes dele', () => {
    expect(dueDatesBetween('2026-01-20', '2026-03-05', 10)).toEqual(['2026-02-10']);
    expect(dueDatesBetween('2026-01-10', '2026-03-10', 10)).toEqual(['2026-01-10', '2026-02-10', '2026-03-10']);
  });
  it('atravessa o ano', () => expect(dueDatesBetween('2026-12-01', '2027-01-31', 28)).toEqual(['2026-12-28', '2027-01-28']));
});
