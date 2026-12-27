import { HttpStatus } from '@nestjs/common';
import { contractTotal, DEFAULT_CONTRACT_MONTHS, DEFAULT_DUE_DAY, whatsappCharge, type UpdateAcademyInput } from '@shapeiro/contracts';
import type { PlatformSubscription } from '@prisma/client';
import { ApiException } from '../../common/exceptions/api.exception';
import { addDays, addMonths, businessDateToDateColumn, dateColumnToBusinessDate } from '../../common/utils/business-time';

/** Os termos do contrato, com datas em AAAA-MM-DD no fuso da academia. */
export interface ContractTerms {
  planId: string | null;
  basePriceCents: number | null;
  memberLimit: number | null;
  whatsappCents: number;
  discountType: 'PERCENT' | 'AMOUNT' | null;
  discountValue: number | null;
  /** Total por mês. */
  priceCents: number;
  contractMonths: number | null;
  contractStart: string | null;
  trialUntil: string | null;
  billingFrom: string | null;
  dueDay: number;
  graceDays: number;
}

export type ContractInput = Omit<UpdateAcademyInput, 'name' | 'notes'>;
export interface PlanTerms { id: string; maxMembers: number | null; priceCents: number | null }

const invalid = (message: string) => new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', message);

/** O último dia do teste ainda é teste. */
export const inTrial = (trialUntil: string | null, today: string): boolean => trialUntil !== null && today <= trialUntil;

/** Fim do período atual: renova sozinho pelo mesmo prazo, sempre contado do início. */
export function contractEnd(start: string, months: number, today: string): string {
  for (let periods = 1; ; periods++) {
    const end = addMonths(start, months * periods);
    if (end > today) return end;
  }
}

export function discountOf(terms: { discountType: 'PERCENT' | 'AMOUNT' | null; discountValue: number | null }) {
  return terms.discountType && terms.discountValue ? { type: terms.discountType, value: terms.discountValue } : null;
}

/**
 * Contrato novo ou alterado. `plan` é o plano que vai valer (o escolhido agora ou o atual). O total sai sempre daqui:
 * nada do que a tela calculou é aceito. O preço de um plano fixo é copiado só quando o plano é escolhido.
 */
export function resolveContract({ current, plan, whatsappOn, today, input }: {
  current: ContractTerms | null; plan: PlanTerms | null; whatsappOn: boolean; today: string; input: ContractInput;
}): ContractTerms {
  const planChanged = plan !== null && plan.id !== (current?.planId ?? null);
  const fixed = plan !== null && plan.priceCents !== null;
  if (fixed && (input.priceCents !== undefined || input.memberLimit !== undefined)) {
    throw invalid('Este plano tem preço fixo e limite de alunos próprios. Para outro valor, use o plano sob medida ou um desconto.');
  }
  const base = input.priceCents ?? (planChanged ? plan.priceCents : current && (current.basePriceCents ?? current.priceCents));
  if (base === null) throw invalid('Informe a mensalidade.');
  const memberLimit = input.memberLimit !== undefined ? input.memberLimit : planChanged ? plan.maxMembers : current?.memberLimit ?? null;

  const whatsappCents = whatsappCharge({ wants: input.whatsapp ?? whatsappOn, on: whatsappOn, planChanged, currentCents: current?.whatsappCents ?? 0 });
  const discount = input.discount !== undefined ? input.discount : current && discountOf(current);
  const priceCents = contractTotal({ baseCents: base, whatsappCents, discount }).totalCents;
  const dueDay = input.dueDay ?? current?.dueDay ?? DEFAULT_DUE_DAY;

  const testing = current !== null && inTrial(current.trialUntil, today);
  const contractMonths = input.contractMonths ?? current?.contractMonths ?? (current && !planChanged ? null : DEFAULT_CONTRACT_MONTHS);
  let trialUntil = testing ? current.trialUntil : null;
  let contractStart = current?.contractStart ?? (contractMonths ? today : null);
  let billingFrom = current?.billingFrom ?? null;
  if (input.trialDays) {
    trialUntil = addDays(today, input.trialDays);
    contractStart = billingFrom = addDays(trialUntil, 1);
  } else if (testing && input.trialDays === 0) {
    trialUntil = null;
    contractStart = billingFrom = today;
  } else if (!testing && current && (dueDay !== current.dueDay || (current.priceCents === 0 && priceCents > 0))) {
    // Vencimento novo, ou grátis que passa a pagar: recomeça daqui, sem criar meses passados.
    billingFrom = today;
  }
  return { planId: plan?.id ?? null, basePriceCents: base, memberLimit, whatsappCents, discountType: discount?.type ?? null, discountValue: discount?.value ?? null,
    priceCents, contractMonths, contractStart, trialUntil, billingFrom, dueDay, graceDays: input.graceDays ?? current?.graceDays ?? 7 };
}

const dateIn = (value: Date | null) => value && dateColumnToBusinessDate(value);
const dateOut = (value: string | null) => value && businessDateToDateColumn(value);

export function termsOf(sub: PlatformSubscription): ContractTerms {
  return { planId: sub.planId, basePriceCents: sub.basePriceCents, memberLimit: sub.memberLimit, whatsappCents: sub.whatsappCents,
    discountType: sub.discountType, discountValue: sub.discountValue, priceCents: sub.priceCents, contractMonths: sub.contractMonths,
    contractStart: dateIn(sub.contractStart), trialUntil: dateIn(sub.trialUntil), billingFrom: dateIn(sub.billingFrom),
    dueDay: sub.dueDay, graceDays: sub.graceDays };
}

/** Os mesmos termos prontos para gravar. */
export function columnsOf(terms: ContractTerms) {
  return { ...terms, contractStart: dateOut(terms.contractStart), trialUntil: dateOut(terms.trialUntil), billingFrom: dateOut(terms.billingFrom) };
}
