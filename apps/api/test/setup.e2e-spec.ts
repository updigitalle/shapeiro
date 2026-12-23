import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InvitesService } from '../src/modules/invites/invites.service';
import { OnboardingService } from '../src/modules/onboarding/onboarding.service';
import {
  createPhase0TestContext,
  loginAs,
  PHASE0_TEST_ALLOWED_ORIGIN,
  removeOperationalData,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

const PASSWORD = 'SenhaDaDona!2026';

describe('Primeiros passos do dono', () => {
  let ctx: Phase0TestContext;
  let orgId = '';
  let unitId = '';
  let owner = '';

  const call = (method: 'get' | 'post' | 'put', path: string, token = owner) =>
    request(ctx.httpServer)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`)
      .set('Origin', PHASE0_TEST_ALLOWED_ORIGIN).set('x-unit-id', unitId);
  const setup = async () => (await call('get', '/home/setup').expect(200)).body;

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    const email = `dona.passos.${ctx.fixtures.runId}@vendedor.test`;
    const created = await ctx.app.get(OnboardingService, { strict: false })
      .createAcademy({ name: 'Academia Passos', ownerName: 'Dona Passos', ownerEmail: email });
    orgId = created.organizationId;
    unitId = (await ctx.prisma.unit.findFirstOrThrow({ where: { organizationId: orgId } })).id;
    const invite = await ctx.app.get(InvitesService, { strict: false }).create(created.accountId, orgId);
    await request(ctx.httpServer).post(`/api/v1/invites/${invite.path.split('/').pop()}/accept`)
      .set('Origin', PHASE0_TEST_ALLOWED_ORIGIN).send({ password: PASSWORD }).expect(204);
    const login = await request(ctx.httpServer).post('/api/v1/auth/login').set('Origin', PHASE0_TEST_ALLOWED_ORIGIN)
      .send({ email, password: PASSWORD }).expect(200);
    owner = login.body.tokens.accessToken;
  });

  afterAll(async () => {
    if (!ctx) return;
    const where = { organizationId: orgId };
    await removeOperationalData(ctx.prisma, [orgId]);
    await ctx.prisma.businessRuleChange.deleteMany({ where }).catch(() => undefined);
    await ctx.prisma.auditLog.deleteMany({ where });
    await ctx.prisma.refreshToken.deleteMany({ where });
    await ctx.prisma.userUnitAccess.deleteMany({ where });
    await ctx.prisma.user.deleteMany({ where });
    await ctx.prisma.rolePermission.deleteMany({ where });
    await ctx.prisma.role.deleteMany({ where });
    await ctx.prisma.unit.deleteMany({ where });
    await ctx.prisma.organizationModule.deleteMany({ where });
    await ctx.prisma.organization.deleteMany({ where: { id: orgId } });
    await teardownPhase0TestContext(ctx);
  });

  it('academia nova começa com tudo por fazer', async () => {
    expect(await setup()).toEqual({ academyData: false, rules: false, plans: false, team: false, firstMember: false });
  });

  it('cada passo feito aparece como concluído', async () => {
    await call('post', '/plans').send({ name: 'Mensal', slug: 'mensal', billingCycle: 'MONTHLY', priceCents: 9900 }).expect(201);
    expect(await setup()).toMatchObject({ plans: true, rules: false });
    await call('put', '/business-rules').send({ settings: { cashDrawerFloatCents: 10000 } }).expect(200);
    await call('post', '/members').send({ fullName: 'Primeiro Aluno', phone: '38999990000' }).expect(201);
    // O passo segue o telefone que a tela Academia mostra (o da unidade), não o de suporte
    await ctx.prisma.organization.update({ where: { id: orgId }, data: { supportPhone: '3833330000' } });
    expect(await setup()).toMatchObject({ academyData: false });
    await ctx.prisma.unit.updateMany({ where: { organizationId: orgId }, data: { phone: '3833330000' } });
    expect(await setup()).toEqual({ academyData: true, rules: true, plans: true, team: false, firstMember: true });
  });

  it('só o dono vê a lista', async () => {
    const staff = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);
    await request(ctx.httpServer).get('/api/v1/home/setup').set('Authorization', `Bearer ${staff.accessToken}`).expect(403);
  });
});
