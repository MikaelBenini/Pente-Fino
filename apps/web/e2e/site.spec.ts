import { expect, test } from '@playwright/test';
import { CONCORRENTES } from '../src/conteudo/comparativos';

// Site público: página inicial, planos, termos, privacidade, SEO e o caminho até o cadastro.

// Vitrine (pedido do dono em 30/11/2026): a página inicial vende os produtos, não só a barbearia.
test('página inicial: os produtos, as telas em slides e o teste do bot', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: /Seu WhatsApp responde sozinho/ }),
  ).toBeVisible();
  // ADR 0036: cada público vê só o seu produto.
  const produto = (name: string) => page.getByRole('heading', { level: 3, name });
  await expect(produto('Bot de WhatsApp')).toBeVisible();
  await expect(produto('Sistema para barbearia')).toBeHidden();
  await page.getByRole('radio', { name: /Controlar o negócio/ }).check();
  await expect(produto('Sistema para barbearia')).toBeVisible();
  await expect(produto('Beleza, estética e tatuagem')).toBeVisible();
  await expect(produto('Bot de WhatsApp')).toBeHidden();
  const slides = page.getByRole('region', { name: 'Telas do sistema' });
  await expect(slides.getByRole('button', { name: 'Tela anterior' })).toBeDisabled();
  await slides.getByRole('button', { name: 'Ir para: Agenda do dia' }).click();
  await expect(slides.getByRole('button', { name: 'Ir para: Agenda do dia' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(slides.getByRole('button', { name: 'Tela anterior' })).toBeEnabled();
  // A ação principal da primeira tela leva direto ao teste do bot (com o cupom enquanto vale).
  await page.getByRole('link', { name: 'Testar o bot grátis' }).first().click();
  await expect(page).toHaveURL(/licenca=atendimento/);
  // 07/12/2026: o plano do bot não leva o nome nem os limites do plano Agenda.
  await expect(page.getByText('1 número de WhatsApp', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('até 2 profissionais')).toHaveCount(0);
  await page.getByRole('button', { name: 'Trocar plano' }).click();
  await expect(page.getByText(/Agenda \(adicional\), mais R\$ 10,00/)).toBeVisible();
});

test('página da barbearia apresenta a proposta e leva ao teste grátis', async ({ page }) => {
  await page.goto('/barbearia');
  await expect(page.getByRole('heading', { level: 1, name: /Saiba quanto sobra/ })).toBeVisible();
  // Calculadora: R$ 60 com 45% de comissão e R$ 3,50 de produto sobra R$ 29,50 por corte.
  const calculadora = page.getByRole('region', { name: 'Quanto sobra de cada corte?' });
  await calculadora.getByLabel('Preço do corte').fill('60');
  await expect(calculadora.getByText('R$ 29,50').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Perguntas frequentes' })).toBeVisible();
  await page
    .getByRole('link', { name: /Testar 14 dias grátis/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/cadastro/);
  await expect(page.getByRole('heading', { name: 'Comece seu teste grátis' })).toBeVisible();
});

test('planos: anual, calculadora do Premium e cadastro com plano escolhido', async ({ page }) => {
  await page.goto('/planos');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Anual é o padrão: Pro a R$ 124,90/mês.
  await expect(page.getByText('R$ 124,90').first()).toBeVisible();
  // ADR 0036: quem quer só o bot não vê os planos do sistema.
  const planoDoBot = page.getByRole('region', { name: /Bot de WhatsApp, para qualquer negócio/ });
  await expect(planoDoBot).toBeHidden();
  await page.getByRole('radio', { name: /Responder no WhatsApp/ }).check();
  await expect(planoDoBot).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O que vem em cada plano' })).toBeHidden();
  await page.getByRole('radio', { name: /Controlar o negócio/ }).check();
  await page.getByRole('radio', { name: 'Mensal' }).click();
  await expect(page.getByText('R$ 149,90').first()).toBeVisible();
  // Premium mensal com 2 unidades: 249,90 + 99,90; com 3: + 99,90.
  await expect(page.getByText('R$ 349,80')).toBeVisible();
  await page.getByRole('button', { name: 'Uma unidade a mais' }).click();
  await expect(page.getByText('R$ 449,70')).toBeVisible();
  await expect(page.getByText('Em breve').first()).toBeVisible();

  await page.getByRole('link', { name: /Testar 14 dias grátis no plano Premium/ }).click();
  await expect(page).toHaveURL(/plano=premium&ciclo=mensal/);
  // O plano escolhido aparece no resumo; as opções abrem em "Trocar plano".
  await expect(page.getByText('Depois do teste: Premium')).toBeVisible();
  await page.getByRole('button', { name: 'Trocar plano' }).click();
  await expect(page.getByRole('radio', { name: /Premium/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Mensal' })).toBeChecked();
});

test('cadastro ignora plano inválido na URL', async ({ page }) => {
  await page.goto('/cadastro?plano=<script>&ciclo=x');
  await page.getByRole('button', { name: 'Trocar plano' }).click();
  await expect(page.getByRole('radio', { name: /^Pro/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Mensal' })).toBeChecked();
  await expect(page.getByRole('link', { name: 'termos de uso' })).toHaveAttribute(
    'href',
    '/termos',
  );
});

// O preço novo do bot vale desde 15/12/2026 (ADR 0035), no horário de São Paulo.
const PRECO_DO_BOT = Date.now() < Date.parse('2026-12-15T00:00:00-03:00') ? 'R$ 49,90' : 'R$ 79,99';

// Fase 5: cada ramo tem a sua página, com o preço da licença dele e o cadastro já no ramo certo.
for (const r of [
  {
    caminho: '/sistema-para-salao-de-beleza',
    h1: /salão cheio/,
    preco: 'R$ 79,90',
    licenca: 'beleza',
  },
  {
    caminho: '/sistema-para-clinica-de-estetica',
    h1: /Cada sessão/,
    preco: 'R$ 89,90',
    licenca: 'estetica',
  },
  {
    caminho: '/sistema-para-estudio-de-tatuagem',
    h1: /Agenda de estúdio/,
    preco: 'R$ 69,90',
    licenca: 'tatuagem',
  },
  {
    caminho: '/bot-de-whatsapp',
    h1: /Bot de WhatsApp/,
    preco: PRECO_DO_BOT,
    licenca: 'atendimento',
  },
])
  test(`${r.caminho}: preço da licença, cadastro no ramo certo e sem rolar para o lado`, async ({
    page,
  }) => {
    await page.goto(r.caminho);
    await expect(page.getByRole('heading', { level: 1, name: r.h1 })).toBeVisible();
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      new RegExp(`${r.caminho}$`),
    );
    const planos = page.getByRole('region', { name: 'Quanto custa' });
    await expect(planos.getByText(r.preco)).toBeVisible();
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
    await page
      .getByRole('main')
      .getByRole('link', { name: 'Testar 14 dias grátis' })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`licenca=${r.licenca}`));
  });

test('termos e privacidade abrem sem login', async ({ page }) => {
  await page.goto('/termos');
  await expect(page.getByRole('heading', { level: 1, name: 'Termos de uso' })).toBeVisible();
  await page.goto('/privacidade');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Política de privacidade' }),
  ).toBeVisible();
  await expect(page.getByText(/controladora/).first()).toBeVisible();
});

test('com sessão, a página inicial leva para o app', async ({ page }) => {
  await page.goto('/entrar');
  // Gestor: o dono já entra em muitos testes e o login tem limite por minuto.
  await page.getByLabel('E-mail').fill('gestor@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/inicio|agenda/);
  const destino = new URL(page.url()).pathname;
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`${destino}$`));
});

test('robots, sitemap e imagem de compartilhamento', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /app');
  expect(robots).toContain('Sitemap:');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/planos');
  expect(sitemap).toContain('/comissao-de-barbeiro');
  expect(sitemap).toContain('/sistema-para-salao-de-beleza');
  const og = await request.get('/opengraph-image');
  expect(og.ok()).toBe(true);
  expect(og.headers()['content-type']).toContain('image/png');
});

for (const rota of [
  '/',
  '/planos',
  '/termos',
  '/privacidade',
  '/sistema-para-barbearia',
  '/melhor-sistema-para-barbearia',
]) {
  test(`${rota} não rola para o lado`, async ({ page }) => {
    await page.goto(rota);
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
  });
}

// ─── Briefing do site (docs/historico/melhorias-2026-11-10.md, parte 3) ─────

test('B1: endereço que não existe responde 404; tela do sistema ainda pede login', async ({
  page,
  request,
}) => {
  const r = await request.get('/pagina-que-nao-existe', { maxRedirects: 0 });
  expect(r.status()).toBe(404);
  await page.goto('/pagina-que-nao-existe');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Página não encontrada' }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await page.goto('/agenda');
  await expect(page).toHaveURL(/\/entrar\?voltar=%2Fagenda$/);
});

test('B2, B4 e B6: bot sem "em construção", preços certos para o Google e economia calculada', async ({
  page,
}) => {
  await page.goto('/planos');
  await expect(page.getByText(/bot está em construção/)).toHaveCount(0);
  await expect(page.getByText(/Está incluso no Pro e no Premium; no Básico/)).toBeAttached();
  // O bot sozinho é o Bot de WhatsApp (não "Licença Atendimento"), e marcar exige a Agenda.
  await expect(
    page.getByText(`Bot de WhatsApp, ${PRECO_DO_BOT} por mês por número`),
  ).toBeAttached();
  await expect(page.getByText(/Licença Atendimento/)).toHaveCount(0);
  await expect(page.getByText('economize até R$ 504/ano').first()).toBeVisible();
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').first().textContent())!,
  ) as {
    offers: { '@type': string; lowPrice: string; highPrice: string; offerCount: number }[];
  };
  // Os planos dos sistemas e, desde 04/12/2026, o bot de WhatsApp.
  expect(ld.offers[0]).toMatchObject({
    '@type': 'AggregateOffer',
    lowPrice: '8.25',
    highPrice: '249.90',
    offerCount: 4,
  });
});

test('B3: o cupom do link já mostra o desconto; cupom inválido avisa', async ({ page }) => {
  await page.goto('/cadastro?cupom=LANCAMENTO&plano=pro&ciclo=mensal');
  await expect(page.getByText(/com o cupom LANCAMENTO/)).toBeVisible();
  await page.getByRole('button', { name: 'Trocar plano' }).click();
  await expect(page.getByText('30% de desconto para sempre aplicado (LANCAMENTO).')).toBeVisible();
  const pro = page.getByRole('radio', { name: /^Pro/ }).locator('..');
  await expect(pro.locator('s')).toHaveText(/R\$ 149,90/);
  await expect(pro).toContainText('R$ 104,93/mês');
  await page.goto('/cadastro?cupom=INVALIDO');
  await expect(page.getByText('Cupom não encontrado.')).toBeVisible();
});

test('B8: WhatsApp opcional com máscara no cadastro', async ({ page }) => {
  await page.goto('/cadastro');
  const campo = page.getByLabel('WhatsApp (opcional)');
  await campo.pressSequentially('11988887777');
  await expect(campo).toHaveValue('(11) 98888-7777');
  await expect(page.getByLabel('Seu nome')).toHaveAttribute('aria-required', 'true');
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await expect(page.getByLabel('Senha')).toHaveAttribute('type', 'text');
});

test('C1 e P1: faixa da oferta leva ao cupom; promessas parciais com o selo do plano', async ({
  page,
}) => {
  await page.goto('/barbearia');
  const faixa = page.getByRole('region', { name: 'Oferta de lançamento' });
  await expect(faixa.getByRole('link', { name: 'Ativar desconto' })).toHaveAttribute(
    'href',
    '/cadastro?cupom=LANCAMENTO&licenca=barbearia',
  );
  await expect(
    page.getByRole('heading', { name: /O que dá lucro, e o que só dá trabalho/ }),
  ).toContainText('Premium');
  await expect(page.getByRole('heading', { name: /WhatsApp que agenda sozinho/ })).toContainText(
    'Pro e Premium',
  );
  // Fechada, a faixa não volta neste navegador.
  await faixa.getByRole('button', { name: 'Fechar a faixa da oferta' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Oferta de lançamento' })).toHaveCount(0);
});

test('B7: "Planos" aparece no topo também no celular', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Site' });
  for (const nome of ['Planos', 'Entrar', 'Testar grátis'])
    await expect(nav.getByRole('link', { name: nome })).toBeVisible();
});

// Site T1, T2 e T3: de onde veio o visitante (anúncio), os passos do funil e a conversão com valor.
test('do anúncio ao cadastro: origem guardada, eventos do funil e conversão com valor', async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name === 'celular', 'a medição é a mesma no celular');
  // Visitante que aceitou os cookies; os eventos do dataLayer ficam anotados para o teste.
  await page.addInitScript(() => {
    localStorage.setItem('pf-cookies', 'aceito');
    const anotar = (e: unknown) => {
      const lista = JSON.parse(sessionStorage.getItem('eventos-e2e') ?? '[]') as unknown[];
      lista.push(e);
      sessionStorage.setItem('eventos-e2e', JSON.stringify(lista));
    };
    const dl: unknown[] = [];
    dl.push = (...itens: unknown[]) => {
      itens.forEach(anotar);
      return Array.prototype.push.apply(dl, itens);
    };
    (window as unknown as { dataLayer: unknown[] }).dataLayer = dl;
  });
  const sufixoT = Date.now().toString(36);
  await page.goto('/?gclid=gclid-e2e&utm_source=google&utm_medium=cpc&utm_campaign=e2e');
  // A tela grava a origem logo depois de carregar.
  await expect
    .poll(async () => (await context.cookies()).some((c) => c.name === 'pf_origem'))
    .toBe(true);
  const cookie = (await context.cookies()).find((c) => c.name === 'pf_origem');
  expect(decodeURIComponent(cookie!.value)).toContain('"gclid":"gclid-e2e"');
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(89 * 86_400);

  await page.goto('/planos');
  await page.getByRole('radio', { name: 'Mensal' }).click();
  await page
    .getByRole('link', { name: /Testar grátis|Começar|Criar conta/ })
    .first()
    .click();
  await page.waitForURL(/\/cadastro/);
  await page.getByLabel('Nome da barbearia').fill(`Barbearia Anúncio ${sufixoT}`);
  await page.getByLabel('Seu nome').fill('Dono Anúncio');
  await page.getByLabel('E-mail').fill(`anuncio-${sufixoT}@e2e.pentefino.dev`);
  await page.getByLabel('Senha').fill('senha-forte-123');
  await page.getByText('Li e aceito').click();
  await page.getByRole('button', { name: 'Começar teste grátis' }).click();
  await page.waitForURL(/configuracao-inicial/);

  const eventos = (await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('eventos-e2e') ?? '[]'),
  )) as { event?: string; value?: number; currency?: string; posicao?: string }[];
  const nomes = eventos.map((e) => e.event).filter(Boolean);
  for (const n of ['view_planos', 'toggle_ciclo', 'click_cta', 'begin_sign_up', 'sign_up'])
    expect(nomes, n).toContain(n);
  // Conversão só no sucesso, com valor e moeda (lance por valor no Google Ads).
  const conversao = eventos.find((e) => e.event === 'sign_up')!;
  expect(conversao.currency).toBe('BRL');
  expect(conversao.value).toBeGreaterThan(0);
  expect(nomes.indexOf('begin_sign_up')).toBeLessThan(nomes.indexOf('sign_up'));
});

// ─── Site N1: páginas por termo de busca ─────
test('N1: página por termo de busca tem H1, canonical, perguntas para o Google e cadastro', async ({
  page,
}) => {
  await page.goto('/comissao-de-barbeiro');
  await expect(
    page.getByRole('heading', { level: 1, name: /Comissão de barbeiro calculada sozinha/ }),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/comissao-de-barbeiro$/,
  );
  // Comissão vem em todos os planos: sem selo. O preço sai da tabela.
  await expect(page.getByRole('heading', { name: /Item a item/ })).not.toContainText('Pro');
  await expect(page.getByText(/A partir de R\$\s66,90 por mês no plano anual/)).toBeVisible();
  const dados = await page.locator('script[type="application/ld+json"]').allTextContents();
  const faq = dados.map((d) => JSON.parse(d)).find((d) => d['@type'] === 'FAQPage');
  expect(faq.mainEntity.length).toBeGreaterThanOrEqual(3);
  await expect(page.getByRole('link', { name: 'Criar conta grátis' })).toHaveAttribute(
    'href',
    /\/cadastro/,
  );
  // O bot é do Pro: a página do WhatsApp mostra o selo, e o rodapé liga todas as páginas.
  await page
    .getByRole('navigation', { name: 'Veja também' })
    .getByRole('link', { name: 'WhatsApp para barbearia' })
    .click();
  await expect(page.getByRole('heading', { name: /Agenda 24 horas/ })).toContainText(
    'Pro e Premium',
  );
  await expect(page.getByRole('navigation', { name: 'Recursos' }).getByRole('link')).toHaveCount(
    16,
  );
});

// ─── Site N2: comparações justas, com fonte e data ─────
test('N2: comparação curta, com fonte e data, sem propaganda do concorrente', async ({ page }) => {
  await page.goto('/comparativo/appbarber');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pente Fino ou AppBarber?' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Por que o Pente Fino' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /é melhor/ })).toHaveCount(0);
  // Preço do Pente Fino lido da tabela de planos: 5 barbeiros cabem no Pro.
  const tabela = page.getByRole('table', { name: 'Pente Fino e AppBarber lado a lado' });
  await expect(tabela.getByRole('row', { name: /5 barbeiros/ })).toContainText('R$ 149,90 (Pro)');
  // Sem "Não citado": o que vem depois fica, e o resto vira o traço.
  await expect(tabela).not.toContainText('Não citado');
  await expect(tabela.getByRole('row', { name: /WhatsApp/ })).toContainText('Lembrete de horário');
  await expect(page.getByText(/Conferido em 12\/11\/2026/)).toBeVisible();
  // A fonte é citada sem link para o concorrente.
  await expect(page.getByText('AppBarber: appbarber.com.br')).toBeVisible();
  await expect(page.locator('a[href*="appbarber.com.br"]')).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Outras comparações' })
    .getByRole('link', { name: 'Como escolher o sistema' })
    .click();
  const geral = page.getByRole('table', { name: /^Pente Fino, AppBarber, Trinks, Booksy, GENDA/ });
  await expect(geral).toBeVisible();
  // Tabela de bater o olho: um sistema por linha (mais o Pente Fino e o cabeçalho).
  await expect(geral.getByRole('row')).toHaveCount(CONCORRENTES.length + 2);
  await expect(geral).not.toContainText('não mostra o preço');
  await expect(geral.getByLabel('O site não informa').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Para quem é cada um' })).toHaveCount(0);
  await geral.getByRole('link', { name: 'Barbeiro.app' }).click();
  await expect(page).toHaveURL(/\/comparativo\/barbeiro-app$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pente Fino ou Barbeiro.app?' }),
  ).toBeVisible();
  await expect(
    page.getByText('Barbeiro.app: barbeiro.app/#planos (conferido em 14/11/2026)').first(),
  ).toBeVisible();
});

// ─── Site N3: calculadoras grátis em endereço próprio ─────
test('N3: calculadoras de comissão e de preço do corte fazem a conta e explicam', async ({
  page,
}) => {
  await page.goto('/calculadora/comissao-de-barbeiro');
  const calc = page.getByRole('region', { name: 'Calculadora: Comissão de barbeiro' });
  // Padrão: R$ 50, 40%, R$ 5 de produto, sobre o preço cheio.
  await expect(calc.getByText('R$ 20,00').first()).toBeVisible();
  await calc.getByLabel('Descontar o produto antes da comissão').check();
  await expect(calc.getByText('40% sobre R$ 45,00')).toBeVisible();
  await expect(calc.getByText('R$ 18,00').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Como a conta é feita' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Outras calculadoras' })
    .getByRole('link', { name: 'Calculadora: Preço do corte' })
    .click();
  const preco = page.getByRole('region', { name: 'Calculadora: Preço do corte' });
  await expect(preco.getByText('R$ 52,86')).toBeVisible();
  // Comissão + margem = 100%: não existe preço possível.
  await preco.getByLabel('Margem desejada').fill('55');
  await expect(preco.getByRole('status')).toContainText('não existe preço possível');
});

// ─── Site N4: blog ─────
test('N4: blog lista o post publicado; rascunho não vai ao ar', async ({ page, request }) => {
  await page.goto('/blog');
  await expect(page.getByRole('link', { name: /Faturamento não é lucro/ })).toHaveAttribute(
    'href',
    '/blog/faturamento-nao-e-lucro',
  );
  await page.goto('/blog/faturamento-nao-e-lucro');
  await expect(
    page.getByRole('heading', { level: 1, name: /Faturamento não é lucro/ }),
  ).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute('datetime', '2026-11-12');
  await expect(page.getByText(/min de leitura/)).toBeVisible();
  // Chamada no meio do texto e no fim.
  await expect(page.getByRole('complementary', { name: 'Teste grátis' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Criar conta grátis' })).toBeVisible();
  const dados = await page.locator('script[type="application/ld+json"]').allTextContents();
  const artigo = dados.map((d) => JSON.parse(d)).find((d) => d['@type'] === 'Article');
  expect(artigo.datePublished).toBe('2026-11-12');
  await expect(
    page.getByRole('navigation', { name: 'Leia também' }).getByRole('link').first(),
  ).toBeVisible();
  // Rascunho (sem data) não tem página.
  expect((await request.get('/blog/como-calcular-comissao-de-barbeiro')).status()).toBe(404);
});

// ─── Admin F6: chat do site ─────
test('F6: visitante abre o chat, deixa o contato e a dúvida e entra na fila', async ({ page }) => {
  await page.goto('/planos');
  await page.getByRole('button', { name: 'Fale com a gente' }).click();
  const chat = page.getByRole('region', { name: 'Chat com o Pente Fino' });
  await chat.getByLabel('Seu nome').fill('Visitante de Teste');
  await chat.getByLabel('WhatsApp ou e-mail').fill('visitante@teste.dev');
  await chat.getByLabel('Sua dúvida').fill('O teste grátis precisa de cartão?');
  await chat.getByRole('button', { name: 'Começar conversa' }).click();
  await expect(chat.getByRole('list', { name: 'Mensagens' })).toContainText(
    'O teste grátis precisa de cartão?',
  );
  await expect(chat.getByRole('status')).toContainText(/fila|fora do horário/);
  // A conversa fica guardada neste navegador: recarregar não perde.
  await page.reload();
  await page.getByRole('button', { name: /^Fale com a gente/ }).click();
  await expect(
    page
      .getByRole('region', { name: 'Chat com o Pente Fino' })
      .getByRole('list', { name: 'Mensagens' }),
  ).toContainText('O teste grátis precisa de cartão?');
});

test('WhatsApp comercial: link no rodapé e botão no fim da página, com a mensagem pronta', async ({
  page,
}) => {
  await page.goto('/barbearia');
  const rodape = page.getByRole('contentinfo').getByRole('link', { name: 'WhatsApp', exact: true });
  await expect(rodape).toHaveAttribute('href', /^https:\/\/wa\.me\/\d{12,13}\?text=/);
  await expect(page.getByRole('link', { name: 'Falar no WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/\d{12,13}\?text=Oi/,
  );
});

test('Plano Agenda no site: faixa em /planos, coluna na tabela e página de busca', async ({
  page,
}) => {
  await page.goto('/planos');
  const faixa = page.getByRole('region', { name: 'Só precisa da agenda?' });
  await expect(faixa).toContainText('R$ 8,25');
  await expect(
    faixa.getByRole('link', { name: /Testar 14 dias grátis no plano Agenda/ }),
  ).toHaveAttribute('href', /plano=agenda/);
  await expect(page.getByRole('columnheader', { name: 'Agenda' })).toBeVisible();
  await page.goto('/agenda-para-barbeiro');
  await expect(page.getByRole('heading', { level: 1, name: /Agenda para barbeiro/ })).toBeVisible();
  await expect(page.getByText(/R\$ 10 por mês/).first()).toBeVisible();
});

test('página de vendas: as dores com a solução e a página Recursos', async ({ page }) => {
  await page.goto('/barbearia');
  await expect(
    page.getByRole('heading', { name: 'Se você se identifica com algum desses problemas' }),
  ).toBeVisible();
  await expect(page.getByText('Fim de semana na calculadora fechando a comissão.')).toBeVisible();
  await page.goto('/recursos');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tudo o que o sistema faz' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'WhatsApp, Instagram e automações' }),
  ).toBeVisible();
  await expect(page.getByText(/^Direct do Instagram/)).toBeVisible();
  // Pedido do dono em 12/12/2026: o que o sistema já faz aparece na página.
  for (const nome of [
    'Pix e cartão conferidos',
    'Lançamento rápido',
    'Fluxo de caixa',
    'Saúde dos clientes',
    'Quanto cobrar',
    'Foto e PDF na resposta',
  ])
    await expect(page.getByText(new RegExp(`^${nome}`))).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ficha, fotos e termo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sua conta' })).toBeVisible();
});

test('indique e ganhe na página de vendas: a conta muda com as barbearias e leva ao cadastro', async ({
  page,
}) => {
  await page.goto('/barbearia');
  // Chamada no alto da página leva até a faixa (antes ela ficava escondida no fim).
  await page.getByRole('link', { name: 'Não tem barbearia? Ganhe indicando' }).click();
  await expect(page).toHaveURL(/#indique$/);
  const faixa = page.getByRole('region', { name: 'Não tem barbearia? Ganhe indicando' });
  await expect(faixa).toBeInViewport();
  // Pro mensal R$ 149,90: 20% = R$ 29,98 por barbearia.
  await expect(faixa.getByText('R$ 89,94')).toBeVisible();
  // A página chega pronta do servidor: repete até a hidratação ligar o controle.
  await expect(async () => {
    await faixa.getByLabel('Quantas barbearias você conhece?').fill('5');
    await expect(faixa.getByText('R$ 1.798,80')).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(faixa.getByText('R$ 149,90', { exact: true })).toBeVisible();
  await faixa.getByRole('link', { name: 'Quero o meu link' }).click();
  await expect(page).toHaveURL(/\/indique$/);
});

test('vídeo da página toca mudo e o botão ativa o som', async ({ page }) => {
  await page.goto('/');
  const video = page.locator('video#apresentacao');
  // O botão só aparece depois da hidratação (o vídeo é recriado nela).
  const som = page.getByRole('button', { name: 'Ativar som' });
  await som.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty('muted', true);
  await som.click();
  await expect(video).toHaveJSProperty('muted', false);
  await expect(som).toHaveCount(0);
});

test('página inicial leva às comparações: menu do topo e um link por sistema', async ({
  page,
}, info) => {
  await page.goto('/barbearia');
  const nav = page.getByRole('navigation', { name: 'Compare com o sistema que você usa' });
  // Um link por sistema comparado (Avec e Cash Barber entraram em 04/12/2026).
  await expect(nav.getByRole('link', { name: /^Pente Fino x / })).toHaveCount(CONCORRENTES.length);
  await nav.getByRole('link', { name: 'Pente Fino x Trinks' }).click();
  await expect(page).toHaveURL(/\/comparativo\/trinks$/);
  // No celular o topo só tem Planos, Entrar e Testar grátis ("Comparar" fica no rodapé).
  if (info.project.name === 'celular') return;
  await page.goto('/barbearia');
  await page
    .getByRole('navigation', { name: 'Site' })
    .getByRole('link', { name: 'Comparar' })
    .click();
  await expect(page).toHaveURL(/\/melhor-sistema-para-barbearia$/);
});

// Pedido do dono em 04/12/2026: "Ver tudo do sistema" levava à página antiga; comparações novas,
// sem as linhas em que o Pente Fino não disputa.
test('vitrine: ver tudo do sistema leva aos recursos; comparação nova sem nota fiscal', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('radio', { name: /Controlar o negócio/ }).check();
  await page.getByRole('link', { name: 'Ver tudo do sistema' }).click();
  await expect(page).toHaveURL(/\/recursos$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tudo o que o sistema faz' }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Telas do sistema' }).first()).toBeVisible();
  await page.goto('/comparativo/avec');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Avec');
  await expect(page.getByText('Nota fiscal', { exact: true })).toHaveCount(0);
  await expect(page.getByText('App nas lojas', { exact: true })).toHaveCount(0);
});

// Auditoria de 04/12/2026: com a oferta no ar, o preço com o desconto fica no mesmo bloco.
test('planos: preço com o cupom da oferta ao lado do preço cheio', async ({ page }) => {
  await page.goto('/planos');
  await page.getByRole('radio', { name: 'Mensal' }).click();
  const pro = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Pro' }) });
  await expect(pro).toContainText('R$ 149,90');
  await expect(pro).toContainText(/R\$ 104,93\/mês com o cupom LANCAMENTO \(30% para sempre/);
  await expect(page.getByText(/também no anual e nas unidades extras/)).toBeVisible();
});
