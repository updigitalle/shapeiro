import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPhase0TestContext,
  createTestUser,
  loginAs,
  PHASE0_TEST_PASSWORD,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

const ORIGIN = 'http://localhost:3000';

describe('Uma conta em várias academias', () => {
  let ctx: Phase0TestContext;
  let both: string;
  let userB: string;

  const login = (email: string, password = PHASE0_TEST_PASSWORD) =>
    request(ctx.httpServer).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email, password });
  const select = (selectionToken: string, academyId: string) =>
    request(ctx.httpServer).post('/api/v1/auth/select').set('Origin', ORIGIN).send({ selectionToken, academyId });
  const setOrgStatus = (id: string, status: 'ACTIVE' | 'SUSPENDED') =>
    ctx.prisma.organization.update({ where: { id }, data: { status } });

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    both = `duas.${ctx.fixtures.runId}@multi.test`;
    const passwordHash = await ctx.passwordService.hash(PHASE0_TEST_PASSWORD);
    const base = { email: both, passwordHash, fullName: 'Dono das duas', status: 'ACTIVE' as const, allUnitsAccess: true };
    await createTestUser(ctx.prisma, { ...base, organizationId: ctx.fixtures.orgA.id, roleId: ctx.fixtures.orgA.roleViewerId });
    userB = (await createTestUser(ctx.prisma, { ...base, organizationId: ctx.fixtures.orgB.id, roleId: ctx.fixtures.orgB.roleAdminId })).id;
  });

  afterAll(async () => {
    if (ctx) await teardownPhase0TestContext(ctx);
  });

  it('uma academia: entra direto', async () => {
    const res = await login(ctx.fixtures.orgA.adminA.email).expect(200);
    expect(res.body.user.organization.id).toBe(ctx.fixtures.orgA.id);
  });

  it('duas academias: devolve a escolha, sem sessão', async () => {
    const res = await login(both).expect(200);
    expect(res.body.choose).toBe(true);
    expect(res.body.organizations.map((o: { id: string }) => o.id).sort())
      .toEqual([ctx.fixtures.orgA.id, ctx.fixtures.orgB.id].sort());
    expect(res.headers['set-cookie']).toBeUndefined();

    const chosen = await select(res.body.selectionToken, ctx.fixtures.orgB.id).expect(200);
    expect(chosen.body.user.organization.id).toBe(ctx.fixtures.orgB.id);
    expect(chosen.headers['set-cookie']).toBeDefined();
  });

  it('escolha recusa academia alheia e comprovante inválido', async () => {
    const admin = await login(both).expect(200);
    await select(admin.body.selectionToken, 'org_de_ninguem').expect(403);
    await select('comprovante-falso', ctx.fixtures.orgA.id).expect(401);
  });

  it('troca de academia encerra a sessão anterior', async () => {
    const choice = await login(both).expect(200);
    const inA = await select(choice.body.selectionToken, ctx.fixtures.orgA.id).expect(200);
    const auth = { Authorization: `Bearer ${inA.body.tokens.accessToken}` };

    const list = await request(ctx.httpServer).get('/api/v1/auth/organizations').set(auth).expect(200);
    expect(list.body.items.find((o: { current: boolean }) => o.current).id).toBe(ctx.fixtures.orgA.id);
    expect(list.body.items).toHaveLength(2);

    const switched = await request(ctx.httpServer).post('/api/v1/auth/switch').set(auth).set('Origin', ORIGIN)
      .send({ academyId: ctx.fixtures.orgB.id }).expect(200);
    expect(switched.body.user.organization.id).toBe(ctx.fixtures.orgB.id);
    await request(ctx.httpServer).get('/api/v1/auth/me').set(auth).expect(401);
  });

  it('não troca para academia onde a pessoa não está', async () => {
    const admin = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);
    await request(ctx.httpServer).post('/api/v1/auth/switch').set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Origin', ORIGIN).send({ academyId: ctx.fixtures.orgB.id }).expect(403);
  });

  it('suspenso numa academia e ativo noutra: entra direto na ativa', async () => {
    await ctx.prisma.user.update({ where: { id: userB }, data: { status: 'SUSPENDED' } });
    const res = await login(both).expect(200);
    expect(res.body.user.organization.id).toBe(ctx.fixtures.orgA.id);
    await ctx.prisma.user.update({ where: { id: userB }, data: { status: 'ACTIVE' } });
  });

  it('academia bloqueada: avisa só quem acertou a senha', async () => {
    await setOrgStatus(ctx.fixtures.orgB.id, 'SUSPENDED');
    const { email } = ctx.fixtures.orgB.adminB;
    const blocked = await login(email).expect(403);
    expect(blocked.body.error.code).toBe('ORGANIZATION_SUSPENDED');
    const wrong = await login(email, 'senha-errada-123').expect(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    await setOrgStatus(ctx.fixtures.orgB.id, 'ACTIVE');
  });
});
