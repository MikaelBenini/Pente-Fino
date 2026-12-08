import { expect, test } from '@playwright/test';

// Reteste de 05/12/2026: na licença Bot de WhatsApp sem a Agenda, o Início mostrava calendário,
// "Agenda ocupada" e o link de agendamento. Agora mostra o WhatsApp, as conversas e o que dá para
// fazer; a Agenda aparece só como adicional, com o preço.
test('licença Bot sem Agenda: Início do WhatsApp, sem calendário', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'uma conta nova por projeto basta');
  const sufixo = `${Date.now().toString(36)}b`;
  await page.goto('/cadastro?licenca=atendimento');
  await page.getByLabel('Nome do negócio').fill(`Loja Bot ${sufixo}`);
  await page.getByLabel('Seu nome').fill('Dona Bot');
  await page.getByLabel('E-mail').fill(`bot-${sufixo}@e2e.pentefino.dev`);
  await page.getByLabel('Senha').fill('senha-forte-123');
  await page.getByText('Li e aceito').click();
  await page.getByRole('button', { name: 'Começar teste grátis' }).click();
  await page.waitForURL(/configuracao-inicial|inicio|bot/);

  await page.goto('/inicio');
  await expect(page.getByRole('heading', { name: 'WhatsApp', exact: true })).toBeVisible();
  await expect(page.getByText('O WhatsApp está desconectado')).toBeVisible();
  await expect(page.getByText('Esperando atendente')).toBeVisible();
  await expect(page.getByText('Agenda ocupada')).toHaveCount(0);
  const adicional = page.getByRole('complementary', {
    name: 'Adicional que não está no seu plano',
  });
  await expect(adicional).toContainText('Agenda: R$ 10,00 por mês');
});
