import { expect, test } from '@playwright/test';

// Fase 1c (A1 e A2): com a função ligada, a recepção faz o check-in de quem tem plano de acesso e
// libera, com motivo, quem chega para uma aula experimental. No fim desliga a função, para a
// demonstração voltar como estava.
const sufixo = Date.now().toString(36);
const celular = `119${String(Date.now()).slice(-8)}`;

test('check-in: entra com o plano de acesso; aula experimental é liberada com motivo', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'cadastro no computador');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  const origem = { origin: new URL(page.url()).origin };

  await page.goto('/configuracoes');
  const funcao = page.getByLabel(/Check-in na entrada/);
  if (!(await funcao.isChecked())) await funcao.click();
  await expect(funcao).toBeChecked();
  // A5: com o check-in ligado, aparece a tolerância depois do vencimento.
  await expect(page.getByLabel('Tolerância depois do vencimento (dias)')).toHaveValue(/\d/);

  try {
    // Plano de acesso de 8 entradas e um aluno nele, pela API do painel.
    const unidades = (await (await page.request.get('/api/unidades')).json()) as {
      id: string;
      nome: string;
    }[];
    const centro = unidades.find((u) => u.nome === 'Centro')!;
    const plano = await page.request.post('/api/clube/itens', {
      headers: origem,
      data: {
        unidadeId: centro.id,
        tipo: 'acesso',
        nome: `8 aulas ${sufixo}`,
        valor: 15000,
        limiteUsoMes: 8,
        servicos: [],
      },
    });
    expect(plano.status()).toBe(201);
    const aluno = await page.request.post('/api/clientes', {
      headers: origem,
      data: { nome: `Aluno ${sufixo}`, telefone: celular },
    });
    expect(aluno.status()).toBe(201);
    const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const adesao = await page.request.post('/api/clube/adesoes', {
      headers: origem,
      data: {
        clienteId: ((await aluno.json()) as { id: string }).id,
        itemClubeId: ((await plano.json()) as { id: string }).id,
        inicio: hoje,
      },
    });
    expect(adesao.status()).toBe(201);

    await page.goto('/checkin');
    const centroNaTela = page.getByRole('radio', { name: 'Centro' });
    if (await centroNaTela.isVisible()) await centroNaTela.click();
    await page.getByLabel('Cliente', { exact: true }).fill(`Aluno ${sufixo}`);
    await page.getByRole('button', { name: new RegExp(`Aluno ${sufixo}`) }).click();
    await page.getByRole('button', { name: 'Fazer check-in' }).click();
    await expect(
      page.getByText(`Aluno ${sufixo} entrou. Restam 7 entradas neste mês.`),
    ).toBeVisible();
    const hojeLista = page.getByRole('region', { name: /Entraram hoje/ });
    await expect(
      hojeLista.getByRole('listitem').filter({ hasText: `Aluno ${sufixo}` }),
    ).toContainText(`8 aulas ${sufixo}`);

    // Pessoa nova, sem plano: a recepção libera a aula experimental.
    await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
    await page.getByLabel('Nome do cliente').fill(`Visitante ${sufixo}`);
    await page.getByRole('button', { name: 'Usar este cliente' }).click();
    await page.getByRole('button', { name: 'Fazer check-in' }).click();
    await expect(page.getByText('Não tem plano de acesso nesta unidade.')).toBeVisible();
    await page.getByLabel(/Liberar mesmo assim/).fill('Aula experimental');
    await page.getByRole('button', { name: 'Liberar a entrada' }).click();
    await expect(
      hojeLista.getByRole('listitem').filter({ hasText: `Visitante ${sufixo}` }),
    ).toContainText('Liberado: Aula experimental');

    // QR fixo do balcão: o dono vê para imprimir; o aluno abre o link e entra pelo celular.
    await page.getByRole('button', { name: 'QR do balcão' }).filter({ visible: true }).click();
    const dialogo = page.getByRole('dialog', { name: 'QR do balcão' });
    await expect(dialogo.getByRole('img', { name: /QR do check-in/ })).toBeVisible();
    await expect(dialogo.getByRole('link', { name: 'Baixar para imprimir' })).toBeVisible();
    const { link } = (await (
      await page.request.get(`/api/checkins/qr?unidadeId=${centro.id}`)
    ).json()) as { link: string };
    await page.goto(new URL(link).pathname + new URL(link).search);
    await expect(page.getByRole('heading', { name: 'Check-in' })).toBeVisible();
    await page.getByLabel('Seu celular (o do cadastro)').fill(celular);
    await page.getByRole('button', { name: 'Fazer check-in' }).click();
    await expect(page.getByText(/você já entrou hoje/)).toBeVisible();

    // A3: a ficha do aluno mostra a frequência.
    await page.goto('/clientes');
    await page.getByLabel(/Buscar/).fill(`Aluno ${sufixo}`);
    await page.getByRole('button', { name: `Aluno ${sufixo}` }).click();
    const ficha = page.getByRole('dialog', { name: `Aluno ${sufixo}` });
    await expect(ficha.getByRole('region', { name: 'Frequência' })).toContainText(
      '1 entrada em 30 dias',
    );
  } finally {
    await page.goto('/configuracoes');
    const marcada = page.getByLabel(/Check-in na entrada/);
    if (await marcada.isChecked()) await marcada.click();
    await expect(page.getByLabel(/Check-in na entrada/)).not.toBeChecked();
  }
});
