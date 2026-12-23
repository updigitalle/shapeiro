import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  CreateContractSchema,
  CreateDepartmentSchema,
  CreateMemberSchema,
  CreatePlanSchema,
  CreateTeamMemberSchema,
  PERMISSION_CATALOG,
  RecordMemberConsentSchema,
  isSubscriptionInForce,
  SignContractSchema,
  UpdateOrganizationModulesSchema,
} from './index';

describe('@shapeiro/contracts — Fase 1', () => {
  it('mantém o catálogo RBAC sem lacunas ou chaves duplicadas para o seed', () => {
    const keys = PERMISSION_CATALOG.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual([...ALL_PERMISSION_KEYS].sort());
  });

  it('valida unidade opcional em departamento e membro de equipe', () => {
    expect(CreateDepartmentSchema.parse({ name: 'Instrutores', slug: 'instrutores' }).unitId).toBeUndefined();
    expect(CreateTeamMemberSchema.parse({ teamId: 'team-1', userId: 'user-1' }).unitId).toBeUndefined();
    expect(CreateTeamMemberSchema.safeParse({ organizationId: 'other-org', teamId: 'team-1', userId: 'user-1' }).data).not.toHaveProperty('organizationId');
  });

  it('exige consentimento explícito e não aceita dados de auditoria vindos do cliente', () => {
    expect(RecordMemberConsentSchema.safeParse({ memberId: 'member-1', kind: 'HEALTH_DATA', accepted: false, version: 'v1' }).success).toBe(false);
    const payload = RecordMemberConsentSchema.parse({ memberId: 'member-1', kind: 'LGPD', accepted: true, version: 'v1', lgpdConsentIp: '1.2.3.4' });
    expect(payload).not.toHaveProperty('lgpdConsentIp');
    expect(CreateMemberSchema.parse({ fullName: 'Maria Silva' })).not.toHaveProperty('organizationId');
  });

  it('rejeita preço fracionário ou negativo e aceita valores inteiros grandes sem limite artificial', () => {
    const plan = { name: 'Plano livre', slug: 'plano-livre', billingCycle: 'MONTHLY', priceCents: 100000000 };
    expect(CreatePlanSchema.parse(plan).priceCents).toBe(100000000);
    expect(CreatePlanSchema.safeParse({ ...plan, priceCents: 10.5 }).success).toBe(false);
    expect(CreatePlanSchema.safeParse({ ...plan, priceCents: -1 }).success).toBe(false);
  });

  it('impede desativar core e enviar módulos duplicados', () => {
    expect(UpdateOrganizationModulesSchema.safeParse({ modules: [{ moduleKey: 'core', enabled: false }] }).success).toBe(false);
    expect(UpdateOrganizationModulesSchema.safeParse({ modules: [{ moduleKey: 'finance', enabled: true }, { moduleKey: 'finance', enabled: false }] }).success).toBe(false);
  });

  it('exige modelo, período e aceite explícito para contratos', () => {
    const issue = { unitId: 'unit-1', memberId: 'member-1', templateId: 'template-1', effectiveFrom: '2026-12-11T12:00:00.000Z' };
    expect(CreateContractSchema.parse(issue)).not.toHaveProperty('organizationId');
    expect(CreateContractSchema.safeParse({ ...issue, templateId: undefined }).success).toBe(false);
    expect(SignContractSchema.safeParse({ method: 'DIGITAL_ACCEPTANCE', signedByName: 'Maria Silva', accepted: false }).success).toBe(false);
  });
});

describe('plano em vigor', () => {
  const at = new Date('2026-12-23T12:00:00Z');
  const base = { status: 'ACTIVE', autoRenew: true, currentPeriodEnd: '2026-12-10T23:59:59Z', endsAt: null };

  it('plano que renova sozinho continua sendo do aluno com a mensalidade atrasada', () => {
    expect(isSubscriptionInForce(base, at)).toBe(true);
  });
  it('plano com data para acabar termina no fim do período', () => {
    expect(isSubscriptionInForce({ ...base, autoRenew: false }, at)).toBe(false);
    expect(isSubscriptionInForce({ ...base, endsAt: '2026-12-10T23:59:59Z' }, at)).toBe(false);
    expect(isSubscriptionInForce({ ...base, autoRenew: false, currentPeriodEnd: '2027-01-10T23:59:59Z' }, at)).toBe(true);
  });
  it('cancelado não está em vigor', () => {
    expect(isSubscriptionInForce({ ...base, status: 'CANCELED', currentPeriodEnd: '2027-01-10T23:59:59Z' }, at)).toBe(false);
  });
});
