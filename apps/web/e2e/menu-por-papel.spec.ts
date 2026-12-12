import { expect, test, type Page } from '@playwright/test';
import { menuDasFuncoes, menuPara, type Papel } from '@pente-fino/shared';

const SENHA = 'pentefino123';

const PAPEIS: { email: string; papel: Papel; inicial: string; proibida: string }[] = [
  { email: 'dono@demo.pentefino.dev', papel: 'dono', inicial: '/inicio', proibida: '/hoje' },
  { email: 'gestor@demo.pentefino.dev', papel: 'gestor', inicial: '/inicio', proibida: '/hoje' },
  {
    email: 'recepcao.centro@demo.pentefino.dev',
    papel: 'recepcao',
    inicial: '/agenda',
    proibida: '/financeiro',
  },
  {
    email: 'rafael@demo.pentefino.dev',
    papel: 'profissional',
    inicial: '/hoje',
    proibida: '/financeiro',
  },
];

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await preencherLogin(page, email);
}

/** Preenche e envia o login na página atual (sem recarregar: preserva o ?voltar=). */
async function preencherLogin(page: Page, email: string) {
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

/**
 * Ids das telas que dá para abrir pelo menu: menu lateral no computador; no celular, as bolinhas
 * da barra (direto ou pela folha de cada uma) e a folha da conta (Fase 2).
 */
async function itensDoMenu(page: Page, celular: boolean): Promise<string[]> {
  const ids = (l: ReturnType<Page['locator']>) =>
    l.evaluateAll((els) => els.map((e) => e.getAttribute('data-menu')!));
  if (!celular) {
    // Abas no topo (04/12/2026): os grupos e as telas de cada um; Ajuda e afins no menu da conta.
    const nav = page.getByRole('navigation', { name: 'Menu principal' });
    await expect(nav).toBeVisible();
    return [
      ...(await ids(nav.locator('[data-menu]'))),
      ...(await ids(page.locator('#menu-conta [data-menu]'))),
    ];
  }
  const barra = page.getByRole('navigation', { name: 'Menu rápido' });
  await expect(barra).toBeVisible();
  const todos = await ids(barra.locator('[data-menu]'));
  const bolinhas = barra.locator('[data-bolinha]');
  for (let i = 0; i < (await bolinhas.count()); i++) {
    const botao = bolinhas.nth(i);
    const nome = (await botao.getAttribute('data-rotulo'))!;
    await botao.click();
    const folha = page.getByRole('dialog', { name: nome });
    await expect(folha).toBeVisible();
    todos.push(...(await ids(folha.locator('[data-menu]'))));
    await folha.getByRole('button', { name: 'Fechar' }).click();
    await expect(folha).toBeHidden();
  }
  await page.getByRole('button', { name: 'Sua conta' }).click();
  const conta = page.getByRole('dialog', { name: 'Sua conta' });
  await expect(conta).toBeVisible();
  todos.push(...(await ids(conta.locator('[data-menu]'))));
  await conta.getByRole('button', { name: 'Fechar' }).click();
  return todos;
}

for (const { email, papel, inicial, proibida } of PAPEIS) {
  test(`${papel} vê só o menu dele`, async ({ page }, info) => {
    const celular = info.project.name === 'celular';
    await entrar(page, email);
    await expect(page).toHaveURL(new RegExp(`${inicial}$`));

    // A demonstração é uma barbearia: funções como Pacotes ficam desligadas.
    // Sem Instagram conectado, a aba Instagram só aparece para quem conecta (dono e gestor).
    const esperado = menuDasFuncoes(menuPara([papel]), [])
      .map((i) => i.id)
      .filter((id) => id !== 'instagram' || papel === 'dono' || papel === 'gestor');
    // As bolinhas agrupam as telas em outra ordem: o que importa é ter todas, uma vez cada.
    expect((await itensDoMenu(page, celular)).sort()).toEqual([...esperado].sort());

    // Endereço digitado à mão também não abre tela de outro papel.
    await page.goto(proibida);
    await expect(
      page.getByRole('heading', { name: 'Esta tela não faz parte do seu acesso' }),
    ).toBeVisible();
  });
}

test('sem sessão, qualquer tela leva ao login e volta para ela depois', async ({ page }) => {
  await page.goto('/comandas');
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fcomandas$/);
  await preencherLogin(page, 'recepcao.centro@demo.pentefino.dev');
  await expect(page).toHaveURL(/\/comandas$/);
});

test('login errado mostra a mensagem da API', async ({ page }) => {
  await page.goto('/entrar');
  // E-mail que nenhum outro teste usa: não divide o limite de tentativas por minuto.
  await page.getByLabel('E-mail').fill('ninguem@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  // O Next também tem um role=alert (anúncio de rota): olha só dentro do formulário.
  await expect(page.locator('form').getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
});

test('sair encerra a sessão', async ({ page }, info) => {
  await entrar(page, 'rafael@demo.pentefino.dev');
  await expect(page).toHaveURL(/\/hoje$/);
  if (info.project.name === 'celular') {
    await page.getByRole('button', { name: 'Sua conta' }).click();
    await page
      .getByRole('dialog', { name: 'Sua conta' })
      .getByRole('button', { name: 'Sair' })
      .click();
  } else {
    // Computador: Sair fica no menu da conta, no topo (04/12/2026).
    await page.getByRole('button', { name: 'Sua conta' }).click();
    await page.locator('#menu-conta').getByRole('button', { name: 'Sair' }).click();
  }
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto('/hoje');
  await expect(page).toHaveURL(/\/entrar/);
});

// Fase 2 (pedido do dono em 29/11/2026): o topo do menu mostra o negócio, não a marca Pente Fino,
// e o painel leva o tipo de negócio (cor e forma do menu mudam por segmento).
test('o menu mostra o nome do negócio e o tipo de negócio', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'topo com abas só no computador');
  await entrar(page, 'dono@demo.pentefino.dev');
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.locator('[data-segmento="barbearia"]')).toBeVisible();
  const lateral = page.locator('header.menu-topo');
  // O topo mostra o nome do negócio, que abre a troca de negócio (a demonstração se chama
  // "Barbearia Pente Fino").
  await expect(lateral.getByRole('button', { name: /trocar de negócio/ })).toContainText(
    '(demonstração)',
  );
  await expect(
    lateral.locator('svg[aria-label="Pente Fino"], [data-marca-pente-fino]'),
  ).toHaveCount(0);
});
