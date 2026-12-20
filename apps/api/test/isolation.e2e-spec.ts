import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InvitesService } from '../src/modules/invites/invites.service';
import { OnboardingService } from '../src/modules/onboarding/onboarding.service';
import { TurnstileService } from '../src/modules/turnstile/turnstile.service';
import {
  createPhase0TestContext,
  PHASE0_TEST_ALLOWED_ORIGIN as ORIGIN,
  removeOperationalData,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

/**
 * Toda rota com identificador no caminho, e qual registro da outra academia usar nela.
 * Rota nova com identificador e fora daqui faz o teste falhar: decida onde ela entra.
 * `staff` = equipe da academia A; `member` = aplicativo do aluno da A; `bridge` = catraca da A.
 */
type Probe = { model: string; as?: 'staff' | 'member' | 'bridge' } | { skip: string };
const ROUTES: Record<string, Probe> = {
  'GET /access/members/:memberId': { model: 'member' },
  'GET /assessment-photo/:id': { model: 'assessmentPhoto' },
  'DELETE /assessments/:id': { model: 'physicalAssessment' },
  'GET /assessments/:id': { model: 'physicalAssessment' },
  'PUT /assessments/:id': { model: 'physicalAssessment' },
  'POST /assessments/:id/photos': { model: 'physicalAssessment' },
  'DELETE /assessments/:id/photos/:photoId': { model: 'physicalAssessment' },
  'GET /cash-sessions/:id': { model: 'cashSession' },
  'POST /cash-sessions/:id/reopen': { model: 'cashSession' },
  'POST /charges/:id/cancel': { model: 'charge' },
  'POST /charges/:id/payments': { model: 'charge' },
  'POST /class-bookings/:id/attendance': { model: 'classBooking' },
  'POST /class-bookings/:id/cancel': { model: 'classBooking' },
  'DELETE /class-schedules/:id': { model: 'classSchedule' },
  'PATCH /class-schedules/:id': { model: 'classSchedule' },
  'GET /exercise-media/:id': { model: 'exerciseMedia' },
  'DELETE /exercises/:id': { model: 'exercise' },
  'GET /exercises/:id': { model: 'exercise' },
  'PATCH /exercises/:id': { model: 'exercise' },
  'POST /exercises/:id/media': { model: 'exercise' },
  'DELETE /exercises/:id/media/:mediaId': { model: 'exercise' },
  'GET /invites/:token': { skip: 'token secreto de convite, não é id de registro (invites.e2e)' },
  'POST /invites/:token/accept': { skip: 'token secreto de convite, não é id de registro (invites.e2e)' },
  'DELETE /leads/:id': { model: 'lead' },
  'GET /leads/:id': { model: 'lead' },
  'PATCH /leads/:id': { model: 'lead' },
  'GET /member-app/wods/:id': { model: 'wod', as: 'member' },
  'PUT /member-app/wods/:id/result': { model: 'wod', as: 'member' },
  'DELETE /member-goals/:id': { model: 'memberGoal' },
  'PATCH /member-goals/:id': { model: 'memberGoal' },
  'GET /members/:id': { model: 'member' },
  'PATCH /members/:id': { model: 'member' },
  'POST /members/:id/block': { model: 'member' },
  'DELETE /members/:memberId/app-access': { model: 'member' },
  'GET /members/:memberId/app-access': { model: 'member' },
  'POST /members/:memberId/app-access/invite': { model: 'member' },
  'GET /members/:memberId/progress': { model: 'member' },
  'PUT /members/:memberId/training-profile': { model: 'member' },
  'GET /members/:memberId/wod-results': { model: 'member' },
  'PATCH /modalities/:id': { model: 'modality' },
  'POST /payments/:id/refund': { model: 'payment' },
  'DELETE /plans/:id': { model: 'plan' },
  'PATCH /plans/:id': { model: 'plan' },
  'GET /platform/academies/:id': { skip: 'painel do vendedor, não aceita sessão de academia (platform.e2e)' },
  'POST /platform/academies/:id/block': { skip: 'painel do vendedor, não aceita sessão de academia (platform.e2e)' },
  'POST /platform/academies/:id/invite': { skip: 'painel do vendedor, não aceita sessão de academia (platform.e2e)' },
  'POST /platform/academies/:id/unblock': { skip: 'painel do vendedor, não aceita sessão de academia (platform.e2e)' },
  'POST /platform/invoices/:id/pay': { skip: 'painel do vendedor, não aceita sessão de academia (platform.e2e)' },
  'POST /subscriptions/:id/cancel': { model: 'subscription' },
  'POST /subscriptions/:id/discount-review': { model: 'subscription' },
  'POST /subscriptions/:id/freeze': { model: 'subscription' },
  'POST /subscriptions/:id/unfreeze': { model: 'subscription' },
  'DELETE /team-chat/messages/:id': { model: 'teamMessage' },
  'POST /turnstile-bridge/commands/:id': { model: 'accessCommand', as: 'bridge' },
  'DELETE /turnstiles/:id': { model: 'accessDevice' },
  'PATCH /turnstiles/:id': { model: 'accessDevice' },
  'POST /turnstiles/:id/pairing': { model: 'accessDevice' },
  'POST /turnstiles/:id/release': { model: 'accessDevice' },
  'GET /turnstiles/commands/:id': { model: 'accessCommand' },
  'DELETE /turnstiles/people/:kind/:id': { model: 'member' },
  'GET /turnstiles/people/:kind/:id': { model: 'member' },
  'PUT /turnstiles/people/:kind/:id/card': { model: 'member' },
  'POST /turnstiles/people/:kind/:id/enroll': { model: 'member' },
  'GET /units/:id': { model: 'unit' },
  'PATCH /units/:id': { model: 'unit' },
  'PATCH /users/:id': { model: 'user' },
  'POST /users/:id/invite': { model: 'user' },
  'GET /wa-media/:id': { model: 'waMessage' },
  'PUT /whatsapp/automations/:key': { skip: 'chave fixa do sistema (ex.: aniversário); cada academia grava a própria' },
  'POST /whatsapp/automations/:key/preview': { skip: 'chave fixa do sistema (ex.: aniversário); cada academia lê a própria' },
  'GET /whatsapp/conversations/:id': { model: 'waConversation' },
  'PATCH /whatsapp/conversations/:id': { model: 'waConversation' },
  'GET /whatsapp/conversations/:id/context': { model: 'waConversation' },
  'POST /whatsapp/conversations/:id/media': { model: 'waConversation' },
  'POST /whatsapp/conversations/:id/messages': { model: 'waConversation' },
  'POST /whatsapp/conversations/:id/read': { model: 'waConversation' },
  'DELETE /whatsapp/quick-replies/:id': { model: 'waQuickReply' },
  'PUT /whatsapp/quick-replies/:id': { model: 'waQuickReply' },
  'DELETE /wods/:id': { model: 'wod' },
  'GET /wods/:id': { model: 'wod' },
  'PUT /wods/:id': { model: 'wod' },
  'PUT /wods/:id/results': { model: 'wod' },
  'DELETE /wods/:id/results/:resultId': { model: 'wod' },
  'DELETE /workout-plans/:id': { model: 'workoutPlan' },
  'GET /workout-plans/:id': { model: 'workoutPlan' },
  'PUT /workout-plans/:id': { model: 'workoutPlan' },
  'POST /workout-plans/:id/prescribe': { model: 'workoutPlan' },
  'POST /workout-plans/:id/save-as-template': { model: 'workoutPlan' },
  'PATCH /workout-plans/:id/status': { model: 'workoutPlan' },
  'DELETE /workout-sessions/:id': { model: 'workoutSession' },
};

/** Registros que precisam existir na academia B, senão o teste não prova nada. */
const REQUIRED = ['member', 'plan', 'lead', 'modality', 'exercise', 'memberGoal', 'wod', 'accessDevice', 'subscription', 'charge',
  'payment', 'user', 'unit', 'waQuickReply'];

/** Listagens que não abrem como lista comum (eventos contínuos ou credencial própria). */
const LIST_SKIP = /^\/(platform|auth|member-app|turnstile-bridge|invites)\b|^\/health/;

const PASSWORD = 'SenhaDoDono!2026';
type Tokens = { staff: string; unitId: string; orgId: string; userId: string };

describe('Isolamento entre academias', () => {
  let ctx: Phase0TestContext;
  let a: Tokens;
  let b: Tokens;
  let memberToken = '';
  let bridgeToken = '';
  const ids: Record<string, string> = {};

  const routes = () => {
    const router = (ctx.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router;
    return router.stack.filter((l) => l.route).map((l) => ({
      method: Object.keys(l.route!.methods)[0]!.toUpperCase(), path: l.route!.path.replace(/^\/api\/v1/, ''),
    }));
  };
  const as = (who: Tokens, method: string, path: string) =>
    (request(ctx.httpServer) as unknown as Record<string, (p: string) => request.Test>)[method.toLowerCase()]!(`/api/v1${path}`)
      .set('Authorization', `Bearer ${who.staff}`).set('Origin', ORIGIN).set('x-unit-id', who.unitId);

  async function academy(label: string): Promise<Tokens> {
    const email = `dono.iso.${label}.${ctx.fixtures.runId}@vendedor.test`;
    const made = await ctx.app.get(OnboardingService, { strict: false })
      .createAcademy({ name: `Academia Iso ${label}`, ownerName: `Dono ${label}`, ownerEmail: email });
    await ctx.prisma.organizationModule.updateMany({ where: { organizationId: made.organizationId }, data: { enabled: true } });
    const invite = await ctx.app.get(InvitesService, { strict: false }).create(made.accountId, made.organizationId);
    await request(ctx.httpServer).post(`/api/v1/invites/${invite.path.split('/').pop()}/accept`).set('Origin', ORIGIN)
      .send({ password: PASSWORD }).expect(204);
    const login = await request(ctx.httpServer).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email, password: PASSWORD }).expect(200);
    const unitId = (await ctx.prisma.unit.findFirstOrThrow({ where: { organizationId: made.organizationId } })).id;
    return { staff: login.body.tokens.accessToken, unitId, orgId: made.organizationId, userId: made.ownerUserId };
  }

  /** Povoa uma academia pelo próprio sistema e devolve o id do aluno. */
  async function populate(who: Tokens, label: string): Promise<string> {
    const post = (path: string, body: object) => as(who, 'POST', path).send(body);
    const member = (await post('/members', { fullName: `Aluno ${label}`, phone: `3899${label === 'A' ? '1' : '2'}000000` }).expect(201)).body.id;
    const planId = (await post('/plans', { name: 'Mensal', slug: `mensal-${label.toLowerCase()}`, billingCycle: 'MONTHLY', priceCents: 9900 }).expect(201)).body.id;
    await post('/cash/open', { openingCents: 0 }).expect(201);
    await post('/subscriptions/sell', { unitId: who.unitId, memberId: member, planId, paymentMethod: 'CASH' }).expect(201);
    const charge = await ctx.prisma.charge.findFirst({ where: { organizationId: who.orgId, status: { not: 'PAID' } } });
    if (charge) await post(`/charges/${charge.id}/payments`, { method: 'CASH' }).expect(201);
    await post('/leads', { name: `Lead ${label}`, phone: '38 97777-1111', source: 'INSTAGRAM' }).expect(201);
    await post('/modalities', { name: 'CrossFit', category: 'CROSSFIT' }).expect(201);
    await post('/exercises', { name: `Agachamento ${label}`, category: 'LEGS', primaryMuscles: ['QUADRICEPS'], equipment: ['BODYWEIGHT'],
      instructions: 'Desce e sobe.' }).expect(201);
    await post('/member-goals', { memberId: member, type: 'WEIGHT', targetValue: 80, deadline: '2027-06-01' }).expect(201);
    await post('/wods', { date: '2026-12-21', title: 'Fran', type: 'FOR_TIME', scoreType: 'TIME', timeCapSeconds: 600,
      description: '21-15-9 Thruster e Pull-up' }).expect(201);
    await post('/whatsapp/quick-replies', { title: 'Horário', body: 'Abrimos às 6h.' }).expect(201);
    const role = await ctx.prisma.role.findFirstOrThrow({ where: { organizationId: who.orgId, code: { not: 'OWNER' } } });
    await post('/users', { fullName: `Equipe ${label}`, email: `equipe.iso.${label}.${ctx.fixtures.runId}@vendedor.test`, roleId: role.id }).expect(201);
    return member;
  }

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    a = await academy('A');
    b = await academy('B');
    const memberA = await populate(a, 'A');
    await populate(b, 'B');

    const turnstiles = ctx.app.get(TurnstileService, { strict: false });
    const deviceA = await turnstiles.create(a.orgId, a.unitId, a.userId, { name: 'Entrada A', kind: 'CONTROL_ID', entrySide: 'clockwise' }, 'http://localhost:3001');
    bridgeToken = JSON.parse(Buffer.from(deviceA.pairingCode.replace(/^[^.:]*[.:]/, ''), 'base64url').toString()).t;
    const deviceB = await turnstiles.create(b.orgId, b.unitId, b.userId, { name: 'Entrada B', kind: 'CONTROL_ID', entrySide: 'clockwise' }, 'http://localhost:3001');
    await as(b, 'POST', `/turnstiles/${deviceB.device.id}/release`).send({});

    const invite = await as(a, 'POST', `/members/${memberA}/app-access/invite`).send({}).expect(201);
    memberToken = (await request(ctx.httpServer).post('/api/v1/member-app/auth/activate').set('Origin', ORIGIN).send({
      token: invite.body.token, email: `aluno.iso.${ctx.fixtures.runId}@aluno.test`, password: 'SenhaDoAluno!1',
    }).expect(200)).body.accessToken;

    const models = new Set(Object.values(ROUTES).flatMap((p) => ('model' in p ? [p.model] : [])));
    for (const model of models) {
      const delegate = (ctx.prisma as unknown as Record<string, { findFirst: (q: object) => Promise<{ id: string } | null> }>)[model]!;
      const row = await delegate.findFirst({ where: { organizationId: b.orgId }, select: { id: true } });
      if (row) ids[model] = row.id;
    }
  }, 120_000);

  afterAll(async () => {
    if (!ctx) return;
    const orgIds = [a?.orgId, b?.orgId].filter(Boolean) as string[];
    const where = { organizationId: { in: orgIds } };
    await removeOperationalData(ctx.prisma, orgIds);
    for (const model of ['memberAppAccount', 'memberAppInvite', 'accessCommand', 'accessIdentity', 'accessDevice',
      'businessRuleChange', 'auditLog', 'refreshToken', 'accountInvite', 'userUnitAccess', 'user', 'rolePermission', 'role', 'unit', 'organizationModule']) {
      await (ctx.prisma as unknown as Record<string, { deleteMany: (q: object) => Promise<unknown> }>)[model]!.deleteMany({ where }).catch(() => undefined);
    }
    await ctx.prisma.organization.deleteMany({ where: { id: { in: orgIds } } }).catch(() => undefined);
    await teardownPhase0TestContext(ctx);
  });

  it('toda rota com identificador está na tabela', () => {
    const missing = routes().filter((r) => r.path.includes(':')).map((r) => `${r.method} ${r.path}`).filter((key) => !ROUTES[key]);
    expect(missing).toEqual([]);
  });

  it('a academia B tem os registros que o teste usa', () => {
    expect(REQUIRED.filter((model) => !ids[model])).toEqual([]);
  });

  it('com o id da outra academia, nenhuma rota responde com sucesso nem quebra', async () => {
    const leaks: string[] = [];
    const untested: string[] = [];
    const snapshot = async () => Object.fromEntries(await Promise.all(Object.entries(ids).map(async ([model, id]) => [model,
      JSON.stringify(await (ctx.prisma as unknown as Record<string, { findFirst: (q: object) => Promise<object | null> }>)[model]!
        .findFirst({ where: { id, organizationId: b.orgId } }))])));
    const before = await snapshot();
    for (const [key, probe] of Object.entries(ROUTES)) {
      if ('skip' in probe) continue;
      const id = ids[probe.model];
      if (!id) { untested.push(key); continue; }
      const [method, pattern] = key.split(' ') as [string, string];
      const path = pattern.replace(/:kind/, 'MEMBER').replace(/:[a-zA-Z]+/g, id);
      let req = (request(ctx.httpServer) as unknown as Record<string, (p: string) => request.Test>)[method.toLowerCase()]!(`/api/v1${path}`)
        .set('Origin', ORIGIN);
      if (probe.as === 'member') req = req.set('Authorization', `Bearer ${memberToken}`);
      else if (probe.as === 'bridge') req = req.set('x-catraca-token', bridgeToken);
      else req = req.set('Authorization', `Bearer ${a.staff}`).set('x-unit-id', a.unitId);
      const res = await req.send({});
      if (res.status < 400 || res.status >= 500 || res.status === 401) leaks.push(`${key} → ${res.status}`);
    }
    console.info(`[isolamento] rotas sem registro na academia B para provar: ${untested.length ? untested.join(', ') : 'nenhuma'}`);
    expect(leaks).toEqual([]);
    // As tentativas de apagar ou mudar não mexeram em nada da academia B (nem um campo).
    expect(await snapshot()).toEqual(before);
  });

  it('nenhuma listagem da academia A mostra registro da B', async () => {
    const foreign = [b.orgId, b.unitId, b.userId, ...Object.values(ids)];
    const leaks: string[] = [];
    for (const { method, path } of routes()) {
      if (method !== 'GET' || path.includes(':') || LIST_SKIP.test(path)) continue;
      const res = await as(a, 'GET', path).timeout(5_000).catch(() => null);
      if (!res || res.status !== 200) continue;
      const text = typeof res.text === 'string' ? res.text : '';
      const found = foreign.filter((id) => text.includes(id));
      if (found.length) leaks.push(`${path} → ${found.join(', ')}`);
    }
    expect(leaks).toEqual([]);
  });
});
