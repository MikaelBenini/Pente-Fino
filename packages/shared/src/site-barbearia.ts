// Site da barbearia (seção 7, lote 7a): o dono monta a página pública da unidade com blocos,
// como numa loja virtual. O conteúdo editável fica aqui (esquema, conteúdo inicial e regras);
// os dados vivos (serviços, preços, equipe, nota, horário) vêm do sistema na hora de mostrar.
import { z } from 'zod';
import type { CicloClube } from './clube.js';
import {
  comVocabulario,
  comVocabularioEmTudo,
  vocabulario,
  type Segmento,
  type Vocabulario,
} from './vocabulario.js';

export const TEMAS_SITE = ['tradicional', 'clube', 'letreiro', 'estudio'] as const;
export type TemaSite = (typeof TEMAS_SITE)[number];

/**
 * Cores de destaque. Lista fechada para garantir leitura: o botão usa a cor de fundo com o texto
 * escuro do tema, e o teste confere o contraste de cada uma.
 */
export const CORES_SITE = {
  latao: { rotulo: 'Latão', hex: '#C8A55C' },
  cobre: { rotulo: 'Cobre', hex: '#D39B7A' },
  salvia: { rotulo: 'Sálvia', hex: '#9DB8A0' },
  gelo: { rotulo: 'Gelo', hex: '#E6E2D6' },
  rosa: { rotulo: 'Rosa antigo', hex: '#E3A6A6' },
} as const;
export type CorSite = keyof typeof CORES_SITE;
const IDS_CORES = Object.keys(CORES_SITE) as [CorSite, ...CorSite[]];

export const FONTES_SITE = {
  serifa: 'Clássica com serifa',
  condensada: 'Moderna condensada',
  letreiro: 'Letreiro',
} as const;
export type FonteSite = keyof typeof FONTES_SITE;
const IDS_FONTES = Object.keys(FONTES_SITE) as [FonteSite, ...FonteSite[]];

export const BOTOES_SITE = {
  retos: 'Cantos retos',
  arredondados: 'Arredondados',
  pilula: 'Pílula',
} as const;
export type BotoesSite = keyof typeof BOTOES_SITE;
const IDS_BOTOES = Object.keys(BOTOES_SITE) as [BotoesSite, ...BotoesSite[]];

export const PAGINAS_SITE = [
  'inicio',
  'servicos',
  'equipe',
  'contato',
  'galeria',
  'clube',
] as const;
/** Lote 7h: páginas que o dono liga quando quer (começam desligadas). */
export const PAGINAS_EXTRAS = ['galeria', 'clube'] as const;
export type PaginaSite = (typeof PAGINAS_SITE)[number];
export const ROTULO_PAGINA: Record<PaginaSite, string> = {
  inicio: 'Início',
  servicos: 'Serviços',
  equipe: 'Equipe',
  contato: 'Contato',
  galeria: 'Galeria',
  clube: 'Clube',
};
/** Caminho de cada página dentro de /b/<slug>. */
export const CAMINHO_PAGINA: Record<PaginaSite, string> = {
  inicio: '',
  servicos: '/servicos',
  equipe: '/equipe',
  contato: '/contato',
  galeria: '/galeria',
  clube: '/clube',
};

interface DefinicaoBloco {
  rotulo: string;
  paginas: readonly PaginaSite[];
  /** Campos que o dono edita no painel. */
  titulo?: boolean;
  texto?: boolean;
  /** O bloco leva uma foto (lote 7c). */
  foto?: boolean;
  /**
   * Lista de itens (depoimentos, perguntas, galeria): o que cada campo do item quer dizer. Texto
   * vazio = o item não tem esse campo; `foto` = cada item leva uma foto.
   */
  itens?: { titulo: string; texto: string; foto?: boolean; botao?: boolean };
  /** Até quantos itens (padrão 12). */
  maxItens?: number;
}

export const BLOCOS_SITE = {
  banner: { rotulo: 'Banner', paginas: ['inicio'], titulo: true, texto: true, foto: true },
  destaques: { rotulo: 'Faixa de destaques', paginas: ['inicio'] },
  sobre: { rotulo: 'Sobre a casa', paginas: ['inicio'], titulo: true, texto: true, foto: true },
  servicos: { rotulo: 'Serviços em destaque', paginas: ['inicio'], titulo: true },
  equipe: { rotulo: 'Equipe', paginas: ['inicio'], titulo: true },
  galeria: {
    rotulo: 'Galeria de fotos',
    paginas: ['inicio', 'galeria'],
    titulo: true,
    itens: { titulo: 'Legenda', texto: '', foto: true },
  },
  depoimentos: {
    rotulo: 'Depoimentos',
    paginas: ['inicio'],
    titulo: true,
    itens: { titulo: 'Quem disse', texto: 'O que disse' },
  },
  cabecalho: {
    rotulo: 'Título da página',
    paginas: ['servicos', 'equipe', 'contato', 'galeria', 'clube'],
    titulo: true,
    texto: true,
  },
  tabela: { rotulo: 'Lista de serviços', paginas: ['servicos'] },
  /** Lote 7h: os planos do clube cadastrados no sistema, com "Assinar". */
  planos: { rotulo: 'Planos do clube', paginas: ['clube'] },
  barbeiros: { rotulo: 'Equipe', paginas: ['equipe'] },
  contato: { rotulo: 'Endereço, horário e contatos', paginas: ['contato'] },
  perguntas: {
    rotulo: 'Perguntas frequentes',
    paginas: ['contato'],
    titulo: true,
    itens: { titulo: 'Pergunta', texto: 'Resposta' },
  },
  agendar: {
    rotulo: 'Faixa de agendamento',
    paginas: ['inicio', 'servicos', 'equipe', 'contato', 'galeria', 'clube'],
    titulo: true,
    texto: true,
  },
  /**
   * Colunas livres (pedido do dono em 20/11/2026): de 1 a 4 colunas, cada uma com foto, título,
   * texto e um botão com link. Para montar a página sem depender de bloco pronto.
   */
  colunas: {
    rotulo: 'Colunas: foto, texto e botão',
    paginas: ['inicio', 'servicos', 'equipe', 'contato', 'galeria', 'clube'],
    titulo: true,
    itens: { titulo: 'Título', texto: 'Texto', foto: true, botao: true },
    maxItens: 4,
  },
  /** Lote 7m: botões próprios com link (cardápio, loja, Instagram...). */
  botoes: {
    rotulo: 'Botões com link',
    paginas: ['inicio', 'servicos', 'equipe', 'contato', 'galeria', 'clube'],
    titulo: true,
    itens: { titulo: 'Texto do botão', texto: 'Endereço (https://...)' },
  },
} as const satisfies Record<string, DefinicaoBloco>;
export type TipoBloco = keyof typeof BLOCOS_SITE;
const TIPOS = Object.keys(BLOCOS_SITE) as [TipoBloco, ...TipoBloco[]];

const textoCurto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Até ${max} caracteres.` });

/** Foto enviada pelo dono (tabela foto_site): o id vira o nome do arquivo. */
export const fotoIdSchema = z.uuid();

export const itemBlocoSchema = z.object({
  titulo: textoCurto(160),
  texto: textoCurto(600).default(''),
  foto: fotoIdSchema.optional(),
  /** Bloco de colunas: o texto e o endereço do botão (vazio = sem botão). */
  botao: textoCurto(30).optional(),
  link: textoCurto(500).optional(),
});

/** Onde fica a foto do banner e do "Sobre" (pedido do dono em 20/11/2026). */
export const DISPOSICOES_FOTO = {
  fundo: 'Atrás do texto (foto inteira, com véu escuro)',
  direita: 'À direita do texto',
  esquerda: 'À esquerda do texto',
} as const;
export type DisposicaoFoto = keyof typeof DISPOSICOES_FOTO;

/** Como a galeria mostra as fotos (pedido do dono em 20/11/2026). */
export const ESTILOS_GALERIA = {
  grade: 'Grade de fotos quadradas',
  carrossel: 'Cartões numerados, rolando para o lado',
} as const;
export type EstiloGaleria = keyof typeof ESTILOS_GALERIA;

export const blocoSiteSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  tipo: z.enum(TIPOS),
  visivel: z.boolean(),
  titulo: textoCurto(120).optional(),
  texto: textoCurto(600).optional(),
  itens: z.array(itemBlocoSchema).max(12, { error: 'No máximo 12 itens.' }).optional(),
  foto: fotoIdSchema.optional(),
  /** Banner e Sobre: onde a foto fica; no celular, a foto vem antes do texto. */
  disposicao: z.enum(['fundo', 'direita', 'esquerda']).optional(),
  /** Recorte da foto: o ponto que fica sempre à vista (0 a 100, do canto esquerdo e do topo). */
  foco: z
    .object({ x: z.number().int().min(0).max(100), y: z.number().int().min(0).max(100) })
    .optional(),
  /** Galeria: grade ou cartões numerados com rolagem para o lado. */
  estilo: z.enum(['grade', 'carrossel']).optional(),
});
export type BlocoSite = z.infer<typeof blocoSiteSchema>;

const paginaSchema = (pagina: PaginaSite) =>
  z
    .array(blocoSiteSchema)
    .max(20)
    .superRefine((blocos, ctx) => {
      const ids = new Set<string>();
      for (const b of blocos) {
        if (!(BLOCOS_SITE[b.tipo].paginas as readonly string[]).includes(pagina))
          ctx.addIssue({
            code: 'custom',
            message: `O bloco "${BLOCOS_SITE[b.tipo].rotulo}" não vai na página ${ROTULO_PAGINA[pagina]}.`,
          });
        if (ids.has(b.id)) ctx.addIssue({ code: 'custom', message: 'Bloco repetido.' });
        if (b.tipo === 'botoes')
          for (const i of b.itens ?? [])
            if (i.texto && !urlDeLinkValida(i.texto))
              ctx.addIssue({
                code: 'custom',
                message: `O botão "${i.titulo || 'sem texto'}" tem um endereço inválido: comece com https://`,
              });
        if (b.tipo === 'colunas') {
          if ((b.itens?.length ?? 0) > 4)
            ctx.addIssue({ code: 'custom', message: 'No máximo 4 colunas.' });
          for (const i of b.itens ?? [])
            if (i.link && !urlDeLinkValida(i.link))
              ctx.addIssue({
                code: 'custom',
                message: `O botão da coluna "${i.titulo || 'sem título'}" tem um endereço inválido: comece com https://`,
              });
        }
        ids.add(b.id);
      }
    });

/** Link que o dono põe no site: só endereço da web (https), nunca script. */
export function urlDeLinkValida(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname.includes('.');
  } catch {
    return false;
  }
}

export const linkSiteSchema = z.object({
  rotulo: z.string().trim().min(1, { error: 'Escreva o texto do link.' }).max(40),
  url: z
    .string()
    .trim()
    .max(500)
    .refine(urlDeLinkValida, { error: 'Endereço inválido: comece com https://' }),
});
export type LinkSite = z.infer<typeof linkSiteSchema>;

/** Cabeçalho editável (lote 7n). Ausente = o padrão de sempre. */
export const cabecalhoSiteSchema = z.object({
  /** O que aparece no canto: o nome, o logotipo ou os dois. */
  mostrar: z.enum(['ambos', 'logo', 'nome']),
  /** Itens do menu na ordem do dono, com o texto e se aparecem. */
  menu: z
    .array(
      z.object({
        pagina: z.enum(PAGINAS_SITE),
        rotulo: z.string().trim().max(30),
        visivel: z.boolean(),
      }),
    )
    .max(PAGINAS_SITE.length),
  /** Texto do botão principal ("Agendar horário" quando vazio). */
  botao: z.string().trim().max(30),
  /** Links próprios no menu. */
  links: z.array(linkSiteSchema).max(3, { error: 'No máximo 3 links no menu.' }),
});
export type CabecalhoSite = z.infer<typeof cabecalhoSiteSchema>;

/** Rodapé editável (lote 7n). */
export const rodapeSiteSchema = z.object({
  endereco: z.boolean(),
  horario: z.boolean(),
  contato: z.boolean(),
  /** Texto livre (CNPJ, "aceitamos Pix"...). */
  texto: z.string().trim().max(400),
  links: z.array(linkSiteSchema).max(6, { error: 'No máximo 6 links no rodapé.' }),
  /** Redes além do Instagram (endereço completo). */
  facebook: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || urlDeLinkValida(v), { error: 'Endereço do Facebook inválido.' }),
  tiktok: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || urlDeLinkValida(v), { error: 'Endereço do TikTok inválido.' }),
  youtube: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || urlDeLinkValida(v), { error: 'Endereço do YouTube inválido.' }),
  /** A linha "Site e agenda pelo Pente Fino" (o dono pode desligar). */
  creditos: z.boolean(),
});
export type RodapeSite = z.infer<typeof rodapeSiteSchema>;

export const corHexSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, { error: 'Cor no formato #RRGGBB.' })
  .transform((c) => c.toUpperCase());

export const coresPropriasSchema = z.object({
  destaque: corHexSchema.optional(),
  escuro: corHexSchema.optional(),
  papel: corHexSchema.optional(),
});
export type CoresProprias = z.infer<typeof coresPropriasSchema>;

export const LIMITE_CSS_SITE = 8000;

export const siteBarbeariaSchema = z
  .object({
    versao: z.literal(1),
    /** Logotipo no cabeçalho (lote 7c); sem ele, o monograma com a inicial. */
    logo: fotoIdSchema.optional(),
    tema: z.enum(TEMAS_SITE),
    cor: z.enum(IDS_CORES),
    fonte: z.enum(IDS_FONTES),
    botoes: z.enum(IDS_BOTOES),
    /** Frase curta do rodapé, embaixo do nome. */
    slogan: textoCurto(160),
    /** Usuário do Instagram, sem o @. Vazio = não mostra. */
    instagram: z
      .string()
      .trim()
      .transform((t) => t.replace(/^@/, ''))
      .pipe(z.string().regex(/^[A-Za-z0-9._]{0,30}$/, { error: 'Usuário do Instagram inválido.' })),
    paginas: z.object({
      inicio: paginaSchema('inicio'),
      servicos: paginaSchema('servicos'),
      equipe: paginaSchema('equipe'),
      contato: paginaSchema('contato'),
      galeria: paginaSchema('galeria').optional(),
      clube: paginaSchema('clube').optional(),
    }),
    cabecalho: cabecalhoSiteSchema.optional(),
    rodape: rodapeSiteSchema.optional(),
    /** Cores próprias por cima do tema (pedido do dono em 20/11/2026), sem precisar de CSS. */
    coresProprias: coresPropriasSchema.optional(),
    /** CSS do dono para ir além do tema (limpo por limparCssSite antes de entrar na página). */
    css: z
      .string()
      .max(LIMITE_CSS_SITE, { error: `CSS grande demais (até ${LIMITE_CSS_SITE} letras).` })
      .optional(),
    /** O que aparece de cada barbeiro (por id do profissional): especialidade e apresentação. */
    equipe: z
      .record(
        z.uuid(),
        z.object({ foco: textoCurto(80), sobre: textoCurto(600), foto: fotoIdSchema.optional() }),
      )
      .refine((r) => Object.keys(r).length <= 100, { error: 'Equipe grande demais.' }),
  })
  .superRefine((site, ctx) => {
    if (!site.coresProprias) return;
    for (const message of problemasDeContraste(
      site.tema,
      site.coresProprias,
      CORES_SITE[site.cor].hex,
    ))
      ctx.addIssue({ code: 'custom', path: ['coresProprias'], message });
  });
export type SiteBarbearia = z.infer<typeof siteBarbeariaSchema>;

/**
 * Página já montada, com textos sugeridos (decisão do dono, 13/11): o dono só ajusta. Nada de
 * número inventado: nota, preço e horário vêm do sistema; depoimentos começam escondidos e vazios.
 */
export function siteInicial(
  barbearia: string,
  v: Vocabulario = vocabulario('barbearia'),
): SiteBarbearia {
  const nome = barbearia.trim() || comVocabulario('[[a estabelecimento]]', v);
  // Textos de barbearia só na barbearia (relatório de produção, 30/11/2026: "Corte, barba..." num
  // negócio de unhas); os outros segmentos recebem o texto neutro.
  const ehBarbearia = v.segmento === 'barbearia';
  return comVocabularioEmTudo<SiteBarbearia>(
    {
      versao: 1,
      tema: 'tradicional',
      cor: 'latao',
      fonte: 'serifa',
      botoes: 'retos',
      slogan: ehBarbearia ? 'Corte e barba com hora marcada.' : 'Atendimento com hora marcada.',
      instagram: '',
      paginas: {
        inicio: [
          {
            id: 'banner',
            tipo: 'banner',
            visivel: true,
            titulo: ehBarbearia
              ? 'Corte, barba e atendimento sem pressa.'
              : 'Atendimento sem pressa, com hora marcada.',
            texto:
              'Escolha o serviço, [[o profissional]] e o horário pelo site. Chegou, é a sua vez.',
          },
          { id: 'destaques', tipo: 'destaques', visivel: true },
          {
            id: 'sobre',
            tipo: 'sobre',
            visivel: true,
            titulo: `Conheça a ${nome}`,
            texto: ehBarbearia
              ? 'Aqui cada cliente tem hora marcada e é atendido por quem conhece o seu corte. Venha tomar um café e sair do jeito que você pediu.'
              : 'Aqui cada cliente tem hora marcada e é atendido por quem conhece o que você gosta. Venha sair do jeito que você pediu.',
          },
          { id: 'servicos', tipo: 'servicos', visivel: true, titulo: 'Os mais pedidos' },
          { id: 'equipe', tipo: 'equipe', visivel: true, titulo: '[[Os profissionais]]' },
          { id: 'galeria', tipo: 'galeria', visivel: false, titulo: 'Nosso trabalho', itens: [] },
          {
            id: 'depoimentos',
            tipo: 'depoimentos',
            visivel: false,
            titulo: ehBarbearia ? 'Quem corta aqui, volta' : 'Quem vem aqui, volta',
            itens: [],
          },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Marque seu horário',
            texto: 'Escolha o serviço, [[o profissional]] e o horário. Leva menos de um minuto.',
          },
        ],
        servicos: [
          {
            id: 'cabecalho',
            tipo: 'cabecalho',
            visivel: true,
            titulo: 'Serviços e preços',
            texto: 'Escolha o serviço e marque o horário com [[o profissional]] que preferir.',
          },
          { id: 'tabela', tipo: 'tabela', visivel: true },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Escolheu? Marque em menos de um minuto.',
            texto: '',
          },
        ],
        equipe: [
          {
            id: 'cabecalho',
            tipo: 'cabecalho',
            visivel: true,
            titulo: 'A equipe',
            texto: ehBarbearia
              ? 'Escolha com quem você quer cortar, ou deixe que o primeiro livre te atenda.'
              : 'Escolha quem vai te atender, ou deixe que o primeiro livre te atenda.',
          },
          { id: 'barbeiros', tipo: 'barbeiros', visivel: true },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Tanto faz [[o profissional]]? Pegue o primeiro horário livre.',
            texto: '',
          },
        ],
        contato: [
          {
            id: 'cabecalho',
            tipo: 'cabecalho',
            visivel: true,
            titulo: 'Contato e endereço',
            texto: '',
          },
          { id: 'contato', tipo: 'contato', visivel: true },
          {
            id: 'perguntas',
            tipo: 'perguntas',
            visivel: true,
            titulo: 'Perguntas frequentes',
            itens: [
              {
                titulo: 'Precisa marcar horário?',
                texto:
                  'Recomendamos marcar pelo site para não esperar. Se tiver horário livre, atendemos na hora.',
              },
              {
                titulo: 'E se eu precisar desmarcar?',
                texto: 'Pelo link da confirmação você remarca ou cancela sem precisar ligar.',
              },
            ],
          },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Seu horário está te esperando.',
            texto: '',
          },
        ],
      },
      equipe: {},
    },
    v,
  );
}

/** Lê o que está gravado; sem nada ou inválido, devolve a página inicial sugerida. */
export function lerSite(valor: unknown, barbearia: string, v?: Vocabulario): SiteBarbearia {
  const r = siteBarbeariaSchema.safeParse(valor);
  return r.success ? r.data : siteInicial(barbearia, v);
}

/** Blocos da página (vazio para página extra desligada). */
export function blocosDaPagina(site: SiteBarbearia, pagina: PaginaSite): BlocoSite[] {
  return site.paginas[pagina] ?? [];
}

/** A página aparece no site? As quatro de sempre, sim; as extras, só ligadas. */
export function paginaLigada(site: SiteBarbearia, pagina: PaginaSite): boolean {
  return !(PAGINAS_EXTRAS as readonly string[]).includes(pagina) || !!site.paginas[pagina];
}

/** Liga uma página extra com os blocos sugeridos (Galeria ou Clube). */
export function ligarPagina(site: SiteBarbearia, pagina: (typeof PAGINAS_EXTRAS)[number]) {
  if (site.paginas[pagina]) return site;
  const blocos: BlocoSite[] =
    pagina === 'galeria'
      ? [
          {
            id: 'cabecalho',
            tipo: 'cabecalho',
            visivel: true,
            titulo: 'Nosso trabalho',
            texto: 'Alguns dos trabalhos que saíram daqui.',
          },
          { id: 'galeria', tipo: 'galeria', visivel: true, titulo: '', itens: [] },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Gostou? Marque o seu.',
            texto: '',
          },
        ]
      : [
          {
            id: 'cabecalho',
            tipo: 'cabecalho',
            visivel: true,
            titulo: 'Clube de assinatura',
            texto: 'Pague um valor fixo por mês e venha quantas vezes o plano permitir.',
          },
          { id: 'planos', tipo: 'planos', visivel: true },
          {
            id: 'agendar',
            tipo: 'agendar',
            visivel: true,
            titulo: 'Marque seu horário',
            texto: '',
          },
        ];
  return { ...site, paginas: { ...site.paginas, [pagina]: blocos } };
}

/** Desliga a página extra (sai do site e do menu; o que estava nela é descartado). */
export function desligarPagina(site: SiteBarbearia, pagina: (typeof PAGINAS_EXTRAS)[number]) {
  const paginas = { ...site.paginas };
  delete paginas[pagina];
  return { ...site, paginas };
}

/** Blocos que aparecem na página, na ordem do dono. */
export function blocosVisiveis(site: SiteBarbearia, pagina: PaginaSite): BlocoSite[] {
  return blocosDaPagina(site, pagina).filter((b) => b.visivel);
}

// ─── Horário da unidade ─────────────────────────────────────────────────────

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** A semana do jeito que o cliente lê: de segunda a domingo. */
const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];

/** 540 → "9h"; 570 → "9h30". */
export function formatarMinutos(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export interface LinhaHorario {
  dias: string;
  /** null = fechado. */
  horario: string | null;
}

/**
 * Horário de funcionamento a partir do expediente da equipe: em cada dia de trabalho da unidade,
 * do primeiro barbeiro que chega ao último que sai. Dias seguidos com o mesmo horário viram uma
 * linha só ("Terça a sexta, 9h às 20h").
 */
export function horarioDaUnidade(
  expedientes: readonly { diaSemana: number; inicioMin: number; fimMin: number }[],
  diasTrabalho: readonly number[],
): LinhaHorario[] {
  const porDia = ORDEM_SEMANA.map((dia) => {
    if (!diasTrabalho.includes(dia)) return { dia, horario: null };
    const doDia = expedientes.filter((e) => e.diaSemana === dia && e.fimMin > e.inicioMin);
    if (!doDia.length) return { dia, horario: null };
    const inicio = Math.min(...doDia.map((e) => e.inicioMin));
    const fim = Math.max(...doDia.map((e) => e.fimMin));
    return { dia, horario: `${formatarMinutos(inicio)} às ${formatarMinutos(fim)}` };
  });
  const grupos: { dias: number[]; horario: string | null }[] = [];
  for (const d of porDia) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.horario === d.horario) ultimo.dias.push(d.dia);
    else grupos.push({ dias: [d.dia], horario: d.horario });
  }
  // Fechados vão para o fim, juntos ("Domingo e segunda, fechado").
  const abertos = grupos.filter((g) => g.horario !== null);
  const fechados = grupos.filter((g) => g.horario === null).flatMap((g) => g.dias);
  const nomeGrupo = (dias: number[], seguidos: boolean) => {
    const nomes = dias.map((d) => DIAS[d]!);
    const texto =
      nomes.length === 1
        ? nomes[0]!
        : seguidos && nomes.length > 2
          ? `${nomes[0]} a ${nomes[nomes.length - 1]}`
          : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  };
  const linhas: LinhaHorario[] = abertos.map((g) => ({
    dias: nomeGrupo(g.dias, true),
    horario: g.horario,
  }));
  if (fechados.length) linhas.push({ dias: nomeGrupo(fechados, false), horario: null });
  return linhas;
}

// ─── Nota e links ───────────────────────────────────────────────────────────

/** Abaixo disso a média engana: a faixa de destaques não mostra a nota. */
export const MINIMO_AVALIACOES_SITE = 5;

/** Média das notas da barbearia (uma casa decimal), só com avaliações suficientes. */
export function notaDoSite(notas: readonly number[]): { media: number; total: number } | null {
  const validas = notas.filter((n) => n >= 1 && n <= 5);
  if (validas.length < MINIMO_AVALIACOES_SITE) return null;
  const media = validas.reduce((s, n) => s + n, 0) / validas.length;
  return { media: Math.round(media * 10) / 10, total: validas.length };
}

export function linkDoMapa(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}

/** wa.me do telefone da unidade (só dígitos, com 55); null quando não dá para montar. */
export function linkWhatsappDaUnidade(telefone: string | null): string | null {
  if (!telefone) return null;
  const d = telefone.replace(/\D/g, '');
  const completo = d.length === 10 || d.length === 11 ? `55${d}` : d;
  return /^\d{12,13}$/.test(completo) ? `https://wa.me/${completo}` : null;
}

// ─── O que a página pública recebe ──────────────────────────────────────────

export interface SitePublico {
  /** Endereço do site: /s/<slug> (lote 7d). */
  slug: string;
  /** Link de agendamento atual (/b/<slugAgendamento>), para onde vão os botões "Agendar". */
  slugAgendamento: string;
  barbearia: string;
  /** Segmento da conta: o vocabulário do site (barbeiro, esteticista...). */
  segmento: Segmento;
  unidade: string;
  site: SiteBarbearia;
  endereco: string | null;
  /** Link do mapa (o escolhido pela barbearia ou a busca com cidade e UF). */
  mapa: string | null;
  /** Prévia do link nas redes (20/11/2026). */
  previa: PreviaDoLink;
  telefone: string | null;
  whatsapp: string | null;
  aparecerNoGoogle: boolean;
  servicos: {
    id: string;
    nome: string;
    categoria: string | null;
    duracaoMin: number;
    preco: number;
    ehExtra: boolean;
  }[];
  /** `servicoIds`: os serviços que faz (P5); vazio = todos. */
  equipe: { id: string; nome: string; foco: string; sobre: string; servicoIds: string[] }[];
  horario: LinhaHorario[];
  nota: { media: number; total: number } | null;
  /** Medidas das fotos usadas (evita a página pular enquanto carrega). */
  fotos: Record<string, { largura: number; altura: number }>;
  /**
   * Lote 7h: planos do clube (página Clube ligada); null = sem planos. `link` só com o
   * recebimento online aprovado no Asaas; sem ele, o cliente assina pelo WhatsApp ou na barbearia
   * (revisão do dono em 15/11: antes a página sumia até o cadastro no Asaas).
   */
  clube: {
    planos: {
      id: string;
      nome: string;
      descricao: string | null;
      valor: number;
      ciclo: CicloClube;
      inclui: string[];
    }[];
    link: string | null;
  } | null;
}

/** Serviços em destaque no Início: os três primeiros principais (extras não entram). */
export function servicosEmDestaque(servicos: SitePublico['servicos'], quantos = 3) {
  return servicos.filter((s) => !s.ehExtra).slice(0, quantos);
}

/** Lista de serviços agrupada por categoria (sem categoria = "Serviços"; extras no fim). */
export function servicosPorCategoria(servicos: SitePublico['servicos']) {
  const grupos = new Map<string, SitePublico['servicos']>();
  for (const s of servicos.filter((x) => !x.ehExtra)) {
    const nome = s.categoria?.trim() || 'Serviços';
    grupos.set(nome, [...(grupos.get(nome) ?? []), s]);
  }
  const extras = servicos.filter((x) => x.ehExtra);
  if (extras.length) grupos.set('Adicionais', extras);
  return [...grupos].map(([nome, itens]) => ({ nome, itens }));
}

/** O que o painel recebe para editar o site da unidade. */
export interface SitePainel {
  rascunho: SiteBarbearia;
  /** Há um site publicado em /s/<siteSlug>. */
  publicado: boolean;
  publicadoEm: string | null;
  /** O rascunho mudou desde a última publicação. */
  alteracoesPendentes: boolean;
  /** Link de agendamento (/b/<slug>); sem ele, ou desligado, não dá para publicar. */
  slug: string | null;
  linkLigado: boolean;
  /** Endereço do site (/s/<siteSlug>), separado do link; null até escolher ou publicar. */
  siteSlug: string | null;
  /** Sugestão para o endereço do site enquanto ele não existe. */
  sugestaoSiteSlug: string;
  /** Domínio próprio da barbearia (lote 7e), sem "www."; null = não tem. */
  dominio: string | null;
  /** O DNS do domínio já aponta para o Pente Fino: o site abre nele. */
  dominioVerificado: boolean;
  /** Para onde o registro A do domínio deve apontar (IP do servidor), quando se sabe. */
  dominioIps: string[];
}

/** Caminho público do site e do agendamento (lote 7d): coisas diferentes, endereços diferentes. */
export const caminhoDoSite = (siteSlug: string) => `/s/${siteSlug}`;
export const caminhoDoAgendamento = (slug: string) => `/b/${slug}`;

/** Troca do endereço do site no painel. */
export const enderecoSiteSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
      error: 'Use letras minúsculas, números e hífen, sem espaço.',
    })
    .min(3, { error: 'No mínimo 3 letras.' })
    .max(60, { error: 'No máximo 60 letras.' }),
});
export type EnderecoSite = z.infer<typeof enderecoSiteSchema>;

export type TipoEndereco = 'agendamento' | 'site';

// ─── Operações do painel (lote 7b) ──────────────────────────────────────────

const comPagina = (
  site: SiteBarbearia,
  pagina: PaginaSite,
  blocos: BlocoSite[],
): SiteBarbearia => ({
  ...site,
  paginas: { ...site.paginas, [pagina]: blocos },
});

/** Sobe (-1) ou desce (+1) o bloco na página; nas pontas, fica onde está. */
export function moverBloco(
  site: SiteBarbearia,
  pagina: PaginaSite,
  id: string,
  delta: -1 | 1,
): SiteBarbearia {
  const blocos = [...blocosDaPagina(site, pagina)];
  const i = blocos.findIndex((b) => b.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= blocos.length) return site;
  [blocos[i], blocos[j]] = [blocos[j]!, blocos[i]!];
  return comPagina(site, pagina, blocos);
}

/** Muda campos de um bloco (visível, título, texto, itens). */
export function editarBloco(
  site: SiteBarbearia,
  pagina: PaginaSite,
  id: string,
  mudanca: Partial<Omit<BlocoSite, 'id' | 'tipo'>>,
): SiteBarbearia {
  return comPagina(
    site,
    pagina,
    blocosDaPagina(site, pagina).map((b) => (b.id === id ? { ...b, ...mudanca } : b)),
  );
}

export function removerBloco(site: SiteBarbearia, pagina: PaginaSite, id: string): SiteBarbearia {
  return comPagina(
    site,
    pagina,
    blocosDaPagina(site, pagina).filter((b) => b.id !== id),
  );
}

/** Tipos que ainda dá para pôr na página (cada bloco aparece uma vez por página). */
export function blocosParaAdicionar(site: SiteBarbearia, pagina: PaginaSite): TipoBloco[] {
  const presentes = new Set(blocosDaPagina(site, pagina).map((b) => b.tipo));
  return TIPOS.filter(
    (t) => (BLOCOS_SITE[t].paginas as readonly string[]).includes(pagina) && !presentes.has(t),
  );
}

/**
 * Põe o bloco de volta no fim da página (antes da faixa de agendamento, que fecha a página),
 * com os textos sugeridos da página inicial quando houver.
 */
export function adicionarBloco(
  site: SiteBarbearia,
  pagina: PaginaSite,
  tipo: TipoBloco,
  barbearia: string,
  v?: Vocabulario,
): SiteBarbearia {
  if (!blocosParaAdicionar(site, pagina).includes(tipo)) return site;
  const modelo = blocosDaPagina(siteInicial(barbearia, v), pagina).find((b) => b.tipo === tipo);
  const usados = new Set(blocosDaPagina(site, pagina).map((b) => b.id));
  let id: string = tipo;
  for (let n = 2; usados.has(id); n++) id = `${tipo}-${n}`;
  const novo: BlocoSite = { ...(modelo ?? { tipo, visivel: true }), id, visivel: true };
  const blocos = [...blocosDaPagina(site, pagina)];
  const fim = blocos.findIndex((b) => b.tipo === 'agendar');
  blocos.splice(fim < 0 || tipo === 'agendar' ? blocos.length : fim, 0, novo);
  return comPagina(site, pagina, blocos);
}

// ─── Fotos (lote 7c) ────────────────────────────────────────────────────────

/** Tamanhos guardados de cada foto (largura máxima, em px). */
export const TAMANHOS_FOTO = [640, 1600] as const;
export type TamanhoFoto = (typeof TAMANHOS_FOTO)[number];

/** Endereço público da foto: /f/<id>-<tamanho>.webp. */
export function urlDaFoto(id: string, tamanho: TamanhoFoto = 1600): string {
  return `/f/${id}-${tamanho}.webp`;
}

/** Nome de arquivo aceito em /f/ (o id e um dos tamanhos). */
export const NOME_ARQUIVO_FOTO =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-(640|1600)\.webp$/;

/** Todas as fotos que o site usa (logo, blocos, itens e barbeiros), sem repetir. */
export function fotosDoSite(site: SiteBarbearia): string[] {
  const ids = new Set<string>();
  if (site.logo) ids.add(site.logo);
  for (const p of PAGINAS_SITE)
    for (const b of blocosDaPagina(site, p)) {
      if (b.foto) ids.add(b.foto);
      for (const i of b.itens ?? []) if (i.foto) ids.add(i.foto);
    }
  for (const e of Object.values(site.equipe)) if (e.foto) ids.add(e.foto);
  return [...ids];
}

/** Maior arquivo aceito, já reduzido no navegador (a ponte do painel aceita até 1 MB). */
export const MAXIMO_BYTES_FOTO = 700 * 1024;

/** Envio de foto: a imagem reduzida no navegador, em base64. */
export const envioFotoSchema = z.object({
  tipo: z.enum(['image/webp', 'image/jpeg', 'image/png']),
  dados: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, { error: 'Arquivo inválido.' })
    .max(Math.ceil((MAXIMO_BYTES_FOTO * 4) / 3) + 4, {
      error: 'Foto grande demais. Tente outra.',
    }),
});
export type EnvioFoto = z.infer<typeof envioFotoSchema>;

export interface FotoEnviada {
  id: string;
  largura: number;
  altura: number;
}

// ─── Domínio próprio (lote 7e) ──────────────────────────────────────────────

const HOSTNAME = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * "https://www.BarbeariaDoCarlos.com.br/" → "barbeariadocarlos.com.br". Guarda sem o "www.": o
 * site abre nos dois. null quando não é um domínio.
 */
export function normalizarDominio(texto: string): string | null {
  const d = texto
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
    .replace(/^www\./, '');
  return HOSTNAME.test(d) ? d : null;
}

export const dominioSchema = z.object({
  dominio: z
    .string()
    .max(260)
    .transform((t, ctx) => {
      const d = normalizarDominio(t);
      if (!d) {
        ctx.addIssue({
          code: 'custom',
          message: 'Domínio inválido. Escreva como barbeariadocarlos.com.br.',
        });
        return z.NEVER;
      }
      return d;
    }),
});
export type DominioEntrada = z.infer<typeof dominioSchema>;

/** O que a página no domínio próprio precisa: os dois endereços da unidade. */
export interface DominioPublico {
  siteSlug: string;
  slugAgendamento: string;
}

// ─── Cabeçalho, rodapé, botões e CSS (lotes 7m e 7n) ────────────────────────

/** Cabeçalho com os valores de sempre onde o dono não mexeu. */
export function cabecalhoDoSite(site: SiteBarbearia): CabecalhoSite {
  const c = site.cabecalho;
  const menu = PAGINAS_SITE.filter((p) => paginaLigada(site, p)).map(
    (p) => c?.menu.find((m) => m.pagina === p) ?? { pagina: p, rotulo: '', visivel: true },
  );
  // A ordem do dono primeiro; página que faltar vai para o fim.
  const ordem = c?.menu.map((m) => m.pagina) ?? [];
  menu.sort((a, b) => {
    const ia = ordem.indexOf(a.pagina);
    const ib = ordem.indexOf(b.pagina);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return { mostrar: c?.mostrar ?? 'ambos', menu, botao: c?.botao ?? '', links: c?.links ?? [] };
}

export function rodapeDoSite(site: SiteBarbearia): RodapeSite {
  return (
    site.rodape ?? {
      endereco: true,
      horario: true,
      contato: true,
      texto: '',
      links: [],
      facebook: '',
      tiktok: '',
      youtube: '',
      creditos: true,
    }
  );
}

/**
 * CSS do dono, limpo para entrar só no site dele: sem buscar nada de fora (@import, url()), sem
 * truques antigos que rodam código (expression, behavior, -moz-binding, javascript:) e sem fechar
 * a tag de estilo. O resultado vai dentro de `.site-personalizado { ... }` (aninhamento de CSS),
 * então não alcança nada fora do site.
 */
export function limparCssSite(css: string | undefined): string {
  if (!css) return '';
  return (
    css
      .slice(0, LIMITE_CSS_SITE)
      // Primeiro o que serve para disfarçar (barra invertida e comentários: u\\rl, u/**/rl).
      .replace(/\\/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<\/?\s*style/gi, '')
      .replace(/<!--|-->/g, '')
      .replace(/@import[^;]*;?/gi, '')
      .replace(/@charset[^;]*;?/gi, '')
      .replace(/@namespace[^;]*;?/gi, '')
      .replace(/url\s*\([^)]*\)/gi, 'none')
      .replace(/image-set\s*\([^)]*\)/gi, 'none')
      .replace(/expression\s*\(/gi, '(')
      .replace(/javascript\s*:/gi, '')
      .replace(/behavior\s*:/gi, 'x-behavior:')
      .replace(/-moz-binding/gi, 'x-moz-binding')
      .trim()
  );
}

// ─── Visual da página de agendamento (lote 7l) ──────────────────────────────

/**
 * A página de agendamento (/b/<link>) com a cara da barbearia: cor, logotipo, foto de capa e um
 * texto de boas-vindas. Fica separado do site (decisão do dono: o site é uma coisa, o link é
 * outra) e vale assim que salva. Desligado = o visual de sempre do Pente Fino.
 */
export const visualAgendamentoSchema = z.object({
  ativo: z.boolean(),
  cor: z.enum(IDS_CORES),
  logo: fotoIdSchema.optional(),
  capa: fotoIdSchema.optional(),
  /** Pedido do dono em 14/11: a foto da unidade no fundo da página inteira (não só no topo). */
  capaNoFundo: z.boolean().optional(),
  titulo: textoCurto(80),
  texto: textoCurto(300),
  /** Mostra "Ver o site da barbearia" (só quando o site está publicado). */
  linkSite: z.boolean(),
  /**
   * Pedido do dono em 15/11: a página de agendamento segue um tema de verdade (fundo, cartões,
   * texto, fonte e botões), não só a cor. Sem valor: o mesmo tema do site publicado.
   */
  tema: z.enum(TEMAS_SITE).optional(),
  /** Pedido do dono em 15/11: a barbearia pode tirar o "Agendamento pelo Pente Fino". */
  marcaPenteFino: z.boolean().optional(),
  /**
   * Prévia do link (pedido do dono em 20/11/2026): como o link aparece quando é enviado no
   * WhatsApp, no Instagram e no Facebook. Vale para o link de agendamento e para o site, mesmo
   * com o visual desligado. Vazio = o nome da barbearia e o texto de sempre.
   */
  previa: z
    .object({
      titulo: textoCurto(70),
      descricao: textoCurto(160),
      /** Fundo da imagem: a cor da barbearia ou a foto de capa. */
      fundo: z.enum(['cor', 'capa']),
    })
    .optional(),
});
export type VisualAgendamento = z.infer<typeof visualAgendamentoSchema>;

/** O que a imagem e os textos da prévia do link usam (já resolvido para a página pública). */
export interface PreviaDoLink {
  /** Título escolhido pela barbearia; null = o nome da barbearia (e da unidade). */
  titulo: string | null;
  descricao: string | null;
  logo: string | null;
  /** Foto de fundo da imagem; null = fundo na cor da barbearia. */
  capa: string | null;
  /** Cor de destaque (hex). */
  cor: string;
}

export function previaDoLink(
  visual: VisualAgendamento | null,
  site: SiteBarbearia | null,
): PreviaDoLink {
  const p = visual?.previa;
  return {
    titulo: p?.titulo.trim() || null,
    descricao: p?.descricao.trim() || null,
    logo: visual?.logo ?? site?.logo ?? null,
    capa: p?.fundo === 'capa' ? (visual?.capa ?? null) : null,
    cor: CORES_SITE[visual?.cor ?? site?.cor ?? 'latao'].hex,
  };
}

/** Ponto de partida: o que o site já tem (cor e logotipo), desligado. */
export function visualAgendamentoInicial(site?: SiteBarbearia | null): VisualAgendamento {
  return {
    ativo: false,
    cor: site?.cor ?? 'latao',
    ...(site?.logo ? { logo: site.logo } : {}),
    titulo: '',
    texto: '',
    linkSite: true,
  };
}

export function lerVisualAgendamento(valor: unknown): VisualAgendamento | null {
  const r = visualAgendamentoSchema.safeParse(valor);
  return r.success ? r.data : null;
}

export const fotosDoVisual = (v: VisualAgendamento) =>
  [v.logo, v.capa].filter((x): x is string => !!x);

/** O que a página de agendamento recebe (só quando o visual está ligado). */
export interface VisualAgendamentoPublico {
  /** Cor de destaque (hex), lida bem com o texto escuro dos botões. */
  cor: string;
  logo: string | null;
  capa: string | null;
  /** A capa vai no fundo da página inteira, com uma camada escura por cima. */
  capaNoFundo: boolean;
  titulo: string;
  texto: string;
  /** Endereço do site publicado (/s/...), quando o dono quer o link para ele. */
  site: string | null;
  /** Tema aplicado à página inteira (o escolhido ou o do site), com a paleta dele. */
  tema: TemaSite;
  paleta: PaletaSite;
  fonte: FonteSite;
  botoes: BotoesSite;
  /** Mostra "Agendamento pelo Pente Fino" no rodapé. */
  marcaPenteFino: boolean;
}

// ─── Temas (lotes 7i, 7j e 7k) ──────────────────────────────────────────────

export const ROTULO_TEMA: Record<TemaSite, { nome: string; descricao: string }> = {
  tradicional: {
    nome: 'Tradicional',
    descricao: 'Verde-garrafa e papel, cara de comércio de bairro.',
  },
  clube: { nome: 'Clube', descricao: 'Escuro, couro e marfim: elegante e premium.' },
  letreiro: { nome: 'Letreiro', descricao: 'Claro, azul-marinho e a faixa listrada.' },
  estudio: { nome: 'Estúdio', descricao: 'Concreto e preto, moderno e minimalista.' },
};

/** Fonte que combina com cada tema (o dono pode trocar depois). */
export const FONTE_DO_TEMA: Record<TemaSite, FonteSite> = {
  tradicional: 'serifa',
  clube: 'serifa',
  letreiro: 'letreiro',
  estudio: 'condensada',
};

export interface PaletaSite {
  /** Fundos escuros (cabeçalho, faixas) e o texto dos botões de destaque. */
  escuro: string;
  escuro2: string;
  escuroBorda: string;
  /** Texto sobre o escuro. */
  claro: string;
  claroSuave: string;
  rodape: string;
  rodapeSuave: string;
  rodapeLinha: string;
  /** Fundo da página, dos cartões e o texto sobre eles. */
  papel: string;
  cartao: string;
  tinta: string;
  tintaMedia: string;
  tintaSuave: string;
  link: string;
  linha: string;
  realce: string;
}

/** Paletas dos temas; o teste confere o contraste de cada par usado na página. */
export const PALETAS_SITE: Record<TemaSite, PaletaSite> = {
  tradicional: {
    escuro: '#14271C',
    escuro2: '#1C3426',
    escuroBorda: '#4E6A57',
    claro: '#F2F1EC',
    claroSuave: '#C9D2CB',
    rodape: '#0F1E15',
    rodapeSuave: '#8FA095',
    rodapeLinha: '#22372A',
    papel: '#F5F4F0',
    cartao: '#FFFFFF',
    tinta: '#1A221D',
    tintaMedia: '#3E4842',
    tintaSuave: '#4C554F',
    link: '#1F5135',
    linha: '#DAD8D0',
    realce: '#6E5520',
  },
  clube: {
    escuro: '#1E1714',
    escuro2: '#2A201B',
    escuroBorda: '#5A4A40',
    claro: '#F2EBE3',
    claroSuave: '#CDBFB0',
    rodape: '#15100E',
    rodapeSuave: '#A89A8E',
    rodapeLinha: '#3A2E28',
    papel: '#231A16',
    cartao: '#2E241F',
    tinta: '#F2EBE3',
    tintaMedia: '#E3D7CA',
    tintaSuave: '#CDBFB0',
    link: '#E3C48F',
    linha: '#46382F',
    realce: '#E3C48F',
  },
  letreiro: {
    escuro: '#1C2D5A',
    escuro2: '#24386B',
    escuroBorda: '#5A6FA8',
    claro: '#FFFFFF',
    claroSuave: '#D3DBF0',
    rodape: '#13204A',
    rodapeSuave: '#AAB6D9',
    rodapeLinha: '#2A3C70',
    papel: '#FFFFFF',
    cartao: '#F4F6FB',
    tinta: '#1C2D5A',
    tintaMedia: '#33416A',
    tintaSuave: '#4A587A',
    link: '#1C2D5A',
    linha: '#D5DAE6',
    realce: '#9B2335',
  },
  estudio: {
    escuro: '#1A1A1A',
    escuro2: '#262626',
    escuroBorda: '#5C5C5C',
    claro: '#F2F2EF',
    claroSuave: '#C4C4BE',
    rodape: '#111111',
    rodapeSuave: '#9A9A94',
    rodapeLinha: '#2E2E2E',
    papel: '#E6E5E0',
    cartao: '#F4F4F1',
    tinta: '#1A1A1A',
    tintaMedia: '#33342F',
    tintaSuave: '#4A4B45',
    link: '#1A1A1A',
    linha: '#BDBDB6',
    realce: '#4F5D2F',
  },
};

/**
 * Estilo da página de agendamento (pedido do dono em 15/11): o tema escolhido no visual ou, sem
 * escolha, o do site publicado. Fonte e botões seguem o site quando o tema é o mesmo dele; com
 * outro tema, a fonte que combina com ele e botões arredondados.
 */
export function estiloDoAgendamento(
  v: VisualAgendamento,
  sitePublicado: unknown,
): Pick<VisualAgendamentoPublico, 'tema' | 'paleta' | 'fonte' | 'botoes'> {
  const r = siteBarbeariaSchema.safeParse(sitePublicado);
  const site = r.success ? r.data : null;
  const tema = v.tema ?? site?.tema ?? 'tradicional';
  const doSite = site?.tema === tema;
  return {
    tema,
    paleta: PALETAS_SITE[tema],
    fonte: doSite ? site.fonte : FONTE_DO_TEMA[tema],
    botoes: doSite ? site.botoes : 'arredondados',
  };
}

// ─── Cores próprias e paletas prontas (pedido do dono em 20/11/2026) ────────

/**
 * "Para chegar à paleta exata da referência, precisei usar CSS." Agora o dono escolhe a cor de
 * destaque, a cor escura (cabeçalho e faixas) e o fundo da página sem CSS. A leitura continua
 * garantida: a combinação só é aceita se todos os pares de texto e fundo passam de 4,5:1.
 */

function canais(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function emHex(c: [number, number, number]): string {
  return `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();
}

/** Mistura `b` em `a` na proporção `p` (0 = só a, 1 = só b). */
export function misturarCor(a: string, b: string, p: number): string {
  const x = canais(a);
  const y = canais(b);
  return emHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * p) as [number, number, number]);
}

/** Contraste WCAG entre duas cores #RRGGBB. */
export function contrasteCores(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = canais(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const TEXTO_NO_CLARO = {
  tinta: '#1A1A1A',
  tintaMedia: '#33342F',
  tintaSuave: '#4A4B45',
  link: '#1A1A1A',
  realce: '#6E5520',
};
const TEXTO_NO_ESCURO = {
  tinta: '#F2EBE3',
  tintaMedia: '#E3D7CA',
  tintaSuave: '#CDBFB0',
  link: '#E3C48F',
  realce: '#E3C48F',
};

/** A paleta que a página usa: a do tema com as cores próprias por cima (e os tons derivados). */
export function paletaDoSite(
  tema: TemaSite,
  cores?: CoresProprias | null,
): PaletaSite & { destaque: string | null } {
  const base = PALETAS_SITE[tema] ?? PALETAS_SITE.tradicional;
  const p: PaletaSite = { ...base };
  if (cores?.escuro) {
    p.escuro = cores.escuro;
    p.escuro2 = misturarCor(cores.escuro, base.claro, 0.08);
    p.escuroBorda = misturarCor(cores.escuro, base.claro, 0.3);
    p.rodape = misturarCor(cores.escuro, '#000000', 0.25);
    p.rodapeLinha = misturarCor(p.rodape, base.claro, 0.12);
  }
  if (cores?.papel) {
    // O texto acompanha o fundo escolhido: escuro no fundo claro, claro no fundo escuro.
    const claroNoFundo =
      contrasteCores(cores.papel, '#000000') >= contrasteCores(cores.papel, '#FFFFFF');
    const texto = claroNoFundo ? TEXTO_NO_CLARO : TEXTO_NO_ESCURO;
    p.papel = cores.papel;
    p.cartao = claroNoFundo
      ? misturarCor(cores.papel, '#FFFFFF', 0.6)
      : misturarCor(cores.papel, '#FFFFFF', 0.06);
    p.tinta = texto.tinta;
    p.tintaMedia = texto.tintaMedia;
    p.tintaSuave = texto.tintaSuave;
    p.realce = texto.realce;
    p.link = claroNoFundo && contrasteCores(p.escuro, cores.papel) >= 4.5 ? p.escuro : texto.link;
    p.linha = misturarCor(cores.papel, texto.tinta, 0.14);
  }
  return { ...p, destaque: cores?.destaque ?? null };
}

/** Pares que ficariam ilegíveis com as cores próprias (vazio = pode usar). */
export function problemasDeContraste(
  tema: TemaSite,
  cores: CoresProprias | null | undefined,
  destaquePadrao: string,
): string[] {
  const p = paletaDoSite(tema, cores);
  const destaque = p.destaque ?? destaquePadrao;
  const pares: [string, string, string][] = [
    ['o texto da página no fundo escolhido', p.tinta, p.papel],
    ['o texto mais claro no fundo escolhido', p.tintaSuave, p.papel],
    ['os links no fundo escolhido', p.link, p.papel],
    ['o texto do cabeçalho na cor escura', p.claro, p.escuro],
    ['o texto mais claro do cabeçalho na cor escura', p.claroSuave, p.escuro2],
    ['o texto do rodapé', p.rodapeSuave, p.rodape],
    ['o texto dos botões na cor de destaque', p.escuro, destaque],
  ];
  return pares
    .filter(([, a, b]) => contrasteCores(a, b) < 4.5)
    .map(([nome]) => `Fica difícil de ler ${nome}.`);
}

/** Combinações prontas, que passam no contraste em qualquer tema (um clique, sem CSS). */
export const PALETAS_PRONTAS: readonly {
  id: string;
  nome: string;
  cores: Required<CoresProprias>;
}[] = [
  {
    id: 'preto-dourado',
    nome: 'Preto e dourado',
    cores: { destaque: '#D4A94F', escuro: '#111111', papel: '#F7F4EE' },
  },
  {
    id: 'marinho-creme',
    nome: 'Azul-marinho e creme',
    cores: { destaque: '#E8B04B', escuro: '#0F1E33', papel: '#F6F1E7' },
  },
  {
    id: 'grafite-laranja',
    nome: 'Grafite e laranja',
    cores: { destaque: '#F28C38', escuro: '#1E1F22', papel: '#F4F4F2' },
  },
  {
    id: 'vinho-areia',
    nome: 'Vinho e areia',
    cores: { destaque: '#E7B98A', escuro: '#3A0F17', papel: '#F8F2EA' },
  },
  {
    id: 'verde-latao',
    nome: 'Verde-garrafa e latão',
    cores: { destaque: '#C8A55C', escuro: '#14271C', papel: '#F5F4F0' },
  },
  {
    id: 'preto-branco',
    nome: 'Preto e branco',
    cores: { destaque: '#F2F2F2', escuro: '#0A0A0A', papel: '#FFFFFF' },
  },
];
