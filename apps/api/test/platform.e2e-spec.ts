import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TurnstileService } from '../src/modules/turnstile/turnstile.service';
import {
  createPhase0TestContext,
  loginAs,
  PHASE0_TEST_PASSWORD,
  removeOperationalData,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'SenhaDoDono!2026';

describe('Painel do vendedor', () => {
  let ctx: Phase0TestContext;
  let seller: { Authorization: string };
  let sellerCookie: string[];
  const orgIds: string[] = [];
  let adminId = '';

  const http = () => request(ctx.httpServer);
  const post = (path: string, body: object = {}) => http().post(`/api/v1${path}`).set('Origin', ORIGIN).send(body);
  const tokenOf = (invite: { path: string }) => invite.path.split('/').pop()!;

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
    const login = await post('/auth/login', { email: academy.email, password: PASSWORD }).expect(200);
    return { ...academy, auth: { Authorization: `Bearer ${login.body.tokens.accessToken}` },
      cookie: login.headers['set-cookie'] as unknown as string[], userId: login.body.user.id as string };
  }

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    const email = `vendedor.${ctx.fixtures.runId}@vendedor.test`;
    adminId = (await ctx.prisma.platformAdmin.create({
      data: { email, passwordHash: await ctx.passwordService.hash(PHASE0_TEST_PASSWORD) },
    })).id;
    const login = await post('/platform/auth/login', { email, password: PHASE0_TEST_PASSWORD }).expect(200);
    seller = { Authorization: `Bearer ${login.body.accessToken}` };
    sellerCookie = login.headers['set-cookie'] as unknown as string[];
  });

  afterAll(async () => {
    if (!ctx) return;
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
  });

  it('a senha de quem foi convidado por outra academia antes não pode ser criada pelo link de uma academia nova', async () => {
    const email = `disputada.${ctx.fixtures.runId}@vendedor.test`;
    const first = await newAcademy('Primeira', email);
    const second = await newAcademy('Segunda', email);
    await post(`/invites/${tokenOf(second.invite)}/accept`, { password: 'SenhaDoIntruso!1' }).expect(409);
    await post(`/invites/${tokenOf(first.invite)}/accept`, { password: PASSWORD }).expect(204);
    await post(`/invites/${tokenOf(second.invite)}/accept`, { password: 'SenhaDoIntruso!1' }).expect(401);
    await post(`/invites/${tokenOf(second.invite)}/accept`, { password: PASSWORD }).expect(204);
  });

  it('os dois mundos não se misturam e o primeiro acesso público acabou', async () => {
    const staff = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);
    await http().get('/api/v1/platform/academies').set('Authorization', `Bearer ${staff.accessToken}`).expect(401);
    await http().get('/api/v1/platform/academies').expect(401);
    await http().get('/api/v1/members').set(seller).expect(401);
    await post('/onboarding', {}).expect(404);
    await post('/platform/auth/login', { email: ctx.fixtures.orgA.adminA.email, password: PHASE0_TEST_PASSWORD }).expect(401);
  });

  it('cadastra a academia e o link leva o dono para dentro, com tudo pronto', async () => {
    const owner = await activeOwner('Alfa');
    await http().get('/api/v1/users').set(owner.auth).expect(200);
    const list = await http().get('/api/v1/platform/academies').set(seller).expect(200);
    expect(list.body.items.find((a: { id: string }) => a.id === owner.id)).toMatchObject({
      status: 'ACTIVE', priceCents: 19900, dueDay: 10, graceDays: 7, manualBlock: false,
      owner: { email: owner.email, status: 'ACTIVE' },
    });
    expect(JSON.stringify(list.body)).not.toContain('passwordHash');
  });

  it('bloquear derruba equipe, app do aluno e catraca; desbloquear devolve', async () => {
    const owner = await activeOwner('Beta');
    const member = await post('/members', { fullName: 'Aluna Beta', phone: '38999990001' }).set(owner.auth).expect(201);
    const invite = await post(`/members/${member.body.id}/app-access/invite`).set(owner.auth).expect(201);
    const activated = await post('/member-app/auth/activate', {
      token: invite.body.token, email: `aluna.${ctx.fixtures.runId}@aluno.test`, password: 'SenhaDaAluna!1',
    }).expect(200);
    const app = { Authorization: `Bearer ${activated.body.accessToken}` };
    const unit = await ctx.prisma.unit.findFirstOrThrow({ where: { organizationId: owner.id } });
    const made = await ctx.app.get(TurnstileService, { strict: false }).create(
      owner.id, unit.id, owner.userId, { name: 'Porta', kind: 'CONTROL_ID', entrySide: 'clockwise' }, 'http://127.0.0.1/api/v1');
    const bridge = { 'x-catraca-token': JSON.parse(Buffer.from(made.pairingCode.replace(/^[^.:]*[.:]/, ''), 'base64url').toString()).t as string };
    await http().get('/api/v1/turnstile-bridge/next').set(bridge).expect(204);

    await post(`/platform/academies/${owner.id}/block`).set(seller).expect(204);
    await http().get('/api/v1/users').set(owner.auth).expect(401);
    await post('/auth/refresh').set('Cookie', owner.cookie).expect(401);
    await http().get('/api/v1/member-app/me').set(app).expect(401);
    await post('/turnstile-bridge/entry', {}).set(bridge).expect(401);

    await post(`/platform/academies/${owner.id}/unblock`).set(seller).expect(204);
    await http().get('/api/v1/turnstile-bridge/next').set(bridge).expect(204);
    await post('/auth/login', { email: owner.email, password: PASSWORD }).expect(200);
  });

  it('novo link para o dono pendente; redefinição troca a senha e derruba as sessões', async () => {
    const pending = await newAcademy('Gama');
    const second = await post(`/platform/academies/${pending.id}/invite`).set(seller).expect(201);
    await post(`/invites/${tokenOf(pending.invite)}/accept`, { password: PASSWORD }).expect(410);
    await post(`/invites/${tokenOf(second.body)}/accept`, { password: PASSWORD }).expect(204);

    const owner = await activeOwner('Delta');
    await post(`/platform/academies/${owner.id}/invite`).set(seller).expect(409);
    const link = await post('/platform/accounts/reset-link', { email: owner.email.toUpperCase() }).set(seller).expect(201);
    // Gerar o link não tranca ninguém para fora
    await http().get('/api/v1/users').set(owner.auth).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await post(`/invites/${tokenOf(link.body)}/accept`, { password: 'SenhaNova!2026' }).expect(204);
    await http().get('/api/v1/users').set(owner.auth).expect(401);
    await post('/auth/refresh').set('Cookie', owner.cookie).expect(401);
    await post('/auth/login', { email: owner.email, password: PASSWORD }).expect(401);
    await post('/auth/login', { email: owner.email, password: 'SenhaNova!2026' }).expect(200);
    await post('/platform/accounts/reset-link', { email: 'ninguem@vendedor.test' }).set(seller).expect(404);
  });

  it('sessão do vendedor renova pelo cookie e sair encerra', async () => {
    const renewed = await post('/platform/auth/refresh').set('Cookie', sellerCookie).expect(200);
    const cookie = renewed.headers['set-cookie'] as unknown as string[];
    // Cookie já usado não vale de novo e derruba a família
    await post('/platform/auth/refresh').set('Cookie', sellerCookie).expect(401);
    await post('/platform/auth/refresh').set('Cookie', cookie).expect(401);
    await http().get('/api/v1/platform/academies').set('Authorization', `Bearer ${renewed.body.accessToken}`).expect(401);
  });
});
