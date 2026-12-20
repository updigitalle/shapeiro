import { z } from 'zod';
import { IsoDateTimeSchema, SlugSchema } from './common';
import { SessionUserSchema } from './session';

export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').max(128),
  /**
   * Opcional quando o mesmo e-mail existir em mais de uma organização.
   */
  organizationSlug: SlugSchema.optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthTokensSchema = z.object({
  tokenType: z.literal('Bearer'),
  accessToken: z.string().min(1),
  accessTokenExpiresAt: IsoDateTimeSchema,
  /** No navegador, o token é entregue somente em cookie HttpOnly, sem este campo no JSON. */
  refreshToken: z.string().min(1).optional(),
  refreshTokenExpiresAt: IsoDateTimeSchema,
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const LoginResponseSchema = z.object({
  tokens: AuthTokensSchema,
  user: SessionUserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const AcademySchema = z.object({ id: z.string().min(1), name: z.string().min(1) });
export type Academy = z.infer<typeof AcademySchema>;

/** Senha certa, mas a conta está em mais de uma academia: falta dizer em qual entrar. */
export const AcademyChoiceSchema = z.object({
  choose: z.literal(true),
  selectionToken: z.string().min(1),
  organizations: z.array(AcademySchema).min(2),
});
export type AcademyChoice = z.infer<typeof AcademyChoiceSchema>;

export const LoginResultSchema = z.union([AcademyChoiceSchema, LoginResponseSchema]);
export type LoginResult = z.infer<typeof LoginResultSchema>;

export const SelectAcademySchema = z.object({
  selectionToken: z.string().min(1).max(2000),
  academyId: z.string().min(1).max(64),
}).strict();
export type SelectAcademyInput = z.infer<typeof SelectAcademySchema>;

export const SwitchAcademySchema = z.object({ academyId: z.string().min(1).max(64) }).strict();
export type SwitchAcademyInput = z.infer<typeof SwitchAcademySchema>;

export const MyAcademiesResponseSchema = z.object({
  items: z.array(AcademySchema.extend({ current: z.boolean() })),
});
export type MyAcademiesResponse = z.infer<typeof MyAcademiesResponseSchema>;

export const RefreshTokenRequestSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token é obrigatório'),
});
export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

export const RefreshTokenResponseSchema = z.object({
  tokens: AuthTokensSchema,
  user: SessionUserSchema,
});
export type RefreshTokenResponse = z.infer<typeof RefreshTokenResponseSchema>;

export const LogoutRequestSchema = z.object({
  refreshToken: z.string().min(1).optional(),
  revokeAllSessions: z.boolean().default(false),
});
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export const LogoutResponseSchema = z.object({
  success: z.literal(true),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

/** Qualquer pessoa da equipe troca a própria senha (confirma a atual). O dono continua podendo redefinir a de alguém. */
export const ChangeOwnPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual').max(128),
  newPassword: z.string().min(8, 'A nova senha precisa de pelo menos 8 caracteres').max(128),
}).strict().refine((v) => v.newPassword !== v.currentPassword, { message: 'A nova senha precisa ser diferente da atual.', path: ['newPassword'] });
export type ChangeOwnPasswordInput = z.infer<typeof ChangeOwnPasswordSchema>;
