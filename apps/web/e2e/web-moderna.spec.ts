import { expect, test, type Page } from '@playwright/test';

// Melhorias da skill modern-web-guidance (pedido do dono em 15/11): instalar o app, fechar a
// janela tocando fora, erro do campo ao sair dele, vídeo preguiçoso e tabela em cartões no celular.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje|comandas/);
}

/**
 * O navegador deixa instalar e aceita na hora (no teste, `navigator.install` falso): o Chrome de
 * teste já tem o jeito novo de instalar, que esperaria alguém responder a pergunta dele.
 */
const navegadorQueInstala = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'install', {
      configurable: true,
      value: () => Promise.resolve(),
    });
  });

test('instalar o app: botão no Perfil, e o convite só no celular', async ({ page }, info) => {
  await navegadorQueInstala(page);
  await entrar(page, 'rafael@demo.pentefino.dev');
  await page.goto('/perfil?aba=notificacoes');
  const secao = page.getByRole('region', { name: 'App na tela do celular' });
  await expect(secao).toBeVisible();
  const convite = page.getByRole('region', { name: 'Instale o Pente Fino no celular' });
  if (info.project.name === 'celular') await expect(convite).toBeVisible();
  else await expect(convite).toBeHidden();
  await secao.getByRole('button', { name: 'Instalar o app' }).click();
  await expect(secao.getByRole('status')).toHaveText(
    'Pronto: o Pente Fino está na tela do celular.',
  );
});

test('convite para instalar: quem fecha não vê de novo', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'o convite é só no celular');
  await navegadorQueInstala(page);
  await entrar(page, 'rafael@demo.pentefino.dev');
  const convite = page.getByRole('region', { name: 'Instale o Pente Fino no celular' });
  await convite.getByRole('button', { name: 'Fechar o convite para instalar' }).click();
  await expect(convite).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(convite).toBeHidden();
});

test('convite para instalar: só na tela de entrada e no Perfil, não em todas', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'celular', 'o convite é só no celular');
  await navegadorQueInstala(page);
  await entrar(page, 'dono@demo.pentefino.dev');
  const convite = page.getByRole('region', { name: 'Instale o Pente Fino no celular' });
  await expect(convite).toBeVisible();
  await page.goto('/resultados');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(convite).toBeHidden();
});

test('janela só de leitura fecha tocando fora; a de formulário não', async ({ page }, info) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/clientes');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const busca = page.getByRole('dialog', { name: 'Procurar' });
  // O atalho só vale depois de a tela carregar: repete até abrir.
  await expect(async () => {
    if (info.project.name === 'celular')
      await page.getByRole('button', { name: 'Procurar', exact: true }).click();
    else await page.keyboard.press('Control+k');
    await expect(busca).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.mouse.click(4, 4);
  await expect(busca).toBeHidden();

  await page.getByRole('button', { name: /Novo cliente/ }).click();
  const novo = page.getByRole('dialog', { name: 'Novo cliente' });
  await novo.getByLabel('Nome').fill('Não pode sumir');
  await page.mouse.click(4, 4);
  await expect(novo).toBeVisible();
  await expect(novo.getByLabel('Nome')).toHaveValue('Não pode sumir');
});

test('cadastro: WhatsApp pela metade vira erro só ao sair do campo', async ({ page }) => {
  await page.goto('/cadastro');
  const campo = page.getByLabel('WhatsApp (opcional)');
  const erro = page.getByText('WhatsApp inválido: informe DDD e número.');
  // Espera a tela ligar: a máscara só formata depois de carregar.
  await expect(async () => {
    await campo.fill('');
    await campo.pressSequentially('1198');
    await expect(campo).toHaveValue('(11) 98', { timeout: 1000 });
  }).toPass();
  await expect(campo).toHaveAttribute('aria-invalid', 'false');
  await expect(erro).toHaveCount(0);
  await campo.blur();
  await expect(erro).toBeVisible();
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await campo.focus();
  await campo.pressSequentially('887777');
  await expect(erro).toHaveCount(0);
});

test('vídeo da página inicial só carrega perto de aparecer', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('video#apresentacao')).toHaveAttribute('loading', 'lazy');
});

test('comparação no celular: um cartão por linha, com o nome da coluna', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'cartões só na largura do celular');
  await page.goto('/comparativo/trinks');
  const tabela = page.getByRole('table', { name: 'Pente Fino e Trinks lado a lado' });
  await expect(tabela.locator('thead')).toBeHidden();
  const celula = tabela.locator('td[data-coluna="Pente Fino"]').first();
  const rotulo = await celula.evaluate((td) => getComputedStyle(td, '::before').content);
  expect(rotulo).toContain('Pente Fino');
  // Nada rola para o lado na tela.
  const [rolagem, tela] = await page.evaluate(
    () => [document.documentElement.scrollWidth, document.documentElement.clientWidth] as const,
  );
  expect(rolagem).toBeLessThanOrEqual(tela);
});

test('textos respeitam o tamanho de letra do celular e a página de vendas desenha perto', async ({
  page,
}) => {
  await page.goto('/barbearia');
  await expect(page.locator('meta[name="text-scale"]')).toHaveAttribute('content', 'scale');
  await expect(page.locator('section[aria-labelledby="faq"]')).toHaveCSS(
    'content-visibility',
    'auto',
  );
  await expect(page.locator('p').first()).toHaveCSS('text-wrap-style', 'pretty');
});
