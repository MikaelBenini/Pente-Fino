import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { codigoDoPasso, passoDe } from './totp';
import type { Page } from '@playwright/test';

/** Uma tela do menu da administração (organizado por assunto em 28/11/2026). */
const menuAdmin = (page: Page, nome: string) =>
  page
    .getByRole('navigation', { name: 'Administração' })
    // O Chat mostra quantas conversas esperam: "Chat (2)".
    .getByRole('button', { name: new RegExp('^' + nome + '( \\(\\d+\\))?$') });

// Etapa 15.1: login da administração com segundo fator e a lista de contas.
test('administração: 1º acesso configura o autenticador, entra e vê as contas', async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name === 'celular', 'administração no computador');
  // Percorre todas as abas da administração: mais que os 30 s padrão quando roda junto.
  test.setTimeout(120_000);
  const email = `admin-${Date.now().toString(36)}@pentefino.dev`;
  const saida = execFileSync(
    'pnpm',
    [
      '--silent',
      '--filter',
      '@pente-fino/db',
      'admin:criar',
      '--email',
      email,
      '--nome',
      'Ana Teste',
    ],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' },
  );
  const senha = /Senha \(anote agora, não aparece de novo\): (\S+)/.exec(saida)![1]!;

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Entrar na administração' })).toBeVisible();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senha-errada');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('E-mail, senha ou código inválidos.')).toBeVisible();

  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Continuar' }).click();
  const configurar = page.getByRole('region', { name: 'Configure o segundo fator' });
  await expect(configurar.getByRole('img', { name: /QR code/ })).toBeVisible();
  const segredo = (await configurar.locator('code').textContent())!.trim();
  await page.getByLabel('Código do autenticador').fill(codigoDoPasso(segredo, passoDe(new Date())));
  await page.getByRole('button', { name: 'Confirmar código' }).click();

  // Início: o que precisa de atenção e os números do negócio.
  await expect(page.getByRole('heading', { name: 'Precisa de atenção' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Números do negócio' })).toBeVisible();
  await expect(page.getByText('Receita recorrente (MRR)')).toBeVisible();
  // Admin F3: cada pessoa escolhe os alertas que recebe por e-mail.
  const alertas = page.getByRole('region', { name: 'Meus alertas por e-mail' });
  const cadastroNovo = alertas.getByRole('checkbox', { name: /Cadastro novo/ });
  await cadastroNovo.click();
  await expect(cadastroNovo).toBeChecked();
  await expect(alertas.getByRole('status')).toHaveText('Alertas salvos.');
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Meus alertas por e-mail' })
      .getByRole('checkbox', { name: /Cadastro novo/ }),
  ).toBeChecked();
  // Admin F2: de onde vieram as contas novas do período.
  await expect(page.getByRole('region', { name: /^Contas novas por origem/ })).toBeVisible();
  // Admin F7: métricas de SaaS, com 6 meses fechados na tabela.
  const saas = page.getByRole('region', { name: 'Métricas de SaaS' });
  await expect(saas.getByRole('table', { name: 'MRR mês a mês' }).getByRole('row')).toHaveCount(7);
  await expect(saas.getByRole('table', { name: 'Coortes por mês de cadastro' })).toBeVisible();
  // Admin F1: funil de ativação, do cadastro ao pagamento.
  const funil = page.getByRole('region', { name: 'Funil de ativação' });
  const etapas = funil.getByRole('list', { name: 'Etapas do funil' });
  await expect(etapas.getByRole('listitem')).toHaveCount(7);
  await expect(etapas.getByRole('listitem').first()).toContainText('Cadastro');
  await expect(etapas.getByRole('listitem').last()).toContainText('1º pagamento');
  await expect(page.getByRole('list', { name: 'Contas por situação' })).toBeVisible();
  // Admin U1: período e números que levam à lista filtrada.
  await page.getByLabel('Período').selectOption('30dias');
  await expect(page.getByText('Contas novas por dia · últimos 30 dias')).toBeVisible();
  await page.getByRole('list', { name: 'Contas por situação' }).getByRole('button').first().click();
  await expect(page).toHaveURL(/#contas\?situacao=\w+$/);
  await expect(page.getByLabel('Situação')).not.toHaveValue('');
  await menuAdmin(page, 'Início').click();
  // Admin F6: o chat do site tem a aba própria.
  await menuAdmin(page, 'Chat').click();
  await expect(page.getByRole('heading', { name: 'Chat do site', level: 1 })).toBeVisible();
  await menuAdmin(page, 'Contas').click();
  await expect(page).toHaveURL(/#contas$/);
  await expect(page.getByRole('heading', { name: 'Contas', exact: true })).toBeVisible();
  const tabela = page.getByRole('table', { name: 'Contas das barbearias' });
  await expect(
    tabela.getByRole('rowheader', { name: /Barbearia Pente Fino/ }).first(),
  ).toBeVisible();
  // Admin F1c: filtrar pela etapa do funil em que a conta parou.
  const parouEm = page.getByRole('combobox', { name: 'Parou em' });
  await expect(parouEm.getByRole('option')).toHaveCount(8);
  await parouEm.selectOption('agendamento');
  await parouEm.selectOption('');
  // Admin F4: nota de saúde e a ordem por risco de cancelamento.
  await expect(tabela.getByRole('columnheader', { name: 'Saúde' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Ordenar por' }).selectOption('risco');
  await page.getByRole('combobox', { name: 'Ordenar por' }).selectOption('criada');
  // Auditoria de 04/12/2026: busca sem resultado diz o que fazer e limpa os filtros.
  await page.getByLabel('Buscar negócio pelo nome').fill('nenhuma-conta-com-este-nome');
  await expect(page.getByText('Nenhuma conta corresponde à busca e aos filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar busca e filtros' }).click();
  await expect(page.getByLabel('Buscar negócio pelo nome')).toHaveValue('');
  // Ficha da conta: busca, abre e estende o teste com motivo (fica no histórico).
  await page.getByLabel('Buscar negócio pelo nome').fill('Plano Básico');
  await tabela.getByRole('button', { name: 'Barbearia Plano Básico' }).click();
  const ficha = page.getByRole('dialog', { name: 'Barbearia Plano Básico' });
  await expect(ficha).toContainText('basico@demo.pentefino.dev');
  // Ficha em abas: Resumo, Ações, Cobranças e Histórico e notas.
  await ficha.getByRole('tab', { name: 'Ações' }).click();
  // A aba lista as ações em grupos; cada uma abre ao tocar (04/12/2026).
  await expect(ficha.getByText('Cobrança e plano')).toBeVisible();
  await ficha.getByText('Estender teste', { exact: true }).click();
  const estender = ficha.getByRole('form', { name: 'Estender teste' });
  await expect(estender.getByRole('button', { name: 'Salvar data' })).toBeDisabled();
  // O campo já vem dentro do limite de 60 dias (admin R6) e explica a cortesia.
  await expect(estender.getByText(/No máximo 60 dias a partir de hoje/)).toBeVisible();
  await estender.getByLabel('Motivo').fill('Cortesia do teste de navegador');
  await estender.getByRole('button', { name: 'Salvar data' }).click();
  await expect(estender.getByRole('status')).toHaveText('Feito. Ficou registrado no histórico.');
  await ficha.getByRole('tab', { name: 'Histórico e notas' }).click();
  await expect(ficha.getByRole('list', { name: 'Histórico da conta' })).toContainText(
    'Cortesia do teste de navegador',
  );
  await ficha.getByRole('button', { name: 'Fechar' }).click();
  // Venda presencial: cria a conta, abre a ficha e registra o Pix na hora.
  const sufixoVenda = Date.now().toString(36);
  await page.getByRole('button', { name: 'Nova venda' }).click();
  const venda = page.getByRole('dialog', { name: 'Nova venda' });
  await venda.getByLabel('Nome da barbearia').fill(`Barbearia da Feira ${sufixoVenda}`);
  await venda.getByLabel('Nome do dono').fill('Fábio Feira');
  await venda.getByLabel('E-mail do dono').fill(`feira-${sufixoVenda}@e2e.pentefino.dev`);
  await venda.getByLabel('WhatsApp do dono').fill('11966665555');
  await venda.getByLabel('Dias de teste').fill('0');
  // Admin U4: máscara, CPF conferido no campo e resumo antes de criar.
  await expect(venda.getByLabel('WhatsApp do dono')).toHaveValue('(11) 96666-5555');
  await venda.getByLabel('CPF ou CNPJ de quem paga').fill('11111111111');
  await venda.getByRole('button', { name: 'Criar conta e mandar convite' }).click();
  await expect(venda.getByText('CPF ou CNPJ inválido.')).toBeVisible();
  await venda.getByLabel('CPF ou CNPJ de quem paga').fill('52998224725');
  await expect(venda.getByLabel('CPF ou CNPJ de quem paga')).toHaveValue('529.982.247-25');
  await expect(venda.getByRole('region', { name: 'Resumo' })).toContainText(
    'Sem teste: registre o pagamento logo depois de criar.',
  );
  await venda.getByRole('button', { name: 'Criar conta e mandar convite' }).click();
  await expect(venda.getByRole('link', { name: 'Mandar convite pelo WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/5511966665555/,
  );
  await venda.getByRole('button', { name: 'Registrar pagamento agora' }).click();
  const fichaVenda = page.getByRole('dialog', { name: `Barbearia da Feira ${sufixoVenda}` });
  await fichaVenda.getByRole('tab', { name: 'Ações' }).click();
  await fichaVenda.getByText('Registrar pagamento', { exact: true }).first().click();
  const pagar = fichaVenda.getByRole('form', { name: 'Registrar pagamento' });
  await pagar.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(pagar.getByRole('status')).toHaveText('Feito. Ficou registrado no histórico.');
  await fichaVenda.getByRole('tab', { name: /^Cobranças/ }).click();
  await expect(fichaVenda.getByRole('table', { name: 'Cobranças da conta' })).toContainText(
    'Manual',
  );
  // Admin U3: próxima cobrança, ativação e notas da equipe.
  await fichaVenda.getByRole('tab', { name: 'Resumo' }).click();
  await expect(fichaVenda.getByText('Próxima cobrança')).toBeVisible();
  await expect(fichaVenda.getByText(/de \d primeiros passos/)).toBeVisible();
  await fichaVenda.getByRole('tab', { name: 'Histórico e notas' }).click();
  await fichaVenda
    .getByLabel('Nova nota')
    .fill('Combinado: ligar na sexta para ajudar com a agenda.');
  await fichaVenda.getByRole('button', { name: 'Salvar nota' }).click();
  await expect(fichaVenda.getByRole('list', { name: 'Notas da conta' })).toContainText(
    'Combinado: ligar na sexta',
  );
  await fichaVenda.getByRole('button', { name: 'Fechar' }).click();
  await menuAdmin(page, 'Vendas e site').click();
  await expect(page.getByRole('table', { name: 'Vendas por vendedor' })).toContainText('Ana Teste');
  await expect(page.getByRole('table', { name: 'Vendas por origem' })).toBeVisible();
  await menuAdmin(page, 'Cobrança').click();
  await expect(page.getByRole('heading', { name: 'Cobrança', exact: true })).toBeVisible();
  await page.getByLabel('Ver', { exact: true }).selectOption('recebidas');
  await expect(page.getByRole('table', { name: 'Cobranças recebidas' })).toContainText(
    `Barbearia da Feira ${sufixoVenda}`,
  );

  // Equipe: dá acesso a um vendedor (senha aparece uma vez) e a auditoria registra.
  await menuAdmin(page, 'Equipe').click();
  const darAcesso = page.getByRole('form', { name: 'Dar acesso' });
  await darAcesso.getByLabel('Nome').fill('Vítor Vendas');
  await darAcesso.getByLabel('E-mail').fill(`vitor-${sufixoVenda}@pentefino.dev`);
  await darAcesso.getByRole('button', { name: 'Criar acesso' }).click();
  const pronto = page.getByRole('dialog', { name: 'Acesso pronto' });
  await expect(pronto).toContainText(`vitor-${sufixoVenda}@pentefino.dev`);
  await pronto.getByRole('button', { name: 'Fechar' }).click();
  const equipe = page.getByRole('table', { name: 'Equipe da plataforma' });
  await expect(
    equipe.getByRole('row', { name: new RegExp(`vitor-${sufixoVenda}@`) }),
  ).toContainText('Falta configurar');
  await equipe
    .getByRole('row', { name: new RegExp(`vitor-${sufixoVenda}@`) })
    .getByRole('button', { name: 'Desativar' })
    .click();
  // Admin U6: desativar pede o motivo.
  const desativar = page.getByRole('dialog', { name: /^Desativar / });
  await desativar.getByLabel('Motivo').fill('Teste da equipe');
  await desativar.getByRole('button', { name: 'Desativar' }).click();
  // Admin F1b: quem foi desativado sai da lista; a caixa mostra de novo.
  await expect(equipe.getByRole('row', { name: new RegExp(`vitor-${sufixoVenda}@`) })).toHaveCount(
    0,
    { timeout: 20_000 },
  );
  await page.getByRole('checkbox', { name: /^Mostrar desativados/ }).check();
  // O banco de desenvolvimento acumula a equipe das execuções anteriores (mais de mil linhas):
  // a tabela leva mais que os 5 s padrão para se redesenhar depois de desativar.
  await expect(
    equipe.getByRole('row', { name: new RegExp(`vitor-${sufixoVenda}@`) }),
  ).toContainText('Desativado', { timeout: 20_000 });
  await menuAdmin(page, 'Auditoria').click();
  await page.getByRole('combobox', { name: 'Ação', exact: true }).selectOption('criar_membro');
  await expect(page.getByRole('table', { name: 'Auditoria da plataforma' })).toContainText(
    `vitor-${sufixoVenda}@pentefino.dev`,
  );
  // Admin U7: detalhe legível (sem JSON) e exportação em CSV.
  await expect(page.getByRole('table', { name: 'Auditoria da plataforma' })).not.toContainText(
    '{"',
  );
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/^auditoria-pente-fino-\d{4}-\d{2}-\d{2}\.csv$/);

  // Configurações (reteste de 07/12/2026): cinco áreas; formulários abrem sob demanda.
  await menuAdmin(page, 'Configurações').click();
  const area = (nome: string) => page.getByRole('tab', { name: nome, exact: true }).click();

  // Comercial: preços em vigor primeiro; nova tabela valida o valor em reais.
  const precos = page.getByRole('region', { name: 'Planos e preços' });
  // Um bloco por produto, com tudo o que se vende (pedido do dono em 14/12/2026).
  await expect(precos.getByText(/^Em vigor desde/)).toBeVisible();
  for (const nome of [
    'Bot de WhatsApp',
    'Barbearia, salão e unhas',
    'Clínica de estética',
    'Tatuagem e piercing',
    'Adicionais',
  ])
    await expect(precos.getByRole('table', { name: nome })).toBeVisible();
  await precos.screenshot({ path: info.outputPath('precos.png') });
  await expect(precos.getByRole('form', { name: 'Mudar preços' })).toHaveCount(0);
  await precos.getByRole('button', { name: 'Mudar preços' }).click();
  const novaTabela = precos.getByRole('form', { name: 'Mudar preços' });
  const bot = novaTabela.getByLabel('Bot de WhatsApp, 1 número de WhatsApp, mensal (R$)');
  await bot.fill('89,99');
  await expect(novaTabela.getByRole('status')).toHaveText('1 preço mudou.');
  await precos.screenshot({ path: info.outputPath('precos-editar.png') });
  await novaTabela.getByRole('button', { name: 'Revisar e salvar' }).click();
  const revisao = page.getByRole('dialog', { name: 'Salvar os preços novos?' });
  await expect(revisao).toContainText('Bot de WhatsApp, 1 número de WhatsApp (mensal)');
  await expect(revisao).toContainText('89,99');
  await revisao.getByRole('button', { name: 'Voltar' }).click();
  await bot.fill('abc');
  await expect(novaTabela.getByText('Digite em reais, ex.: 79,90.').first()).toBeVisible();
  await expect(novaTabela.getByRole('button', { name: 'Revisar e salvar' })).toBeDisabled();
  await novaTabela.getByRole('button', { name: 'Cancelar' }).click();

  // O preço salvo aqui é o do site, na hora (14/12/2026): a frase das dúvidas muda junto.
  const rotuloExtra = 'Bot de WhatsApp, Cada número a mais, mensal (R$)';
  const trocarExtra = async (valor: string | null) => {
    await precos.getByRole('button', { name: 'Mudar preços' }).click();
    const campo = precos.getByLabel(rotuloExtra);
    const antes = await campo.inputValue();
    await campo.fill(valor ?? antes);
    await precos.getByRole('button', { name: 'Revisar e salvar' }).click();
    await page
      .getByRole('dialog', { name: 'Salvar os preços novos?' })
      .getByRole('button', { name: 'Salvar preços' })
      .click();
    await expect(precos.getByRole('form', { name: 'Mudar preços' })).toHaveCount(0);
    return antes;
  };
  // A primeira visita depois de gravar pode ainda trazer a página guardada; a seguinte já vem com
  // o preço novo (o cache do site é renovado em segundo plano). Por isso, tenta de novo.
  const duvidaDoNumero = async (preco: string) => {
    const site = await page.context().newPage();
    await expect(async () => {
      await site.goto('/bot-de-whatsapp');
      await site.getByText('Posso ter mais de um número?').click();
      await expect(site.getByText(`Cada número a mais custa R$ ${preco} por mês`)).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    await site.close();
  };
  const precoDeAntes = await trocarExtra('33,33');
  // Até 14/12/2026 a tabela mais nova é a programada para 15/12: a mudança nela ainda não vale.
  const jaVale = Date.now() >= Date.parse('2026-12-15T00:00:00-03:00');
  await duvidaDoNumero(jaVale ? '33,33' : precoDeAntes);
  await trocarExtra(precoDeAntes);
  await duvidaDoNumero(precoDeAntes);

  // Cupom: 101% não salva; cria, vê o desconto no cadastro do site e desativa.
  const cupons = page.getByRole('region', { name: 'Cupons' });
  const codigoCupom = `PW${sufixoVenda.toUpperCase()}`.slice(0, 20);
  await cupons.getByRole('button', { name: 'Novo cupom' }).click();
  const novoCupom = cupons.getByRole('form', { name: 'Novo cupom' });
  await novoCupom.getByLabel('Código').fill(codigoCupom);
  await novoCupom.getByLabel('Desconto (%)').fill('101');
  await expect(novoCupom.getByText('O desconto vai até 100%.').first()).toBeVisible();
  await expect(novoCupom.getByRole('button', { name: 'Criar cupom' })).toBeDisabled();
  await novoCupom.getByLabel('Desconto (%)').fill('25');
  await novoCupom.getByRole('button', { name: 'Criar cupom' }).click();
  await expect(cupons.getByRole('table', { name: 'Cupons', exact: true })).toContainText(
    codigoCupom,
  );
  const site = await browser.newContext();
  const cadastro = await site.newPage();
  await cadastro.goto(`/cadastro?cupom=${codigoCupom.toLowerCase()}`);
  await cadastro.getByRole('button', { name: 'Trocar plano' }).click();
  await cadastro.getByLabel('Cupom de desconto (opcional)').focus();
  await cadastro.getByLabel('Cupom de desconto (opcional)').blur();
  await expect(cadastro.getByText(/^25% de desconto para sempre aplicado/)).toBeVisible();
  await site.close();
  await cupons
    .getByRole('row', { name: new RegExp(codigoCupom) })
    .getByRole('button', { name: 'Desativar' })
    .click();
  await expect(
    cupons
      .getByRole('table', { name: 'Cupons', exact: true })
      .getByRole('row', { name: new RegExp(codigoCupom) }),
  ).toContainText('Desativado');

  // Comunicação: aviso geral (vale 15 min) com período validado e confirmação com o alcance.
  await area('Comunicação');
  const avisoGeral = page.getByRole('region', { name: 'Aviso geral' });
  const local = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);
  await avisoGeral.getByLabel('Texto').fill(`Novidade do teste ${sufixoVenda}`);
  // Admin U8: prévia como a barbearia vê.
  await expect(avisoGeral.getByRole('figure', { name: 'Prévia do aviso' })).toContainText(
    `Novidade do teste ${sufixoVenda}`,
  );
  // Admin F8: escolher o público mostra para quem vai; sem marcar nada, vai para todas.
  const quemVe = avisoGeral.getByRole('group', { name: 'Quem vê' });
  await quemVe.getByRole('checkbox', { name: 'Premium', exact: true }).check();
  await expect(quemVe.getByText(/plano Premium/)).toBeVisible();
  await quemVe.getByRole('checkbox', { name: 'Premium', exact: true }).uncheck();
  await expect(quemVe.getByText(/^Todas as barbearias/)).toBeVisible();
  // Fim antes do início: erro no campo e "Publicar aviso" desligado.
  await avisoGeral.getByLabel('De').fill(local(Date.now() + 60 * 60_000));
  await avisoGeral.getByLabel('Até').fill(local(Date.now() + 30 * 60_000));
  await expect(avisoGeral.getByText('O fim vem depois do início.').first()).toBeVisible();
  await expect(avisoGeral.getByRole('button', { name: 'Publicar aviso' })).toBeDisabled();
  await avisoGeral.getByLabel('De').fill(local(Date.now() - 60_000));
  await avisoGeral.getByLabel('Até').fill(local(Date.now() + 15 * 60_000));
  await avisoGeral.getByRole('button', { name: 'Publicar aviso' }).click();
  const confirmar = page.getByRole('dialog', { name: 'Publicar o aviso?' });
  await expect(confirmar).toContainText(/contas? veem? hoje|conta vê hoje/);
  await confirmar.getByRole('button', { name: 'Publicar aviso' }).click();
  await expect(avisoGeral.getByText('Aviso publicado.')).toBeVisible();
  const outroNavegador = await browser.newContext();
  const barbearia = await outroNavegador.newPage();
  await barbearia.goto('/entrar');
  await barbearia.getByLabel('E-mail').fill('gestor@demo.pentefino.dev');
  await barbearia.getByLabel('Senha').fill('pentefino123');
  await barbearia.getByRole('button', { name: 'Entrar' }).click();
  await expect(barbearia.getByText(`Novidade do teste ${sufixoVenda}`)).toBeVisible();
  await outroNavegador.close();
  await avisoGeral.getByRole('button', { name: 'Tirar o aviso' }).click();
  await expect(avisoGeral.getByRole('button', { name: 'Tirar o aviso' })).toHaveCount(0);

  // Modelos de e-mail: variável desconhecida aparece e trava o salvar; o teste diz a versão.
  const modelos = page.getByRole('region', { name: 'Modelos de e-mail' });
  await modelos.getByLabel('E-mail', { exact: true }).selectOption('pagamento_recebido');
  await modelos.getByLabel('Assunto').fill('Pagamento da {{variavel_invalida}}');
  await expect(modelos.getByText(/não preenche \{\{variavel_invalida\}\}/)).toBeVisible();
  await expect(modelos.getByRole('button', { name: 'Salvar modelo' })).toBeDisabled();
  await modelos.getByLabel('Assunto').fill('Pagamento da {{conta}} recebido');
  await expect(modelos.getByRole('figure', { name: 'Pré-visualização' })).toContainText(
    'Pagamento da Barbearia do Carlos recebido',
  );
  // Admin U8: o modelo sai para quem está logado (a versão salva, e a tela diz isso).
  await modelos.getByRole('button', { name: 'Mandar teste da versão salva' }).click();
  await expect(modelos.getByText(/O servidor aceitou o e-mail/)).toBeVisible({ timeout: 15_000 });

  // Financeiro e fiscal: nota fiscal (admin R2), o Asaas de teste tem os dados completos.
  await area('Financeiro e fiscal');
  const nota = page.getByRole('region', { name: 'Nota fiscal das mensalidades' });
  await expect(nota.getByText('Tudo conferido: a emissão pode ser ligada.')).toBeVisible();
  await expect(nota.getByRole('button', { name: 'Conferir de novo no Asaas' })).toBeVisible();
  const taxa = page.getByRole('region', { name: 'Clube online: taxa da plataforma' });
  await taxa.getByLabel('Taxa (%)').fill('21');
  await expect(taxa.getByText('A taxa vai até 20%.').first()).toBeVisible();
  await expect(taxa.getByRole('button', { name: 'Salvar taxa do clube' })).toBeDisabled();

  // Atendimento: respostas prontas numa lista; uma aberta por vez.
  await area('Atendimento');
  const respostas = page.getByRole('region', { name: 'Respostas prontas do chat' });
  await expect(respostas.getByRole('list', { name: 'Respostas prontas' })).toContainText(
    'Preço dos planos',
  );
  await respostas.getByRole('button', { name: 'Editar Preço dos planos' }).click();
  await expect(respostas.getByLabel('Título')).toHaveValue('Preço dos planos');

  // Integrações: estado e teste à mão; editar abre o formulário.
  await area('Integrações');
  const smtp = page.getByRole('region', { name: 'E-mail (SMTP)' });
  await expect(smtp).toContainText('SMTP do .env');
  await smtp.getByRole('button', { name: 'Mandar e-mail de teste' }).click();
  await expect(smtp.getByText(/O servidor aceitou o e-mail/)).toBeVisible({ timeout: 15_000 });
  await expect(smtp.getByText(/Resposta do servidor: 250/)).toBeVisible();
  // Testar conexão usa o que está nos campos, antes de salvar.
  await smtp.getByRole('button', { name: 'Configurar SMTP aqui' }).click();
  await smtp.getByLabel('Servidor', { exact: true }).fill('127.0.0.1');
  await smtp.getByLabel('Porta', { exact: true }).fill('1');
  await smtp.getByRole('button', { name: 'Testar conexão' }).click();
  await expect(smtp.getByRole('alert')).toContainText('porta 1', { timeout: 15_000 });

  // Histórico de preços leva à auditoria filtrada.
  await area('Comercial');
  await precos.getByText('Mudanças anteriores').click();
  await precos.getByRole('button', { name: 'Ver o histórico na auditoria' }).click();
  await expect(page).toHaveURL(/#auditoria\?acao=configurar_precos$/);
  await expect(page.getByRole('combobox', { name: 'Ação', exact: true })).toHaveValue(
    'configurar_precos',
  );
  await menuAdmin(page, 'Saúde do sistema').click();
  // Reorganizada em 16/11/2026: resumo no alto e as abas Servidor, WhatsApp e rotinas, Erros e
  // e-mails e Integrações.
  await expect(page.getByText(/^Tudo certo\.$|pontos? pedem? atenção/).first()).toBeVisible();
  // Admin U9: versão, backup, disco e certificado; limpeza explica o que fica.
  await expect(page.getByText('Versão em produção')).toBeVisible();
  await expect(page.getByText('Último backup')).toBeVisible();
  await expect(page.getByText(/Conta que paga e conta em cortesia/)).toBeVisible();
  await page.getByRole('tab', { name: 'WhatsApp e rotinas' }).click();
  await expect(page.getByRole('table', { name: 'Filas' })).toContainText('E-mails');
  await page.getByRole('tab', { name: 'Erros e e-mails' }).click();
  await expect(page.getByRole('heading', { name: 'E-mails que não saíram' })).toBeVisible();
  // Admin R10: mudar o endereço com a página aberta troca a aba (antes ficava em Saúde).
  await page.evaluate(() => {
    window.location.hash = 'contas';
  });
  await expect(page.getByRole('heading', { name: 'Contas', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Versão em produção')).toBeVisible();
  await page.getByRole('tab', { name: 'Integrações' }).click();
  await expect(
    page.getByRole('region', { name: 'Nota fiscal das mensalidades' }).getByText(/Emissão/),
  ).toBeVisible();
  await menuAdmin(page, 'Início').click();

  // A sessão da barbearia não existe aqui, e a da administração não abre o painel.
  await page.goto('/app');
  await expect(page).toHaveURL(/\/entrar/);
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar na administração' })).toBeVisible();
});
