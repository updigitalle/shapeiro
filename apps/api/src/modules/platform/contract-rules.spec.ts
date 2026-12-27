import { describe, expect, it } from 'vitest';
import { contractEnd, inTrial, resolveContract, type ContractTerms } from './contract-rules';

const today = '2026-12-26';
const essencial = { id: 'essencial', maxMembers: 100, priceCents: 14900 };
const performance = { id: 'performance', maxMembers: 250, priceCents: 24900 };
const custom = { id: 'sob-medida', maxMembers: null, priceCents: null };
const legacy: ContractTerms = { planId: null, basePriceCents: null, memberLimit: null, whatsappCents: 0, discountType: null, discountValue: null,
  priceCents: 19900, contractMonths: null, contractStart: null, trialUntil: null, billingFrom: null, dueDay: 10, graceDays: 7 };
const signed: ContractTerms = { ...legacy, planId: 'essencial', basePriceCents: 14900, memberLimit: 100, whatsappCents: 4900, priceCents: 19800,
  contractMonths: 12, contractStart: '2026-10-01' };

describe('contrato novo', () => {
  it('copia preço e limite do plano, soma o WhatsApp e aplica o desconto', () => {
    expect(resolveContract({ current: null, plan: essencial, whatsappOn: false, today,
      input: { planId: 'essencial', whatsapp: true, discount: { type: 'PERCENT', value: 10 }, contractMonths: 12, trialDays: 0, dueDay: 10, graceDays: 7 } }))
      .toMatchObject({ planId: 'essencial', basePriceCents: 14900, memberLimit: 100, whatsappCents: 4900, priceCents: 17820,
        discountType: 'PERCENT', discountValue: 10, contractMonths: 12, contractStart: today, trialUntil: null, billingFrom: null });
  });
  it('com teste, contrato e cobrança começam no dia seguinte ao fim', () => {
    expect(resolveContract({ current: null, plan: essencial, whatsappOn: false, today, input: { planId: 'essencial', trialDays: 15 } }))
      .toMatchObject({ trialUntil: '2027-01-10', contractStart: '2027-01-11', billingFrom: '2027-01-11' });
  });
  it('sob medida usa o preço digitado e o limite opcional', () => {
    expect(resolveContract({ current: null, plan: custom, whatsappOn: false, today, input: { planId: 'sob-medida', priceCents: 59900, memberLimit: 900 } }))
      .toMatchObject({ basePriceCents: 59900, memberLimit: 900, priceCents: 59900 });
  });
  it('recusa preço digitado em plano fixo e sob medida sem preço', () => {
    expect(() => resolveContract({ current: null, plan: essencial, whatsappOn: false, today, input: { planId: 'essencial', priceCents: 100 } })).toThrow(/preço fixo/);
    expect(() => resolveContract({ current: null, plan: custom, whatsappOn: false, today, input: { planId: 'sob-medida' } })).toThrow(/mensalidade/);
  });
});

describe('mudança de contrato', () => {
  it('trocar só o vencimento de academia antiga não muda preço nem cria plano', () => {
    expect(resolveContract({ current: legacy, plan: null, whatsappOn: true, today, input: { dueDay: 5 } }))
      .toMatchObject({ planId: null, priceCents: 19900, whatsappCents: 0, contractMonths: null, contractStart: null, dueDay: 5, billingFrom: today });
  });
  it('academia antiga que escolhe um plano ganha contrato de 12 meses', () => {
    expect(resolveContract({ current: legacy, plan: performance, whatsappOn: true, today, input: { planId: 'performance' } }))
      .toMatchObject({ priceCents: 29800, whatsappCents: 4900, memberLimit: 250, contractMonths: 12, contractStart: today });
  });
  it('o preço novo do plano não muda o contrato já feito', () => {
    expect(resolveContract({ current: signed, plan: { ...essencial, priceCents: 17900 }, whatsappOn: true, today,
      input: { planId: 'essencial', discount: { type: 'AMOUNT', value: 1000 } } })).toMatchObject({ basePriceCents: 14900, priceCents: 18800 });
  });
  it('subir de plano mantém desconto e início do contrato', () => {
    expect(resolveContract({ current: { ...signed, discountType: 'PERCENT', discountValue: 50 }, plan: performance, whatsappOn: true, today,
      input: { planId: 'performance' } })).toMatchObject({ priceCents: 14900, memberLimit: 250, contractStart: '2026-10-01' });
  });
  it('encerrar o teste começa o contrato hoje; sem teste em andamento, nada muda', () => {
    const testing = { ...signed, trialUntil: '2027-01-10', contractStart: '2027-01-11', billingFrom: '2027-01-11' };
    expect(resolveContract({ current: testing, plan: essencial, whatsappOn: true, today, input: { trialDays: 0 } }))
      .toMatchObject({ trialUntil: null, contractStart: today, billingFrom: today });
    expect(resolveContract({ current: testing, plan: essencial, whatsappOn: true, today, input: { dueDay: 20 } }))
      .toMatchObject({ trialUntil: '2027-01-10', billingFrom: '2027-01-11' });
    expect(resolveContract({ current: signed, plan: essencial, whatsappOn: true, today, input: { trialDays: 0 } }))
      .toMatchObject({ contractStart: '2026-10-01', billingFrom: null });
  });
});

describe('prazo', () => {
  it('renova sozinho pelo mesmo prazo', () => {
    expect(contractEnd('2026-01-15', 12, '2026-12-26')).toBe('2027-01-15');
    expect(contractEnd('2026-01-15', 12, '2027-01-15')).toBe('2028-01-15');
    expect(contractEnd('2026-08-31', 6, '2026-12-26')).toBe('2027-02-28');
    expect(contractEnd('2027-01-11', 1, '2026-12-26')).toBe('2027-02-11');
  });
  it('o último dia do teste ainda é teste', () => {
    expect(inTrial('2026-12-26', today)).toBe(true);
    expect(inTrial('2026-12-25', today)).toBe(false);
    expect(inTrial(null, today)).toBe(false);
  });
});
