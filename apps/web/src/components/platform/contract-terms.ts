import {
  contractTotal, DEFAULT_CONTRACT_MONTHS, DEFAULT_DUE_DAY, firstDueDate, MAX_TRIAL_DAYS, TRIAL_DAYS, WHATSAPP_MODULE, whatsappCharge,
  type Discount, type PlatformAcademy, type PlatformPlan, type UpdateAcademyInput,
} from '@shapeiro/contracts';
import { ptBR } from '../../i18n';
import { toCents } from './platform-parts';

const copy = ptBR.platform.contract;

/** O que está digitado no formulário do contrato. */
export interface ContractForm {
  /** Vazio: academia antiga, ainda sem plano. */
  planId: string;
  price: string;
  memberLimit: string;
  whatsapp: boolean;
  discountType: 'NONE' | Discount['type'];
  discount: string;
  /** Vazio: academia antiga, ainda sem prazo. */
  months: string;
  /** Dias, OTHER (digitado) ou KEEP (não mexer no teste). */
  trial: string;
  trialDays: string;
  dueDay: string;
  graceDays: string;
}
export type ContractErrors = Partial<Record<'price' | 'memberLimit' | 'discount' | 'trialDays' | 'planId', string>>;
export type ContractInput = Omit<UpdateAcademyInput, 'name' | 'notes'>;

const reais = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export const newContract = (planId: string): ContractForm => ({
  planId, price: '', memberLimit: '', whatsapp: false, discountType: 'NONE', discount: '', months: String(DEFAULT_CONTRACT_MONTHS),
  trial: '0', trialDays: '', dueDay: String(DEFAULT_DUE_DAY), graceDays: '7' });

export const contractOf = (a: PlatformAcademy): ContractForm => ({
  planId: a.plan?.id ?? '', price: a.basePriceCents === null ? '' : reais(a.basePriceCents), memberLimit: a.memberLimit === null ? '' : String(a.memberLimit),
  whatsapp: a.modules.includes(WHATSAPP_MODULE), discountType: a.discount?.type ?? 'NONE',
  discount: !a.discount ? '' : a.discount.type === 'PERCENT' ? String(a.discount.value) : reais(a.discount.value),
  months: a.contract ? String(a.contract.months) : '', trial: 'KEEP', trialDays: '',
  dueDay: String(a.dueDay ?? DEFAULT_DUE_DAY), graceDays: String(a.graceDays ?? 7) });

export const isFixed = (plan: PlatformPlan | undefined) => plan !== undefined && plan.priceCents !== null;

function whole(value: string, max: number): number | null {
  const number = Number(value.trim());
  return value.trim() && Number.isInteger(number) && number >= 1 && number <= max ? number : null;
}

function discountIn({ discountType, discount }: ContractForm): Discount | null | undefined {
  if (discountType === 'NONE') return null;
  const value = discountType === 'PERCENT' ? whole(discount.replace('%', ''), 100) : toCents(discount);
  return value ? { type: discountType, value } : undefined;
}

/** Lê o formulário: o que vai para o servidor e o que falta corrigir. */
export function readContract(form: ContractForm, plans: PlatformPlan[]): { input: ContractInput; errors: ContractErrors } {
  const fixed = isFixed(plans.find((p) => p.id === form.planId));
  const errors: ContractErrors = {};
  const priceCents = fixed ? undefined : toCents(form.price) ?? undefined;
  if (!fixed && priceCents === undefined) errors.price = copy.invalidPrice;
  const memberLimit = fixed ? undefined : form.memberLimit.trim() ? whole(form.memberLimit, 1_000_000) ?? undefined : null;
  if (!fixed && memberLimit === undefined) errors.memberLimit = copy.invalidLimit;
  const discount = discountIn(form);
  if (discount === undefined) errors.discount = form.discountType === 'PERCENT' ? copy.invalidPercent : copy.invalidPrice;
  const trialDays = form.trial === 'KEEP' ? undefined : form.trial === 'OTHER' ? whole(form.trialDays, MAX_TRIAL_DAYS) ?? undefined : Number(form.trial);
  if (form.trial === 'OTHER' && trialDays === undefined) errors.trialDays = copy.invalidTrial;
  return { errors, input: { planId: form.planId || undefined, priceCents, memberLimit, whatsapp: form.whatsapp, discount,
    contractMonths: form.months ? Number(form.months) : undefined, trialDays, dueDay: Number(form.dueDay), graceDays: Number(form.graceDays) } };
}

/** Só o que mudou em relação ao contrato atual. */
export function changesOf(before: ContractInput, after: ContractInput): ContractInput {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) =>
    value !== undefined && JSON.stringify(value) !== JSON.stringify(before[key as keyof ContractInput])));
}

const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function dayFromNow(days: number): string {
  const now = new Date();
  return isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
}

/** Prévia do contrato com a mesma conta do servidor; null enquanto falta o valor. */
export function previewContract(form: ContractForm, plans: PlatformPlan[], academy?: PlatformAcademy) {
  const plan = plans.find((p) => p.id === form.planId);
  const planChanged = plan !== undefined && plan.id !== academy?.plan?.id;
  const { input } = readContract(form, plans);
  const baseCents = isFixed(plan) ? (planChanged ? plan!.priceCents : academy!.basePriceCents) : input.priceCents ?? null;
  if (baseCents === null) return null;
  const whatsappCents = whatsappCharge({ wants: form.whatsapp, on: academy?.modules.includes(WHATSAPP_MODULE) ?? false, planChanged,
    currentCents: academy?.whatsappCents ?? 0 });
  const trialUntil = form.trial === 'KEEP' ? academy?.trialUntil ?? null : input.trialDays ? dayFromNow(input.trialDays) : null;
  const after = new Date(`${trialUntil ?? dayFromNow(-1)}T12:00:00`);
  after.setDate(after.getDate() + 1);
  return { plan, baseCents, whatsappCents, ...contractTotal({ baseCents, whatsappCents, discount: input.discount ?? null }),
    trialUntil, firstDue: firstDueDate(isoDay(after), Number(form.dueDay)) };
}

/** Opções de teste: as sugestões e um número livre. */
export const TRIAL_OPTIONS = TRIAL_DAYS.map(String);

/** "até 100 alunos", "101 a 250 alunos": o começo da faixa vem do plano anterior. */
export function planRange(plans: PlatformPlan[], plan: PlatformPlan): string {
  const before = plans[plans.indexOf(plan) - 1]?.maxMembers;
  if (plan.maxMembers === null) return before ? copy.rangeAbove.replace('{from}', String(before)) : copy.rangeFree;
  return before ? copy.rangeBetween.replace('{from}', String(before + 1)).replace('{to}', String(plan.maxMembers)) : copy.rangeUpTo.replace('{to}', String(plan.maxMembers));
}
