import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPhase0TestContext,
  loginAs,
  PHASE0_TEST_PASSWORD,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

const ORIGIN = 'http://localhost:3000';

describe('Convite por link no lugar de senha', () => {
  let ctx: Phase0TestContext;
  let auth: { Authorization: string };

  const newUser = (email: string) => ({
    email, fullName: 'Pessoa convidada', roleId: ctx.fixtures.orgA.roleViewerId, allUnitsAccess: true, unitIds: [],
  });
  const invite = async (email: string) => {
    const res = await request(ctx.httpServer).post('/api/v1/users').set(auth).send(newUser(email)).expect(201);
    return { body: res.body, token: (res.body.invite.path as string).split('/').pop()! };
  };
  const accept = (token: string, password: string) =>
    request(ctx.httpServer).post(`/api/v1/invites/${token}/accept`).set('Origin', ORIGIN).send({ password });

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    const admin = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);
    auth = { Authorization: `Bearer ${admin.accessToken}` };
  });

  afterAll(async () => {
    if (ctx) await teardownPhase0TestContext(ctx);
  });

  it('convidado novo define a própria senha e entra; o link não vale duas vezes', async () => {
    const email = `nova.${ctx.fixtures.runId}@convite.test`;
    const { body, token } = await invite(email);
    expect(body.status).toBe('INVITED');

    const info = await request(ctx.httpServer).get(`/api/v1/invites/${token}`).expect(200);
    expect(info.body).toEqual({ organizationName: expect.any(String), email, needsNewPassword: true,
      fullName: newUser(email).fullName, phone: body.phone });

    await accept(token, 'SenhaDaPessoa!1').expect(204);
    await loginAs(ctx.httpServer, { email, password: 'SenhaDaPessoa!1' });
    await accept(token, 'OutraSenha!123').expect(410);
    await request(ctx.httpServer).get(`/api/v1/invites/${token}`).expect(410);
  });

  it('resposta igual para e-mail novo e já existente; conta existente exige a senha atual', async () => {
    const fresh = await invite(`fresco.${ctx.fixtures.runId}@convite.test`);
    const known = await invite(ctx.fixtures.orgB.adminB.email);
    expect(Object.keys(known.body).sort()).toEqual(Object.keys(fresh.body).sort());

    const info = await request(ctx.httpServer).get(`/api/v1/invites/${known.token}`).expect(200);
    expect(info.body.needsNewPassword).toBe(false);
    await accept(known.token, 'SenhaErrada!123').expect(401);
    await accept(known.token, PHASE0_TEST_PASSWORD).expect(204);
  });

  it('convite vencido é recusado e não define senha', async () => {
    const email = `vencido.${ctx.fixtures.runId}@convite.test`;
    const { token } = await invite(email);
    await ctx.prisma.accountInvite.update({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await accept(token, 'SenhaDaPessoa!1').expect(410);
    const account = await ctx.prisma.account.findUniqueOrThrow({ where: { email } });
    expect(account.passwordHash).toBeNull();
  });

  it('gerar novo link invalida o anterior', async () => {
    const first = await invite(`renovar.${ctx.fixtures.runId}@convite.test`);
    const second = await request(ctx.httpServer).post(`/api/v1/users/${first.body.id}/invite`).set(auth).expect(201);
    await accept(first.token, 'SenhaDaPessoa!1').expect(410);
    await accept(second.body.path.split('/').pop(), 'SenhaDaPessoa!1').expect(204);
  });

  it('editar usuário não troca senha nem e-mail', async () => {
    const { viewerA } = ctx.fixtures.orgA;
    const user = await ctx.prisma.user.findFirstOrThrow({ where: { organizationId: ctx.fixtures.orgA.id, email: viewerA.email } });
    await request(ctx.httpServer).patch(`/api/v1/users/${user.id}`).set(auth).send({ password: 'OutraSenha!123' }).expect(400);
    await request(ctx.httpServer).patch(`/api/v1/users/${user.id}`).set(auth).send({ email: 'outro@convite.test' }).expect(400);
  });
});
