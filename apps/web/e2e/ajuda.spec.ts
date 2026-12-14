import { expect, test } from '@playwright/test';

// Pedido do dono em 14/12/2026: Ajuda por assunto, com a busca no topo, e atalhos em Resultados.
test.beforeEach(async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
});

test('Ajuda: escolhe o assunto, abre o artigo, volta ao mesmo assunto e busca', async ({
  page,
}, info) => {
  await page.goto('/ajuda');
  await expect(page.getByRole('heading', { name: 'Começar', level: 2 })).toBeVisible();
  if (info.project.name === 'celular')
    await page
      .getByRole('combobox', { name: 'Assuntos da Ajuda' })
      .selectOption('Agenda e atendimento');
  else
    await page
      .getByRole('navigation', { name: 'Assuntos da Ajuda' })
      .getByRole('button', { name: 'Agenda e atendimento' })
      .click();
  await page.screenshot({ path: info.outputPath('ajuda.png'), fullPage: true });
  await page.getByRole('link', { name: /Ver os seus horários na Agenda Google/ }).click();
  await expect(page.getByRole('link', { name: 'Ir para a tela' })).toHaveAttribute(
    'href',
    '/perfil?aba=integracoes',
  );
  await page.getByRole('button', { name: 'Ajuda', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Agenda e atendimento' })).toBeVisible();

  await page.getByLabel('O que você quer fazer?').fill('qr code');
  await expect(page.getByRole('link', { name: /Conectar o WhatsApp/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Agenda e atendimento' })).toHaveCount(0);
});

test('Resultados: o atalho leva até a parte escolhida', async ({ page }, info) => {
  await page.goto('/resultados');
  const atalhos = page.getByRole('navigation', { name: 'Ir para' });
  await expect(page.getByRole('heading', { name: 'O mês dia a dia' })).toBeAttached();
  await page.screenshot({ path: info.outputPath('resultados.png') });
  await atalhos.getByRole('link', { name: 'Clientes' }).click();
  await expect(page.getByRole('heading', { name: 'Saúde dos clientes' })).toBeInViewport();
  await atalhos.getByRole('link', { name: 'Dia a dia' }).click();
  await expect(page.getByRole('heading', { name: 'O mês dia a dia' })).toBeInViewport();
});
