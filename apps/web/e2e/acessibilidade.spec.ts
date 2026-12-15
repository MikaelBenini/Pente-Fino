import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { menuPara } from '@pente-fino/shared';

// Painel X4: auditoria automática (axe, WCAG 2 A e AA) em todas as telas do painel, no
// computador e no celular. Falha com qualquer problema "serious" ou "critical".
const ROTAS = [
  ...new Set([
    ...menuPara(['dono']).map((i) => i.rota),
    '/configuracoes',
    '/agendamento',
    '/ajuda',
    '/perfil',
    ...['notificacoes', 'integracoes', 'seguranca'].map((a) => `/perfil?aba=${a}`),
    '/avisos',
  ]),
];

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda|hoje/);
}

async function problemasGraves(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      regra: v.id,
      impacto: v.impact,
      onde: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
      quantos: v.nodes.length,
    }));
}

test('telas do painel sem problema grave de acessibilidade (axe)', async ({ page }) => {
  test.setTimeout(240_000);
  await entrar(page, 'dono@demo.pentefino.dev');
  const achados: Record<string, unknown> = {};
  for (const rota of ROTAS) {
    await page.goto(rota);
    await page.waitForLoadState('networkidle');
    const p = await problemasGraves(page);
    if (p.length) achados[rota] = p;
  }
  expect(achados).toEqual({});
});

// Painel X1: as caixas de serviço do Novo agendamento eram lidas como "on". Os diálogos também
// passam pela auditoria, abertos.
test('diálogos abertos sem problema grave de acessibilidade (axe)', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  await page.goto('/agenda');
  await page.getByRole('button', { name: 'Novo agendamento' }).first().click();
  const dialogo = page.getByRole('dialog', { name: 'Novo agendamento' });
  await expect(dialogo).toBeVisible();
  await page.waitForLoadState('networkidle');
  const achados: Record<string, unknown> = {};
  const novo = await problemasGraves(page);
  if (novo.length) achados['Novo agendamento'] = novo;
  // Cada caixa de serviço tem nome (o do serviço), nunca "on".
  const caixas = dialogo.getByRole('checkbox');
  for (const nome of await caixas.evaluateAll((els) =>
    els.map((e) => (e as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? ''),
  ))
    expect(nome, 'caixa sem nome').not.toBe('');
  await dialogo.getByRole('button', { name: 'Fechar' }).click();

  await page.goto('/comandas');
  const aberta = page.getByRole('link', { name: /Abrir|Ver comanda/ }).first();
  if (await aberta.count()) {
    await aberta.click();
    await page.waitForLoadState('networkidle');
    const comanda = await problemasGraves(page);
    if (comanda.length) achados['Comanda'] = comanda;
  }
  expect(achados).toEqual({});
});

// Site D4: as páginas públicas também passam pela auditoria (contraste AA incluso), sem login.
const PAGINAS_DO_SITE = [
  '/',
  '/planos',
  '/sistema-para-barbearia',
  '/comparativo/appbarber',
  '/melhor-sistema-para-barbearia',
  '/calculadora/preco-do-corte',
  '/blog',
  '/blog/faturamento-nao-e-lucro',
  '/termos',
];

test('páginas do site sem problema grave de acessibilidade (axe)', async ({ page }) => {
  test.setTimeout(180_000);
  // As seções que aparecem ao rolar ("revelar") entram já visíveis na auditoria.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const achados: Record<string, unknown> = {};
  for (const rota of PAGINAS_DO_SITE) {
    await page.goto(rota);
    await page.waitForLoadState('networkidle');
    const p = await problemasGraves(page);
    if (p.length) achados[rota] = p;
  }
  expect(achados).toEqual({});
});

test('site: o foco do teclado fica visível nos links e botões', async ({ page }) => {
  await page.goto('/planos');
  await page.keyboard.press('Tab');
  const foco = page.locator(':focus');
  await expect(foco).toHaveCount(1);
  const contorno = await foco.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(contorno).not.toBe('none');
});

// Auditoria de 04/12/2026: o foco saía do diálogo de Novo agendamento com Tab e Shift+Tab.
test('diálogo prende o foco: Shift+Tab no primeiro vai ao último e Tab no último volta', async ({
  page,
}) => {
  // Reteste de 05/12/2026: vale também na tela estreita (o Fechar não pode sair da volta).
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  await page.goto('/agenda');
  await page.getByRole('button', { name: 'Novo agendamento' }).first().focus();
  await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog', { name: 'Novo agendamento' });
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toHaveAttribute('aria-modal', 'true');
  await dialogo.getByRole('button', { name: 'Fechar' }).focus();
  await page.keyboard.press('Shift+Tab');
  const dentro = () => dialogo.evaluate((d) => d.contains(document.activeElement));
  expect(await dentro()).toBe(true);
  // Do último, o Tab volta ao Fechar.
  await page.keyboard.press('Tab');
  await expect(dialogo.getByRole('button', { name: 'Fechar' })).toBeFocused();
  // Auditoria de 06/12/2026: a volta inteira com Tab não sai da janela, e Escape devolve o foco
  // ao botão que a abriu.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await dentro()).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(page.getByRole('button', { name: 'Novo agendamento' }).first()).toBeFocused();
});

// Testes da conta de QA (05/12/2026): o Novo agendamento abria em hoje, e não no dia da agenda.
test('novo agendamento abre no dia que está na agenda', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'uma vez basta');
  await entrar(page, 'recepcao.centro@demo.pentefino.dev');
  await page.goto('/agenda');
  await page.getByRole('button', { name: 'Novo agendamento' }).first().click();
  const dialogo = page.getByRole('dialog', { name: 'Novo agendamento' });
  const hoje = await dialogo.getByLabel('Dia').inputValue();
  await dialogo.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Próximo' }).first().click();
  await page.getByRole('button', { name: 'Novo agendamento' }).first().click();
  await expect(dialogo.getByLabel('Dia')).not.toHaveValue(hoje);
  // Na visão Semana, a semana seguinte também vale para o formulário.
  const diaAntes = await dialogo.getByLabel('Dia').inputValue();
  await dialogo.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('radio', { name: 'semana' }).click();
  await page.getByRole('button', { name: 'Próximo' }).first().click();
  await page.getByRole('button', { name: 'Novo agendamento' }).first().click();
  await expect(dialogo.getByLabel('Dia')).not.toHaveValue(diaAntes);
});
