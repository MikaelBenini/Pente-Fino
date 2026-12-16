import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// ADR 0026, parte 1: o dono conecta o Instagram da unidade pelo login da Meta e desconecta.
test('dono conecta e desconecta o Instagram na aba Instagram', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'a mesma conta nos dois aparelhos: um só basta');
  test.setTimeout(60_000); // conexão, fluxo e postagens no mesmo teste
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  // O link antigo de Configurações leva para a aba própria.
  await page.goto('/configuracoes?aba=instagram');
  await page.waitForURL(/\/instagram\?aba=conta/);
  const secao = page.getByRole('region', { name: 'Conta e bot' });
  await expect(secao.getByRole('heading', { name: 'Conta e bot' })).toBeVisible();
  // Volta ao começo se uma rodada anterior deixou contas conectadas.
  const desconectar = secao.getByRole('button', { name: 'Desconectar' });
  while ((await desconectar.count()) > 0) {
    const antes = await desconectar.count();
    await desconectar.first().click();
    await expect(desconectar).toHaveCount(antes - 1);
  }
  // Até a Meta liberar, quem não conectou vê o aviso (pedido do dono em 16/12/2026).
  await expect(page.getByText('O Instagram ainda não está liberado.')).toBeVisible();
  // Login da Meta (I5): o provedor falso volta na hora com o código.
  await secao.getByRole('button', { name: 'Conectar com o Instagram' }).first().click();
  await expect(secao.getByText('@demo.login').first()).toBeVisible();
  await desconectar.first().click();
  await expect(desconectar).toHaveCount(0);
  // Saiu do login sem liberar: diz o que houve e volta.
  await page.goto('/instagram/retorno?error=access_denied');
  await expect(page.getByText('Você saiu do login da Meta sem liberar a conta.')).toBeVisible();
  await page.getByRole('link', { name: 'Voltar para Conta e bot' }).click();
  // Com o login pronto, o token não aparece para o cliente.
  await expect(
    secao.getByRole('button', { name: 'Conectar com o Instagram' }).first(),
  ).toBeVisible();
  await expect(secao.getByLabel('Token de acesso')).toHaveCount(0);
  await expect(secao.getByText('Como gerar o token')).toHaveCount(0);
  // Servidor sem o login configurado: só aí a tela mostra o campo do token.
  await page.route('**/api/instagram', async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({
      response: resposta,
      json: { ...(await resposta.json()), loginPronto: false },
    });
  });
  await page.reload();
  await expect(secao.getByText('Como gerar o token')).toBeVisible();
  const campo = secao.getByLabel('Token de acesso').first();
  await campo.fill('curto');
  await secao.getByRole('button', { name: 'Conectar o Instagram' }).first().click();
  await expect(secao).toContainText('Cole o token inteiro');
  // Provedor falso: token-<id>-<usuario> abre a conta.
  const id = String(Date.now());
  await campo.fill(`token-${id}-demo.instagram`);
  await secao.getByRole('button', { name: 'Conectar o Instagram' }).first().click();
  await expect(secao.getByText('@demo.instagram').first()).toBeVisible();
  await expect(secao).not.toContainText(`token-${id}`);
  await page.unroute('**/api/instagram');

  // Fluxo do bot: "criar um diferente" libera o editor do Instagram (pedido do dono, 11/12/2026).
  const fluxo = secao.getByRole('group', { name: 'Fluxo do bot no Instagram' });
  const editar = secao.getByRole('link', { name: 'Editar o fluxo do Instagram' });
  await fluxo.getByLabel('Usar o do WhatsApp').click();
  await expect(fluxo.getByLabel('Usar o do WhatsApp')).toBeChecked();
  await expect(editar).toHaveCount(0);
  await fluxo.getByLabel('Criar um diferente para o Instagram').click();
  await editar.click();
  await expect(page).toHaveURL(/\/bot\?escopo=instagram/);
  await expect(page.getByLabel('Editando')).toHaveValue('instagram');
  await expect(page.getByText('Este fluxo responde só no Direct do Instagram')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Menu e palavras-chave' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Automáticas/ })).toHaveCount(0);
  await page.goto('/instagram?aba=conta');
  await fluxo.getByLabel('Usar o do WhatsApp').click();
  await expect(editar).toHaveCount(0);

  // Postagens (I4): agendar vendo a prévia, mudar e apagar.
  await page.goto('/instagram?aba=postagens');
  const painel = page.getByRole('tabpanel', { name: 'Postagens' });
  const legenda = `Corte de teste ${id} #degrade`;
  await painel.getByRole('button', { name: 'Publicar agora' }).click();
  await expect(painel.getByText('Escolha pelo menos uma foto.')).toBeVisible();
  await painel
    .getByLabel('Fotos da postagem')
    .setInputFiles(['public/site/celular-desempenho.webp', 'public/site/agenda.webp']);
  await expect(painel.getByText('Fotos (2 de 10)')).toBeVisible();
  await painel.getByRole('textbox', { name: 'Legenda' }).fill(legenda);
  await expect(painel.getByText('1 de 30 hashtags')).toBeVisible();
  await expect(painel.getByRole('figure').getByAltText('Foto 1 de 2')).toBeVisible();
  await painel.getByLabel('Escolher dia e hora').check();
  await painel.getByRole('button', { name: 'Agendar postagem' }).click();
  await expect(painel.getByText('Escolha o dia e a hora.')).toBeVisible();
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await painel.getByLabel('Dia e hora', { exact: true }).fill(`${amanha}T10:30`);
  await painel.getByRole('button', { name: 'Agendar postagem' }).click();
  await expect(painel.getByText('Postagem agendada para')).toBeVisible();
  const agendadas = painel.getByRole('region', { name: 'Agendadas' });
  const linha = agendadas.getByRole('listitem').filter({ hasText: legenda });
  await expect(linha).toContainText('Sai em');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
  await linha.getByRole('button', { name: 'Mudar' }).click();
  await expect(painel.getByRole('textbox', { name: 'Legenda' })).toHaveValue(legenda);
  await painel.getByRole('button', { name: 'Guardar rascunho' }).click();
  const rascunho = painel
    .getByRole('region', { name: 'Rascunhos' })
    .getByRole('listitem')
    .filter({ hasText: legenda });
  await rascunho.getByRole('button', { name: 'Apagar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apagar' }).click();
  await expect(rascunho).toHaveCount(0);

  await page.goto('/instagram?aba=conta');
  await secao.getByRole('button', { name: 'Desconectar' }).first().click();
  await expect(
    secao.getByRole('button', { name: 'Conectar com o Instagram' }).first(),
  ).toBeVisible();
});

// Visto na gravação para a Meta (12/12/2026): a lista da aba Instagram, já em memória, somava de
// novo a conversa que Conversas já contava ("2 clientes esperando" com uma só).
test('cliente esperando no Direct conta uma vez só', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  // A mesma conversa aparece nas duas listas: a de Conversas e a da aba Instagram.
  await page.route(/\/api\/conversas(\?.*)?$/, async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), aguardando: 1 } });
  });
  // A demonstração não tem Instagram conectado: finge que tem, com o Direct também em Conversas.
  await page.route('**/api/conta/situacao', async (rota) => {
    const resposta = await rota.fetch();
    const json = { ...(await resposta.json()), instagram: true, directEm: 'conversas' };
    await rota.fulfill({ response: resposta, json });
  });
  const daAba = page.waitForResponse((r) => /\/api\/conversas\?.*canal=instagram/.test(r.url()));
  await page.goto('/instagram');
  await daAba;
  // Com a conta conectada, o dono cai direto no Direct.
  await expect(page.getByRole('tab', { name: 'Direct' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('1 cliente está esperando resposta.')).toBeVisible();
  await expect(page.getByText('2 clientes estão esperando resposta.')).toHaveCount(0);
});
