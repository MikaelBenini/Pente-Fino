import { expect, test } from '@playwright/test';

// ADR 0031 (pedido do dono em 14/12/2026): o dono monta as perguntas, o cliente responde no link
// antes de escolher o horário. Aqui nada fica ligado na conta de demonstração: a lista é salva
// desligada e a página pública recebe as perguntas pela rota interceptada.

test('dono monta as perguntas, muda a ordem e salva', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'a configuração é da conta: um projeto só');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  await page.request.put('/api/conta/perguntas-agendamento', {
    headers: { origin: new URL(page.url()).origin },
    data: {},
  });
  await page.goto('/configuracoes?aba=regras');
  const secao = page.getByRole('region', { name: 'Perguntas antes de marcar' });
  await secao.getByLabel('Só no link de agendamento').check();
  await secao.getByRole('button', { name: 'Salvar perguntas' }).click();
  await expect(secao.getByText('Escreva pelo menos uma pergunta')).toBeVisible();

  await secao.getByRole('button', { name: 'Adicionar pergunta' }).click();
  await secao.getByLabel('Pergunta 1', { exact: true }).fill('Qual é a ocasião?');
  await secao.getByRole('button', { name: 'Adicionar pergunta' }).click();
  await secao.getByLabel('Pergunta 2', { exact: true }).fill('Qual estilo?');
  await secao.getByLabel('Como o cliente responde').nth(1).selectOption('opcoes');
  await secao.getByRole('button', { name: 'Salvar perguntas' }).click();
  await expect(secao.getByText('Pergunta 2: Escreva pelo menos 2 opções.')).toBeVisible();
  await secao.getByLabel('Opções, uma por linha').fill('Clássico\nModerno, com cor');
  await secao.getByRole('button', { name: 'Subir a pergunta 2' }).click();
  await page.screenshot({ path: info.outputPath('configurar.png'), fullPage: true });
  await secao.getByLabel('Não perguntar nada').check();
  await secao.getByRole('button', { name: 'Salvar perguntas' }).click();
  await expect(secao.getByText('Perguntas salvas.')).toBeVisible();

  await page.reload();
  await expect(secao.getByLabel('Pergunta 1', { exact: true })).toHaveValue('Qual estilo?');
  await expect(secao.getByLabel('Opções, uma por linha')).toHaveValue('Clássico\nModerno, com cor');
});

test('no link, o cliente responde antes do horário e a obrigatória não passa em branco', async ({
  page,
}, info) => {
  await page.route(/\/api\/publico\/agendamento\/[a-z0-9-]+$/, async (r) => {
    if (r.request().method() === 'POST') {
      enviado = r.request().postDataJSON() as typeof enviado;
      return r.fulfill({ status: 400, json: { erro: { codigo: 'teste', mensagem: 'Parou.' } } });
    }
    const resposta = await r.fetch();
    await r.fulfill({
      response: resposta,
      json: {
        ...((await resposta.json()) as object),
        perguntas: [
          {
            id: 'ocasiao',
            texto: 'Qual é a ocasião?',
            tipo: 'texto',
            opcoes: [],
            obrigatoria: true,
            servicoIds: [],
          },
          {
            id: 'estilo',
            texto: 'Qual estilo?',
            tipo: 'opcoes',
            opcoes: ['Clássico', 'Moderno'],
            obrigatoria: true,
            servicoIds: [],
          },
          {
            id: 'bebida',
            texto: 'O que quer beber?',
            tipo: 'varias',
            opcoes: ['Água', 'Café'],
            obrigatoria: false,
            servicoIds: [],
          },
        ],
      },
    });
  });
  let enviado: { respostas?: object } = {};
  await page.goto('/b/demo-centro');
  await expect(page.getByText('1. O que você vai fazer?')).toBeVisible();
  await expect(page.getByText('2. Com quem?')).toBeVisible();
  await page.getByLabel(/^Corte ·/).check();
  await expect(page.getByText('2. Responda antes de marcar')).toBeVisible();
  await expect(page.getByText('4. Quando?')).toBeVisible();
  // O primeiro dia com horário livre.
  const horarios = page.getByRole('group', { name: /Horários livres/ }).getByRole('button');
  const dias = page.getByRole('group', { name: '4. Quando?' }).locator('button[aria-label]');
  for (let i = 1; i < 8 && !(await horarios.count()); i++) {
    await dias.nth(i).click();
    await expect(page.getByText('Procurando horários…')).toBeHidden();
  }
  await horarios.last().click();
  await page.getByLabel('Nome', { exact: true }).fill('Cliente Pergunta');
  await page.getByLabel(/^WhatsApp/).fill('11977770031');
  await page.getByRole('button', { name: /^Agendar \d/ }).click();
  await expect(page.getByText('Responda: Qual é a ocasião?')).toBeVisible();
  await page.getByLabel('Qual é a ocasião?').fill('Casamento');
  await page.getByLabel('Moderno').check();
  await page.getByLabel('Café').check();
  await page.screenshot({ path: info.outputPath('link.png'), fullPage: true });
  await page.getByRole('button', { name: /^Agendar \d/ }).click();
  await expect(page.getByText('Parou.')).toBeVisible();
  expect(enviado.respostas).toEqual({ ocasiao: 'Casamento', estilo: 'Moderno', bebida: ['Café'] });
});

// Pedido do dono em 14/12/2026: quem atende sozinho não precisa perguntar com quem marcar.
test('com uma pessoa só atendendo, o link vai do serviço direto aos horários', async ({ page }) => {
  await page.route(/\/api\/publico\/agendamento\/[a-z0-9-]+$/, async (r) => {
    const resposta = await r.fetch();
    const u = (await resposta.json()) as { profissionais: object[] };
    await r.fulfill({
      response: resposta,
      json: { ...u, perguntas: [], profissionais: u.profissionais.slice(0, 1) },
    });
  });
  await page.goto('/b/demo-centro');
  await expect(page.getByText('1. O que você vai fazer?')).toBeVisible();
  await expect(page.getByText('2. Quando?')).toBeVisible();
  await expect(page.getByText('3. Seus dados')).toBeVisible();
  await expect(page.getByText('Com quem?')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sem preferência' })).toHaveCount(0);
});
