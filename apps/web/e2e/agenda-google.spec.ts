import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// Agenda Google (ADR 0030), com o Google de mentira da API: conectar, ligar e desconectar.
async function entrar(page: Page, usuario: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(`${usuario}@demo.pentefino.dev`);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
}

test('conecta, liga os compromissos e desconecta', async ({ page }, info) => {
  // Uma pessoa por projeto: os dois rodam ao mesmo tempo no mesmo banco.
  await entrar(page, info.project.name === 'celular' ? 'bruno' : 'thiago');
  await page.goto('/perfil?aba=integracoes');
  const secao = page.getByRole('region', { name: 'Agenda Google' });
  await expect(secao).toBeVisible();
  // Sobra de uma execução anterior que parou no meio.
  if (await secao.getByRole('button', { name: 'Desconectar', exact: true }).isVisible()) {
    await secao.getByRole('button', { name: 'Desconectar', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click();
  }
  await secao.getByRole('button', { name: 'Conectar a Agenda Google' }).click();
  await page.waitForURL((u) => u.pathname === '/perfil');
  await expect(secao.getByText('Conectada.')).toBeVisible();

  const ligar = secao.getByRole('checkbox', { name: /Fechar meu horário aqui/ });
  await ligar.check();
  await expect(ligar).toBeEnabled();
  await page.reload();
  await expect(ligar).toBeChecked();

  const largura = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(largura).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-labelledby="titulo-google"]')
    .analyze();
  expect(violations).toEqual([]);
  await secao.screenshot({ path: info.outputPath('agenda-google.png') });

  await secao.getByRole('button', { name: 'Desconectar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click();
  await expect(secao.getByRole('button', { name: 'Conectar a Agenda Google' })).toBeVisible();
});

test('saiu do login do Google sem liberar: explica e volta ao Perfil', async ({ page }) => {
  await entrar(page, 'dono');
  await page.goto('/perfil/google?error=access_denied&state=x');
  await expect(page.getByText('sem liberar a agenda. Nada mudou.')).toBeVisible();
  await page.getByRole('link', { name: 'Voltar para o Perfil' }).click();
  await page.waitForURL((u) => u.pathname === '/perfil');
});
