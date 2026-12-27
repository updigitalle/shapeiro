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

test('E2E-22: vendedor cadastra a academia com os módulos do contrato, muda o nome, os módulos e a cobrança', async ({ page }) => {
  test.setTimeout(90_000);
  await assertRealBackendReady(page);
  const monitor = attachRuntimeMonitors(page);
  await openPanel(page);
  await expect(page.getByTestId('kpi-recurring')).toBeVisible();

  // Contrato: preço, vencimento e módulos
  const runId = seller.email.replace(/^seller\.|@.*$/g, '');
  const today = new Date().getDate();
  await page.getByTestId('new-academy-link').click();
  const form = page.getByTestId('new-academy');
  await form.locator('input[name="name"]').fill('Academia do Painel');
  await form.locator('input[name="ownerName"]').fill('Dona do Painel');
  await form.locator('input[name="ownerEmail"]').fill(`dona.${runId}@painel.test`);
  await form.locator('input[name="price"]').fill('abc');
  await page.getByTestId('create-academy').click();
  await expect(form.getByText(copy.form.invalidPrice)).toBeVisible();
  await form.locator('input[name="price"]').fill('189,90');
  await form.locator('input[name="dueDay"]').fill(String(Math.min(today, 28)));
  await page.getByRole('switch', { name: 'Módulo CrossFit' }).click();
  await page.getByRole('switch', { name: 'Módulo Musculação' }).click();
  await page.getByTestId('create-academy').click();
  await expect(page.getByTestId('invite-link')).toBeVisible();
  await page.getByTestId('open-created').click();

  // Ficha: módulos escolhidos, nome novo e módulo desligado com confirmação
  await expect(page.getByRole('switch', { name: 'Módulo CrossFit' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Módulo Musculação' })).not.toBeChecked();
  await page.getByTestId('plan-form').locator('input[name="name"]').fill('Academia Renomeada');
  await page.getByTestId('save-plan').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Academia Renomeada' })).toBeVisible();
  await page.getByRole('switch', { name: 'Módulo CrossFit' }).click();
  await page.getByTestId('save-modules').click();
  await page.getByRole('button', { name: copy.detail.disableConfirm, exact: true }).click();
  await expect(page.getByTestId('history')).toContainText('CrossFit desligado');

  // Lista: busca sem acento
  await page.getByRole('link', { name: copy.nav.academies }).first().click();
  await page.getByTestId('academy-search').fill('RENOMEADA');
  await expect(page.getByTestId('academy-list').getByRole('listitem')).toHaveCount(1);
  monitor.assertClean();
});

test('E2E-23: a academia não tem mais tela de módulos', async ({ page }) => {
  await loginViaUi(page, PHASE0_E2E_USERS.ownerA);
  await gotoHydrated(page, '/admin/modulos');
  await expect(page).toHaveURL(/\/admin\/organizacao$/);
  await expect(page.getByTestId('academy-tab-rules')).toBeVisible();
  await expect(page.getByTestId('academy-tab-modules')).toHaveCount(0);
});
