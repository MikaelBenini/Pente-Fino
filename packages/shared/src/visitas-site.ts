// O que o visitante faz na página de vendas (pedido do dono em 13/11). Medição nossa, sem cookie de
// terceiros: um id anônimo por visita (sessionStorage), se é a primeira vez neste navegador (só com
// o aceite de cookies), até onde rolou, em quais botões clicou e de onde veio. Com o "não
// rastrear" (DNT ou GPC) ligado, o navegador não manda nada.
import { z } from 'zod';
import { dataLocal } from './datas.js';

/** Os botões que importam para o funil da página de vendas. */
export const ALVOS_CLIQUE = ['planos', 'cadastro', 'whatsapp', 'video', 'chat'] as const;
export type AlvoClique = (typeof ALVOS_CLIQUE)[number];

export const ROTULO_ALVO: Record<AlvoClique, string> = {
  planos: 'Planos',
  cadastro: 'Cadastro',
  whatsapp: 'WhatsApp',
  video: 'Vídeo',
  chat: 'Chat',
};

/** Marcas de rolagem (% da página). */
export const MARCAS_ROLAGEM = [25, 50, 75, 100] as const;

/**
 * Marcas de tempo com a página à vista, em segundos (07/12/2026: 37 de 43 visitas do Instagram só
 * mandavam a entrada, e não dava para saber se a pessoa saiu na hora ou leu sem rolar).
 */
export const MARCAS_TEMPO = [10, 30, 60] as const;

/**
 * Etapas do cadastro (07/12/2026: "a aba cadastro converte pouco", e a página não era medida).
 * Mesmo id anônimo da visita: o funil liga a página de vendas ao cadastro.
 */
export const ETAPAS_CADASTRO = ['abriu', 'comecou', 'tentou', 'concluiu'] as const;
export type EtapaCadastro = (typeof ETAPAS_CADASTRO)[number];

const pagina = z
  .string()
  .trim()
  .max(120)
  .regex(/^\/[\w\-/]*$/, 'Página inválida');

/**
 * O que apareceu na tela (14/12/2026): "Viu os planos" contava quem ia ao cadastro, mesmo sem ver
 * preço nenhum. Agora conta quando o bloco de preços entra na tela.
 */
export const ALVOS_VISTA = ['planos'] as const;

/**
 * De onde a pessoa foi ao cadastro: o lugar do botão e a página ("topo /planos"), para saber qual
 * botão traz gente. Sem botão medido: "direto" (link de anúncio, busca) ou "site" (clicou antes de
 * a página terminar de carregar).
 */
export const CHEGADA_DIRETA = 'direto';
export const CHEGADA_SEM_BOTAO = 'site';
const chegada = z
  .string()
  .trim()
  .max(120)
  .regex(/^[\w-]+(?: \/[\w\-/]*)?$/, 'Chegada inválida');

const NOME_DO_LUGAR: Readonly<Record<string, string>> = {
  topo: 'Topo do site',
  rodape: 'Rodapé',
  'faixa-oferta': 'Faixa da oferta',
  oferta: 'Bloco da oferta',
  abertura: 'Botão da abertura',
  fim: 'Botão do fim da página',
  'titulo-produtos': 'Cartões de produtos',
  precos: 'Cartões de planos',
  'titulo-planos': 'Cartões de planos',
};

/** "topo /planos" vira "Topo do site, em /planos"; a página inicial tem nome. */
export function rotuloDaChegada(de: string): string {
  if (de === CHEGADA_DIRETA) return 'Direto, sem passar pelo site';
  if (de === CHEGADA_SEM_BOTAO) return 'Do site, sem saber o botão';
  const [lugar = '', pagina] = de.split(' ');
  const nome = NOME_DO_LUGAR[lugar] ?? `Botão "${lugar}"`;
  if (!pagina) return nome;
  return `${nome}, ${pagina === '/' ? 'na página inicial' : `em ${pagina}`}`;
}

export const eventoVisitaSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('entrada'), pagina }),
  z.object({
    tipo: z.literal('rolagem'),
    pagina,
    valor: z.literal(MARCAS_ROLAGEM),
  }),
  z.object({ tipo: z.literal('clique'), pagina, valor: z.enum(ALVOS_CLIQUE) }),
  z.object({ tipo: z.literal('tempo'), pagina, valor: z.literal(MARCAS_TEMPO) }),
  z.object({ tipo: z.literal('vista'), pagina, valor: z.enum(ALVOS_VISTA) }),
  z.object({
    tipo: z.literal('cadastro'),
    pagina,
    valor: z.enum(ETAPAS_CADASTRO),
    /** Só na etapa "abriu": o botão que trouxe a pessoa. */
    de: chegada.optional(),
  }),
]);
export type EventoVisita = z.infer<typeof eventoVisitaSchema>;

export const loteVisitaSchema = z.object({
  visitaId: z.uuid(),
  /** true = primeira visita neste navegador; null = sem aceite de cookies (não dá para saber). */
  novo: z.boolean().nullable(),
  /** De onde veio: utm_source ou o domínio do site de origem; null = direto. */
  origem: z.string().trim().max(120).nullable(),
  eventos: z.array(eventoVisitaSchema).min(1).max(30),
});
export type LoteVisita = z.infer<typeof loteVisitaSchema>;

/** De onde veio, numa palavra: a campanha (utm_source), o site de origem ou nada (direto). */
export function origemCurta(endereco: string, referrer: string): string | null {
  try {
    const url = new URL(endereco);
    const utm = url.searchParams.get('utm_source')?.trim();
    if (utm) return utm.slice(0, 120).toLowerCase();
    if (url.searchParams.get('gclid') || url.searchParams.get('gbraid')) return 'google ads';
    if (!referrer) return null;
    const r = new URL(referrer);
    if (!r.hostname || r.hostname === url.hostname) return null;
    return r.hostname.replace(/^www\./, '').slice(0, 120);
  } catch {
    return null;
  }
}

/** Uma visita já resumida pelo banco (um registro por id de visita). */
export interface VisitaResumida {
  inicio: string;
  novo: boolean | null;
  origem: string | null;
  /** Maior marca de rolagem atingida (0 = não rolou até 25%). */
  rolou: number;
  /** Maior marca de tempo à vista (0 = saiu antes de 10 s ou a medição não chegou). */
  ficou: number;
  cliques: string[];
  /** Etapas do cadastro a que a visita chegou (vazio = não abriu o cadastro). */
  cadastro?: string[];
  /** Os preços apareceram na tela. */
  viuPlanos?: boolean;
  /** De onde foi ao cadastro (ver `rotuloDaChegada`); null = não foi ou medição antiga. */
  chegada?: string | null;
}

export interface ResumoVisitas {
  visitas: number;
  novas: number;
  /** Quantas visitas chegaram a cada marca de rolagem. */
  rolagem: Record<(typeof MARCAS_ROLAGEM)[number], number>;
  /** Quantas visitas ficaram com a página à vista até cada marca de tempo. */
  tempo: Record<(typeof MARCAS_TEMPO)[number], number>;
  /** Quantas visitas clicaram em cada alvo (uma vez por visita). */
  cliques: Record<AlvoClique, number>;
  /** Quantas visitas chegaram a cada etapa do cadastro. */
  cadastro: Record<EtapaCadastro, number>;
  /**
   * Funil: entrou → ficou 10 s → rolou metade → viu os planos → foi ao cadastro → começou a
   * preencher → tentou criar → criou a conta.
   */
  funil: { etapa: string; visitas: number }[];
  /** De qual botão foram ao cadastro (até 8). */
  chegadas: { de: string; visitas: number }[];
  /** As origens que mais trazem visita (até 8), "Direto" para sem origem. */
  origens: { origem: string; visitas: number }[];
}

export function resumirVisitas(visitas: readonly VisitaResumida[]): ResumoVisitas {
  const rolagem = { 25: 0, 50: 0, 75: 0, 100: 0 } as ResumoVisitas['rolagem'];
  const tempo = { 10: 0, 30: 0, 60: 0 } as ResumoVisitas['tempo'];
  const cliques = Object.fromEntries(ALVOS_CLIQUE.map((a) => [a, 0])) as ResumoVisitas['cliques'];
  const cadastro = Object.fromEntries(ETAPAS_CADASTRO.map((e) => [e, 0])) as Record<
    EtapaCadastro,
    number
  >;
  const porOrigem = new Map<string, number>();
  const porChegada = new Map<string, number>();
  let novas = 0;
  let planos = 0;
  let foiAoCadastro = 0;
  for (const v of visitas) {
    if (v.novo) novas++;
    for (const m of MARCAS_ROLAGEM) if (v.rolou >= m) rolagem[m]++;
    for (const m of MARCAS_TEMPO) if (v.ficou >= m) tempo[m]++;
    const unicos = new Set(v.cliques);
    for (const a of ALVOS_CLIQUE) if (unicos.has(a)) cliques[a]++;
    const etapas = new Set(v.cadastro ?? []);
    for (const e of ETAPAS_CADASTRO) if (etapas.has(e)) cadastro[e]++;
    // Quem chegou direto ao cadastro (link de anúncio) também foi ao cadastro, mas não viu os
    // planos: essa etapa do funil pode ser menor que a seguinte.
    const foi = unicos.has('cadastro') || etapas.size > 0;
    if (foi) foiAoCadastro++;
    if (v.viuPlanos || unicos.has('planos')) planos++;
    if (v.chegada) porChegada.set(v.chegada, (porChegada.get(v.chegada) ?? 0) + 1);
    const o = v.origem ?? 'Direto';
    porOrigem.set(o, (porOrigem.get(o) ?? 0) + 1);
  }
  return {
    visitas: visitas.length,
    novas,
    rolagem,
    tempo,
    cliques,
    cadastro,
    funil: [
      { etapa: 'Entrou', visitas: visitas.length },
      { etapa: 'Ficou 10 s ou mais', visitas: tempo[10] },
      { etapa: 'Rolou até a metade', visitas: rolagem[50] },
      { etapa: 'Viu os planos', visitas: planos },
      { etapa: 'Foi ao cadastro', visitas: foiAoCadastro },
      { etapa: 'Começou a preencher', visitas: cadastro.comecou },
      { etapa: 'Tentou criar a conta', visitas: cadastro.tentou },
      { etapa: 'Criou a conta', visitas: cadastro.concluiu },
    ],
    chegadas: [...porChegada]
      .map(([de, n]) => ({ de, visitas: n }))
      .sort((a, b) => b.visitas - a.visitas || a.de.localeCompare(b.de))
      .slice(0, 8),
    origens: [...porOrigem]
      .map(([origem, n]) => ({ origem, visitas: n }))
      .sort((a, b) => b.visitas - a.visitas || a.origem.localeCompare(b.origem))
      .slice(0, 8),
  };
}

/** Visitas e visitas novas em cada dia (no fuso de exibição), na ordem dos dias pedidos. */
export function visitasPorDia(
  visitas: readonly VisitaResumida[],
  dias: readonly string[],
): { dia: string; visitas: number; novas: number }[] {
  const conta = new Map(dias.map((d) => [d, { dia: d, visitas: 0, novas: 0 }]));
  for (const v of visitas) {
    const linha = conta.get(dataLocal(new Date(v.inicio)));
    if (!linha) continue;
    linha.visitas++;
    if (v.novo) linha.novas++;
  }
  return [...conta.values()];
}

/** O painel do /admin: hoje, os últimos 7 dias e a semana dia a dia. */
export interface PainelVisitas {
  hoje: ResumoVisitas;
  semana: ResumoVisitas;
  porDia: { dia: string; visitas: number; novas: number }[];
}

/**
 * Qual botão do funil foi clicado: a marca `data-medir` do elemento vale primeiro; senão, o
 * endereço do link (cadastro, planos, WhatsApp, vídeo). null = clique que não entra no funil.
 */
export function alvoDoClique(href: string | null, medir?: string | null): AlvoClique | null {
  if (medir && (ALVOS_CLIQUE as readonly string[]).includes(medir)) return medir as AlvoClique;
  if (!href) return null;
  if (/^\/cadastro(?:[/?#]|$)/.test(href)) return 'cadastro';
  if (/^\/planos(?:[/?#]|$)/.test(href) || href === '#planos' || href.startsWith('/#planos'))
    return 'planos';
  if (/^https?:\/\/(?:wa\.me|api\.whatsapp\.com|(?:www\.)?whatsapp\.com)\//.test(href))
    return 'whatsapp';
  if (href === '#video' || href.startsWith('/#video')) return 'video';
  return null;
}
