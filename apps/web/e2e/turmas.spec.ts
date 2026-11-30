import { expect, test } from '@playwright/test';

// Fase 1c (A4): o dono liga "Turmas", cadastra a turma, a recepção reserva a vaga de um aluno novo
// e marca a presença; o link das aulas abre para o aluno. No fim desliga a função.
const sufixo = Date.now().toString(36);

test('turmas: cadastrar, reservar a vaga, marcar presença e abrir o link do aluno', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'cadastro no computador');
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/configuracoes');
  const funcao = page.getByLabel(/Turmas com vagas/);
  if (!(await funcao.isChecked())) await funcao.click();
  await expect(funcao).toBeChecked();

  try {
    await page.goto('/turmas');
    const centro = page.getByRole('radio', { name: 'Centro' });
    if (await centro.isVisible()) await centro.click();
    await page.getByRole('tab', { name: 'Turmas' }).click();
    await page.getByRole('button', { name: 'Nova turma' }).click();
    const form = page.getByRole('dialog', { name: 'Nova turma' });
    await form.getByLabel('Nome').fill(`Funcional ${sufixo}`);
    for (const d of ['Dom', 'Ter', 'Qui', 'Sáb']) await form.getByText(d, { exact: true }).click();
    await form.getByLabel('Começa às').fill('23:59');
    await form.getByLabel('Vagas').fill('3');
    await form.getByRole('button', { name: 'Criar turma' }).click();
    await expect(form).toBeHidden();
    await expect(
      page.getByRole('list', { name: 'Turmas cadastradas' }).getByText(`Funcional ${sufixo}`),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Aulas do dia' }).click();
    const aula = page.getByRole('listitem', { name: `Funcional ${sufixo} às 23:59` });
    await aula.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
    await aula.getByLabel('Nome do cliente').fill(`Aluna Turma ${sufixo}`);
    await aula.getByRole('button', { name: 'Usar este cliente' }).click();
    await aula.getByRole('button', { name: 'Reservar vaga' }).click();
    await expect(aula).toContainText('1 de 3');
    const presenca = aula.getByRole('group', { name: `Presença de Aluna Turma ${sufixo}` });
    await presenca.getByRole('button', { name: 'Veio' }).click();
    await expect(presenca.getByRole('button', { name: 'Veio' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // O link das aulas para o aluno (o mesmo da unidade, sem login).
    const unidades = (await (await page.request.get('/api/unidades')).json()) as {
      id: string;
      nome: string;
    }[];
    const idCentro = unidades.find((u) => u.nome === 'Centro')!.id;
    const { link } = (await (
      await page.request.get(`/api/turmas/link?unidadeId=${idCentro}`)
    ).json()) as { link: string };
    await page.goto(new URL(link).pathname + new URL(link).search);
    await expect(page.getByRole('heading', { name: 'Reservar aula' })).toBeVisible();
    await expect(page.getByLabel('Seu celular (o do cadastro)')).toBeVisible();
  } finally {
    await page.goto('/configuracoes');
    const marcada = page.getByLabel(/Turmas com vagas/);
    if (await marcada.isChecked()) await marcada.click();
    await expect(page.getByLabel(/Turmas com vagas/)).not.toBeChecked();
  }
});
