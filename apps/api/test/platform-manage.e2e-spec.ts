import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSellerContext, ORIGIN, PASSWORD, tokenOf, type SellerContext } from './helpers/seller-harness';

describe('Painel do vendedor: contrato, módulos e números', () => {
  let s: SellerContext;
  let ctx: SellerContext['ctx'];
  let http: SellerContext['http'];
  let post: SellerContext['post'];
  let seller: SellerContext['seller'];
  let orgIds: SellerContext['orgIds'];
  let newAcademy: SellerContext['newAcademy'];
  let activeOwner: SellerContext['activeOwner'];
  beforeAll(async () => {
    s = await createSellerContext();
    ({ ctx, http, post, seller, orgIds, newAcademy, activeOwner } = s);
  });
  afterAll(async () => { await s?.close(); });

  const put = (path: string, body: object) => http().put(`/api/v1${path}`).set('Origin', ORIGIN).set(seller).send(body);
  const patch = (path: string, body: object) => http().patch(`/api/v1${path}`).set('Origin', ORIGIN).set(seller).send(body);
  const get = (path: string) => http().get(`/api/v1${path}`).set(seller);
  const setAge = (id: string, days: number) => ctx.prisma.platformSubscription.update({
    where: { organizationId: id }, data: { createdAt: new Date(Date.now() - days * 86_400_000) } });

  it('a contratação libera os módulos; o vendedor ajusta depois e a academia não muda', async () => {
    const email = `modulos.${ctx.fixtures.runId}@vendedor.test`;
    const base = { name: 'Academia Módulos', ownerName: 'Dona Módulos', ownerEmail: email, priceCents: 9900, dueDay: 5 };
    // Módulo não se escolhe mais no cadastro
    await post('/platform/academies', { ...base, modules: ['schedule'] }).set(seller).expect(400);
    const created = await post('/platform/academies', base).set(seller).expect(201);
    const id = created.body.academy.id as string;
    orgIds.push(id);
    expect(created.body.academy.modules.sort()).toEqual(['assessments', 'crossfit', 'portals', 'schedule', 'workouts']);
    for (const modules of [['finance'], ['inventory_pos'], ['crm']]) await put(`/platform/academies/${id}/modules`, { modules }).expect(400);
    await put(`/platform/academies/${id}/modules`, { modules: ['schedule', 'crossfit'] }).expect(200);

    await post(`/invites/${tokenOf(created.body.invite)}/accept`, { password: PASSWORD }).expect(204);
    const login = await post('/auth/login', { email, password: PASSWORD }).expect(200);
    const auth = { Authorization: `Bearer ${login.body.tokens.accessToken}` };
    expect(login.body.user.enabledModules.sort()).toEqual(['access', 'core', 'crossfit', 'finance', 'schedule']);
    await http().get('/api/v1/exercises').set(auth).expect(403);
    await http().patch('/api/v1/modules').set('Origin', ORIGIN).set(auth).send({ modules: [{ moduleKey: 'workouts', enabled: true }] }).expect(404);

    const saved = await put(`/platform/academies/${id}/modules`, { modules: ['schedule', 'workouts'] }).expect(200);
    expect(saved.body.academy.modules.sort()).toEqual(['schedule', 'workouts']);
    await http().get('/api/v1/exercises').set(auth).expect(200);
    expect(saved.body.history[0]).toMatchObject({ action: 'organization.module_toggled' });
  });

  it('o nome trocado no painel aparece para a academia e para o aluno convidado', async () => {
    const owner = await activeOwner('Nomeantigo');
    await patch(`/platform/academies/${owner.id}`, { name: 'Studio Novo Nome', notes: 'Fechou com desconto até junho' }).expect(200);
    const org = await http().get('/api/v1/organization').set(owner.auth).expect(200);
    expect(org.body.name).toBe('Studio Novo Nome');
    expect(JSON.stringify(org.body)).not.toContain('desconto até junho');
    const unit = await ctx.prisma.unit.findFirstOrThrow({ where: { organizationId: owner.id } });
    expect(unit.name).toBe('Studio Novo Nome');
    const detail = await get(`/platform/academies/${owner.id}`).expect(200);
    expect(detail.body.notes).toBe('Fechou com desconto até junho');
    expect(detail.body.history[0]).toMatchObject({ action: 'platform.renamed' });
    const audit = await http().get('/api/v1/audit-logs').set(owner.auth).expect(200);
    expect(JSON.stringify(audit.body)).not.toContain('desconto até junho');
    await patch(`/platform/academies/${owner.id}`, {}).expect(400);
  });

  it('trocar o vencimento não cria cobrança atrasada nem cobra o mês duas vezes', async () => {
    const academy = await newAcademy('Vencimento');
    await setAge(academy.id, 95);
    const today = new Date();
    const invoices = () => ctx.prisma.platformInvoice.findMany({ where: { organizationId: academy.id } });
    for (const dueDay of [((today.getUTCDate() + 3) % 28) + 1, 1, 28]) {
      await patch(`/platform/academies/${academy.id}`, { dueDay }).expect(200);
      const months = (await invoices()).map((i) => i.dueDate.toISOString().slice(0, 7));
      expect(new Set(months).size).toBe(months.length);
    }
  });

  it('academia que era grátis passa a pagar só daqui para a frente', async () => {
    const res = await post('/platform/academies', { name: 'Academia Grátis', ownerName: 'Dono', priceCents: 0, dueDay: 10,
      ownerEmail: `gratis.${ctx.fixtures.runId}@vendedor.test` }).set(seller).expect(201);
    const id = res.body.academy.id as string;
    orgIds.push(id);
    await setAge(id, 200);
    const paid = await patch(`/platform/academies/${id}`, { priceCents: 15000 }).expect(200);
    expect(paid.body.academy).toMatchObject({ situation: 'PENDING', priceCents: 15000, overdueCents: 0 });
  });

  it('o preço novo vale para a cobrança que ainda não venceu; a vencida fica como estava', async () => {
    const academy = await newAcademy('Preco');
    const at = (days: number) => new Date(new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10));
    await ctx.prisma.platformInvoice.deleteMany({ where: { organizationId: academy.id } });
    await ctx.prisma.platformInvoice.createMany({ data: [
      { organizationId: academy.id, dueDate: at(-3), amountCents: 19900 }, { organizationId: academy.id, dueDate: at(4), amountCents: 19900 }] });
    const res = await patch(`/platform/academies/${academy.id}`, { priceCents: 25000 }).expect(200);
    const amount = (state: string) => res.body.invoices.find((i: { state: string }) => i.state === state)?.amountCents;
    expect([amount('OVERDUE'), amount('OPEN')]).toEqual([19900, 25000]);
    expect(res.body.academy).toMatchObject({ situation: 'OVERDUE', overdueCents: 19900 });

    const late = res.body.invoices.find((i: { state: string }) => i.state === 'OVERDUE').id as string;
    const before = (await get('/platform/overview').expect(200)).body;
    await post(`/platform/invoices/${late}/pay`).set(seller).expect(204);
    const after = (await get('/platform/overview').expect(200)).body;
    expect(after.receivedMonthCents - before.receivedMonthCents).toBe(19900);
    expect(before.overdueCents - after.overdueCents).toBe(19900);
    expect(after.months).toHaveLength(12);
    expect(after.months[11].receivedCents).toBe(after.receivedMonthCents);

    await post(`/platform/invoices/${late}/unpay`).set(seller).expect(204);
    const list = await get('/platform/invoices').expect(200);
    expect(list.body.items.find((i: { id: string }) => i.id === late)).toMatchObject({ state: 'OVERDUE', paidAt: null, academyName: 'Academia Preco' });
  });

  it('a visão geral soma as academias por situação e conta alunos e uso', async () => {
    const before = (await get('/platform/overview').expect(200)).body;
    const owner = await activeOwner('Resumo');
    const member = await post('/members', { fullName: 'Aluno Resumo', phone: '38999990077' }).set(owner.auth).expect(201);
    await ctx.prisma.member.update({ where: { id: member.body.id }, data: { status: 'ACTIVE' } });
    await ctx.prisma.auditLog.create({ data: { organizationId: owner.id, action: 'access.check_in', resourceType: 'member', resourceId: member.body.id } });
    await newAcademy('Esperando');
    const after = (await get('/platform/overview').expect(200)).body;
    expect(after.academies.total - before.academies.total).toBe(2);
    expect(after.academies.active - before.academies.active).toBe(1);
    expect(after.academies.pending - before.academies.pending).toBe(1);
    expect(after.recurringCents - before.recurringCents).toBe(2 * 19900);
    expect(after.members.active - before.members.active).toBe(1);
    expect(after.checkIns30d - before.checkIns30d).toBe(1);
    const { academies: a } = after;
    expect(a.active + a.overdue + a.blocked + a.pending).toBe(a.total);
    const detail = (await get(`/platform/academies/${owner.id}`).expect(200)).body;
    expect(detail.usage).toMatchObject({ members: 1, activeMembers: 1, appMembers: 0, staff: 1, checkIns30d: 1 });
    expect(detail.academy.lastAccessAt).not.toBeNull();
    await http().get('/api/v1/platform/overview').set(owner.auth).expect(401);
    await http().get('/api/v1/platform/invoices').set(owner.auth).expect(401);
  });
});
