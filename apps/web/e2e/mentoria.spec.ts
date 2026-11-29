import { expect, test } from '@playwright/test';

// Fase 3 (F1 e F2): "Quanto cobrar?" mostra o custo da hora com a conta aberta e o preço de cada
// serviço; mudar a sobra desejada recalcula o sugerido na hora.
test('mentoria: custo da hora e preço sugerido mudam com a margem', async ({ page }, info) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/mentoria');
  await expect(page.getByRole('heading', { name: 'Mentoria' })).toBeVisible();
  await expect(page.getByText('Quanto custa cada hora aberta')).toBeVisible();
  await expect(page.getByText('A conta:')).toBeVisible();

  // Computador: tabela; celular: um cartão por serviço.
  const sugerido =
    info.project.name === 'celular'
      ? page
          .getByRole('list', { name: 'Preço de cada serviço' })
          .getByRole('listitem')
          .first()
          .locator('dd')
          .nth(4)
      : page
          .getByRole('table', { name: 'Preço de cada serviço' })
          .getByRole('row')
          .nth(1)
          .getByRole('cell')
          .nth(5);
  await expect(sugerido).toBeVisible();
  const antes = await sugerido.innerText();
  await page.getByLabel('Quanto quer que sobre de cada serviço (%)').fill('40');
  await expect(sugerido).not.toHaveText(antes);
});
