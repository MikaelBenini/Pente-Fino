import { expect, test } from '@playwright/test';

// Fase 1d (E1): o dono liga "Ficha e anamnese", usa a ficha pronta do tipo de negócio, a recepção
// preenche com o cliente, o dono abre as respostas e o cliente responde sozinho pelo link. No fim
// desliga a função, para a demonstração voltar como estava.
const sufixo = Date.now().toString(36);

test('fichas: ficha pronta, preencher, abrir e responder pelo link', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'cadastro no computador');
  test.setTimeout(90_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/configuracoes');
  const funcao = page.getByLabel(/Ficha e anamnese do cliente/);
  if (!(await funcao.isChecked())) await funcao.click();
  await expect(funcao).toBeChecked();

  try {
    await page.goto('/fichas');
    await page.getByRole('button', { name: 'Usar ficha pronta' }).click();
    await page
      .getByRole('dialog', { name: 'Fichas prontas' })
      .getByRole('button', { name: 'Usar esta' })
      .first()
      .click();
    const form = page.getByRole('dialog', { name: 'Nova ficha' });
    await form.getByLabel('Nome da ficha').fill(`Ficha ${sufixo}`);
    await form.getByRole('button', { name: 'Criar ficha' }).click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('list', { name: 'Fichas' })).toContainText(`Ficha ${sufixo}`);

    // Cliente novo e a ficha preenchida na recepção.
    await page.goto('/clientes');
    const nome = `Cliente Ficha ${sufixo}`;
    await page.getByRole('button', { name: /Novo cliente/ }).click();
    const novo = page.getByRole('dialog', { name: 'Novo cliente' });
    await novo.getByLabel('Nome').fill(nome);
    await novo.getByRole('button', { name: 'Cadastrar' }).click();
    await expect(novo).toBeHidden();
    await page.getByLabel(/Buscar/).fill(nome);
    await page.getByRole('button', { name: nome }).click();
    const ficha = page.getByRole('dialog', { name: nome });
    await ficha.getByRole('tab', { name: /^Formulários/ }).click();
    await ficha.getByRole('button', { name: 'Preencher agora' }).click();
    const preencher = page.getByRole('dialog', { name: 'Preencher ficha' });
    const escolha = preencher.getByLabel('Ficha', { exact: true });
    if (await escolha.isVisible()) await escolha.selectOption({ label: `Ficha ${sufixo}` });
    await preencher.getByRole('button', { name: 'Sim' }).first().click();
    await preencher.getByRole('button', { name: 'Salvar ficha' }).click();
    await expect(preencher).toBeHidden();

    const linha = ficha.getByRole('list', { name: 'Fichas do cliente' }).getByRole('listitem');
    const minha = linha.filter({ hasText: `Ficha ${sufixo}` });
    await expect(minha).toBeVisible();
    await minha.getByRole('button', { name: 'Abrir' }).click();
    const aberta = page.getByRole('dialog', { name: `Ficha ${sufixo}` });
    await expect(aberta.getByText(/Atenção:/)).toBeVisible();
    await expect(aberta.getByText('Esta abertura fica registrada', { exact: false })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(aberta).toBeHidden();
    if (!(await ficha.isVisible())) await page.getByRole('button', { name: nome }).click();

    // O link para o cliente responder sozinho.
    await ficha.getByRole('tab', { name: /^Formulários/ }).click();
    await ficha.getByRole('button', { name: 'Mandar link' }).click();
    await expect
      .poll(() =>
        page
          .locator('textarea')
          .evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value).join(' ')),
      )
      .toContain('/ficha?t=');
    const texto = await page
      .locator('textarea')
      .evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value).join(' '));
    const link = /https?:\/\/\S+\/ficha\?t=[A-Za-z0-9_-]+/.exec(texto)![0];
    const url = new URL(link);
    await page.goto(`${url.pathname}${url.search}`);
    await expect(
      page.getByRole('heading', { name: /Responda antes do atendimento/ }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Não' }).first().click();
    await page.getByRole('button', { name: 'Enviar respostas' }).click();
    await expect(page.getByText('Pronto, recebemos')).toBeVisible();
  } finally {
    await page.goto('/configuracoes');
    const marcada = page.getByLabel(/Ficha e anamnese do cliente/);
    if (await marcada.isChecked()) await marcada.click();
    await expect(marcada).not.toBeChecked();
  }
});
