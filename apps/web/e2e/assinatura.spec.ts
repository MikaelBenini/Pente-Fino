import { expect, test, type Page } from '@playwright/test';

// Etapa 10.1: contas de teste da cobrança — teste vencido e cartão recusado.
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|configuracao-inicial/);
}

test('teste vencido: aviso em toda tela, aba Assinatura e nada grava', async ({ page }) => {
  await entrar(page, 'expirado@demo.pentefino.dev');
  const aviso = page.getByRole('alert').filter({ hasText: 'teste grátis terminou' });
  await expect(aviso).toBeVisible();
  await aviso.getByRole('link', { name: 'Ver assinatura' }).click();
  await expect(page).toHaveURL(/\/configuracoes\?aba=assinatura$/);
  await expect(page.getByRole('heading', { name: 'Assinatura', level: 2 }).first()).toBeVisible();
  await expect(page.getByText('Teste terminado').filter({ visible: true })).toBeVisible();

  // Tentar gravar mostra a explicação, sem apagar nada.
  await page.goto('/clientes');
  await page.getByRole('button', { name: /Novo cliente/ }).click();
  const dialogo = page.getByRole('dialog', { name: 'Novo cliente' });
  await dialogo.getByLabel('Nome').fill('Cliente Bloqueado');
  await dialogo.getByRole('button', { name: /Cadastrar|Salvar/ }).click();
  await expect(dialogo.getByText(/só para consulta/)).toBeVisible();
});

test('cartão recusado: motivo e o formulário para assinar de novo', async ({ page }) => {
  await entrar(page, 'recusado@demo.pentefino.dev');
  await page.goto('/configuracoes?aba=assinatura');
  const recusa = page.getByRole('region', { name: 'Pagamento recusado' });
  await expect(recusa).toContainText('saldo insuficiente');
  // Sem cobrança automática ainda: assina de novo (Pix, boleto ou cartão).
  const assinar = page.getByRole('region', { name: 'Assinar o Pente Fino' });
  await assinar.getByLabel('CPF ou CNPJ de quem paga').fill('123');
  await expect(assinar.getByRole('button', { name: 'Assinar e pagar' })).toBeVisible();
  await page.getByRole('tab', { name: 'Faturas' }).click();
  await expect(
    page.getByRole('table', { name: 'Faturas da assinatura' }).filter({ visible: true }),
  ).toContainText('Recusada');
});

test('conta em dia não mostra aviso de assinatura', async ({ page }) => {
  await entrar(page, 'dono@demo.pentefino.dev');
  await expect(page.getByText(/teste grátis|fatura está vencida/)).toHaveCount(0);
});

// ADR 0037. A API tem os testes da regra; aqui, só a tela (a conta de demonstração não muda).
test('cancelar a assinatura: diz até quando usa, pede o motivo e deixa desfazer', async ({
  page,
}, info) => {
  let marcadoPara: string | null = null;
  const pedidos: unknown[] = [];
  const detalhe = async (buscar: () => Promise<{ json: () => Promise<object> }>) => ({
    ...(await (await buscar()).json()),
    cancelamento: {
      marcadoPara,
      clubeOnline: 2,
      plano: marcadoPara
        ? { pode: false, motivo: 'O cancelamento já está marcado.' }
        : {
            pode: true,
            tipo: 'agendado',
            ate: '2030-01-04',
            apagaEm: '2030-04-05',
            arrependimento: false,
          },
    },
  });
  await page.route(/\/conta\/assinatura$/, async (r) =>
    r.fulfill({ json: await detalhe(() => r.fetch()) }),
  );
  await page.route(/\/conta\/assinatura\/cancelar$/, async (r) => {
    pedidos.push(r.request().postDataJSON());
    marcadoPara = '2030-01-04';
    await r.fulfill({ json: {} });
  });
  await page.route(/\/conta\/assinatura\/desfazer-cancelamento$/, async (r) => {
    marcadoPara = null;
    await r.fulfill({ json: {} });
  });
  await entrar(page, 'dono@demo.pentefino.dev');
  await page.goto('/configuracoes?aba=assinatura');
  const secao = page.getByRole('region', { name: 'Cancelar a assinatura' });
  await expect(secao).toContainText('Você continua usando até 04/01/2030');
  await secao.getByRole('button', { name: 'Cancelar a assinatura' }).click();
  const dialogo = page.getByRole('dialog', { name: /^Cancelar o / });
  await expect(dialogo).toContainText('Seus dados ficam guardados até 05/04/2030');
  await expect(dialogo).toContainText('2 clientes pagam o clube pelo link');
  await dialogo.screenshot({ path: info.outputPath('cancelar.png') });
  // Sem motivo, nada vai para a API.
  await dialogo.getByRole('button', { name: 'Cancelar a assinatura' }).click();
  await expect(dialogo.getByText('Escolha o motivo.')).toBeVisible();
  expect(pedidos).toHaveLength(0);
  await dialogo.getByLabel('Por que está cancelando?').selectOption('uso_pouco');
  await dialogo.getByRole('button', { name: 'Cancelar a assinatura' }).click();
  const cancelada = page.getByRole('region', { name: 'Assinatura cancelada' });
  await expect(cancelada).toContainText('Você usa tudo até 04/01/2030');
  expect(pedidos).toEqual([{ motivo: 'uso_pouco' }]);
  await expect(page.getByRole('region', { name: 'Mudar de plano' })).toHaveCount(0);
  await page.locator('main').screenshot({ path: info.outputPath('cancelada.png') });
  await cancelada.getByRole('button', { name: 'Continuar com a assinatura' }).click();
  await expect(secao).toBeVisible();
});
