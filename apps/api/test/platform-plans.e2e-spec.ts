import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BillingService } from '../src/modules/platform/billing.service';
import { createSellerContext, ORIGIN, PASSWORD, tokenOf, type SellerContext } from './helpers/seller-harness';

const DAY = 86_400_000;

describe('Planos por quantidade de alunos', () => {
  let s: SellerContext;
  let ctx: SellerContext['ctx'];
  let plans: Record<string, { id: string; name: string; maxMembers: number | null; priceCents: number | null }>;
  beforeAll(async () => {
    s = await createSellerContext();
    ({ ctx } = s);
    plans = Object.fromEntries((await get('/platform/plans')).body.items.map((p: { name: string }) => [p.name, p]));
  });
  afterAll(async () => { await s?.close(); });

  const get = (path: string) => s.http().get(`/api/v1${path}`).set(s.seller).expect(200);
  const patch = (path: string, body: object) => s.http().patch(`/api/v1${path}`).set('Origin', ORIGIN).set(s.seller).send(body);
  let n = 0;
  const create = async (body: object) => {
    const res = await s.post('/platform/academies', { name: `Academia Plano ${++n}`, ownerName: 'Dona Plano',
      ownerEmail: `plano${n}.${ctx.fixtures.runId}@vendedor.test`, ...body }).set(s.seller);
    if (res.status === 201) s.orgIds.push(res.body.academy.id);
    return res;
  };
  const enter = async (invite: { path: string }, email: string) => {
    await s.post(`/invites/${tokenOf(invite)}/accept`, { password: PASSWORD }).expect(204);
    const login = await s.post('/auth/login', { email, password: PASSWORD }).expect(200);
    return { Authorization: `Bearer ${login.body.tokens.accessToken}` };
  };
  const invoices = (id: string) => ctx.prisma.platformInvoice.findMany({ where: { organizationId: id }, orderBy: { dueDate: 'asc' } });

  it('os quatro planos nascem prontos', () => {
    expect(plans).toMatchObject({
      Essencial: { maxMembers: 100, priceCents: 14900 }, Performance: { maxMembers: 250, priceCents: 24900 },
      Elite: { maxMembers: 500, priceCents: 34900 }, 'Sob medida': { maxMembers: null, priceCents: null } });
  });

  it('sem o WhatsApp o módulo fica fora; ligar cobra o adicional e libera na hora', async () => {
    const res = await create({ planId: plans.Essencial!.id, discount: { type: 'PERCENT', value: 10 } });
    expect(res.status).toBe(201);
    const { academy } = res.body;
    expect(academy).toMatchObject({ priceCents: 13410, basePriceCents: 14900, whatsappCents: 0, memberLimit: 100, dueDay: 10,
      plan: { name: 'Essencial' }, discount: { type: 'PERCENT', value: 10 }, contract: { months: 12 } });
    expect(academy.modules.sort()).toEqual(['assessments', 'crossfit', 'portals', 'schedule', 'workouts']);

    const on = await patch(`/platform/academies/${academy.id}`, { whatsapp: true }).expect(200);
    expect(on.body.academy).toMatchObject({ priceCents: 17820, whatsappCents: 4900 });
    expect(on.body.academy.modules).toContain('crm');
    const off = await patch(`/platform/academies/${academy.id}`, { whatsapp: false }).expect(200);
    expect(off.body.academy).toMatchObject({ priceCents: 13410, whatsappCents: 0 });
    expect(off.body.academy.modules).not.toContain('crm');
    // Ajustar outro módulo não mexe no WhatsApp nem no preço
    const saved = await s.http().put(`/api/v1/platform/academies/${academy.id}/modules`).set('Origin', ORIGIN).set(s.seller)
      .send({ modules: ['schedule'] }).expect(200);
    expect(saved.body.academy).toMatchObject({ priceCents: 13410, modules: ['schedule'] });
  });

  it('o servidor recusa valor inventado, plano inexistente e sob medida sem preço', async () => {
    expect((await create({ planId: plans.Essencial!.id, priceCents: 100 })).status).toBe(400);
    expect((await create({ planId: 'nao-existe' })).status).toBe(404);
    expect((await create({ planId: plans['Sob medida']!.id })).status).toBe(400);
    const big = await create({ planId: plans['Sob medida']!.id, priceCents: 59900, memberLimit: 900, whatsapp: true });
    expect(big.body.academy).toMatchObject({ priceCents: 64800, memberLimit: 900 });
  });

  it('no teste nada é cobrado nem bloqueado; depois a primeira mensalidade vem no primeiro vencimento', async () => {
    const billing = ctx.app.get(BillingService, { strict: false });
    const { academy } = (await create({ planId: plans.Essencial!.id, trialDays: 15 })).body;
    expect(academy).toMatchObject({ situation: 'PENDING', trialUntil: expect.any(String) });
    await billing.runFor(academy.id, new Date(Date.now() + 14 * DAY));
    expect(await invoices(academy.id)).toHaveLength(0);
    await billing.runFor(academy.id, new Date(Date.now() + 50 * DAY));
    const [first] = await invoices(academy.id);
    const due = first!.dueDate.toISOString().slice(0, 10);
    expect(due > academy.trialUntil).toBe(true);
    expect(due.slice(8)).toBe('10');
    expect(academy.contract.startsOn > academy.trialUntil).toBe(true);
  });

  it('teste em andamento sai da receita e avisa quando está acabando', async () => {
    const before = (await get('/platform/overview')).body;
    const { academy } = (await create({ planId: plans.Elite!.id, trialDays: 7 })).body;
    await ctx.prisma.user.updateMany({ where: { organizationId: academy.id }, data: { status: 'ACTIVE' } });
    const after = (await get('/platform/overview')).body;
    expect(after.recurringCents).toBe(before.recurringCents);
    expect(after.academies.trial - before.academies.trial).toBe(1);
    expect(after.attention).toContainEqual(expect.objectContaining({ academyId: academy.id, reason: 'TRIAL_ENDING', days: 7 }));
    // Encerrar antes: passa a contar e gerar cobrança
    const ended = await patch(`/platform/academies/${academy.id}`, { trialDays: 0 }).expect(200);
    expect(ended.body.academy).toMatchObject({ situation: 'ACTIVE', trialUntil: null });
  });

  it('contrato perto do fim aparece 30 dias antes e renova sozinho; o mensal só na última semana', async () => {
    const ending = async (contractMonths: number, startedDaysAgo: number) => {
      const { academy } = (await create({ planId: plans.Essencial!.id, contractMonths })).body;
      const contractStart = new Date(new Date(Date.now() - startedDaysAgo * DAY).toISOString().slice(0, 10));
      await ctx.prisma.platformSubscription.update({ where: { organizationId: academy.id }, data: { contractStart } });
      const { attention } = (await get('/platform/overview')).body;
      return attention.find((a: { academyId: string; reason: string }) => a.academyId === academy.id && a.reason === 'CONTRACT_ENDING')?.days;
    };
    // Segundo período: já renovou uma vez e está perto de renovar de novo
    const days = await ending(6, 350);
    expect(days).toBeGreaterThan(0);
    expect(days).toBeLessThanOrEqual(30);
    expect(await ending(6, 60)).toBeUndefined();
    expect(await ending(1, 5)).toBeUndefined();
  });

  it('passar do limite avisa o vendedor e o dono, sem bloquear nada; subir de plano resolve', async () => {
    const res = await create({ planId: plans['Sob medida']!.id, priceCents: 9900, memberLimit: 1 });
    const { academy, invite } = res.body;
    const owner = await enter(invite, academy.owner.email);
    for (const i of [1, 2]) {
      const made = await s.post('/members', { fullName: `Aluno Limite ${i}`, phone: `3899999008${i}` }).set(owner).expect(201);
      await ctx.prisma.member.update({ where: { id: made.body.id }, data: { status: 'ACTIVE' } });
    }
    const { attention } = (await get('/platform/overview')).body;
    expect(attention).toContainEqual(expect.objectContaining({ academyId: academy.id, reason: 'OVER_LIMIT', members: { active: 2, limit: 1 },
      contact: expect.objectContaining({ email: academy.owner.email }) }));
    const notice = () => s.http().get('/api/v1/home/billing-notice').set(owner).expect(200);
    expect((await notice()).body).toMatchObject({ overdue: null, overLimit: { active: 2, limit: 1 } });
    await s.post('/members', { fullName: 'Aluno Além', phone: '38999990089' }).set(owner).expect(201);

    await patch(`/platform/academies/${academy.id}`, { planId: plans.Essencial!.id }).expect(200);
    expect((await notice()).body.overLimit ?? null).toBeNull();
  });

  it('mudar o preço do plano não altera contrato já feito; o próximo usa o preço novo', async () => {
    const plan = plans.Performance!;
    const { academy } = (await create({ planId: plan.id })).body;
    try {
      await patch(`/platform/plans/${plan.id}`, { name: 'Performance Plus', priceCents: 27900 }).expect(200);
      expect((await get(`/platform/academies/${academy.id}`)).body.academy).toMatchObject({ priceCents: 24900, plan: { name: 'Performance Plus' } });
      expect((await create({ planId: plan.id })).body.academy.priceCents).toBe(27900);
      await patch(`/platform/plans/${plans['Sob medida']!.id}`, { priceCents: 100 }).expect(400);
      await patch('/platform/plans/nao-existe', { name: 'Outro' }).expect(404);
    } finally {
      await patch(`/platform/plans/${plan.id}`, { name: plan.name, priceCents: plan.priceCents! }).expect(200);
    }
  });

  it('planos são só do vendedor', async () => {
    await s.http().get('/api/v1/platform/plans').expect(401);
    await s.http().patch(`/api/v1/platform/plans/${plans.Elite!.id}`).set('Origin', ORIGIN).send({ priceCents: 1 }).expect(401);
  });
});
