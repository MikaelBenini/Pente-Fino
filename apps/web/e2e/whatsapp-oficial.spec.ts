import { expect, test, type Page } from '@playwright/test';

// API oficial do WhatsApp (ADR 0038), com a Meta de teste: escolher, conectar, ver e voltar.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}
const semSobra = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe.configure({ mode: 'serial' });

test('dono liga a unidade pela Meta, vê o gasto e os textos, e volta ao QR Code', async ({
  page,
}) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot?aba=conexao');
  const centro = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('group', { name: 'Como conectar' }) })
    .filter({ hasText: 'Centro' })
    .first();
  // O QR Code continua sendo o de sempre até a pessoa escolher o outro.
  await expect(centro.getByRole('radio', { name: /^QR Code/ })).toBeChecked();
  await expect(centro.getByText('o WhatsApp pode bloquear o número')).toBeVisible();

  await centro.getByRole('radio', { name: /^API oficial da Meta/ }).check();
  await expect(centro.getByText('o WhatsApp pode bloquear o número')).toHaveCount(0);
  await expect(centro.getByRole('button', { name: 'Conectar pelo QR Code' })).toHaveCount(0);
  // Prazos e custo ficam recolhidos abaixo do botão (dono, 15/12/2026), não empilhados acima dele.
  await expect(centro.getByText('O que a Meta cobra')).toBeHidden();
  await centro.getByText('Como funciona: prazos, custos e o que muda').click();
  await expect(centro.getByText('O que a Meta cobra')).toBeVisible();
  await expect(centro.getByText('Até 1 dia')).toBeVisible();
  await expect(centro.getByRole('link', { name: 'Ler o passo a passo na Ajuda' })).toHaveAttribute(
    'href',
    '/ajuda?artigo=whatsapp-api-oficial',
  );
  expect(await semSobra(page)).toBeLessThanOrEqual(0);

  await centro.getByRole('button', { name: 'Conectar com a Meta' }).click();
  const ligada = page
    .getByRole('listitem')
    .filter({ hasText: 'Gasto estimado neste mês' })
    .filter({ hasText: 'Centro' })
    .first();
  await expect(ligada.getByText('Conectado', { exact: true })).toBeVisible();
  await expect(ligada.getByText('R$ 0,00')).toBeVisible();
  await ligada.getByText('Textos dos avisos: todos aprovados pela Meta').click();
  await expect(ligada.getByText('Aprovado').first()).toBeVisible();
  expect(await semSobra(page)).toBeLessThanOrEqual(0);

  // Agendar numa tela do WhatsApp (ADR 0039): fica em Agendamento online, junto com o link.
  await expect(ligada.getByText(/Marcar horário numa tela do WhatsApp: desligada/)).toBeVisible();
  await expect(ligada.getByText(/Avisos para até 1\.000 pessoas por dia/)).toBeVisible();
  await ligada.getByRole('link', { name: 'Agendamento online' }).click();
  await expect(page.getByRole('heading', { name: 'Agendamento online' })).toBeVisible();
  // Fica logo abaixo do link, na primeira seção (o dono não achou a seção separada).
  const bloco = page.getByRole('region', { name: 'Marcar pelo WhatsApp' });
  await expect(bloco).toBeInViewport();
  const daUnidade = bloco.getByRole('listitem').filter({ hasText: 'Centro' });
  // Marcar pela conversa vale também no QR Code (dono, 15/12/2026).
  const conversaQr = bloco
    .getByRole('listitem')
    .filter({ hasText: 'Jardins' })
    .getByRole('checkbox', { name: 'Marcar pela conversa, por mensagens' });
  await expect(conversaQr).toBeChecked();
  await conversaQr.click();
  await expect(conversaQr).toBeEnabled();
  await expect(conversaQr).not.toBeChecked();
  await conversaQr.click();
  await expect(conversaQr).toBeEnabled();
  await expect(conversaQr).toBeChecked();
  const tela = daUnidade.getByRole('checkbox', { name: /Marcar horário numa tela do WhatsApp/ });
  await expect(tela).not.toBeChecked();
  await tela.click();
  await expect(tela).toBeEnabled();
  await expect(tela).toBeChecked();
  await page.reload();
  await expect(tela).toBeChecked();
  expect(await semSobra(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('tela.png'), fullPage: true });
  await tela.click();
  await expect(tela).not.toBeChecked();

  // Empresa sem a verificação da Meta: nada de chave, só o caminho para verificar.
  await page.route('**/bot/conexao/*', async (r) => {
    const resposta = await r.fetch();
    const c = (await resposta.json()) as { oficial?: { tela: { disponivel: boolean } } };
    if (c.oficial) c.oficial.tela.disponivel = false;
    await r.fulfill({ response: resposta, json: c });
  });
  await page.reload();
  await expect(daUnidade.getByText('Aguardando a Meta')).toBeVisible();
  await expect(daUnidade.getByRole('link', { name: 'Pedir a verificação' })).toBeVisible();
  await expect(tela).toHaveCount(0);
  await page.unroute('**/bot/conexao/*');

  await page.goto('/bot?aba=conexao');
  await ligada.getByRole('button', { name: 'Desconectar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click();
  await expect(centro.getByRole('button', { name: 'Conectar pelo QR Code' })).toBeVisible();
});

test('número a mais pela Meta: liga, mostra o gasto dele e volta ao QR Code', async ({ page }) => {
  // Empresa sem a verificação da Meta: o aviso do limite de números aparece antes da janela.
  await page.route(/\/api\/bot\/numeros\/[^/]+$/, async (r) => {
    if (r.request().method() !== 'GET') return r.continue();
    const resposta = await r.fetch();
    await r.fulfill({
      response: resposta,
      json: { ...((await resposta.json()) as object), metaSemVerificacao: true },
    });
  });
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/bot?aba=conexao');
  const bloco = page.getByRole('region', { name: 'Outros números' }).first();
  const nome = `Meta ${test.info().project.name}`;
  await bloco.getByRole('button', { name: 'Pôr outro número' }).click();
  await bloco.getByLabel('Nome do número').fill(nome);
  await bloco.getByRole('button', { name: 'Pôr o número' }).click();
  const numero = bloco.getByRole('listitem').filter({ hasText: nome });
  await expect(numero.getByRole('radio', { name: /^QR Code/ })).toBeChecked();

  await expect(numero.getByText(/ainda não verificou a sua empresa/)).toHaveCount(0);
  await numero.getByRole('radio', { name: /^API oficial da Meta/ }).check();
  await expect(numero.getByText(/ainda não verificou a sua empresa/)).toBeVisible();
  await expect(numero.getByRole('button', { name: 'Conectar pelo QR Code' })).toHaveCount(0);
  await numero.getByRole('button', { name: 'Conectar com a Meta' }).click();
  await expect(numero.getByText('Conectado', { exact: true })).toBeVisible();
  await expect(numero.getByText(/Gasto estimado neste mês/)).toBeVisible();
  // A tela de agendamento é só do número principal.
  await expect(numero.getByText(/Marcar horário numa tela do WhatsApp/)).toHaveCount(0);
  expect(await semSobra(page)).toBeLessThanOrEqual(0);

  await numero.getByRole('button', { name: 'Voltar para o QR Code' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Voltar para o QR Code' }).click();
  await expect(numero.getByRole('button', { name: 'Conectar pelo QR Code' })).toBeVisible();

  await numero.getByRole('button', { name: 'Tirar o número' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Tirar o número' }).click();
  await expect(numero).toHaveCount(0);
});
