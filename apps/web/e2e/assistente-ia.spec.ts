import { expect, test } from '@playwright/test';

// Fase 4 (ADR 0020): o dono liga o assistente com IA pela chave própria em Bot → Respostas, vê que
// está ligado e a chave não volta para a tela. No fim desliga, para a demonstração voltar como estava.
test('assistente com IA: ligar com a chave própria e desligar', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'configuração no computador');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/bot');
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Assistente com IA' }).click();
  const situacao = page.getByRole('region', { name: 'Situação do assistente' });
  await expect(situacao).toContainText('Desligado');
  await expect(page.getByRole('region', { name: 'Estimativa de gasto' })).toContainText(
    'mensagens que o bot recebeu',
  );

  try {
    await page.getByLabel('Quem paga o assistente').selectOption('chave_propria');
    await page.getByLabel('Chave da Anthropic').fill('sk-ant-api03-chave-de-teste-do-navegador');
    await page.getByLabel(/Limite de gasto no mês/).fill('30,00');
    await page.getByRole('button', { name: 'Salvar assistente' }).click();
    await expect(page.getByText('Assistente salvo.')).toBeVisible();
    await expect(situacao).toContainText('Ligado · Chave própria');
    await expect(situacao).toContainText('de R$ 30,00');
    await expect(page.getByText('Chave da Anthropic guardada (protegida).')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('sk-ant-api03');
  } finally {
    await page.getByLabel('Quem paga o assistente').selectOption('desligada');
    await page.getByRole('button', { name: 'Salvar assistente' }).click();
    await expect(situacao).toContainText('Desligado');
  }
});
