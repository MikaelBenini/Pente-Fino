import { expect, test } from '@playwright/test';

// ADR 0026, parte 1: o dono conecta o Instagram da unidade colando o token e desconecta.
test('dono conecta e desconecta o Instagram na aba Instagram', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'a mesma conta nos dois aparelhos: um só basta');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  // O link antigo de Configurações leva para a aba própria.
  await page.goto('/configuracoes?aba=instagram');
  await page.waitForURL(/\/instagram\?aba=conta/);
  const secao = page.getByRole('region', { name: 'Conta e bot' });
  await expect(secao.getByText('Como gerar o token')).toBeVisible();
  // Volta ao começo se uma rodada anterior deixou contas conectadas.
  const desconectar = secao.getByRole('button', { name: 'Desconectar' });
  while ((await desconectar.count()) > 0) {
    const antes = await desconectar.count();
    await desconectar.first().click();
    await expect(desconectar).toHaveCount(antes - 1);
  }
  const campo = secao.getByLabel('Token de acesso').first();
  await campo.fill('curto');
  await secao.getByRole('button', { name: 'Conectar o Instagram' }).first().click();
  await expect(secao).toContainText('Cole o token inteiro');
  // Provedor falso: token-<id>-<usuario> abre a conta.
  const id = String(Date.now());
  await campo.fill(`token-${id}-demo.instagram`);
  await secao.getByRole('button', { name: 'Conectar o Instagram' }).first().click();
  await expect(secao.getByText('@demo.instagram').first()).toBeVisible();
  await expect(secao).not.toContainText(`token-${id}`);
  await secao.getByRole('button', { name: 'Desconectar' }).first().click();
  await expect(secao.getByRole('button', { name: 'Conectar o Instagram' }).first()).toBeVisible();
});
