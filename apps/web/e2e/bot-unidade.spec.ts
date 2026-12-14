import { expect, test, type Page } from '@playwright/test';

// Lista do dono em 16/11/2026: bot por unidade, mensagens automáticas de anúncio, convite
// desligável e o simulador dizendo de onde veio o menu.
async function entrar(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha', { exact: true }).fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}
const visivel = <T extends { filter: (o: { visible: boolean }) => T }>(l: T) =>
  l.filter({ visible: true });

test.describe.configure({ mode: 'serial' });

test('editar o padrão ou uma unidade; a unidade usa o padrão até personalizar', async ({
  page,
}) => {
  await entrar(page);
  await page.goto('/bot');
  const escopo = visivel(page.getByLabel('Editando'));
  await expect(escopo).toBeVisible();
  const opcoes = await escopo.locator('option').allTextContents();
  expect(opcoes[0]).toBe('Padrão da barbearia (todas as unidades)');
  await escopo.selectOption({ label: opcoes[1]! });
  await expect(page.getByText(/usa o menu e as mensagens do padrão da conta/)).toBeVisible();
});

test('mensagens prontas: desliga, edita o aviso da IA e o texto salvo volta', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'grava na conta: um projeto basta');
  await entrar(page);
  const abrir = async () => {
    await page.goto('/bot');
    await page.getByRole('tab', { name: '2. Respostas' }).click();
    await page.getByRole('tab', { name: 'Mensagens prontas' }).click();
  };
  await abrir();
  const chave = visivel(page.getByLabel('Mandar esta mensagem: Como voltar ao menu'));
  const texto = visivel(page.locator('#msg-digite_zero'));
  const aviso = visivel(page.locator('#msg-aviso_ia'));
  const salvar = visivel(page.getByRole('button', { name: 'Salvar mensagens' }));
  const salvas = page.getByText('Mensagens salvas. O bot já usa os textos novos.');
  const avisoAntes = await aviso.inputValue();
  await expect(chave).toBeChecked();
  // O aviso da IA não tem como desligar, e o texto precisa dizer que é uma IA.
  await expect(page.getByLabel('Mandar esta mensagem: Aviso de que é uma IA')).toHaveCount(0);
  await aviso.fill('Oi! Aqui é a Bia.');
  await salvar.click();
  await expect(visivel(page.getByText('O aviso precisa dizer que é uma IA.'))).toBeVisible();

  await aviso.fill('Oi! Sou a IA da casa.');
  await chave.uncheck();
  await expect(texto).toHaveCount(0);
  await salvar.click();
  await expect(visivel(salvas)).toBeVisible();
  await abrir();
  await expect(chave).not.toBeChecked();
  await expect(aviso).toHaveValue('Oi! Sou a IA da casa.');

  // Ligar de novo traz o texto de fábrica.
  await chave.check();
  await expect(texto).toHaveValue('Digite 0 para ver o menu.');
  await aviso.fill(avisoAntes);
  await salvar.click();
  await expect(visivel(salvas)).toBeVisible();
});

test('o dono escolhe em quanto tempo a conversa parada volta ao bot', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'ajuste da conta: um projeto basta');
  await entrar(page);
  await page.goto('/bot');
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Mensagens prontas' }).click();
  const tempo = visivel(page.getByLabel('Devolver a conversa parada ao bot depois de'));
  await expect(tempo).toHaveValue('120');
  await tempo.selectOption('60');
  await expect(tempo).toHaveValue('60');
  await page.reload();
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Mensagens prontas' }).click();
  await expect(visivel(page.getByLabel('Devolver a conversa parada ao bot depois de'))).toHaveValue(
    '60',
  );
  await visivel(page.getByLabel('Devolver a conversa parada ao bot depois de')).selectOption('120');
  await expect(visivel(page.getByLabel('Devolver a conversa parada ao bot depois de'))).toHaveValue(
    '120',
  );
});

test('mensagens automáticas de anúncio: ligar, testar no simulador e desligar', async ({
  page,
}) => {
  await entrar(page);
  await page.goto('/bot');
  await page.getByRole('tab', { name: '3. Automáticas' }).click();
  await visivel(page.getByLabel('Ligar as mensagens automáticas de anúncio')).check();
  await visivel(page.getByLabel('Mensagem 1 (a primeira resposta)')).fill(
    'Que bom que veio pelo anúncio! Qual serviço?',
  );
  await visivel(page.getByRole('button', { name: 'Salvar mensagens automáticas' })).click();
  await expect(page.getByText('Quem vier de anúncio já recebe estas mensagens.')).toBeVisible();

  await page.getByRole('tab', { name: 'Testar' }).click();
  await visivel(page.getByLabel('Chegou por anúncio')).check();
  await visivel(page.getByLabel('Mensagem do cliente')).fill('oi');
  await visivel(page.getByRole('button', { name: 'Enviar' })).click();
  const conversa = visivel(page.getByRole('log', { name: 'Conversa de teste' }));
  await expect(conversa).toContainText('Que bom que veio pelo anúncio! Qual serviço?');
  await expect(page.getByText(/^Menu usado: /)).toBeVisible();

  // Volta a desligar, para não mudar o resto dos testes.
  await page.getByRole('tab', { name: '3. Automáticas' }).click();
  await visivel(page.getByLabel('Ligar as mensagens automáticas de anúncio')).uncheck();
  await visivel(page.getByRole('button', { name: 'Salvar mensagens automáticas' })).click();
  await expect(page.getByText('As mensagens de anúncio estão desligadas.')).toBeVisible();
});
