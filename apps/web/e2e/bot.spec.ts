import { expect, test, type Page } from '@playwright/test';

// Etapa 10A: construtor do menu, simulador, publicação e versão anterior.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}
const visivel = <T extends { filter: (o: { visible: boolean }) => T }>(l: T) =>
  l.filter({ visible: true });

test.describe.configure({ mode: 'serial' });

test('dono conversa com o bot no simulador', async ({ page }) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  await expect(
    visivel(page.getByRole('heading', { name: 'Bot do WhatsApp', level: 1 })),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Testar' }).click();
  await visivel(page.getByLabel('Mensagem do cliente')).fill('oi');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  const conversa = visivel(page.getByRole('log', { name: 'Conversa de teste' }));
  await expect(conversa).toContainText('Olá, João!');
  await expect(conversa).toContainText('Como posso ajudar?');
  await visivel(page.getByRole('button', { name: '2: Ver preços' })).click();
  await expect(conversa).toContainText('Nossos preços:');
  await expect(conversa).toContainText('R$');
  // Marcar pela conversa: a sessão volta com o passo "canal" e depois "servico" (antes dava erro).
  await visivel(page.getByRole('button', { name: 'Recomeçar conversa' })).click();
  await visivel(page.getByLabel('Mensagem do cliente')).fill('oi');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await visivel(page.getByRole('button', { name: '1: Agendar horário' })).click();
  await visivel(page.getByRole('button', { name: '1: Por aqui, na conversa' })).click();
  await expect(conversa).toContainText('Qual serviço você quer?');
  await expect(page.getByText('Confira os campos destacados.')).toHaveCount(0);
});

test('dono edita, testa o rascunho, publica e volta à versão anterior', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'edição feita no computador');
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  // O menu abre no fluxo (ADR 0025); este teste usa a lista.
  await visivel(page.getByRole('radio', { name: 'Lista' })).click();
  await visivel(page.getByRole('button', { name: 'Adicionar opção' }))
    .first()
    .click();
  const nome = visivel(page.getByLabel('Nome na lista')).last();
  await nome.fill('Conhecer o clube');
  // Sem resposta, não publica.
  await expect(visivel(page.getByText('Corrija antes de publicar:'))).toBeVisible();
  await expect(visivel(page.getByRole('button', { name: 'Publicar' }))).toBeDisabled();
  await visivel(page.getByLabel('Resposta', { exact: true }))
    .nth(5)
    .fill('Corte ilimitado por R$ 99,90 ao mês.');
  await expect(visivel(page.getByText('Corrija antes de publicar:'))).toHaveCount(0);
  await visivel(page.getByRole('button', { name: 'Salvar rascunho' })).click();
  await expect(visivel(page.getByText('Rascunho salvo.'))).toBeVisible();

  await page.getByRole('tab', { name: 'Testar' }).click();
  // O teste abre no menu publicado (auditoria de 04/12/2026); o rascunho é escolha.
  await visivel(page.getByLabel('Testar', { exact: true })).selectOption('rascunho');
  await visivel(page.getByLabel('Mensagem do cliente')).fill('oi');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await expect(visivel(page.getByRole('log', { name: 'Conversa de teste' }))).toContainText(
    '6. Conhecer o clube',
  );

  // Abas reorganizadas em 16/11/2026: Respostas → Menu e palavras-chave.
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Menu e palavras-chave' }).click();
  await visivel(page.getByRole('button', { name: 'Publicar' })).click();
  await expect(visivel(page.getByText('Este é o menu que o bot usa.'))).toBeVisible();
  await visivel(page.getByRole('button', { name: 'Voltar à versão anterior' })).click();
  await visivel(
    page.getByRole('dialog').getByRole('button', { name: 'Usar a versão anterior' }),
  ).click();
  await expect(visivel(page.getByText('Versão anterior publicada.'))).toBeVisible();
  await expect(visivel(page.getByLabel('Nome na lista'))).toHaveCount(5);
});

// ADR 0025: o menu como fluxo. Tocar edita; o desenho acompanha; "Testar daqui" vai até a opção.
test('dono edita pelo fluxo e testa a partir da opção', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'edição feita no computador');
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  await visivel(page.getByRole('button', { name: 'Adicionar opção no menu principal' })).click();
  const painel = page.getByRole('complementary', { name: 'Editar o bloco escolhido' });
  await expect(painel.getByLabel('Nome na lista')).toBeFocused();
  await painel.getByLabel('Nome na lista').fill('Tabela completa');
  // Sem resposta nem ação, o bloco avisa e não publica.
  await expect(painel.getByText('Escreva a resposta ou escolha o que a opção faz.')).toBeVisible();
  await painel.getByText('Mostrar os preços', { exact: true }).click();
  await expect(visivel(page.getByRole('button', { name: /^6\. Tabela completa/ }))).toContainText(
    'manda a tabela de preços',
  );
  await painel.getByRole('button', { name: 'Testar daqui' }).click();
  const conversa = visivel(page.getByRole('log', { name: 'Conversa de teste' }));
  await expect(conversa).toContainText('6. Tabela completa');
  await expect(conversa).toContainText('R$');

  // Volta ao menu publicado: descarta o rascunho que o "Testar daqui" salvou.
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Menu e palavras-chave' }).click();
  await visivel(page.getByRole('button', { name: 'Descartar alterações' })).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(visivel(page.getByText('Este é o menu que o bot usa.'))).toBeVisible();
});

test('dono anexa um PDF e cria uma pergunta que guarda na ficha (etapa 3)', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'edição feita no computador');
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  const painel = page.getByRole('complementary', { name: 'Editar o bloco escolhido' });

  // Foto ou PDF junto da resposta: o bloco diz que vai com o arquivo.
  await visivel(page.getByRole('button', { name: 'Adicionar opção no menu principal' })).click();
  await painel.getByLabel('Nome na lista').fill('Cardápio');
  await painel.getByLabel('Resposta').fill('Segue o cardápio:');
  await painel.getByLabel('Anexar foto ou PDF').setInputFiles({
    name: 'Cardápio de Natal.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%teste\n'),
  });
  await expect(painel.getByText('Cardápio de Natal.pdf')).toBeVisible();
  await expect(visivel(page.getByRole('button', { name: /^6\. Cardápio/ }))).toContainText(
    'com PDF',
  );

  // Perguntar e guardar: o bot pergunta, confere e (no WhatsApp) grava na ficha.
  await visivel(page.getByRole('button', { name: 'Adicionar opção no menu principal' })).click();
  await painel.getByLabel('Nome na lista').fill('Receber novidades');
  await painel.getByText('Perguntar e guardar', { exact: true }).click();
  await painel.getByLabel('O que guardar').selectOption('email');
  await expect(painel.getByText('Escreva a pergunta que o bot faz.')).toBeVisible();
  await painel.getByLabel('Pergunta que o bot faz').fill('Qual o seu e-mail?');
  await expect(visivel(page.getByRole('button', { name: /^7\. Receber novidades/ }))).toContainText(
    'pergunta e guarda: e-mail',
  );
  await painel.getByRole('button', { name: 'Testar daqui' }).click();
  const conversa = visivel(page.getByRole('log', { name: 'Conversa de teste' }));
  await expect(conversa).toContainText('Qual o seu e-mail?');
  await visivel(page.getByLabel('Mensagem do cliente')).fill('ana@gmail');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await expect(conversa).toContainText('parece incompleto');
  await visivel(page.getByLabel('Mensagem do cliente')).fill('ana@gmail.com');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await expect(conversa).toContainText(
    'guardaria na ficha do cliente: Receber novidades: ana@gmail.com',
  );
  await visivel(page.getByLabel('Mensagem do cliente')).fill('0');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await visivel(page.getByLabel('Mensagem do cliente')).fill('6');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  await expect(conversa).toContainText('📄 Cardápio de Natal.pdf');

  // Volta ao menu publicado: descarta o rascunho que o "Testar daqui" salvou.
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Menu e palavras-chave' }).click();
  await visivel(page.getByRole('button', { name: 'Descartar alterações' })).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(visivel(page.getByText('Este é o menu que o bot usa.'))).toBeVisible();
});

test('no celular, tocar numa opção do fluxo abre a edição numa janela', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'janela é do celular');
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  await visivel(page.getByRole('button', { name: /^2\. Ver preços/ })).click();
  const janela = page.getByRole('dialog', { name: 'Opção' });
  await expect(janela.getByLabel('Nome na lista')).toHaveValue('Ver preços');
  await janela.getByRole('button', { name: 'Pronto' }).click();
  await expect(janela).toBeHidden();
});

test('gestor vê e testa, mas não edita o menu', async ({ page }) => {
  await entrar(page, 'gestor@demo.pentefino.dev');
  await page.goto('/bot');
  await expect(
    visivel(page.getByText('Só o dono edita o menu. Você pode ver e testar como o bot responde.')),
  ).toBeVisible();
  // No fluxo, os balões ficam só para ver.
  await expect(
    visivel(page.getByRole('button', { name: /^Menu principal, depois das boas-vindas/ })),
  ).toBeDisabled();
  // O menu abre no fluxo (ADR 0025); este teste usa a lista.
  await visivel(page.getByRole('radio', { name: 'Lista' })).click();
  await expect(visivel(page.getByLabel('Nome na lista')).first()).toBeDisabled();
  await expect(visivel(page.getByRole('button', { name: 'Publicar' }))).toHaveCount(0);
});

test('tela do bot não rola para o lado', async ({ page }) => {
  await entrar(page, 'gestor@demo.pentefino.dev');
  await page.goto('/bot');
  // O fluxo (a visão que abre) também cabe na tela do celular.
  await expect(visivel(page.getByText('Menu principal, depois das boas-vindas'))).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});

test('dono conecta o WhatsApp pelo QR Code e desconecta', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'conexão é da conta: um projeto basta');
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot?aba=conexao');
  await expect(visivel(page.getByRole('tab', { name: 'Conexão' }))).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // O cartão da unidade (os avisos do alto também citam o Centro).
  const centro = visivel(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Centro' })
      .filter({
        has: page.getByRole('button', {
          name: /Conectar pelo QR Code|Reconectar|Gerar outro QR Code/,
        }),
      }),
  ).first();
  await centro
    .getByRole('button', { name: /Conectar pelo QR Code|Reconectar|Gerar outro QR Code/ })
    .click();
  const qr = centro.getByAltText(/QR Code para conectar o WhatsApp/);
  await expect(qr).toBeVisible();
  await expect(centro.getByText('Aparelhos conectados')).toBeVisible();
  await expect(centro.getByText(/WhatsApp de teste/)).toBeVisible();
  await centro.getByRole('button', { name: 'Desconectar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click();
  await expect(qr).toHaveCount(0);
  await expect(centro.getByText('Desconectado')).toBeVisible();
});

test('automações: o dono vê os números do mês e o que liga; o gestor só vê', async ({ page }) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot');
  await page.getByRole('tab', { name: '3. Automáticas' }).click();
  await page.getByRole('tab', { name: 'Retorno, aniversário e clube' }).click();
  await expect(
    page.getByLabel('Convidar para voltar quem passou do tempo de costume'),
  ).toBeVisible();
  await expect(page.getByLabel('Mandar parabéns no aniversário')).toBeVisible();
  const tabela = page.getByRole('table', { name: 'Resultado das automações no mês' });
  await expect(tabela).toContainText('Convite de retorno');
  await expect(tabela).toContainText('Lembrete do horário');
  await expect(page.getByRole('button', { name: 'Salvar automações' })).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});

test('QR Code que expira sem leitura: gera outro sozinho, sem "a conexão caiu"', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'conexão é da conta: um projeto basta');
  // O serviço do WhatsApp simulado: o 1º QR expira (desconectado) e o pedido seguinte traz outro.
  const qr = (n: number) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text y="9">${n}</text></svg>`)}`;
  let pedidos = 0;
  let consultas = 0;
  const caiuAntes = '2026-11-20T12:00:00.000Z';
  await page.route('**/api/bot/conexao/*', (r) => {
    if (r.request().method() === 'POST') {
      pedidos++;
      return r.fulfill({
        json: { status: 'aguardando_qr', numero: null, caiuEm: caiuAntes, qr: qr(pedidos) },
      });
    }
    consultas++;
    // Depois do 1º QR, a sessão fecha uma vez (expirou); depois do 2º, segue aguardando.
    const expirou = pedidos === 1 && consultas >= 2;
    return r.fulfill({
      json: expirou
        ? { status: 'desconectado', numero: null, caiuEm: caiuAntes, qr: null }
        : { status: 'aguardando_qr', numero: null, caiuEm: caiuAntes, qr: qr(pedidos) },
    });
  });
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot?aba=conexao');
  const centro = visivel(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Centro' })
      .filter({
        has: page.getByRole('button', {
          name: /Conectar pelo QR Code|Reconectar|Gerar outro QR Code/,
        }),
      }),
  ).first();
  await centro
    .getByRole('button', { name: /Conectar pelo QR Code|Reconectar|Gerar outro QR Code/ })
    .click();
  await expect(centro.getByText('O QR Code expirou e já geramos outro. Leia este.')).toBeVisible({
    timeout: 20_000,
  });
  expect(pedidos).toBe(2);
  await expect(centro.getByAltText(/QR Code para conectar o WhatsApp/)).toBeVisible();
  await expect(centro.getByText(/A conexão caiu/)).toHaveCount(0);
});

// Vários números na unidade (ADR 0042): o número a mais aparece abaixo do principal, com o próprio
// QR Code, e pôr outro mostra o preço antes de confirmar.
test('números a mais no cartão da unidade', async ({ page }, info) => {
  const qr = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>')}`;
  const vendas = {
    id: '00000000-0000-4000-8000-000000000042',
    nome: 'Vendas',
    principal: false,
    status: 'desconectado',
    numero: null,
    caiuEm: null,
    tipo: 'qr',
  };
  let conectou = false;
  await page.route('**/api/bot/numeros/**', (r) => {
    const url = r.request().url();
    if (url.endsWith('/conectar'))
      return r.fulfill({
        json: { ...vendas, status: 'aguardando_qr', qr, erro: null, teste: true },
      });
    if (url.endsWith(vendas.id)) {
      conectou = true;
      return r.fulfill({
        json: { ...vendas, status: 'aguardando_qr', qr, erro: null, teste: true },
      });
    }
    return r.fulfill({
      json: {
        unidadeId: url.split('/').at(-1),
        numeros: [
          {
            ...vendas,
            id: '00000000-0000-4000-8000-000000000001',
            nome: 'Principal',
            principal: true,
          },
          vendas,
        ],
        maximo: 5,
        precoCada: 1000,
        ciclo: 'mensal',
        bloqueio: null,
<<<<<<< HEAD
        metaSemVerificacao: false,
=======
>>>>>>> origin/main
      },
    });
  });
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot?aba=conexao');
  const bloco = visivel(page.getByRole('region', { name: 'Outros números' })).first();
  await expect(bloco).toContainText('Vendas');
  await expect(bloco).toContainText('Nenhum número conectado');
  await expect(bloco).toContainText('saem só pelo número principal');

  await bloco.getByRole('button', { name: 'Pôr outro número' }).click();
  await expect(bloco.getByLabel('Nome do número')).toBeFocused();
  await expect(bloco).toContainText('Soma R$ 10,00 por mês na assinatura');
  await expect(bloco.getByRole('button', { name: 'Pôr o número' })).toBeDisabled();
  await bloco.getByRole('button', { name: 'Cancelar' }).click();

  await bloco.getByRole('button', { name: 'Conectar pelo QR Code' }).click();
  await expect(
    bloco.getByRole('img', { name: 'QR Code para conectar o número Vendas' }),
  ).toBeVisible();
  await expect(bloco).toContainText('Use o celular do número Vendas');
  await expect.poll(() => conectou).toBe(true);
  await bloco.screenshot({ path: info.outputPath('outros-numeros.png') });
});
