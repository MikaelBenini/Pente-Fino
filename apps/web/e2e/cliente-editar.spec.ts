import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Pedido do dono em 13/11: o cliente que chega pelo bot vem só com nome e WhatsApp; a ficha passa
// a ter "Editar dados" para completar, por exemplo, o aniversário.
async function entrar(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}

test('ficha do cliente: editar os dados e pôr o aniversário', async ({ page }) => {
  await entrar(page);
  await page.goto('/clientes');
  const nome = `Cliente Bot ${Date.now().toString(36)}`;
  await page.getByRole('button', { name: /Novo cliente/ }).click();
  const novo = page.getByRole('dialog', { name: 'Novo cliente' });
  await novo.getByLabel('Nome').fill(nome);
  await novo.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(novo).toBeHidden();

  await page.getByLabel(/Buscar/).fill(nome);
  await page.getByRole('button', { name: nome }).click();
  const ficha = page.getByRole('dialog', { name: nome });
  await expect(ficha.getByText('Aniversário')).toBeVisible();
  await ficha.getByRole('button', { name: 'Editar dados' }).click();

  const editar = page.getByRole('dialog', { name: `Editar ${nome}` });
  await editar.getByLabel(/Aniversário/).fill('1990-05-12');
  await editar.getByLabel('E-mail (opcional)').fill('cliente.bot@exemplo.com.br');
  await editar.getByRole('button', { name: 'Salvar dados' }).click();
  await expect(editar).toBeHidden();
  await expect(ficha.getByText('12/05')).toBeVisible();
});

test('ficha do cliente por seções: a anotação fica ao trocar, e apagar pede confirmação', async ({
  page,
}) => {
  await entrar(page);
  await page.goto('/clientes');
  const nome = `Cliente Secoes ${Date.now().toString(36)}`;
  await page.getByRole('button', { name: /Novo cliente/ }).click();
  const novo = page.getByRole('dialog', { name: 'Novo cliente' });
  await novo.getByLabel('Nome').fill(nome);
  await novo.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(novo).toBeHidden();
  await page.getByLabel(/Buscar/).fill(nome);
  await page.getByRole('button', { name: nome }).click();
  const ficha = page.getByRole('dialog', { name: nome });

  await expect(ficha.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
  await ficha.getByLabel('Nova anotação').fill('Prefere de manhã');
  await ficha.getByRole('tab', { name: 'Histórico' }).click();
  await expect(ficha.getByText('Nenhum atendimento fechado ainda.')).toBeVisible();
  await expect(ficha.getByRole('button', { name: 'Editar dados' })).toBeVisible();
  await ficha.getByRole('tab', { name: 'Resumo' }).click();
  await expect(ficha.getByLabel('Nova anotação')).toHaveValue('Prefere de manhã');
  await ficha.getByRole('button', { name: 'Anotar' }).click();
  await expect(ficha.getByRole('listitem').filter({ hasText: 'Prefere de manhã' })).toBeVisible();

  await ficha.getByRole('tab', { name: 'Privacidade' }).click();
  await expect(ficha.getByRole('button', { name: 'Baixar os dados' })).toBeVisible();
  await ficha.getByRole('button', { name: 'Apagar os dados pessoais…' }).click();
  await expect(ficha.getByText(/Não tem volta/)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test('campos com máscara: WhatsApp formata enquanto digita e avisa número errado', async ({
  page,
}) => {
  await entrar(page);
  await page.goto('/clientes');
  await page.getByRole('button', { name: /Novo cliente/ }).click();
  const novo = page.getByRole('dialog', { name: 'Novo cliente' });
  const zap = novo.getByLabel('WhatsApp');
  await zap.pressSequentially('11988887777');
  await expect(zap).toHaveValue('(11) 98888-7777');
  await zap.fill('');
  await zap.pressSequentially('11888887777');
  await expect(novo.getByText('Celular com 11 dígitos começa com 9 depois do DDD.')).toBeVisible();
});
