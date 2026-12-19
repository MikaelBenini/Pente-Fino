import { expect, test } from '@playwright/test';

// Pedido do dono em 19/12/2026: no Bot de WhatsApp a Equipe mostrava comissão em serviços e
// produtos, valor fixo e a ficha de desempenho, que ficam fora da licença (temComissoes).
test('Bot de WhatsApp: Equipe sem comissão', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'uma conta nova por projeto basta');
  const sufixo = `${Date.now().toString(36)}e`;
  await page.goto('/cadastro?licenca=atendimento&plano=agenda&segmento=consultorio');
  await page.getByLabel('Nome do negócio').fill(`Clínica Bot ${sufixo}`);
  await page.getByLabel('Seu nome').fill('Dona Clínica');
  await page.getByLabel('E-mail').fill(`equipe-bot-${sufixo}@e2e.pentefino.dev`);
  await page.getByLabel('Senha').fill('senha-forte-123');
  await page.getByText('Li e aceito').click();
  await page.getByRole('button', { name: 'Começar teste grátis' }).click();
  await page.waitForURL(/configuracao-inicial|inicio|bot/);

  await page.goto('/equipe');
  await expect(page.getByRole('heading', { name: 'Equipe', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /^Adicionar / }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByLabel('Data de entrada')).toBeVisible();
  await expect(dialogo.getByText(/comiss/i)).toHaveCount(0);
  await expect(dialogo.getByLabel(/produtos/i)).toHaveCount(0);
  await dialogo.getByLabel('Nome', { exact: true }).fill('Ana Recepção');
  await dialogo.getByLabel('E-mail').fill(`ana-${sufixo}@e2e.pentefino.dev`);
  await dialogo.getByRole('button', { name: 'Adicionar' }).click();
  // Convidada: fecha o aviso do convite e confere o cartão.
  await dialogo.getByRole('button', { name: 'Concluir' }).click();

  const cartao = page.getByRole('listitem').filter({ hasText: 'Ana Recepção' });
  await expect(cartao.getByRole('button', { name: 'Horários' })).toBeVisible();
  await expect(cartao.getByText(/comiss/i)).toHaveCount(0);
  await expect(cartao.getByRole('link', { name: 'Ver ficha' })).toHaveCount(0);
  await expect(cartao.getByText('Valor fixo por mês')).toHaveCount(0);
});
