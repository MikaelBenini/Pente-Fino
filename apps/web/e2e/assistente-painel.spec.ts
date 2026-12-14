import type { AlteracaoDoAssistente } from '@pente-fino/shared';
import { expect, type Page, test } from '@playwright/test';

// Assistente do painel (IA5, ADR 0027): as respostas do servidor são falsas aqui (a regra e a
// permissão são testadas na API); a tela mostra o antes e o depois e só grava no botão.
const proposta: AlteracaoDoAssistente = {
  id: '11111111-1111-4111-8111-111111111111',
  tipo: 'preco',
  resumo: 'Mudar o preço de Corte · Centro',
  linhas: [{ rotulo: 'Corte · Centro', antes: 'R$ 50,00', depois: 'R$ 55,00' }],
  reforcada: true,
  estado: 'pendente',
  criadoEm: '2026-12-12T12:00:00.000Z',
  quem: 'Dono',
  minha: true,
  desfazivel: true,
};

async function entrar(page: Page, usuario: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(`${usuario}@demo.pentefino.dev`);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
}

const botao = (page: Page) =>
  page.getByRole('button', { name: 'Perguntar ao assistente' }).filter({ visible: true });

test('pergunta, confere o antes e depois, confirma e desfaz', async ({ page }, info) => {
  const acoes: { acao: string; conferido: unknown }[] = [];
  await page.route('**/api/assistente-painel', (r) =>
    r.fulfill({ json: { disponivel: true, motivo: null, alteracoes: [] } }),
  );
  await page.route('**/api/assistente-painel/perguntas', (r) =>
    r.fulfill({
      json: {
        texto: 'O corte custa R$ 50,00 no Centro. A proposta está na tela para você confirmar.',
        propostas: [proposta],
        atalhos: [],
      },
    }),
  );
  await page.route('**/api/assistente-painel/alteracoes/**', (r) => {
    const acao = r.request().url().split('/').at(-1)!;
    const { conferido } = r.request().postDataJSON() as { conferido: boolean };
    acoes.push({ acao, conferido });
    return r.fulfill({
      json: { ...proposta, estado: acao === 'desfazer' ? 'desfeita' : 'feita' },
    });
  });
  await entrar(page, 'dono');
  // No celular, a logo não fica embaixo da busca (cinco ícones não cabiam).
  if (info.project.name === 'celular') {
    const logo = (await page
      .locator('header a[href="/app"]')
      .filter({ visible: true })
      .boundingBox())!;
    const busca = (await page
      .getByRole('button', { name: 'Procurar' })
      .filter({ visible: true })
      .boundingBox())!;
    expect(logo.width).toBeGreaterThanOrEqual(40);
    expect(logo.x + logo.width).toBeLessThanOrEqual(busca.x);
  }
  await botao(page).click();
  const painel = page.getByRole('dialog', { name: 'Assistente' });
  await expect(painel).toBeVisible();

  await painel.getByLabel('Sua pergunta').fill('Aumente o corte para 55 reais');
  await painel.getByLabel('Sua pergunta').press('Enter');
  const quadro = painel.getByRole('region', { name: proposta.resumo });
  await expect(quadro).toContainText('R$ 50,00');
  await expect(quadro).toContainText('R$ 55,00');
  // Mexe em dinheiro: sem marcar que conferiu, o botão não funciona.
  await expect(quadro.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  expect(acoes).toEqual([]);
  await quadro.getByLabel('Conferi tudo').check();
  await quadro.getByRole('button', { name: 'Confirmar' }).click();
  await expect(quadro.getByRole('status')).toHaveText('Feito');

  await quadro.getByLabel('Conferi tudo').check();
  await quadro.getByRole('button', { name: 'Desfazer' }).click();
  await expect(quadro.getByRole('status')).toContainText('Desfeito');
  expect(acoes).toEqual([
    { acao: 'confirmar', conferido: true },
    { acao: 'desfazer', conferido: true },
  ]);
  // O painel cabe na tela, sem rolagem para o lado.
  const caixa = (await painel.boundingBox())!;
  expect(caixa.x).toBeGreaterThanOrEqual(0);
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('sem resposta, a pergunta volta para o campo com o motivo', async ({ page }) => {
  await page.route('**/api/assistente-painel', (r) =>
    r.fulfill({ json: { disponivel: true, motivo: null, alteracoes: [] } }),
  );
  await page.route('**/api/assistente-painel/perguntas', (r) =>
    r.fulfill({
      status: 503,
      json: { erro: { codigo: 'indisponivel', mensagem: 'A IA não respondeu. Tente de novo.' } },
    }),
  );
  await entrar(page, 'dono');
  await botao(page).click();
  const campo = page.getByLabel('Sua pergunta');
  await campo.fill('Como está o mês?');
  await campo.press('Enter');
  await expect(page.getByText('A IA não respondeu. Tente de novo.')).toBeVisible();
  await expect(campo).toHaveValue('Como está o mês?');
});

test('desligado (o padrão), o botão não aparece', async ({ page }) => {
  const resposta = page.waitForResponse('**/api/assistente-painel');
  await entrar(page, 'dono');
  expect(await (await resposta).json()).toMatchObject({ disponivel: false });
  await expect(botao(page)).toHaveCount(0);
});

test('leva à tela certa, conecta o Google direto e manda o convite', async ({ page }, info) => {
  const convite: AlteracaoDoAssistente = {
    ...proposta,
    tipo: 'convite',
    resumo: 'Convidar Bia para a equipe',
    linhas: [{ rotulo: 'Bia · bia@exemplo.test', antes: null, depois: 'recepção em Centro' }],
    desfazivel: false,
  };
  let telas: string[] = [];
  await page.route('**/api/assistente-painel', (r) =>
    r.fulfill({ json: { disponivel: true, motivo: null, alteracoes: [] } }),
  );
  await page.route('**/api/assistente-painel/perguntas', (r) => {
    telas = (r.request().postDataJSON() as { telas: string[] }).telas;
    return r.fulfill({
      json: {
        texto: 'Toque para conectar. O convite está na tela.',
        propostas: [convite],
        atalhos: [
          {
            id: 'agenda_google',
            rotulo: 'Conectar a Agenda Google',
            rota: '/perfil?aba=integracoes',
          },
          { id: 'whatsapp', rotulo: 'Conectar o WhatsApp', rota: '/bot?aba=conexao' },
        ],
      },
    });
  });
  await page.route('**/api/assistente-painel/alteracoes/**', (r) =>
    r.fulfill({
      json: {
        ...convite,
        estado: 'feita',
        link: { rotulo: 'Mandar o convite pelo WhatsApp', url: 'https://wa.me/?text=oi' },
      },
    }),
  );
  await page.route('**/api/me/agenda-google', (r) =>
    r.fulfill({ json: { disponivel: true, conectada: null } }),
  );
  await page.route('**/api/me/agenda-google/entrar', (r) =>
    r.fulfill({ json: { url: '/ajuda?do=google' } }),
  );
  await entrar(page, 'dono');
  await botao(page).click();
  const painel = page.getByRole('dialog', { name: 'Assistente' });
  await painel.getByLabel('Sua pergunta').fill('quero conectar o google e convidar a Bia');
  await painel.getByLabel('Sua pergunta').press('Enter');
  const quadro = painel.getByRole('region', { name: convite.resumo });
  await expect(quadro.getByText(/não dá para desfazer/)).toBeVisible();
  expect(telas).toContain('bot');
  await page.screenshot({ path: info.outputPath('convite.png') });
  await quadro.getByLabel('Conferi tudo').check();
  await quadro.getByRole('button', { name: 'Confirmar' }).click();
  await expect(quadro.getByRole('link', { name: /convite pelo WhatsApp/ })).toHaveAttribute(
    'href',
    'https://wa.me/?text=oi',
  );
  await expect(quadro.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);

  await painel.getByRole('button', { name: 'Conectar o WhatsApp' }).click();
  await page.waitForURL('**/bot?aba=conexao');
  await expect(painel).toBeHidden();
  // A conversa continua ao trocar de tela.
  await botao(page).click();
  await painel.getByRole('button', { name: 'Conectar a Agenda Google' }).click();
  await page.waitForURL('**/ajuda?do=google');
});
