import { expect, test, type Page } from '@playwright/test';

// Revisão de telas de 14/12/2026: o Perfil separado por assunto, como Configurações.
async function entrar(page: Page, usuario: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(`${usuario}@demo.pentefino.dev`);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
}

test('troca de seção, a escolha fica ao recarregar e o link antigo funciona', async ({
  page,
}, info) => {
  await entrar(page, 'rafael');
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Acessos' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Meus preços' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trocar senha' })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('conta.png'), fullPage: true });

  if (info.project.name === 'celular')
    await page.getByRole('combobox', { name: 'Meu perfil' }).selectOption({ label: 'Segurança' });
  else
    await page
      .getByRole('navigation', { name: 'Meu perfil' })
      .getByRole('button', { name: 'Segurança', exact: true })
      .click();
  await expect(page.getByRole('heading', { name: 'Trocar senha' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Trocar senha' })).toBeVisible();

  await page.goto('/ajuda');
  await page.goto('/perfil#titulo-google');
  await expect(page.getByRole('region', { name: 'Assistente no WhatsApp' })).toBeVisible();
});

test('as notificações dizem no topo se estão ativas neste aparelho', async ({ page }, info) => {
  await page.route('**/api/me/push', (r) =>
    r.fulfill({ json: { chavePublica: 'AQID', aparelhos: 0 } }),
  );
  await entrar(page, 'dono');
  await page.goto('/perfil?aba=notificacoes');
  const secao = page.getByRole('region', { name: 'Notificações neste aparelho' });
  await expect(
    secao.getByText(/^(Desligado neste aparelho|Bloqueado no navegador|Ativo neste aparelho)$/),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Avisos' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('notificacoes.png'), fullPage: true });
});

test('quem não atende não vê Integrações', async ({ page }) => {
  await entrar(page, 'recepcao.centro');
  const carregou = page.waitForResponse((r) => r.url().endsWith('/api/me/assistente'));
  await page.goto('/perfil?aba=integracoes');
  await carregou;
  await expect(page.getByRole('heading', { name: 'Minha conta', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Integrações', exact: true })).toHaveCount(0);
});
