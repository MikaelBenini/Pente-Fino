import { expect, test, type Page } from '@playwright/test';

// Teste do dono em 14/12/2026: sem a tela Comandas (Plano Agenda, Bot de WhatsApp com a Agenda),
// tocar no horário caía em "Esta tela não faz parte do seu acesso" e não dava para remarcar nem
// cancelar. O horário agora abre na própria Agenda.

/** Daqui a `semanas`, na quarta; a semana varia para não disputar vaga com execuções anteriores. */
function quartaDistante(semanas: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + (semanas + (Math.floor(Date.now() / 60_000) % 30)) * 7);
  while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** A conta de demonstração vista como uma sem Comandas (a API libera as ações em qualquer plano). */
async function verComo(page: Page, rota: string, troca: object) {
  await page.route(rota, async (r) => {
    const resposta = await r.fetch();
    if (!resposta.ok()) return r.fulfill({ response: resposta });
    await r.fulfill({
      response: resposta,
      json: { ...((await resposta.json()) as object), ...troca },
    });
  });
}

const CASOS = [
  {
    nome: 'Plano Agenda',
    rota: '**/api/conta/situacao',
    troca: { plano: 'agenda', experimentaAte: null },
    semTela: 'Faz parte do plano Básico',
  },
  {
    nome: 'Bot de WhatsApp com a Agenda',
    rota: '**/api/auth/eu',
    troca: { licenca: 'atendimento', agenda: true },
    semTela: 'Esta tela não faz parte do seu acesso',
  },
];

for (const [n, caso] of CASOS.entries())
  test(`${caso.nome}: remarcar e cancelar pela própria Agenda`, async ({ page }, info) => {
    const sufixo = `${Date.now().toString(36)}${n}`;
    await page.goto('/entrar');
    await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
    await page.getByLabel('Senha').fill('pentefino123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(/inicio/);

    const ler = async <T>(rota: string) =>
      (await (await page.request.get(`/api/${rota}`)).json()) as T;
    const unidades = await ler<{ id: string; nome: string }[]>('unidades');
    const unidadeId = unidades.find((u) => u.nome === 'Centro')!.id;
    const profissionais =
      await ler<{ id: string; nome: string; unidadeId: string }[]>('profissionais');
    const rafael = profissionais.find(
      (p) => p.unidadeId === unidadeId && p.nome === 'Rafael Moura',
    )!;
    const servicos = await ler<{ id: string; nome: string }[]>('servicos');
    const corte = servicos.find((s) => s.nome === 'Corte')!;
    // Cada projeto e caso numa semana própria: os horários não se encontram.
    const dia = quartaDistante(40 + n * 40 + (info.project.name === 'celular' ? 100 : 0));
    const marcar = async (nome: string, hora: string) => {
      const r = await page.request.post('/api/agendamentos', {
        headers: { origin: new URL(page.url()).origin },
        data: {
          unidadeId,
          profissionalId: rafael.id,
          clienteNovo: { nome },
          inicio: `${dia}T${hora}:00-03:00`,
          servicoIds: [corte.id],
          encaixe: true,
          confirmarEncaixe: true,
        },
      });
      expect(r.ok(), await r.text()).toBe(true);
      return ((await r.json()) as { id: string }).id;
    };
    const aurora = `Aurorina ${sufixo}`;
    const id = await marcar(aurora, '14:00');

    await verComo(page, caso.rota, caso.troca);
    await page.goto(`/agenda?dia=${dia}&unidade=${unidadeId}`);
    if (info.project.name === 'celular')
      await page.getByLabel('Profissional').selectOption({ label: 'Rafael Moura' });
    const bloco = page.getByRole('button', { name: new RegExp(aurora) }).filter({ visible: true });
    await bloco.click();
    const horario = page.getByRole('dialog', { name: aurora });
    await expect(horario).toContainText('Corte');
    await expect(horario).toContainText('14:00');
    // O dia não chegou: ainda não há atendimento para confirmar.
    await expect(horario.getByRole('button', { name: 'Confirmar atendimento' })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('horario.png') });

    // Remarcar: escolhe outro horário livre, confirma e fica na Agenda, no mesmo dia.
    await horario.getByRole('button', { name: 'Mover horário' }).click();
    const mover = page.getByRole('dialog', { name: 'Mover horário' });
    const livre = mover.getByRole('button', { name: /^1[5-9]:\d{2}$/ }).first();
    const nova = (await livre.textContent())!.trim();
    await livre.click();
    await mover.getByRole('button', { name: 'Mover', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: `Horário movido para ${nova}` }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/agenda/);
    await expect(bloco).toContainText(nova);

    // Cancelar, com o motivo.
    await bloco.click();
    await horario.getByRole('button', { name: 'Cancelar ou marcar falta' }).click();
    const cancelar = page.getByRole('dialog', { name: 'Cancelar horário' });
    await cancelar.getByLabel('Motivo').fill('Desistiu');
    await cancelar.getByRole('button', { name: 'Cancelar horário' }).click();
    await expect(cancelar).toBeHidden();
    await expect(horario).toBeHidden();
    expect((await ler<{ status: string }>(`comandas/${id}`)).status).toBe('cancelada');

    // Link de uma comanda (Clientes, busca) também abre o horário; a tela Comandas segue fechada.
    const beatriz = `Beatriz ${sufixo}`;
    const outro = await marcar(beatriz, '10:00');
    await page.goto(`/comandas?id=${outro}`);
    await page.waitForURL(/\/agenda/);
    const aberto = page.getByRole('dialog', { name: beatriz });
    await expect(aberto).toBeVisible();
    await aberto.getByRole('button', { name: 'Fechar' }).click();
    await expect(aberto).toBeHidden();
    await expect(page).not.toHaveURL(/horario=/);
    await page.goto('/comandas');
    await expect(page.getByText(caso.semTela)).toBeVisible();
  });
