import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BillingService } from '../src/modules/platform/billing.service';
import {
  createPhase0TestContext,
  loginAs,
  PHASE0_TEST_PASSWORD,
  type Phase0TestContext,
  teardownPhase0TestContext,
} from './helpers/phase0-test-harness';

const ORIGIN = 'http://localhost:3000';
const DAY = 86_400_000;

describe('Cobrança das academias', () => {
  let ctx: Phase0TestContext;
  let billing: BillingService;
  let seller: { Authorization: string };
  let org = '';
  let adminId = '';
  let due: Date;

  const after = (days: number) => new Date(due.getTime() + days * DAY + DAY / 2);
  const status = async () => (await ctx.prisma.organization.findUniqueOrThrow({ where: { id: org } })).status;
  const post = (path: string, body: object = {}) =>
    request(ctx.httpServer).post(`/api/v1${path}`).set('Origin', ORIGIN).set(seller).send(body);
  const invoices = () => ctx.prisma.platformInvoice.findMany({ where: { organizationId: org }, orderBy: { dueDate: 'asc' } });
  const detail = async () =>
    (await request(ctx.httpServer).get(`/api/v1/platform/academies/${org}`).set(seller).expect(200)).body;

  beforeAll(async () => {
    ctx = await createPhase0TestContext();
    billing = ctx.app.get(BillingService, { strict: false });
    org = ctx.fixtures.orgA.id;
    const email = `cobranca.${ctx.fixtures.runId}@vendedor.test`;
    adminId = (await ctx.prisma.platformAdmin.create({
      data: { email, passwordHash: await ctx.passwordService.hash(PHASE0_TEST_PASSWORD) },
    })).id;
    seller = { Authorization: '' };
    const login = await request(ctx.httpServer).post('/api/v1/platform/auth/login').set('Origin', ORIGIN)
      .send({ email, password: PHASE0_TEST_PASSWORD }).expect(200);
    seller = { Authorization: `Bearer ${login.body.accessToken}` };
    await ctx.prisma.platformSubscription.create({ data: { organizationId: org, priceCents: 19900, dueDay: 10 } });
  });

  afterAll(async () => {
    if (!ctx) return;
    await ctx.prisma.platformAdmin.deleteMany({ where: { id: adminId } });
    await ctx.prisma.platformInvoice.deleteMany({ where: { organizationId: org } });
    await ctx.prisma.platformSubscription.deleteMany({ where: { organizationId: org } });
    await teardownPhase0TestContext(ctx);
  });

  it('gera cada vencimento uma vez só', async () => {
    const soon = new Date(Date.now() + 35 * DAY);
    await billing.run(soon);
    const first = await invoices();
    expect(first.length).toBeGreaterThanOrEqual(1);
    await billing.run(soon);
    expect(await invoices()).toHaveLength(first.length);
    due = first[0]!.dueDate;
    await ctx.prisma.platformInvoice.deleteMany({ where: { organizationId: org, id: { not: first[0]!.id } } });
  });

  it('7 dias de atraso avisa o dono; no 8º bloqueia; paga reativa', async () => {
    await billing.run(after(7));
    expect(await status()).toBe('ACTIVE');
    await billing.run(after(8));
    expect(await status()).toBe('SUSPENDED');
    const [invoice] = await invoices();
    await post(`/platform/invoices/${invoice!.id}/pay`).expect(204);
    expect(await status()).toBe('ACTIVE');
    expect((await detail()).invoices[0].paidAt).toEqual(expect.any(String));
    await post('/platform/invoices/nao-existe/pay').expect(404);
  });

  it('bloqueio manual não é desfeito por pagamento', async () => {
    await post(`/platform/academies/${org}/block`).expect(204);
    await billing.run(after(1));
    expect(await status()).toBe('SUSPENDED');
    await post(`/platform/academies/${org}/unblock`).expect(204);
    expect(await status()).toBe('ACTIVE');
  });

  it('bloqueio manual feito durante a conferência da cobrança não é desfeito', async () => {
    await ctx.prisma.platformInvoice.updateMany({ where: { organizationId: org }, data: { paidAt: new Date() } });
    // a cobrança leu a situação antes do clique em "bloquear"
    const stale = await billing.situation(org);
    await post(`/platform/academies/${org}/block`).expect(204);
    vi.spyOn(billing, 'situation').mockResolvedValueOnce({ ...stale!, sub: { ...stale!.sub, manualBlock: false,
      organization: { ...stale!.sub.organization, status: 'SUSPENDED' } }, standing: 'ACTIVE' });
    await billing.apply(org);
    expect(await status()).toBe('SUSPENDED');
    await post(`/platform/academies/${org}/unblock`).expect(204);
  });

  it('aviso de atraso aparece só para o dono', async () => {
    await ctx.prisma.platformInvoice.create({
      data: { organizationId: org, dueDate: new Date(Date.now() - 3 * DAY), amountCents: 19900 },
    });
    const staff = await loginAs(ctx.httpServer, ctx.fixtures.orgA.adminA);
    const asStaff = () => request(ctx.httpServer).get('/api/v1/home/billing-notice')
      .set('Authorization', `Bearer ${staff.accessToken}`).expect(200);
    expect((await asStaff()).body).toEqual({ overdue: null });
    const user = await ctx.prisma.user.findFirstOrThrow({ where: { organizationId: org, email: ctx.fixtures.orgA.adminA.email } });
    await ctx.prisma.role.update({ where: { id: user.roleId }, data: { code: 'OWNER' } });
    expect((await asStaff()).body.overdue).toMatchObject({ amountCents: 19900 });
    expect((await detail()).academy.standing).toBe('OVERDUE');
  });
});
