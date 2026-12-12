import { expect, test, type Page } from '@playwright/test';

// Modo implantação (pedido do dono em 01/12/2026): a faixa diz o próximo passo em toda tela, a
// tela do passo explica o que fazer e, ao terminar a etapa 1, aparece o roteiro do primeiro dia.
// O estado dos passos é simulado (a demonstração já fez tudo).
const base = {
  servicos: false,
  equipe: false,
  convite: false,
  whatsapp: false,
  agendamento: false,
  comanda: false,
  meta: false,
  notificacoes: false,
  ficha: false,
  pacote: false,
};

async function comPassos(page: Page, feitos: Partial<typeof base>) {
  await page.unroute('**/api/conta/primeiros-passos');
  await page.route('**/api/conta/primeiros-passos', (r) =>
    r.fulfill({ json: { ...base, ...feitos } }),
  );
}

test('implantação: próximo passo em toda tela, o que fazer na tela e o roteiro do primeiro dia', async ({
  page,
}) => {
  await comPassos(page, { servicos: true });
  await page.addInitScript(() => {
    localStorage.removeItem('pf-implantacao-roteiro-visto');
    sessionStorage.removeItem('pf-implantacao-depois');
  });
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  const faixa = page.getByRole('region', { name: 'Implantação' });
  await expect(faixa).toContainText('Para atender hoje: passo 2 de 4');
  await expect(faixa).toContainText('Cadastrar os barbeiros');
  await faixa.getByRole('link', { name: 'Fazer agora' }).click();
  await expect(page).toHaveURL(/\/equipe/);
  await expect(faixa).toContainText('Aqui:');
  await expect(faixa).toContainText('Adicionar barbeiro');
  await expect(faixa).toContainText('Ele se marca sozinho.');

  // Equipe pronta: a faixa passa para o WhatsApp.
  await comPassos(page, { servicos: true, equipe: true });
  await page.reload();
  await expect(faixa).toContainText('passo 3 de 4');
  await expect(faixa).toContainText('Conectar o WhatsApp');

  // Etapa 1 inteira: o roteiro do primeiro dia, uma vez.
  await comPassos(page, { servicos: true, equipe: true, whatsapp: true, agendamento: true });
  await page.goto('/inicio');
  const roteiro = page.getByRole('region', { name: /Pronto para atender/ });
  await expect(roteiro).toContainText('Abra o caixa');
  await expect(roteiro).toContainText('Feche o caixa no fim do dia');
  await page.getByRole('button', { name: 'Fechar o roteiro do primeiro dia' }).click();
  await expect(roteiro).toBeHidden();
  // Etapa 2 não persegue: fora da tela do passo, sem faixa.
  await expect(faixa).toBeHidden();
});

test('função desligada: a tela diz ao dono onde ligar (I2)', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);
  // As funções da demonstração mudam nos outros testes: aqui, todas desligadas.
  await page.route('**/api/auth/eu', async (r) => {
    const resposta = await r.fetch();
    await r.fulfill({ response: resposta, json: { ...(await resposta.json()), funcoes: [] } });
  });
  await page.goto('/pacotes');
  await expect(page.getByRole('heading', { name: 'Esta função está desligada' })).toBeVisible();
  await page.getByRole('link', { name: 'Abrir Configurações' }).click();
  await expect(page).toHaveURL(/\/configuracoes/);
});
