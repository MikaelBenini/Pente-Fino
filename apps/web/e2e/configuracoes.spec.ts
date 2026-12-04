import { expect, test } from '@playwright/test';
// Relatório de produção (30/11/2026): cada unidade diz se está pronta para atender ou o que falta.
test('unidades: o que falta para atender, com o atalho para resolver', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'só leitura: um projeto basta');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  await page.goto('/configuracoes?aba=unidades');
  // A demonstração não tem WhatsApp conectado: a lista aponta para a conexão do bot.
  const lista = page.getByRole('list', { name: 'O que a unidade precisa para atender' }).first();
  await expect(lista).toBeVisible();
  await expect(lista.getByRole('link', { name: 'WhatsApp conectado' })).toHaveAttribute(
    'href',
    '/bot?aba=conexao',
  );
});
