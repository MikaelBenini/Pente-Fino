import { describe, expect, it } from 'vitest';
import { vocabulario } from './vocabulario.js';
import {
  BLOCOS_SITE,
  FONTE_DO_TEMA,
  PALETAS_SITE,
  ROTULO_TEMA,
  blocosDaPagina,
  desligarPagina,
  ligarPagina,
  paginaLigada,
  fotosDoVisual,
  lerVisualAgendamento,
  visualAgendamentoInicial,
  estiloDoAgendamento,
  visualAgendamentoSchema,
  cabecalhoDoSite,
  limparCssSite,
  rodapeDoSite,
  urlDeLinkValida,
  dominioSchema,
  normalizarDominio,
  NOME_ARQUIVO_FOTO,
  envioFotoSchema,
  fotosDoSite,
  urlDaFoto,
  adicionarBloco,
  blocosParaAdicionar,
  editarBloco,
  moverBloco,
  removerBloco,
  CORES_SITE,
  blocosVisiveis,
  formatarMinutos,
  horarioDaUnidade,
  lerSite,
  linkDoMapa,
  linkWhatsappDaUnidade,
  notaDoSite,
  servicosEmDestaque,
  servicosPorCategoria,
  siteBarbeariaSchema,
  siteInicial,
  TEMAS_SITE,
  PALETAS_PRONTAS,
  problemasDeContraste,
  paletaDoSite,
  contrasteCores,
} from './site-barbearia.js';

/** Contraste WCAG entre duas cores #RRGGBB. */
function contraste(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
}

describe('site da barbearia (lote 7a)', () => {
  it('a página inicial sugerida é válida e traz as quatro páginas montadas', () => {
    const site = siteInicial('Barbearia do Carlos');
    expect(siteBarbeariaSchema.parse(site)).toEqual(site);
    for (const p of ['inicio', 'servicos', 'equipe', 'contato'] as const)
      expect(site.paginas[p].length).toBeGreaterThan(1);
    expect(site.paginas.inicio.find((b) => b.tipo === 'sobre')?.titulo).toBe(
      'Conheça a Barbearia do Carlos',
    );
    // Depoimento não se inventa: começa escondido e vazio.
    expect(site.paginas.inicio.find((b) => b.tipo === 'depoimentos')).toMatchObject({
      visivel: false,
      itens: [],
    });
  });

  it('cada cor de destaque tem leitura com o texto escuro do botão e o fundo do tema', () => {
    for (const { hex } of Object.values(CORES_SITE)) {
      expect(contraste(hex, '#14271C')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('recusa bloco fora da página certa e bloco repetido', () => {
    const site = siteInicial('X');
    const errado = {
      ...site,
      paginas: { ...site.paginas, contato: [{ id: 'tabela', tipo: 'tabela', visivel: true }] },
    };
    expect(siteBarbeariaSchema.safeParse(errado).success).toBe(false);
    const repetido = {
      ...site,
      paginas: {
        ...site.paginas,
        servicos: [site.paginas.servicos[0], site.paginas.servicos[0]],
      },
    };
    expect(siteBarbeariaSchema.safeParse(repetido).success).toBe(false);
    for (const [tipo, def] of Object.entries(BLOCOS_SITE))
      expect(def.paginas.length, tipo).toBeGreaterThan(0);
  });

  it('Instagram aceita com ou sem @ e guarda sem', () => {
    const r = siteBarbeariaSchema.parse({ ...siteInicial('X'), instagram: '@barbearia.do_carlos' });
    expect(r.instagram).toBe('barbearia.do_carlos');
    expect(
      siteBarbeariaSchema.safeParse({ ...siteInicial('X'), instagram: 'tem espaço' }).success,
    ).toBe(false);
  });

  it('lerSite usa a página sugerida quando não há nada gravado ou o gravado é inválido', () => {
    expect(lerSite(null, 'Navalha').paginas.inicio[2]?.titulo).toBe('Conheça a Navalha');
    expect(lerSite({ versao: 9 }, 'Navalha').tema).toBe('tradicional');
    const site = { ...siteInicial('Navalha'), cor: 'salvia' as const };
    expect(lerSite(site, 'Outra').cor).toBe('salvia');
  });

  it('blocosVisiveis respeita a ordem e esconde os desligados', () => {
    const site = siteInicial('X');
    expect(blocosVisiveis(site, 'inicio').map((b) => b.tipo)).toEqual([
      'banner',
      'destaques',
      'sobre',
      'servicos',
      'equipe',
      'agendar',
    ]);
  });

  it('horário: junta dias seguidos iguais e põe os fechados no fim', () => {
    const exp = [
      ...[2, 3, 4, 5].map((d) => ({ diaSemana: d, inicioMin: 540, fimMin: 1200 })),
      { diaSemana: 2, inicioMin: 600, fimMin: 1140 }, // outro barbeiro, dentro do horário
      { diaSemana: 6, inicioMin: 480, fimMin: 1080 },
      { diaSemana: 1, inicioMin: 540, fimMin: 1200 }, // trabalha, mas a unidade não abre segunda
    ];
    expect(horarioDaUnidade(exp, [2, 3, 4, 5, 6])).toEqual([
      { dias: 'Terça a sexta', horario: '9h às 20h' },
      { dias: 'Sábado', horario: '8h às 18h' },
      { dias: 'Segunda e domingo', horario: null },
    ]);
    expect(horarioDaUnidade([], [1])).toEqual([
      { dias: 'Segunda, terça, quarta, quinta, sexta, sábado e domingo', horario: null },
    ]);
    expect(formatarMinutos(570)).toBe('9h30');
  });

  it('nota só aparece com avaliações suficientes', () => {
    expect(notaDoSite([5, 5, 4, 5])).toBeNull();
    expect(notaDoSite([5, 5, 4, 5, 5, 0])).toEqual({ media: 4.8, total: 5 });
  });

  it('links do mapa e do WhatsApp', () => {
    expect(linkDoMapa('Rua A, 1')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%201',
    );
    expect(linkWhatsappDaUnidade('(19) 99999-0000')).toBe('https://wa.me/5519999990000');
    expect(linkWhatsappDaUnidade('123')).toBeNull();
    expect(linkWhatsappDaUnidade(null)).toBeNull();
  });

  it('serviços em destaque e por categoria (extras à parte)', () => {
    const s = (nome: string, categoria: string | null, ehExtra = false) => ({
      id: nome,
      nome,
      categoria,
      duracaoMin: 30,
      preco: 1000,
      ehExtra,
    });
    const lista = [
      s('Corte', 'Cabelo'),
      s('Hidratação', null, true),
      s('Barba', 'Barba'),
      s('Pezinho', 'Cabelo'),
      s('Platinado', null),
    ];
    expect(servicosEmDestaque(lista).map((x) => x.nome)).toEqual(['Corte', 'Barba', 'Pezinho']);
    expect(servicosPorCategoria(lista).map((g) => [g.nome, g.itens.length])).toEqual([
      ['Cabelo', 2],
      ['Barba', 1],
      ['Serviços', 1],
      ['Adicionais', 1],
    ]);
  });
});

describe('operações do painel (lote 7b)', () => {
  const base = siteInicial('Navalha');
  const tipos = (s: ReturnType<typeof siteInicial>, p: 'inicio' | 'contato' = 'inicio') =>
    s.paginas[p].map((b) => b.tipo);

  it('move para cima e para baixo, parando nas pontas', () => {
    const s = moverBloco(base, 'inicio', 'sobre', -1);
    expect(tipos(s).slice(0, 3)).toEqual(['banner', 'sobre', 'destaques']);
    expect(moverBloco(base, 'inicio', 'banner', -1)).toBe(base);
    expect(moverBloco(base, 'inicio', 'agendar', 1)).toBe(base);
  });

  it('edita, esconde, remove e põe de volta com o texto sugerido, antes da faixa de agendar', () => {
    let s = editarBloco(base, 'inicio', 'sobre', { titulo: 'Nossa casa', visivel: false });
    expect(s.paginas.inicio.find((b) => b.id === 'sobre')).toMatchObject({
      titulo: 'Nossa casa',
      visivel: false,
    });
    s = removerBloco(s, 'inicio', 'sobre');
    expect(blocosParaAdicionar(s, 'inicio')).toEqual(['sobre', 'colunas', 'botoes']);
    s = adicionarBloco(s, 'inicio', 'sobre', 'Navalha');
    expect(tipos(s).slice(-2)).toEqual(['sobre', 'agendar']);
    expect(s.paginas.inicio.find((b) => b.tipo === 'sobre')?.titulo).toBe('Conheça a Navalha');
    expect(siteBarbeariaSchema.safeParse(s).success).toBe(true);
  });

  it('não repete bloco nem põe bloco de outra página', () => {
    expect(blocosParaAdicionar(base, 'inicio')).toEqual(['colunas', 'botoes']);
    expect(adicionarBloco(base, 'inicio', 'tabela', 'X')).toBe(base);
    const sem = removerBloco(base, 'contato', 'perguntas');
    expect(blocosParaAdicionar(sem, 'contato')).toEqual(['perguntas', 'colunas', 'botoes']);
  });
});

describe('fotos do site (lote 7c)', () => {
  const f1 = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
  const f2 = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';

  it('lista as fotos usadas, sem repetir', () => {
    const base = siteInicial('X');
    let s = editarBloco(base, 'inicio', 'banner', { foto: f1 });
    s = editarBloco(s, 'inicio', 'galeria', {
      itens: [
        { titulo: 'Degradê', texto: '', foto: f2 },
        { titulo: 'De novo', texto: '', foto: f1 },
      ],
    });
    s = { ...s, logo: f2 };
    expect(fotosDoSite(s).sort()).toEqual([f1, f2].sort());
    expect(siteBarbeariaSchema.safeParse(s).success).toBe(true);
    expect(fotosDoSite(base)).toEqual([]);
  });

  it('o rascunho gravado antes das fotos continua valendo', () => {
    const antigo = siteInicial('X') as Record<string, unknown>;
    delete antigo.logo;
    const paginas = antigo.paginas as { inicio: { tipo: string }[] };
    paginas.inicio = paginas.inicio.filter((b) => b.tipo !== 'galeria');
    const lido = lerSite(antigo, 'Outro nome');
    expect(lido.paginas.inicio.some((b) => b.tipo === 'galeria')).toBe(false);
    expect(lido.paginas.inicio[2]?.titulo).toBe('Conheça a X');
  });

  it('endereço e nome do arquivo da foto', () => {
    expect(urlDaFoto(f1)).toBe(`/f/${f1}-1600.webp`);
    expect(urlDaFoto(f1, 640)).toBe(`/f/${f1}-640.webp`);
    expect(NOME_ARQUIVO_FOTO.test(`${f1}-640.webp`)).toBe(true);
    expect(NOME_ARQUIVO_FOTO.test(`${f1}-800.webp`)).toBe(false);
    expect(NOME_ARQUIVO_FOTO.test(`../${f1}-640.webp`)).toBe(false);
  });

  it('envio aceita base64 de imagem pequena e recusa o resto', () => {
    expect(envioFotoSchema.safeParse({ tipo: 'image/webp', dados: 'UklGRg==' }).success).toBe(true);
    expect(envioFotoSchema.safeParse({ tipo: 'image/gif', dados: 'R0lG' }).success).toBe(false);
    expect(envioFotoSchema.safeParse({ tipo: 'image/png', dados: 'não é base64' }).success).toBe(
      false,
    );
    expect(
      envioFotoSchema.safeParse({ tipo: 'image/jpeg', dados: 'A'.repeat(1_000_000) }).success,
    ).toBe(false);
  });
});

describe('domínio próprio (lote 7e)', () => {
  it('normaliza o que o dono escreve e recusa o que não é domínio', () => {
    expect(normalizarDominio('https://www.BarbeariaDoCarlos.com.br/servicos?x=1')).toBe(
      'barbeariadocarlos.com.br',
    );
    expect(normalizarDominio('agendar.barbearia.com:443')).toBe('agendar.barbearia.com');
    expect(normalizarDominio('barbearia')).toBeNull();
    expect(normalizarDominio('barbearia com.br')).toBeNull();
    expect(normalizarDominio('-ruim.com')).toBeNull();
    expect(dominioSchema.safeParse({ dominio: 'Navalha.com.br' }).data).toEqual({
      dominio: 'navalha.com.br',
    });
    expect(dominioSchema.safeParse({ dominio: 'nada' }).success).toBe(false);
  });
});

describe('cabeçalho, rodapé, botões e CSS (lotes 7m e 7n)', () => {
  it('cabeçalho e rodapé têm o padrão de sempre e respeitam o que o dono mudou', () => {
    const base = siteInicial('X');
    expect(cabecalhoDoSite(base)).toMatchObject({ mostrar: 'ambos', botao: '', links: [] });
    expect(cabecalhoDoSite(base).menu.map((m) => m.pagina)).toEqual([
      'inicio',
      'servicos',
      'equipe',
      'contato',
    ]);
    const mudado = {
      ...base,
      cabecalho: {
        mostrar: 'logo' as const,
        menu: [
          { pagina: 'contato' as const, rotulo: 'Onde estamos', visivel: true },
          { pagina: 'equipe' as const, rotulo: '', visivel: false },
        ],
        botao: 'Marcar agora',
        links: [{ rotulo: 'Loja', url: 'https://loja.exemplo.com.br' }],
      },
    };
    expect(siteBarbeariaSchema.safeParse(mudado).success).toBe(true);
    expect(cabecalhoDoSite(mudado).menu.map((m) => m.pagina)).toEqual([
      'contato',
      'equipe',
      'inicio',
      'servicos',
    ]);
    expect(rodapeDoSite(base)).toMatchObject({ creditos: true, endereco: true, links: [] });
  });

  it('links só da web, nunca script', () => {
    expect(urlDeLinkValida('https://loja.exemplo.com.br/x')).toBe(true);
    expect(urlDeLinkValida('javascript:alert(1)')).toBe(false);
    expect(urlDeLinkValida('data:text/html,oi')).toBe(false);
    expect(urlDeLinkValida('loja.com')).toBe(false);
    const base = siteInicial('X');
    const ruim = {
      ...base,
      paginas: {
        ...base.paginas,
        inicio: [
          ...base.paginas.inicio,
          {
            id: 'botoes',
            tipo: 'botoes' as const,
            visivel: true,
            itens: [{ titulo: 'Clique', texto: 'javascript:alert(1)' }],
          },
        ],
      },
    };
    expect(siteBarbeariaSchema.safeParse(ruim).success).toBe(false);
  });

  it('CSS do dono sai limpo: nada de fora, nada que rode código, nada que feche a tag', () => {
    const sujo = `@import url(https://mal.com/x.css);
.banner { background: url("https://rastreio.com/p.gif"); color: red; }
</style><script>alert(1)</script>
div { width: expression(alert(1)); behavior: url(x.htc); }
a { background: u\\rl(https://x.com) }`;
    const limpo = limparCssSite(sujo);
    expect(limpo).not.toMatch(/@import|url\(|<\/style|expression\(|(^|[\s;{])behavior:|\\/i);
    expect(limpo).toContain('color: red;');
    expect(limparCssSite(undefined)).toBe('');
  });
});

describe('visual da página de agendamento (lote 7l)', () => {
  it('começa desligado, com a cor e o logotipo do site', () => {
    const logo = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
    const v = visualAgendamentoInicial({ ...siteInicial('X'), cor: 'salvia', logo });
    expect(v).toEqual({ ativo: false, cor: 'salvia', logo, titulo: '', texto: '', linkSite: true });
    expect(visualAgendamentoSchema.safeParse(v).success).toBe(true);
    expect(fotosDoVisual({ ...v, capa: logo })).toEqual([logo, logo]);
    expect(lerVisualAgendamento({ ativo: 'sim' })).toBeNull();
    expect(visualAgendamentoInicial(null).cor).toBe('latao');
  });
});

describe('páginas extras Galeria e Clube (lote 7h)', () => {
  it('começam desligadas; ligar põe os blocos sugeridos e o menu; desligar tira', () => {
    const base = siteInicial('X');
    expect(paginaLigada(base, 'galeria')).toBe(false);
    expect(paginaLigada(base, 'servicos')).toBe(true);
    expect(cabecalhoDoSite(base).menu.map((m) => m.pagina)).not.toContain('clube');
    const comClube = ligarPagina(base, 'clube');
    expect(blocosDaPagina(comClube, 'clube').map((b) => b.tipo)).toEqual([
      'cabecalho',
      'planos',
      'agendar',
    ]);
    expect(cabecalhoDoSite(comClube).menu.map((m) => m.pagina)).toContain('clube');
    expect(siteBarbeariaSchema.safeParse(comClube).success).toBe(true);
    expect(blocosParaAdicionar(ligarPagina(base, 'galeria'), 'galeria')).toEqual([
      'colunas',
      'botoes',
    ]);
    expect(paginaLigada(desligarPagina(comClube, 'clube'), 'clube')).toBe(false);
  });
});

describe('temas do site (lotes 7i, 7j e 7k)', () => {
  it('cada tema tem leitura em todos os pares de cor usados na página', () => {
    for (const [tema, p] of Object.entries(PALETAS_SITE)) {
      const pares: [string, string, string][] = [
        ['tinta/papel', p.tinta, p.papel],
        ['tintaMedia/papel', p.tintaMedia, p.papel],
        ['tintaSuave/papel', p.tintaSuave, p.papel],
        ['tinta/cartao', p.tinta, p.cartao],
        ['tintaSuave/cartao', p.tintaSuave, p.cartao],
        ['link/papel', p.link, p.papel],
        ['realce/papel', p.realce, p.papel],
        ['claro/escuro', p.claro, p.escuro],
        ['claroSuave/escuro', p.claroSuave, p.escuro],
        ['claro/escuro2', p.claro, p.escuro2],
        ['claroSuave/escuro2', p.claroSuave, p.escuro2],
        ['rodapeSuave/rodape', p.rodapeSuave, p.rodape],
        ['claroSuave/rodape', p.claroSuave, p.rodape],
      ];
      for (const [nome, a, b] of pares)
        expect(contraste(a, b), `${tema} ${nome}`).toBeGreaterThanOrEqual(4.5);
      // Botão de destaque: a cor do dono com o texto escuro do tema.
      for (const { hex } of Object.values(CORES_SITE))
        expect(contraste(hex, p.escuro), `${tema} destaque ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(Object.keys(ROTULO_TEMA)).toEqual(['tradicional', 'clube', 'letreiro', 'estudio']);
    expect(FONTE_DO_TEMA.estudio).toBe('condensada');
  });
});

describe('estilo da página de agendamento (pedido do dono em 15/11)', () => {
  const site = {
    ...siteInicial('X'),
    tema: 'clube' as const,
    fonte: 'condensada' as const,
    botoes: 'pilula' as const,
  };
  const visual = visualAgendamentoInicial(site);

  it('sem escolha, segue o tema, a fonte e os botões do site publicado', () => {
    expect(estiloDoAgendamento(visual, site)).toEqual({
      tema: 'clube',
      paleta: PALETAS_SITE.clube,
      fonte: 'condensada',
      botoes: 'pilula',
    });
  });

  it('com outro tema, usa a fonte dele e botões arredondados', () => {
    const e = estiloDoAgendamento({ ...visual, tema: 'letreiro' }, site);
    expect(e).toMatchObject({ tema: 'letreiro', fonte: 'letreiro', botoes: 'arredondados' });
  });

  it('sem site publicado, começa no tradicional', () => {
    expect(estiloDoAgendamento(visual, null).tema).toBe('tradicional');
  });
});

describe('Minha página sem CSS (pedido do dono em 20/11/2026)', () => {
  it('as paletas prontas passam no contraste em todos os temas', () => {
    for (const tema of TEMAS_SITE)
      for (const p of PALETAS_PRONTAS)
        expect(problemasDeContraste(tema, p.cores, '#C8A55C'), `${tema} ${p.nome}`).toEqual([]);
  });

  it('cor própria ilegível é recusada com o motivo', () => {
    const site = { ...siteInicial('Navalha'), coresProprias: { escuro: '#F0F0F0' } };
    const r = siteBarbeariaSchema.safeParse(site);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/Fica difícil de ler/);
    expect(
      siteBarbeariaSchema.safeParse({
        ...siteInicial('Navalha'),
        coresProprias: PALETAS_PRONTAS[1]!.cores,
      }).success,
    ).toBe(true);
  });

  it('a paleta usa as cores próprias e deriva os tons', () => {
    const p = paletaDoSite('tradicional', {
      escuro: '#0F1E33',
      papel: '#F6F1E7',
      destaque: '#E8B04B',
    });
    expect(p.escuro).toBe('#0F1E33');
    expect(p.papel).toBe('#F6F1E7');
    expect(p.destaque).toBe('#E8B04B');
    expect(p.escuro2).not.toBe(PALETAS_SITE.tradicional.escuro2);
    expect(contrasteCores('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });

  it('banner com a foto ao lado e recorte; galeria em cartões; colunas com botão', () => {
    const site = siteInicial('Navalha');
    const inicio = site.paginas.inicio.map((b) =>
      b.tipo === 'banner' ? { ...b, disposicao: 'direita' as const, foco: { x: 30, y: 60 } } : b,
    );
    inicio.push(
      { id: 'fotos', tipo: 'galeria', visivel: true, estilo: 'carrossel', itens: [] },
      {
        id: 'colunas',
        tipo: 'colunas',
        visivel: true,
        itens: [
          { titulo: 'Corte', texto: 'Na tesoura', botao: 'Agendar', link: 'https://x.com.br' },
        ],
      },
    );
    expect(
      siteBarbeariaSchema.safeParse({ ...site, paginas: { ...site.paginas, inicio } }).success,
    ).toBe(true);
    const ruim = inicio.map((b) =>
      b.tipo === 'colunas'
        ? { ...b, itens: [{ titulo: 'X', texto: '', link: 'javascript:alert(1)' }] }
        : b,
    );
    expect(
      siteBarbeariaSchema.safeParse({ ...site, paginas: { ...site.paginas, inicio: ruim } })
        .success,
    ).toBe(false);
  });
});

describe('site pronto em outro segmento (relatório de produção, 30/11/2026)', () => {
  it('só a barbearia fala de corte e barba; os outros recebem o texto neutro', () => {
    const unhas = JSON.stringify(siteInicial('Studio Ana', vocabulario('unhas')));
    expect(unhas).not.toMatch(/[Cc]orte|[Bb]arba/);
    expect(unhas).toContain('Atendimento com hora marcada.');
    expect(JSON.stringify(siteInicial('Barbearia X', vocabulario('barbearia')))).toContain(
      'Corte e barba com hora marcada.',
    );
  });
});

describe('site inicial por segmento (auditoria de 06/12/2026)', () => {
  it('salão, unhas e estética não nascem com corte, barba nem navalha', () => {
    for (const segmento of ['salao', 'unhas', 'estetica', 'tatuagem']) {
      const texto = JSON.stringify(siteInicial('Studio Teste', vocabulario(segmento)));
      expect(texto, segmento).not.toMatch(/\bcort(e|a|ar)\b|barba|navalha/i);
    }
    expect(JSON.stringify(siteInicial('Barbearia do Carlos', vocabulario('barbearia')))).toMatch(
      /barba/,
    );
  });
});
