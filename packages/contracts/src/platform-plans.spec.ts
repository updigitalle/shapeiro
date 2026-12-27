import { describe, expect, it } from 'vitest';
import { contractTotal, firstDueDate, whatsappCharge, WHATSAPP_ADDON_CENTS } from './platform-plans';
import { CreateAcademySchema, UpdateAcademyModulesSchema, UpdateAcademySchema } from './platform';

describe('total do contrato', () => {
  it('soma o plano e o WhatsApp', () => {
    expect(contractTotal({ baseCents: 14900, whatsappCents: 4900, discount: null }))
      .toEqual({ subtotalCents: 19800, discountCents: 0, totalCents: 19800 });
  });
  it('desconto em porcentagem vale sobre a soma, com o centavo arredondado', () => {
    expect(contractTotal({ baseCents: 14900, whatsappCents: 4900, discount: { type: 'PERCENT', value: 10 } }).totalCents).toBe(17820);
    expect(contractTotal({ baseCents: 9999, whatsappCents: 0, discount: { type: 'PERCENT', value: 33 } }).totalCents).toBe(6699);
  });
  it('desconto em valor nunca passa de zero', () => {
    expect(contractTotal({ baseCents: 14900, whatsappCents: 0, discount: { type: 'AMOUNT', value: 5000 } }).totalCents).toBe(9900);
    expect(contractTotal({ baseCents: 14900, whatsappCents: 0, discount: { type: 'AMOUNT', value: 90000 } }))
      .toEqual({ subtotalCents: 14900, discountCents: 14900, totalCents: 0 });
  });
});

describe('adicional do WhatsApp', () => {
  it('cobra de quem passa a ter e nada de quem não quer', () => {
    expect(whatsappCharge({ wants: true, on: false, planChanged: false, currentCents: 0 })).toBe(WHATSAPP_ADDON_CENTS);
    expect(whatsappCharge({ wants: false, on: true, planChanged: false, currentCents: 4900 })).toBe(0);
  });
  it('academia antiga que já tinha o módulo só passa a pagar quando escolhe um plano', () => {
    expect(whatsappCharge({ wants: true, on: true, planChanged: false, currentCents: 0 })).toBe(0);
    expect(whatsappCharge({ wants: true, on: true, planChanged: true, currentCents: 0 })).toBe(WHATSAPP_ADDON_CENTS);
  });
});

describe('primeiro vencimento', () => {
  it('é o primeiro dia de vencimento a partir da data', () => {
    expect(firstDueDate('2026-12-26', 10)).toBe('2027-01-10');
    expect(firstDueDate('2026-12-10', 10)).toBe('2026-12-10');
    expect(firstDueDate('2026-12-05', 28)).toBe('2026-12-28');
  });
});

describe('dados do contrato', () => {
  const base = { name: 'Academia', ownerName: 'Dona', ownerEmail: 'dona@x.com' };
  it('completa com o padrão: 12 meses, dia 10, sem teste, sem desconto e sem WhatsApp', () => {
    expect(CreateAcademySchema.parse({ ...base, planId: 'p1' })).toMatchObject({
      contractMonths: 12, dueDay: 10, graceDays: 7, trialDays: 0, discount: null, whatsapp: false });
  });
  it('exige um plano ou um preço', () => expect(CreateAcademySchema.safeParse(base).success).toBe(false));
  it('recusa prazo, desconto e teste fora do combinado', () => {
    for (const wrong of [{ contractMonths: 5 }, { discount: { type: 'PERCENT', value: 101 } }, { discount: { type: 'PERCENT', value: 0 } },
      { trialDays: -1 }, { trialDays: 400 }, { dueDay: 29 }, { modules: ['schedule'] }]) {
      expect(CreateAcademySchema.safeParse({ ...base, planId: 'p1', ...wrong }).success, JSON.stringify(wrong)).toBe(false);
    }
  });
  it('mudar uma coisa não traz os padrões das outras', () => expect(UpdateAcademySchema.parse({ dueDay: 5 })).toEqual({ dueDay: 5 }));
  it('o WhatsApp não entra nos módulos soltos: ele tem preço no contrato', () => {
    expect(UpdateAcademyModulesSchema.safeParse({ modules: ['crm'] }).success).toBe(false);
    expect(UpdateAcademyModulesSchema.safeParse({ modules: ['crossfit', 'schedule'] }).success).toBe(true);
  });
});
