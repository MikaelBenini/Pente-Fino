import { expect, test } from '@playwright/test';

// Fase 4 (ADR 0020; painel simples): o dono responde as perguntas do assistente com IA em Bot →
// Respostas, o resumo em uma frase acompanha as escolhas e a chave não volta para a tela. No fim
// desliga, para a demonstração voltar como estava.
test('assistente com IA: painel simples, ligar com a chave própria e desligar', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'celular', 'configuração no computador');
  test.setTimeout(90_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio/);

  await page.goto('/bot');
  await page.getByRole('tab', { name: '2. Respostas' }).click();
  await page.getByRole('tab', { name: 'Assistente com IA' }).click();
  const resumo = page.getByRole('region', { name: 'Como o assistente está agora' });
  await expect(resumo).toContainText('O assistente está desligado');

  try {
    await page.getByLabel('Sim, usar o assistente').check();
    await page.getByLabel('Só quando o bot não entender').check();
    await page.getByLabel('Só fora do horário de funcionamento').check();
    await page.getByLabel('Minha chave da Anthropic').check();
    await page
      // Rodada anterior pode ter deixado a chave salva: o campo vira "Trocar a chave".
      .getByLabel(/^(Chave da Anthropic|Trocar a chave)/)
      .fill('sk-ant-api03-chave-de-teste-do-navegador');
    await page.getByLabel(/Gastar no máximo/).fill('30,00');
    // Ficha do negócio (06/12/2026): sem o "o que o negócio faz", não liga. Rodada anterior pode ter
    // deixado a ficha preenchida: esvazia antes.
    await page.getByLabel('O que o negócio faz').fill('');
    await page.getByRole('button', { name: 'Salvar assistente' }).click();
    await expect(page.getByText(/o que o negócio faz antes de ligar/)).toBeVisible();
    await expect(page.getByLabel('O que o negócio faz')).toBeFocused();
    await page
      .getByLabel('O que o negócio faz')
      .fill('Barbearia clássica no centro, especialista em navalha e barba.');
    await page.getByRole('button', { name: 'Adicionar pergunta' }).click();
    await page.getByLabel('Pergunta 1').fill('Tem estacionamento?');
    await page.getByLabel('Resposta 1', { exact: true }).fill('Sim, convênio na Rua B.');
    await expect(page.getByRole('link', { name: 'Testar o bot' })).toBeVisible();
    await page
      .getByLabel('Observações para o assistente (opcional)')
      .fill('Sempre ofereça o combo corte + barba.');
    // O resumo muda antes de salvar.
    await expect(resumo).toContainText(
      'O assistente vai responder quando o bot não entender a mensagem, só fora do horário de funcionamento, gastando no máximo R$ 30,00 por mês.',
    );
    await expect(resumo).toContainText('Salve para valer.');
    await page.getByRole('button', { name: 'Salvar assistente' }).click();
    await expect(page.getByText('Assistente salvo.')).toBeVisible();
    await expect(resumo).toContainText('Gasto neste mês');
    await expect(page.getByText('Sua chave está guardada e protegida.')).toBeVisible();
    // O recado fica salvo na tela depois de recarregar.
    await page.reload();
    await page.getByRole('tab', { name: '2. Respostas' }).click();
    await page.getByRole('tab', { name: 'Assistente com IA' }).click();
    await expect(page.getByLabel('Observações para o assistente (opcional)')).toHaveValue(
      'Sempre ofereça o combo corte + barba.',
    );
    await expect(page.getByLabel('Pergunta 1')).toHaveValue('Tem estacionamento?');
    await expect(page.locator('body')).not.toContainText('sk-ant-api03');
  } finally {
    await page.getByLabel('Não, só o menu').check();
    await page.getByRole('button', { name: 'Salvar assistente' }).click();
    await expect(resumo).toContainText('O assistente está desligado');
  }
});
