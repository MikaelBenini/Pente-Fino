import { expect, test } from '@playwright/test';

// Fase 2 (I3): a recepção conta os atendimentos no + e lança de uma vez.
test('lançamento rápido: contar 2 atendimentos e lançar em Pix', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('recepcao.centro@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/agenda/);

  await page.goto('/lancamento');
  await expect(page.getByRole('heading', { name: 'Lançamento rápido' })).toBeVisible();
  const servicos = page.getByRole('list', { name: 'Serviços' });
  const primeiro = servicos.getByRole('listitem').first();
  await expect(primeiro).toBeVisible();
  await primeiro.getByRole('button', { name: /^Mais um / }).click();
  await primeiro.getByRole('button', { name: /^Mais um / }).click();
  const lancar = page.getByRole('region', { name: 'Lançar' });
  await lancar.getByRole('button', { name: 'Pix' }).click();
  await lancar.getByRole('button', { name: /^Lançar 2 · / }).click();
  await expect(page.getByText(/^2 atendimentos lançados: R\$ .* em Pix\.$/)).toBeVisible();
  await expect(lancar.getByRole('button', { name: 'Conte os atendimentos' })).toBeDisabled();
});
