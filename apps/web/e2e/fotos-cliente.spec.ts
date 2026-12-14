import { expect, test } from '@playwright/test';

// Fase 1d (E3): o dono liga "Fotos de antes e depois", envia uma foto na ficha do cliente, vê a
// miniatura e abre a foto grande. No fim desliga a função, para a demonstração voltar como estava.
const sufixo = Date.now().toString(36);
// PNG 8x8 vermelho.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
  'base64',
);

test('fotos: enviar na ficha do cliente, ver a miniatura e abrir', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'cadastro no computador');
  test.setTimeout(90_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/configuracoes');
  const funcao = page.getByLabel(/Fotos de antes e depois/);
  if (!(await funcao.isChecked())) await funcao.click();
  await expect(funcao).toBeChecked();

  try {
    await page.goto('/clientes');
    const nome = `Cliente Foto ${sufixo}`;
    await page.getByRole('button', { name: /Novo cliente/ }).click();
    const novo = page.getByRole('dialog', { name: 'Novo cliente' });
    await novo.getByLabel('Nome').fill(nome);
    await novo.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(novo).toBeHidden();
    await page.getByLabel(/Buscar/).fill(nome);
    await page.getByRole('button', { name: nome }).click();
    const ficha = page.getByRole('dialog', { name: nome });

    await ficha.getByRole('tab', { name: /otos$/ }).click();
    await ficha.locator('input[type=file]').setInputFiles({
      name: 'antes.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    const miniatura = ficha.getByRole('list', { name: 'Fotos do cliente' }).getByRole('img');
    await expect(miniatura).toHaveCount(1);
    await expect
      .poll(() => miniatura.evaluate((i) => (i as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);

    await ficha.getByRole('list', { name: 'Fotos do cliente' }).getByRole('button').click();
    const grande = page.getByRole('dialog', { name: /^Antes · / });
    await expect(grande.getByText('Esta abertura fica registrada.')).toBeVisible();
    await expect
      .poll(() => grande.getByRole('img').evaluate((i) => (i as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  } finally {
    await page.goto('/configuracoes');
    const marcada = page.getByLabel(/Fotos de antes e depois/);
    if (await marcada.isChecked()) await marcada.click();
    await expect(marcada).not.toBeChecked();
  }
});
