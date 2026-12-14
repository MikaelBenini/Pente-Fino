import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Etiquetas de cliente (13/12/2026, ADR 0028): criar, pôr no cliente, limitar o bot e o fluxo dela.
async function entrar(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha', { exact: true }).fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}
const semFalhaGrave = async (page: Page) => {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
};

test('etiqueta: do cliente ao bot, e de volta', async ({ page }, info) => {
  // Cada projeto com a sua: os dois usam a mesma conta de demonstração.
  const nome = `VIP ${info.project.name} ${Date.now() % 100_000}`;
  await entrar(page);

  await page.goto('/clientes');
  await page.getByRole('button', { name: /(Criar|Editar) etiquetas/ }).click();
  const gerir = page.getByRole('dialog', { name: 'Etiquetas' });
  await gerir.getByLabel('Nome da etiqueta').fill(nome);
  await gerir.getByRole('button', { name: 'Criar etiqueta' }).click();
  await expect(gerir.getByText(nome, { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('gerir.png') });
  await gerir.getByRole('button', { name: 'Fechar' }).first().click();

  // Na ficha do primeiro cliente da lista (tabela no computador, linhas no celular).
  const clientes = page
    .getByRole('main')
    .locator('tbody button, ul button')
    .filter({ visible: true });
  await clientes.first().click();
  const ficha = page.getByRole('dialog').filter({ has: page.getByLabel('Pôr etiqueta') });
  await ficha.getByLabel('Pôr etiqueta').selectOption({ label: nome });
  await expect(ficha.getByRole('button', { name: `Tirar a etiqueta ${nome}` })).toBeVisible();
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('ficha.png') });
  await ficha.getByRole('button', { name: 'Fechar' }).first().click();
  await page.getByLabel('Etiqueta', { exact: true }).selectOption({ label: nome });
  await expect(clientes).toHaveCount(1);

  // O bot só para ela, na primeira unidade.
  await page.goto('/bot?aba=conexao');
  const quem = page.getByLabel('A quem o bot responde').first();
  await quem.selectOption({ label: 'Só quem tem uma etiqueta' });
  await page.getByLabel('Responder só a quem tem').first().selectOption({ label: nome });
  await expect(page.getByText('1 cliente tem esta etiqueta.')).toBeVisible();
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('bot.png'), fullPage: true });
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
  await quem.selectOption({ label: 'Todos que escreverem' });
  await expect(page.getByText('1 cliente tem esta etiqueta.')).toHaveCount(0);

  // O contrário: todos, menos ela.
  await quem.selectOption({ label: 'Todos, menos quem tem uma etiqueta' });
  await page.getByLabel('Nunca responder a quem tem').first().selectOption({ label: nome });
  await expect(page.getByText(/1 contato tem esta etiqueta e não recebe/)).toBeVisible();
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('exceto.png'), fullPage: true });
  await quem.selectOption({ label: 'Todos que escreverem' });
  await expect(page.getByText(/1 contato tem esta etiqueta/)).toHaveCount(0);

  // O fluxo dela começa igual ao comum e só tem o menu e o teste.
  const escopo = page.getByLabel('Editando').filter({ visible: true });
  await escopo.selectOption({ label: `Fluxo da etiqueta ${nome} (usa o comum)` });
  await expect(page.getByText(/ainda usa o fluxo comum/)).toBeVisible();
  await expect(page.getByRole('tab', { name: '2. Testar' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Conexão/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('fluxo.png') });

  // Apagar: sai do cliente também.
  await page.goto('/clientes');
  await page.getByRole('button', { name: 'Editar etiquetas' }).click();
  await gerir.getByRole('button', { name: `Apagar ${nome}` }).click();
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(gerir.getByText(nome, { exact: true })).toHaveCount(0);
});

test('Conversas: contato sem a etiqueta diz por que o bot está quieto', async ({ page }) => {
  await entrar(page);
  await page.route(/\/api\/conversas(\?.*)?$/, async (rota) => {
    const resposta = await rota.fetch();
    const lista = await resposta.json();
    const c = {
      ...lista.conversas[0],
      clienteId: null,
      cliente: null,
      contatoNome: 'Tia Lúcia',
      conectado: true,
      situacao: 'bot',
      aguardandoDesde: null,
      semEtiqueta: { id: 'x', nome: 'Cliente' },
    };
    await rota.fulfill({ response: resposta, json: { ...lista, aguardando: 0, conversas: [c] } });
  });
  await page.goto('/conversas');
  await page.getByRole('region', { name: 'Recentes' }).getByRole('button').first().click();
  const conversa = page.getByRole('region', { name: 'Conversa com Tia Lúcia' });
  await expect(conversa.getByText(/não foi guardada/)).toBeVisible();
  await expect(
    conversa.getByRole('button', { name: 'Cadastrar e pôr a etiqueta Cliente' }),
  ).toBeVisible();
  await expect(conversa.getByLabel('Responder')).toBeDisabled();
});

test('privacidade: prazo das conversas com confirmação e não cadastrar quem escreve', async ({
  page,
}, info) => {
  await entrar(page);
  // Nada é gravado: a conta de demonstração é dos dois projetos.
  let salvo = { dias: 90, salvarContatos: true };
  await page.route(/\/api\/bot\/privacidade\//, async (rota) => {
    salvo = rota.request().postDataJSON();
    await rota.fulfill({ status: 204 });
  });
  await page.route(/\/api\/bot(\?.*)?$/, async (rota) => {
    const resposta = await rota.fetch();
    const bot = await resposta.json();
    bot.unidades[0].privacidade = salvo;
    await rota.fulfill({ response: resposta, json: bot });
  });
  await page.goto('/bot?aba=conexao');
  const prazo = page.getByLabel('Conversas do WhatsApp e do Direct').first();
  const naoGuardar = 'Não guardar depois da conversa';
  await prazo.selectOption({ label: naoGuardar });
  const modal = page.getByRole('dialog', { name: 'Parar de guardar as conversas?' });
  await expect(modal.getByText(/não dá para recuperar/)).toBeVisible();
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('confirmar.png') });
  await modal.getByRole('button', { name: 'Voltar' }).click();
  await expect(prazo).toHaveValue('90');
  await prazo.selectOption({ label: naoGuardar });
  await modal.getByRole('button', { name: 'Parar de guardar' }).click();
  await expect(page.getByText(/estão desligados nesta unidade/)).toBeVisible();
  await page.getByLabel('Cadastrar em Clientes quem escrever para o bot').first().uncheck();
  await expect(page.getByText(/Só entra em Clientes quem marcar/)).toBeVisible();
  expect(salvo).toEqual({ dias: 0, salvarContatos: false });
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('privacidade.png'), fullPage: true });
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});

test('Conversas: marcar contato pessoal e cadastrar quem não está em Clientes', async ({
  page,
}, info) => {
  await entrar(page);
  let marcou = false;
  await page.route(/\/api\/conversas\/[^/]+\/etiquetar$/, async (rota) => {
    marcou = true;
    await rota.fulfill({ json: { ok: true } });
  });
  await page.route(/\/api\/conversas(\?.*)?$/, async (rota) => {
    const resposta = await rota.fetch();
    const lista = await resposta.json();
    const c = {
      ...lista.conversas[0],
      canal: 'whatsapp',
      instagram: null,
      clienteId: null,
      cliente: null,
      contatoNome: 'Tia Lúcia',
      conectado: true,
      situacao: 'bot',
      aguardandoDesde: null,
      semEtiqueta: null,
      etiquetaPessoal: { id: 'x', nome: 'Pessoal' },
    };
    await rota.fulfill({
      response: resposta,
      json: { ...lista, aguardando: 0, conversas: marcou ? [] : [c] },
    });
  });
  await page.goto('/conversas');
  await page.getByRole('region', { name: 'Recentes' }).getByRole('button').first().click();
  const conversa = page.getByRole('region', { name: 'Conversa com Tia Lúcia' });
  await expect(conversa.getByRole('button', { name: 'Cadastrar em Clientes' })).toBeVisible();
  await semFalhaGrave(page);
  await page.screenshot({ path: info.outputPath('conversa.png') });
  await conversa.getByRole('button', { name: 'É contato pessoal' }).click();
  await page.getByRole('button', { name: 'Apagar e não responder mais' }).click();
  await expect(conversa).toHaveCount(0);
  expect(marcou).toBe(true);
});

test('Bot, Conexão: etiquetas do WhatsApp Business', async ({ page }, info) => {
  await entrar(page);
  // O número conectado e as etiquetas são de mentira: no teste não há WhatsApp de verdade.
  await page.route(/\/api\/bot(\?.*)?$/, async (rota) => {
    const r = await rota.fetch();
    const corpo = await r.json();
    corpo.unidades[0].conexao = { status: 'conectado', numero: '5511900000001', caiuEm: null };
    await rota.fulfill({ response: r, json: corpo });
  });
  let ligada = false;
  await page.route(/\/api\/bot\/etiquetas-whatsapp\//, async (rota) => {
    if (rota.request().method() === 'PUT') {
      ligada = rota.request().postDataJSON().ligada;
      return rota.fulfill({ status: 204 });
    }
    const base = { semNumero: 0, encontrada: true, etiqueta: null };
    return rota.fulfill({
      json: {
        conectado: true,
        etiquetas: [
          {
            ...base,
            id: 'a',
            nome: 'cliente',
            contatos: 12,
            semNumero: 2,
            etiqueta: ligada ? { id: 'x', nome: 'Cliente' } : null,
          },
          { ...base, id: 'b', nome: 'Novo pedido', contatos: 1 },
        ],
      },
    });
  });
  await page.goto('/bot?aba=conexao');
  const grupo = page.getByRole('group', { name: 'Etiquetas do WhatsApp Business' }).first();
  await expect(grupo.getByText('1 contato', { exact: true })).toBeVisible();
  await grupo.getByText('cliente', { exact: true }).click();
  await expect(grupo.getByLabel('cliente', { exact: true })).toBeChecked();
  await expect(grupo.getByText(/entram em Clientes em até um minuto/)).toBeVisible();
  await semFalhaGrave(page);
  await grupo.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('etiquetas-whatsapp.png') });
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});
