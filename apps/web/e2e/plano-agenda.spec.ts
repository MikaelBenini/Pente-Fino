import { expect, test } from '@playwright/test';

// Plano Agenda, revenda conforme a necessidade: o Início mostra a agenda do mês, as telas do
// Básico ficam no menu com cadeado e o dono experimenta o Básico por 7 dias, uma vez só.
test('Agenda: agenda do mês no Início, cadeado no menu e o Básico por 7 dias', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'o menu lateral é do computador');
  const sufixo = Date.now().toString(36);
  await page.goto('/cadastro?plano=agenda');
  await page.getByLabel('Nome da barbearia').fill(`Barbearia Agenda ${sufixo}`);
  await page.getByLabel('Seu nome').fill('Dono Agenda');
  await page.getByLabel('E-mail').fill(`agenda-${sufixo}@e2e.pentefino.dev`);
  await page.getByLabel('Senha').fill('senha-forte-123');
  await page.getByText('Li e aceito').click();
  await page.getByRole('button', { name: 'Começar teste grátis' }).click();
  await page.waitForURL(/configuracao-inicial/);

  await page.goto('/inicio');
  await expect(page.getByRole('heading', { name: /^A agenda de / })).toBeVisible();
  await expect(page.getByText('Entrou hoje')).toHaveCount(0);
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  // Computador: a aba "Em outros planos" mostra as telas com cadeado.
  await menu.getByRole('button', { name: 'Em outros planos' }).click();
  const noBasico = menu.getByRole('list', { name: 'Em outros planos' });
  await expect(noBasico.getByRole('link', { name: /Comandas/ })).toBeVisible();
  // Relatório de produção (30/11/2026): Bot, Conversas e Clube também ficam com cadeado, no Pro.
  await expect(noBasico.getByRole('link', { name: /Clube/ })).toBeVisible();
  await expect(noBasico.getByLabel('no plano Pro').first()).toBeVisible();
  await page.goto('/clube');
  await expect(page.getByText('Faz parte do plano Pro')).toBeVisible();
  await expect(page.getByRole('button', { name: /Novo assinante/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Experimentar 7 dias' })).toHaveCount(0);

  // Abrir uma tela do Básico mostra o que ela faz e o convite.
  await page.goto('/comandas');
  await expect(page.getByText('Faz parte do plano Básico')).toBeVisible();
  // Reteste de 06/12/2026: a oferta diz o que o plano atual já faz e qual plano libera a tela.
  await expect(
    page.getByRole('heading', { name: 'No seu plano (Agenda) você já tem' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mudar para o Básico' })).toBeVisible();
  // Testes da conta de QA (05/12/2026): o menu diz que é apresentação e marca a tela aberta.
  await expect(noBasico.getByText('Apresentação das telas que vêm em outros planos')).toBeVisible();
  await expect(noBasico.getByRole('link', { name: /Comandas/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.getByRole('button', { name: 'Experimentar 7 dias' }).click();
  // Durante a experiência, as telas do Básico voltam ao menu, sem cadeado; as do Pro, não.
  await menu.getByRole('button', { name: 'Em outros planos' }).click();
  await expect(noBasico.getByRole('link', { name: /Comandas/ })).toHaveCount(0);
  await expect(noBasico.getByRole('link', { name: /Clube/ })).toBeVisible();
  await menu.getByRole('link', { name: /Lançar o dia/ }).click();
  await expect(menu.getByRole('link', { name: 'Comandas', exact: true })).toBeVisible();
  await page.goto('/inicio');
  await expect(page.getByText('Entrou hoje')).toBeVisible();
});

// Relatório de produção (30/11/2026): do Agenda para o Premium não aparecia o botão nem o preço.
test('Agenda: mudar para qualquer plano maior mostra o preço novo e o botão', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'uma conta nova por projeto basta');
  const sufixo = `${Date.now().toString(36)}p`;
  await page.goto('/cadastro?plano=agenda');
  await page.getByLabel('Nome da barbearia').fill(`Barbearia Troca ${sufixo}`);
  await page.getByLabel('Seu nome').fill('Dono Troca');
  await page.getByLabel('E-mail').fill(`troca-${sufixo}@e2e.pentefino.dev`);
  await page.getByLabel('Senha').fill('senha-forte-123');
  await page.getByText('Li e aceito').click();
  await page.getByRole('button', { name: 'Começar teste grátis' }).click();
  await page.waitForURL(/configuracao-inicial/);
  await page.goto('/configuracoes?aba=assinatura');
  const planos = page.getByRole('radiogroup', { name: 'Plano novo' });
  for (const nome of ['Básico', 'Pro', 'Premium']) {
    await planos.getByRole('radio', { name: nome, exact: true }).click();
    await expect(page.getByRole('button', { name: `Mudar para o ${nome}` })).toBeVisible();
    await expect(page.getByText(/R\$ 10,00 →/)).toBeVisible();
  }
});
