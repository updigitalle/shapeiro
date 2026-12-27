import request from 'supertest';
import {
  createPhase0TestContext, PHASE0_TEST_PASSWORD, removeOperationalData, teardownPhase0TestContext, type Phase0TestContext,
} from './phase0-test-harness';

export const ORIGIN = 'http://localhost:3000';
export const PASSWORD = 'SenhaDoDono!2026';
export const tokenOf = (invite: { path: string }) => invite.path.split('/').pop()!;

/** Vendedor logado e o necessário para cadastrar academias de teste. Chame `close` no fim. */
export async function createSellerContext() {
  const ctx: Phase0TestContext = await createPhase0TestContext();
  const orgIds: string[] = [];
  const http = () => request(ctx.httpServer);
  const post = (path: string, body: object = {}) => http().post(`/api/v1${path}`).set('Origin', ORIGIN).send(body);

  const email = `vendedor.${ctx.fixtures.runId}@vendedor.test`;
  const adminId = (await ctx.prisma.platformAdmin.create({
    data: { email, passwordHash: await ctx.passwordService.hash(PHASE0_TEST_PASSWORD) },
  })).id;
  const login = await post('/platform/auth/login', { email, password: PHASE0_TEST_PASSWORD }).expect(200);
  const seller = { Authorization: `Bearer ${login.body.accessToken}` };
  const sellerCookie = login.headers['set-cookie'] as unknown as string[];

  async function newAcademy(label: string, ownerEmail = `dono.${label.toLowerCase()}.${ctx.fixtures.runId}@vendedor.test`) {
    const res = await post('/platform/academies', {
      name: `Academia ${label}`, ownerName: 'Dono Novo', ownerEmail, priceCents: 19900, dueDay: 10,
    }).set(seller).expect(201);
    orgIds.push(res.body.academy.id);
    return { id: res.body.academy.id as string, email: ownerEmail, invite: res.body.invite };
  }

  async function activeOwner(label: string) {
    const academy = await newAcademy(label);
    await post(`/invites/${tokenOf(academy.invite)}/accept`, { password: PASSWORD }).expect(204);
    const session = await post('/auth/login', { email: academy.email, password: PASSWORD }).expect(200);
    return { ...academy, auth: { Authorization: `Bearer ${session.body.tokens.accessToken}` },
      cookie: session.headers['set-cookie'] as unknown as string[], userId: session.body.user.id as string };
  }

  async function close() {
    const where = { organizationId: { in: orgIds } };
    await removeOperationalData(ctx.prisma, orgIds);
    await ctx.prisma.auditLog.deleteMany({ where });
    await ctx.prisma.refreshToken.deleteMany({ where });
    await ctx.prisma.userUnitAccess.deleteMany({ where });
    await ctx.prisma.user.deleteMany({ where });
    await ctx.prisma.rolePermission.deleteMany({ where });
    await ctx.prisma.role.deleteMany({ where });
    await ctx.prisma.unit.deleteMany({ where });
    await ctx.prisma.organizationModule.deleteMany({ where });
    await ctx.prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await ctx.prisma.platformAdmin.deleteMany({ where: { id: adminId } });
    await teardownPhase0TestContext(ctx);
  }

  return { ctx, orgIds, http, post, seller, sellerCookie, newAcademy, activeOwner, close };
}
export type SellerContext = Awaited<ReturnType<typeof createSellerContext>>;
