import { expect, test, type Page } from '@playwright/test';

// Etapa 10.1: quem pede atendente aparece em Conversas, com aviso em qualquer tela.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}

test('recepção vê o aviso, abre a conversa de quem pediu atendente e lê as mensagens', async ({
  page,
}) => {
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  const aviso = page.getByRole('status').filter({ hasText: 'esperando resposta' });
  await expect(aviso).toContainText('1 cliente está esperando resposta');
  await aviso.getByRole('link', { name: 'Abrir conversas' }).click();
  await expect(page).toHaveURL(/\/conversas$/);
  await expect(aviso).toHaveCount(0);

  const esperando = page.getByRole('region', { name: 'Esperando atendente (1)' });
  await esperando.getByRole('button').first().click();
  const conversa = page.getByRole('region', { name: /^Conversa com / });
  await expect(conversa.getByRole('list', { name: 'Mensagens do WhatsApp' })).toContainText(
    'pacote de noivo',
  );
  // O WhatsApp da demonstração está desconectado: a tela avisa e não deixa enviar.
  await expect(page.getByText(/não está\s+conectado/)).toBeVisible();
  await expect(conversa.getByLabel('Responder')).toBeDisabled();
  await expect(conversa.getByRole('button', { name: 'Devolver ao bot' })).toBeVisible();

  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);

  // "Agendar" abre a Agenda com o novo agendamento já com o cliente da conversa.
  await conversa.getByRole('link', { name: 'Agendar' }).click();
  await expect(page).toHaveURL(/\/agenda\?agendar=/);
  const novo = page.getByRole('dialog', { name: 'Novo agendamento' });
  await expect(novo).toBeVisible();
  await novo.getByRole('button', { name: 'Fechar' }).first().click();
  await page.goBack();
  // No celular a conversa volta aberta; no computador, abre de novo pela lista.
  if (!(await conversa.isVisible())) await esperando.getByRole('button').first().click();

  // "Ver cliente" abre a ficha por cima da conversa, sem sair dela (08/12/2026), e sem repetir
  // a conversa do WhatsApp, que já está aberta atrás.
  const nome = (await conversa.getByRole('heading', { level: 2 }).textContent())!.trim();
  await conversa.getByRole('button', { name: 'Ver cliente' }).click();
  const ficha = page.getByRole('dialog', { name: nome });
  await expect(ficha.getByRole('tab', { name: 'Histórico' })).toBeVisible();
  // O seed tem nomes repetidos: em Clientes, a busca vai pelo telefone deste cliente.
  const telefone = (await ficha
    .getByRole('paragraph')
    .filter({ hasText: 'Telefone:' })
    .first()
    .textContent())!.replace(/\D/g, '');
  await expect(ficha.getByRole('button', { name: 'Mandar mensagem' })).toHaveCount(0);
  await ficha.getByRole('button', { name: 'Fechar' }).first().click();
  await expect(page).toHaveURL(/\/conversas$/);
  await expect(conversa).toBeVisible();

  // Em Clientes, "Mandar mensagem" explica por que o bot não envia agora (WhatsApp
  // desconectado) e oferece o link com o texto pronto.
  await page.goto('/clientes');
  await page.getByLabel('Buscar').fill(telefone);
  await page.getByRole('button', { name: nome }).first().click();
  await page.getByRole('button', { name: 'Mandar mensagem' }).click();
  const janela = page.getByRole('dialog', { name: /^Mensagem para / });
  await expect(janela.getByText(/está desconectado/)).toBeVisible();
  await expect(
    janela.getByRole('button', { name: /Enviar pelo WhatsApp da Centro/ }),
  ).toBeDisabled();
  await expect(janela.getByRole('link', { name: 'Abrir no meu WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/55\d+\?text=Ol%C3%A1%2C/,
  );
});

test('dono também tem Conversas e Caixa do dia, com o menu em bolinhas', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'seções do menu lateral só no computador');
  await entrar(page, 'dono@demo.pentefino.dev');
  const menu = page.getByRole('navigation', { name: 'Menu principal' });
  // Abas no topo (04/12/2026): as telas do grupo atual embaixo; a aba mostra quem espera atendente.
  await expect(menu.getByRole('list', { name: 'Lançar o dia' })).toContainText('Caixa do dia');
  const aba = menu.getByRole('link', { name: /Atendimento/ });
  await expect(aba.getByLabel('1 esperando atendente')).toBeVisible();
  await aba.click();
  await expect(menu.getByRole('list', { name: 'Atendimento' })).toContainText('Conversas do bot');
});

test('recepção assume uma conversa do bot e devolve; avisos ligam e desligam neste aparelho', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'muda o estado da demonstração: um projeto basta');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('recepcao.centro@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/agenda/);
  await page.goto('/conversas');

  const abrirAvisos = () => page.locator('summary', { hasText: 'Avisos neste aparelho' }).click();
  await abrirAvisos();
  const avisos = page.getByRole('group', { name: 'Avisos neste aparelho' });
  const som = avisos.getByLabel('Tocar som');
  await expect(som).toBeChecked();
  await som.uncheck();
  await page.reload();
  await abrirAvisos();
  await expect(
    page.getByRole('group', { name: 'Avisos neste aparelho' }).getByLabel('Tocar som'),
  ).not.toBeChecked();

  await page.getByRole('region', { name: 'Recentes' }).getByRole('button').first().click();
  const conversa = page.getByRole('region', { name: /^Conversa com / });
  await conversa.getByRole('button', { name: 'Assumir conversa' }).click();
  // Estado claro, com o motivo e o histórico (testes de 19/11/2026).
  await expect(conversa.getByText('Em atendimento humano · bot pausado')).toBeVisible();
  await expect(
    conversa.getByText(/Por que o bot está pausado:.*Assumiu pelo painel/),
  ).toBeVisible();
  await conversa.getByRole('button', { name: 'Devolver ao bot' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Devolver ao bot' }).click();
  await expect(conversa.getByText('Estado gravado agora: Bot respondendo.')).toBeVisible();
  await conversa.getByText(/^Histórico do estado/).click();
  await expect(conversa.getByText('Devolveu ao bot pelo painel').first()).toBeVisible();
  // A demonstração não tem WhatsApp conectado: o selo diz a verdade (painel A6).
  await expect(conversa.getByText('Bot parado: WhatsApp desconectado')).toBeVisible();
});

// 13/12/2026: no Direct, o botão só existe com o bot ligado no Instagram.
for (const botModo of ['sempre', 'desligado'] as const)
  test(`Direct com o bot ${botModo}: devolver ao bot ${botModo === 'sempre' ? 'aparece' : 'não aparece'}`, async ({
    page,
  }) => {
    await entrar(page, 'recepcao.centro@demo.pentefino.dev');
    await page.route(/\/api\/conversas(\?.*)?$/, async (rota) => {
      const resposta = await rota.fetch();
      const lista = await resposta.json();
      const c = {
        ...lista.conversas[0],
        canal: 'instagram',
        contatoNome: 'cliente.teste',
        conectado: true,
        situacao: 'atendimento',
        aguardandoDesde: null,
        instagram: { podeResponder: true, motivo: null, botModo },
      };
      await rota.fulfill({
        response: resposta,
        json: { ...lista, instagram: true, aguardando: 0, conversas: [c] },
      });
    });
    await page.goto('/conversas');
    await page.getByRole('region', { name: 'Recentes' }).getByRole('button').first().click();
    const conversa = page.getByRole('region', { name: /^Conversa com / });
    await expect(conversa.getByLabel('Responder')).toBeEnabled();
    const devolver = conversa.getByRole('button', { name: 'Devolver ao bot' });
    if (botModo === 'desligado') return expect(devolver).toHaveCount(0);
    await devolver.click();
    await expect(page.getByRole('dialog')).toContainText('o cliente não recebe aviso');
  });

test('vários números: cada conversa diz o número dela, e o filtro pede só as de um', async ({
  page,
}) => {
  const vendas = '00000000-0000-4000-8000-000000000042';
  let pedido = '';
  await page.route(/\/api\/conversas(\?.*)?$/, async (r) => {
    const url = new URL(r.request().url());
    // O número é de mentira: a API de verdade recebe o pedido sem ele.
    if (url.searchParams.has('numero')) pedido = url.searchParams.get('numero')!;
    url.searchParams.delete('numero');
    const resposta = await r.fetch({ url: url.toString() });
    const lista = (await resposta.json()) as {
      conversas: { unidadeId: string; canal: string; numero?: unknown }[];
      numeros?: unknown[];
    };
    // Antes do login (ou num erro), a resposta não é a lista: segue como veio.
    if (!Array.isArray(lista.conversas)) return r.fulfill({ response: resposta });
    const unidadeId = lista.conversas[0]?.unidadeId ?? '';
    await r.fulfill({
      response: resposta,
      json: {
        ...lista,
        numeros: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            unidadeId,
            nome: 'Principal',
            principal: true,
          },
          { id: vendas, unidadeId, nome: 'Vendas', principal: false },
        ],
        conversas: lista.conversas.map((c) =>
          c.canal === 'whatsapp' ? { ...c, numero: { id: vendas, nome: 'Vendas' } } : c,
        ),
      },
    });
  });
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  await page.goto('/conversas');
  const lista = page.getByRole('navigation', { name: 'Conversas' });
  await expect(lista.getByText('Número Vendas').first()).toBeVisible();
  await page.getByLabel('Número').selectOption({ label: 'Vendas' });
  await expect.poll(() => pedido).toBe(vendas);
  await lista.getByRole('button').first().click();
  await expect(page.getByRole('region', { name: /^Conversa com / })).toContainText(
    'pelo número Vendas',
  );
});
