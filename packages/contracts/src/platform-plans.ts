import { z } from 'zod';
import type { ModuleKey } from './modules';

/** Adicional mensal de quem contrata o WhatsApp. Liga e desliga o módulo abaixo. */
export const WHATSAPP_ADDON_CENTS = 4900;
export const WHATSAPP_MODULE: ModuleKey = 'crm';
export const CONTRACT_MONTHS = [1, 6, 12, 24] as const;
export const DEFAULT_CONTRACT_MONTHS = 12;
export const DEFAULT_DUE_DAY = 10;
/** Sugestões da tela; qualquer número até o máximo vale. */
export const TRIAL_DAYS = [7, 15, 30] as const;
export const MAX_TRIAL_DAYS = 365;

export const DiscountSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PERCENT'), value: z.number().int().min(1).max(100) }).strict(),
  z.object({ type: z.literal('AMOUNT'), value: z.number().int().min(1).max(100_000_000) }).strict(),
]);
export type Discount = z.infer<typeof DiscountSchema>;

export const PlatformPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** null: sem limite definido, acertado no contrato. */
  maxMembers: z.number().int().nullable(),
  /** null: sob medida, o preço é digitado em cada contrato. */
  priceCents: z.number().int().nullable(),
  /** Quantas academias estão neste plano. */
  academies: z.number().int(),
});
export type PlatformPlan = z.infer<typeof PlatformPlanSchema>;
export const PlatformPlanListSchema = z.object({ items: z.array(PlatformPlanSchema) });

export const UpdatePlatformPlanSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  priceCents: z.number().int().min(100).max(100_000_000).optional(),
}).strict().refine((data) => Object.values(data).some((v) => v !== undefined), { message: 'Nada para alterar.' });
export type UpdatePlatformPlanInput = z.infer<typeof UpdatePlatformPlanSchema>;

/** Quanto a academia paga por mês. A tela mostra a prévia com esta conta e o servidor grava com a mesma. */
export function contractTotal({ baseCents, whatsappCents, discount }: { baseCents: number; whatsappCents: number; discount: Discount | null }) {
  const subtotalCents = baseCents + whatsappCents;
  const wanted = !discount ? 0 : discount.type === 'PERCENT' ? Math.round((subtotalCents * discount.value) / 100) : discount.value;
  const discountCents = Math.min(subtotalCents, wanted);
  return { subtotalCents, discountCents, totalCents: subtotalCents - discountCents };
}

/** O adicional entra para quem liga agora ou escolhe um plano; quem já tinha o módulo sem pagar continua assim até lá. */
export function whatsappCharge({ wants, on, planChanged, currentCents }: { wants: boolean; on: boolean; planChanged: boolean; currentCents: number }): number {
  if (!wants) return 0;
  return on && !planChanged ? currentCents : WHATSAPP_ADDON_CENTS;
}

/** Primeiro vencimento a partir da data (AAAA-MM-DD), inclusive. */
export function firstDueDate(from: string, dueDay: number): string {
  const [year, month] = from.split('-').map(Number) as [number, number];
  const at = (m: number) => new Date(Date.UTC(year, m, dueDay)).toISOString().slice(0, 10);
  return at(month - 1) >= from ? at(month - 1) : at(month);
}
