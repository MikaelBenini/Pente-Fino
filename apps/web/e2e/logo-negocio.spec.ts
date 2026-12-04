import { expect, test } from '@playwright/test';

// Fase 2: o dono envia a logo em Configurações e ela aparece no topo do menu. No fim tira, para
// a demonstração voltar como estava.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
  'base64',
);

test('logo do negócio: enviar em Configurações e ver no menu', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'menu lateral só no computador');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/configuracoes');
  try {
    await page
      .getByText(/^(Enviar logo|Trocar a logo)$/)
      .locator('input[type=file]')
      .setInputFiles({
        name: 'logo.png',
        mimeType: 'image/png',
        buffer: PNG,
      });
    const logo = page.locator('header.menu-topo img.marca-negocio');
    await expect(logo).toHaveCount(1);
    await expect
      .poll(() => logo.evaluate((i) => (i as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  } finally {
    const tirar = page.getByRole('button', { name: 'Tirar a logo' });
    if (await tirar.isVisible()) await tirar.click();
    await expect(page.locator('header.menu-topo img.marca-negocio')).toHaveCount(0);
  }
});
