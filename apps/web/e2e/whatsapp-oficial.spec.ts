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

  // Agendar numa tela do WhatsApp (ADR 0039): desligada até o dono ligar.
  const tela = ligada.getByRole('checkbox', { name: /Marcar horário numa tela do WhatsApp/ });
  await expect(tela).not.toBeChecked();
  await tela.click();
  await expect(tela).toBeEnabled();
  await expect(tela).toBeChecked();
  await page.reload();
  await expect(tela).toBeChecked();
  await page.screenshot({ path: test.info().outputPath('tela.png'), fullPage: true });
  await tela.click();
  await expect(tela).not.toBeChecked();

  await ligada.getByRole('button', { name: 'Desconectar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desconectar' }).click();
  await expect(centro.getByRole('button', { name: 'Conectar pelo QR Code' })).toBeVisible();
});
