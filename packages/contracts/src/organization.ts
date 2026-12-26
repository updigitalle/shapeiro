import { z } from 'zod';
import { EntityIdSchema, IsoDateTimeSchema, SlugSchema } from './common';
import { ModuleKeySchema } from './modules';

export const OrganizationStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
export type OrganizationStatus = z.infer<typeof OrganizationStatusSchema>;

export const OrganizationSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(2).max(160),
  slug: SlugSchema,
  legalName: z.string().max(200).nullable(),
  document: z.string().max(32).nullable(),
  locale: z.string().min(2).max(16).default('pt-BR'),
  timezone: z.string().min(2).max(64).default('America/Sao_Paulo'),
  currency: z.string().length(3).default('BRL'),
  status: OrganizationStatusSchema,
  /** Contato de suporte da academia. A identidade visual é sempre a do produto. */
  supportEmail: z.string().email().nullable().default(null),
  supportPhone: z.string().max(32).nullable().default(null),
  enabledModules: z.array(ModuleKeySchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Organization = z.infer<typeof OrganizationSchema>;

export const OrganizationSummarySchema = OrganizationSchema.pick({
  id: true,
  name: true,
  slug: true,
  locale: true,
  timezone: true,
  currency: true,
  status: true,
});
export type OrganizationSummary = z.infer<typeof OrganizationSummarySchema>;

/** O que a própria academia muda. O nome é trocado só no painel do vendedor. */
export const UpdateOrganizationSchema = z.object({
  legalName: z.string().max(200).nullable().optional(),
  document: z.string().max(32).nullable().optional(),
  locale: z.string().min(2).max(16).optional(),
  timezone: z.string().min(2).max(64).optional(),
  supportEmail: z.string().email().nullable().optional(),
  supportPhone: z.string().max(32).nullable().optional(),
});
export type UpdateOrganizationInput = z.infer<typeof UpdateOrganizationSchema>;
