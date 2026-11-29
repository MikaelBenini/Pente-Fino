import { expect, test } from '@playwright/test';

// Fase 3 (F1 e F2): "Quanto cobrar?" mostra o custo da hora com a conta aberta e o preço de cada
// serviço; mudar a sobra desejada recalcula o sugerido na hora.
test('mentoria: custo da hora e preço sugerido mudam com a margem', async ({ page }, info) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/mentoria');
  await expect(page.getByRole('heading', { name: 'Mentoria' })).toBeVisible();
  await expect(page.getByText('Quanto custa cada hora aberta')).toBeVisible();
  await expect(page.getByText('A conta:')).toBeVisible();

  // Computador: tabela; celular: um cartão por serviço.
  const sugerido =
    info.project.name === 'celular'
      ? page
          .getByRole('list', { name: 'Preço de cada serviço' })
          .getByRole('listitem')
          .first()
          .locator('dd')
          .nth(4)
      : page
          .getByRole('table', { name: 'Preço de cada serviço' })
          .getByRole('row')
          .nth(1)
          .getByRole('cell')
          .nth(5);
  await expect(sugerido).toBeVisible();
  const antes = await sugerido.innerText();
  await page.getByLabel('Quanto quer que sobre de cada serviço (%)').fill('40');
  await expect(sugerido).not.toHaveText(antes);
});

// F3: "Meu clube dá lucro?" — com uso alto, o plano vira arriscado e a explicação diz por quê.
test('mentoria: simulador do clube mostra o risco quando o uso passa do equilíbrio', async ({
  page,
}) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  // Um plano na primeira unidade (a demonstração pode não ter), com a sessão do navegador.
  const unidades = (await (await page.request.get('/api/unidades')).json()) as {
    id: string;
    ativa: boolean;
  }[];
  const unidadeId = unidades.find((u) => u.ativa)!.id;
  const servicos = (await (await page.request.get('/api/servicos')).json()) as {
    id: string;
    ativo: boolean;
    unidadeIds: string[];
  }[];
  const servico = servicos.find((x) => x.ativo && x.unidadeIds.includes(unidadeId))!;
  const criado = await page.request.post('/api/clube/itens', {
    headers: { origin: new URL(page.url()).origin },
    data: {
      unidadeId,
      tipo: 'assinatura',
      nome: `Clube Mentoria ${Date.now().toString(36)}`,
      valor: 9990,
      limiteUsoMes: null,
      servicos: [{ servicoId: servico.id, quantidade: null, comissaoValorFixo: null }],
    },
  });
  expect(criado.ok(), await criado.text()).toBe(true);

  await page.goto('/mentoria');
  await page.getByRole('tab', { name: 'Meu clube dá lucro?' }).click();
  const plano = page.getByRole('list', { name: 'Planos do clube' }).getByRole('listitem').first();
  await expect(plano).toBeVisible();
  await plano.getByLabel('Atendimentos por assinante no mês').fill('30');
  await expect(plano.getByText('Arriscado')).toBeVisible();
  await expect(plano.getByText(/custa mais do que paga/)).toBeVisible();
});

// F4: "E se eu…?" — a mudança mostra o lucro de antes e de depois, com a conta.
test('mentoria: e se eu contratar alguém', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/mentoria');
  await page.getByRole('tab', { name: 'E se eu…?' }).click();
  await expect(page.getByText(/^Base: o mês de/)).toBeVisible();
  await page.getByRole('button', { name: 'Contratar alguém' }).click();
  const resultado = page.getByRole('region', { name: 'Resultado' });
  await page.getByLabel('Atendimentos a mais por mês').fill('1');
  await expect(
    resultado.getByText(/Para empatar, ele precisa fazer \d+ atendimentos/),
  ).toBeVisible();
  await expect(resultado.getByText(/^−R\$/)).toBeVisible();
});
