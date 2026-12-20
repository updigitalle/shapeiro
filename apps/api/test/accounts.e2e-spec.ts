import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPhase0TestContext,
  loginAs,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

describe('Contas separadas dos usuários', () => {
  let ctx: Phase0TestContext;

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
  });

  afterAll(async () => {
    if (ctx) await teardownPhase0TestContext(ctx);
  });

  it('mesmo e-mail em duas academias é uma conta só, e a senha não muda', async () => {
    const { adminB } = ctx.fixtures.orgB;
    const admin = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);

    await request(ctx.httpServer)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        email: adminB.email.toUpperCase(),
        password: 'OutraSenha!123',
        fullName: 'Dono das duas',
        roleId: ctx.fixtures.orgA.roleViewerId,
        allUnitsAccess: true,
        unitIds: [],
      })
      .expect(201);

    expect(await ctx.prisma.account.count({ where: { email: adminB.email } })).toBe(1);
    await loginAs(ctx.httpServer, { ...adminB, organizationSlug: ctx.fixtures.orgB.slug });
    await loginAs(ctx.httpServer, { ...adminB, organizationSlug: ctx.fixtures.orgA.slug });
  });

  it('e-mail com maiúsculas e espaços entra na mesma conta', async () => {
    const { viewerA } = ctx.fixtures.orgA;
    await loginAs(ctx.httpServer, { ...viewerA, email: `  ${viewerA.email.toUpperCase()} ` });
  });
});
