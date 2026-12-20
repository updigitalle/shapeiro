import { z } from 'zod';
import { IsoDateTimeSchema } from './common';
import { InviteLinkSchema } from './users';

export const PlatformLoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
}).strict();
export type PlatformLoginInput = z.infer<typeof PlatformLoginSchema>;

export const PlatformSessionSchema = z.object({ accessToken: z.string().min(1), email: z.string().email() });
export type PlatformSessionResponse = z.infer<typeof PlatformSessionSchema>;

export const CreateAcademySchema = z.object({
  name: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(160),
  ownerEmail: z.string().trim().toLowerCase().email().max(254),
  priceCents: z.number().int().min(0).max(100_000_000),
  dueDay: z.number().int().min(1).max(28),
  graceDays: z.number().int().min(0).max(60).default(7),
}).strict();
export type CreateAcademyInput = z.infer<typeof CreateAcademySchema>;

export const PlatformAcademySchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  createdAt: IsoDateTimeSchema,
  priceCents: z.number().int().nullable(),
  dueDay: z.number().int().nullable(),
  graceDays: z.number().int().nullable(),
  manualBlock: z.boolean(),
  owner: z.object({ name: z.string(), email: z.string(), status: z.string() }).nullable(),
});
export type PlatformAcademy = z.infer<typeof PlatformAcademySchema>;

export const PlatformAcademyListSchema = z.object({ items: z.array(PlatformAcademySchema) });
export const CreatedAcademySchema = z.object({ academy: PlatformAcademySchema, invite: InviteLinkSchema });
export type CreatedAcademy = z.infer<typeof CreatedAcademySchema>;

export const ResetLinkSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).strict();
export type ResetLinkInput = z.infer<typeof ResetLinkSchema>;
