import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { ptBR } from '../src/i18n';
import { assertRealBackendReady, attachRuntimeMonitors, gotoHydrated, loginViaUi, PHASE0_E2E_USERS } from './helpers/phase0-e2e';

const copy = ptBR.platform;
const { seller } = PHASE0_E2E_USERS;

async function openPanel(page: Page): Promise<void> {
  await gotoHydrated(page, '/plataforma/login');
  await page.getByLabel(copy.email).fill(seller.email);
  await page.getByLabel(copy.password).fill(seller.password);
  await page.getByRole('button', { name: copy.signIn }).click();
  await page.waitForURL(/\/plataforma$/, { timeout: 15_000 });
}

test('E2E-22: vendedor cadastra a academia num plano, com WhatsApp e desconto, e depois muda nome, plano e módulos', async ({ page }) => {
  test.setTimeout(90_000);
  await assertRealBackendReady(page);
  const monitor = attachRuntimeMonitors(page);
  await openPanel(page);
  await expect(page.getByTestId('kpi-recurring')).toBeVisible();

  // Contrato: o preço vem do plano; o WhatsApp soma e o desconto abate, na hora
  const runId = seller.email.replace(/^seller\.|@.*$/g, '');
  await page.getByTestId('new-academy-link').click();
  const form = page.getByTestId('new-academy');
  const total = page.getByTestId('contract-total');
  const { contract } = copy;
  await form.locator('input[name="name"]').fill('Academia do Painel');
  await form.locator('input[name="ownerName"]').fill('Dona do Painel');
  await form.locator('input[name="ownerEmail"]').fill(`dona.${runId}@painel.test`);
  await expect(total).toHaveText(/149,00/);
  await page.getByTestId('plan-performance').click();
  await expect(total).toHaveText(/249,00/);
  await page.getByRole('switch', { name: contract.whatsappSwitch }).click();
  await expect(total).toHaveText(/298,00/);
  await form.getByLabel(contract.discount, { exact: true }).selectOption('PERCENT');
  await page.getByTestId('create-academy').click();
  await expect(form.getByText(contract.invalidPercent)).toBeVisible();
  await form.locator('input[name="discount"]').fill('10');
  await expect(total).toHaveText(/268,20/);
  await form.getByLabel(contract.trial).selectOption('15');
  await page.getByTestId('create-academy').click();
  await expect(page.getByTestId('invite-link')).toBeVisible();
  await page.getByTestId('open-created').click();
  await page.getByTestId('plan-form').waitFor({ timeout: 30_000 });

  // Ficha: nome novo, WhatsApp retirado com confirmação e módulo desligado sem mexer no preço
  const plan = page.getByTestId('plan-form');
  await expect(page.getByRole('switch', { name: contract.whatsappSwitch })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Módulo CrossFit' })).toBeChecked();
  await expect(plan.getByText('Em teste até')).toBeVisible();
  await plan.locator('input[name="name"]').fill('Academia Renomeada');
  await page.getByTestId('save-plan').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Academia Renomeada' })).toBeVisible();
  await page.getByRole('switch', { name: contract.whatsappSwitch }).click();
  await page.getByTestId('save-plan').click();
  await page.getByRole('alertdialog').getByRole('button', { name: copy.form.save, exact: true }).click();
  await expect(page.getByTestId('history')).toContainText('WhatsApp retirado', { timeout: 15_000 });
  await expect(total).toHaveText(/224,10/);
  await page.getByRole('switch', { name: 'Módulo CrossFit' }).click();
  await page.getByTestId('save-modules').click();
  await page.getByRole('button', { name: copy.detail.disableConfirm, exact: true }).click();
  await expect(page.getByTestId('history')).toContainText('CrossFit desligado', { timeout: 15_000 });
  await expect(total).toHaveText(/224,10/);

  // Lista: busca sem acento
  await page.getByRole('link', { name: copy.nav.academies }).first().click();
  await page.getByTestId('academy-search').fill('RENOMEADA');
  await expect(page.getByTestId('academy-list').getByRole('listitem')).toHaveCount(1);
  monitor.assertClean();
});

test('E2E-24: o vendedor muda o nome de um plano', async ({ page }) => {
  await openPanel(page);
  await page.getByRole('link', { name: copy.nav.plans }).first().click();
  const card = page.getByTestId('plan-card-elite');
  await card.waitFor({ timeout: 30_000 });
  const name = card.locator('input[name="name"]');
  await name.fill('Elite Total');
  await card.getByRole('button', { name: copy.form.save }).click();
  await page.reload();
  await expect(name).toHaveValue('Elite Total');
  await name.fill('Elite');
  await card.getByRole('button', { name: copy.form.save }).click();
  await expect(card.getByRole('button', { name: copy.form.save })).toBeDisabled();
  await expect(name).toHaveValue('Elite');
});

test('E2E-23: a academia não tem mais tela de módulos', async ({ page }) => {
  await loginViaUi(page, PHASE0_E2E_USERS.ownerA);
  await gotoHydrated(page, '/admin/modulos');
  await expect(page).toHaveURL(/\/admin\/organizacao$/, { timeout: 30_000 });
  await expect(page.getByTestId('academy-tab-rules')).toBeVisible();
  await expect(page.getByTestId('academy-tab-modules')).toHaveCount(0);
});
