import { expect, test, type Page } from '@playwright/test';

// Carteira de clientes (ADR 0040): o dono acha "Dividir as conversas" em Equipe → Conversas. A
// demonstração fica com a divisão desligada (as outras telas dependem da fila de todos), então
// aqui só se confere a tela, sem salvar.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}

test('dono vê a divisão das conversas em Equipe, desligada, com quem atende', async ({ page }) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/equipe');
  await page.getByRole('tab', { name: 'Conversas' }).click();
  const ligar = page.getByLabel('Dividir as conversas entre a equipe');
  await expect(ligar).not.toBeChecked();
  const salvar = page.getByRole('button', { name: 'Salvar' });
  await expect(salvar).toBeDisabled();
  await ligar.check();
  await expect(page.getByLabel('O cliente escolhe com quem falar')).toBeVisible();
  await expect(page.getByLabel('Rodízio automático')).toBeVisible();
  await expect(salvar).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Quem atende conversas' })).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});

test('recepção não vê a aba Conversas em Equipe', async ({ page }) => {
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  await page.goto('/equipe');
  await expect(page.getByRole('tab', { name: 'Conversas' })).toHaveCount(0);
});
