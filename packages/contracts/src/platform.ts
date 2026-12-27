import { z } from 'zod';
import { IsoDateTimeSchema } from './common';
import { ModuleKeySchema, OptionalModuleKeySchema } from './modules';
import {
  CONTRACT_MONTHS, DEFAULT_CONTRACT_MONTHS, DEFAULT_DUE_DAY, DiscountSchema, MAX_TRIAL_DAYS, WHATSAPP_MODULE,
} from './platform-plans';
import { InviteLinkSchema } from './users';

export const PlatformLoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
}).strict();
export type PlatformLoginInput = z.infer<typeof PlatformLoginSchema>;

export const PlatformSessionSchema = z.object({ accessToken: z.string().min(1), email: z.string().email() });
export type PlatformSessionResponse = z.infer<typeof PlatformSessionSchema>;

const priceCents = z.number().int().min(0).max(100_000_000);
const dueDay = z.number().int().min(1).max(28);
const graceDays = z.number().int().min(0).max(60);
const memberLimit = z.number().int().min(1).max(1_000_000);
const contractMonths = z.number().int().refine((v) => (CONTRACT_MONTHS as readonly number[]).includes(v), { message: 'Escolha 1, 6, 12 ou 24 meses.' });
const trialDays = z.number().int().min(0).max(MAX_TRIAL_DAYS);
/** O WhatsApp fica de fora: ele tem preço e é ligado no contrato. A base também: é sempre ligada. */
const contractedModules = z.array(OptionalModuleKeySchema.refine((key) => key !== WHATSAPP_MODULE, { message: 'O WhatsApp é ligado no contrato.' })).max(20)
  .refine((keys) => new Set(keys).size === keys.length, { message: 'Módulo repetido.' });

export const CreateAcademySchema = z.object({
  name: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(160),
  ownerEmail: z.string().trim().toLowerCase().email().max(254),
  planId: z.string().min(1).max(64).optional(),
  /** Só no plano sob medida (ou sem plano): nos outros o preço vem do plano. */
  priceCents: priceCents.optional(),
  memberLimit: memberLimit.nullable().optional(),
  whatsapp: z.boolean().default(false),
  discount: DiscountSchema.nullable().default(null),
  contractMonths: contractMonths.default(DEFAULT_CONTRACT_MONTHS),
  /** Dias de teste a partir de hoje; 0 é sem teste. */
  trialDays: trialDays.default(0),
  dueDay: dueDay.default(DEFAULT_DUE_DAY),
  graceDays: graceDays.default(7),
}).strict().refine((data) => data.planId !== undefined || data.priceCents !== undefined, { message: 'Escolha um plano.', path: ['planId'] });
export type CreateAcademyInput = z.infer<typeof CreateAcademySchema>;
/** O que a tela envia: o que ficar de fora assume o padrão. */
export type CreateAcademyRequest = z.input<typeof CreateAcademySchema>;

export const UpdateAcademySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  planId: z.string().min(1).max(64).optional(),
  priceCents: priceCents.optional(),
  memberLimit: memberLimit.nullable().optional(),
  whatsapp: z.boolean().optional(),
  discount: DiscountSchema.nullable().optional(),
  contractMonths: contractMonths.optional(),
  /** Dias de teste contados de hoje; 0 encerra o teste em andamento. */
  trialDays: trialDays.optional(),
  dueDay: dueDay.optional(),
  graceDays: graceDays.optional(),
  /** Anotação só do vendedor: nunca vai para a academia. */
  notes: z.string().trim().max(2000).nullable().optional(),
}).strict().refine((data) => Object.values(data).some((v) => v !== undefined), { message: 'Nada para alterar.' });
export type UpdateAcademyInput = z.infer<typeof UpdateAcademySchema>;

export const UpdateAcademyModulesSchema = z.object({ modules: contractedModules }).strict();
export type UpdateAcademyModulesInput = z.infer<typeof UpdateAcademyModulesSchema>;

/** Uma situação por academia, da mais grave para a mais leve. */
export const ACADEMY_SITUATIONS = ['BLOCKED', 'OVERDUE', 'PENDING', 'TRIAL', 'ACTIVE'] as const;
export type AcademySituation = (typeof ACADEMY_SITUATIONS)[number];

export const PlatformAcademySchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  createdAt: IsoDateTimeSchema,
  /** Total por mês, já com o WhatsApp e o desconto. */
  priceCents: z.number().int().nullable(),
  plan: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Preço do plano copiado no dia do contrato. */
  basePriceCents: z.number().int().nullable(),
  whatsappCents: z.number().int(),
  discount: DiscountSchema.nullable(),
  /** Quantos alunos ativos o contrato cobre; null é sem limite. */
  memberLimit: z.number().int().nullable(),
  /** O fim é o do período atual: renova sozinho pelo mesmo prazo. */
  contract: z.object({ months: z.number().int(), startsOn: z.string(), endsOn: z.string() }).nullable(),
  /** Último dia do teste em andamento; null para quem não está em teste. */
  trialUntil: z.string().nullable(),
  dueDay: z.number().int().nullable(),
  graceDays: z.number().int().nullable(),
  manualBlock: z.boolean(),
  /** null: academia sem assinatura cadastrada. */
  standing: z.enum(['ACTIVE', 'OVERDUE', 'BLOCKED']).nullable(),
  situation: z.enum(ACADEMY_SITUATIONS),
  owner: z.object({ name: z.string(), email: z.string(), phone: z.string().nullable(), status: z.string() }).nullable(),
  /** Opcionais contratados. */
  modules: z.array(ModuleKeySchema),
  activeMembers: z.number().int(),
  /** Último acesso de alguém da equipe. */
  lastAccessAt: IsoDateTimeSchema.nullable(),
  overdueCents: z.number().int(),
});
export type PlatformAcademy = z.infer<typeof PlatformAcademySchema>;

export const PlatformInvoiceSchema = z.object({
  id: z.string(),
  dueDate: z.string(),
  amountCents: z.number().int(),
  paidAt: IsoDateTimeSchema.nullable(),
  state: z.enum(['PAID', 'OVERDUE', 'OPEN']),
});
export type PlatformInvoice = z.infer<typeof PlatformInvoiceSchema>;

export const PlatformInvoiceRowSchema = PlatformInvoiceSchema.extend({ academyId: z.string(), academyName: z.string() });
export type PlatformInvoiceRow = z.infer<typeof PlatformInvoiceRowSchema>;
export const PlatformInvoiceListSchema = z.object({ items: z.array(PlatformInvoiceRowSchema) });

export const AcademyDetailSchema = z.object({
  academy: PlatformAcademySchema,
  invoices: z.array(PlatformInvoiceSchema),
  usage: z.object({
    members: z.number().int(),
    activeMembers: z.number().int(),
    appMembers: z.number().int(),
    staff: z.number().int(),
    checkIns30d: z.number().int(),
  }),
  notes: z.string().nullable(),
  history: z.array(z.object({ id: z.string(), action: z.string(), detail: z.string().nullable(), createdAt: IsoDateTimeSchema })),
});
export type AcademyDetail = z.infer<typeof AcademyDetailSchema>;

export const PlatformOverviewSchema = z.object({
  today: z.string(),
  academies: z.object({ total: z.number().int(), active: z.number().int(), overdue: z.number().int(),
    blocked: z.number().int(), pending: z.number().int(), trial: z.number().int() }),
  /** Soma das mensalidades das academias que não estão bloqueadas nem em teste. */
  recurringCents: z.number().int(),
  receivedMonthCents: z.number().int(),
  receivedLastMonthCents: z.number().int(),
  overdueCents: z.number().int(),
  overdueInvoices: z.number().int(),
  members: z.object({ active: z.number().int(), app: z.number().int() }),
  checkIns30d: z.number().int(),
  /** Os últimos 12 meses, do mais antigo ao atual. */
  months: z.array(z.object({ month: z.string(), receivedCents: z.number().int(), newAcademies: z.number().int(), academies: z.number().int() })),
  modules: z.array(z.object({ key: ModuleKeySchema, academies: z.number().int() })),
  attention: z.array(z.object({
    academyId: z.string(), name: z.string(),
    reason: z.enum(['BLOCKED', 'OVERDUE', 'OVER_LIMIT', 'TRIAL_ENDING', 'PENDING', 'CONTRACT_ENDING', 'IDLE', 'NO_PLAN']),
    amountCents: z.number().int().nullable(),
    /** Dias de atraso, de espera pelo dono ou sem ninguém entrar; no fim do teste e do contrato, os que faltam. */
    days: z.number().int().nullable(),
    /** Só quando passou do limite do plano. */
    members: z.object({ active: z.number().int(), limit: z.number().int() }).nullable(),
    contact: z.object({ name: z.string(), email: z.string(), phone: z.string().nullable() }).nullable(),
  })),
  upcoming: z.array(PlatformInvoiceRowSchema),
  ranking: z.array(z.object({ academyId: z.string(), name: z.string(), activeMembers: z.number().int(), checkIns30d: z.number().int() })),
});
export type PlatformOverview = z.infer<typeof PlatformOverviewSchema>;

export const BillingNoticeSchema = z.object({
  overdue: z.object({ dueDate: z.string(), amountCents: z.number().int() }).nullable(),
  /** Mais alunos ativos do que o plano cobre. É só aviso: nada é bloqueado. */
  overLimit: z.object({ active: z.number().int(), limit: z.number().int() }).nullish(),
});
export type BillingNotice = z.infer<typeof BillingNoticeSchema>;

export const PlatformAcademyListSchema = z.object({ items: z.array(PlatformAcademySchema) });
export const CreatedAcademySchema = z.object({ academy: PlatformAcademySchema, invite: InviteLinkSchema });
export type CreatedAcademy = z.infer<typeof CreatedAcademySchema>;

export const ResetLinkSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict();
export type ResetLinkInput = z.infer<typeof ResetLinkSchema>;
