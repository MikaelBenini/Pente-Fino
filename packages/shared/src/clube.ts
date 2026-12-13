// Clube da barbearia (Etapa 13): assinatura, combo e convênio. Regras puras: ciclo da adesão,
// o que o plano cobre (RN-07) e a comissão do atendimento do clube.
import { z } from 'zod';
import { comissaoItem, type RegraComissao } from './dinheiro.js';
import type { DataISO } from './vigencia.js';

export const TIPOS_ITEM_CLUBE = ['assinatura', 'combo', 'convenio', 'acesso'] as const;
export type TipoItemClube = (typeof TIPOS_ITEM_CLUBE)[number];
export const NOME_TIPO_CLUBE: Readonly<Record<TipoItemClube, string>> = {
  assinatura: 'Assinatura',
  combo: 'Combo',
  convenio: 'Convênio',
  acesso: 'Acesso (check-in)',
};

/**
 * Plano de acesso (Fase 1c, A1): a mensalidade dá entrada (check-in), não serviços na comanda. Não
 * leva serviço; o limite de usos vira o limite de entradas no ciclo. Só com a função "checkin".
 */
export const ehPlanoDeAcesso = (tipo: TipoItemClube) => tipo === 'acesso';

export type SituacaoAdesao = 'ativa' | 'vencida' | 'cancelada';

// ─── Ciclo ────────────────────────────────────────────────────────────────

/** Soma meses a uma data, sem pular mês curto (31/01 + 1 mês = 28 ou 29/02). */
export function somarMeses(dia: DataISO, meses: number): DataISO {
  const [a, m, d] = dia.split('-').map(Number) as [number, number, number];
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10) as DataISO;
}

/** De quanto em quanto tempo o plano renova. Quinzenal = a cada 2 semanas (como no Asaas). */
export const CICLOS_CLUBE = ['mensal', 'quinzenal', 'semanal'] as const;
export type CicloClube = (typeof CICLOS_CLUBE)[number];
export const NOME_CICLO_CLUBE: Readonly<Record<CicloClube, string>> = {
  mensal: 'Todo mês',
  quinzenal: 'A cada 2 semanas',
  semanal: 'Toda semana',
};
/** "R$ 99,00 por mês", "4× Corte por semana". */
export const POR_CICLO: Readonly<Record<CicloClube, string>> = {
  mensal: 'por mês',
  quinzenal: 'a cada 2 semanas',
  semanal: 'por semana',
};
/** Curto, para botão: "R$ 99,00/mês". */
export const BARRA_CICLO: Readonly<Record<CicloClube, string>> = {
  mensal: '/mês',
  quinzenal: ' a cada 2 semanas',
  semanal: '/semana',
};
/** Ciclo como veio do banco; desconhecido vale como mensal. */
export const lerCicloClube = (c: string | null | undefined): CicloClube =>
  CICLOS_CLUBE.find((x) => x === c) ?? 'mensal';

function somarDiasIso(dia: DataISO, dias: number): DataISO {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10) as DataISO;
}

/** Anda n ciclos do plano (negativo volta). */
export function somarCiclos(dia: DataISO, n: number, ciclo: CicloClube = 'mensal'): DataISO {
  if (ciclo === 'mensal') return somarMeses(dia, n);
  return somarDiasIso(dia, n * (ciclo === 'semanal' ? 7 : 14));
}

/** Quanto o plano rende num mês médio (52 semanas ÷ 12), em centavos: para somar com os mensais. */
export function valorPorMes(valor: number, ciclo: CicloClube): number {
  if (ciclo === 'mensal') return valor;
  return Math.round((valor * (ciclo === 'semanal' ? 52 : 26)) / 12);
}

/**
 * O vencimento é o dia em que o plano renova (a próxima mensalidade). O ciclo vai do vencimento
 * anterior até a véspera: quem aderiu hoje já usa hoje.
 */
export function cicloDaAdesao(
  vencimento: DataISO,
  ciclo: CicloClube = 'mensal',
): { de: DataISO; ate: DataISO } {
  return { de: somarCiclos(vencimento, -1, ciclo), ate: somarDiasIso(vencimento, -1) };
}

/** Em dia até a véspera do vencimento; no vencimento sem baixa, vencida. */
export function situacaoDaAdesao(
  status: SituacaoAdesao,
  vencimento: DataISO,
  hoje: DataISO,
): SituacaoAdesao {
  if (status !== 'ativa') return status;
  return hoje >= vencimento ? 'vencida' : 'ativa';
}

// ─── O que o plano cobre ──────────────────────────────────────────────────

export interface PlanoParaCobrir {
  limiteUsoMes: number | null;
  servicos: readonly { servicoId: string; quantidade: number | null }[];
}

export interface UsosDoCiclo {
  total: number;
  porServico: Readonly<Record<string, number>>;
}

/**
 * Quantas unidades do serviço o plano cobre agora (RN-07). Fora do plano, ou acima do limite
 * do serviço ou do plano, o resto entra com preço normal, como extra.
 */
export function coberturaDoServico(
  plano: PlanoParaCobrir,
  usos: UsosDoCiclo,
  servicoId: string,
  quantidade = 1,
): { cobertas: number; extras: number } {
  const incluso = plano.servicos.find((s) => s.servicoId === servicoId);
  if (!incluso) return { cobertas: 0, extras: quantidade };
  const restamServico =
    incluso.quantidade === null ? Infinity : incluso.quantidade - (usos.porServico[servicoId] ?? 0);
  const restamPlano = plano.limiteUsoMes === null ? Infinity : plano.limiteUsoMes - usos.total;
  const cobertas = Math.max(0, Math.min(quantidade, restamServico, restamPlano));
  return { cobertas, extras: quantidade - cobertas };
}

/** O que ainda resta no ciclo, por serviço (null = sem limite próprio). */
export function restantesDoCiclo(
  plano: PlanoParaCobrir,
  usos: UsosDoCiclo,
): { servicoId: string; restam: number | null }[] {
  const restamPlano =
    plano.limiteUsoMes === null ? null : Math.max(0, plano.limiteUsoMes - usos.total);
  return plano.servicos.map((s) => {
    const doServico =
      s.quantidade === null
        ? null
        : Math.max(0, s.quantidade - (usos.porServico[s.servicoId] ?? 0));
    const restam =
      doServico === null
        ? restamPlano
        : restamPlano === null
          ? doServico
          : Math.min(doServico, restamPlano);
    return { servicoId: s.servicoId, restam };
  });
}

/**
 * Comissão do atendimento do clube: o valor fixo do dono para o serviço do clube, ou a regra do
 * profissional sobre o preço de tabela da unidade na data (o barbeiro não perde por atender
 * assinante). O cliente não paga nada pelo item.
 */
export function comissaoDoClube(d: {
  precoTabela: number;
  quantidade: number;
  regraProfissional: RegraComissao | null;
  valorFixoClube: number | null;
}): number {
  if (d.valorFixoClube !== null) return d.valorFixoClube * d.quantidade;
  if (!d.regraProfissional) return 0;
  return comissaoItem(d.precoTabela * d.quantidade, d.quantidade, d.regraProfissional);
}

// ─── Entradas e respostas da API ──────────────────────────────────────────

const centavos = z.number().int().min(0).max(10_000_000);

export const itemClubeSchema = z
  .object({
    unidadeId: z.uuid(),
    tipo: z.enum(TIPOS_ITEM_CLUBE),
    nome: z.string().trim().min(2, { error: 'Dê um nome ao plano.' }).max(80),
    descricao: z.string().trim().max(300).nullable().default(null),
    valor: centavos,
    ciclo: z.enum(CICLOS_CLUBE).default('mensal'),
    limiteUsoMes: z.number().int().min(1).max(100).nullable(),
    ativo: z.boolean().default(true),
    servicos: z
      .array(
        z.object({
          servicoId: z.uuid(),
          quantidade: z.number().int().min(1).max(100).nullable(),
          comissaoValorFixo: centavos.nullable(),
        }),
      )
      .refine((s) => new Set(s.map((x) => x.servicoId)).size === s.length, {
        error: 'O mesmo serviço apareceu duas vezes.',
      }),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === 'acesso' && d.servicos.length > 0)
      ctx.addIssue({
        code: 'custom',
        path: ['servicos'],
        message: 'O plano de acesso não leva serviço: ele dá entrada.',
      });
    if (d.tipo !== 'acesso' && d.servicos.length === 0)
      ctx.addIssue({
        code: 'custom',
        path: ['servicos'],
        message: 'Inclua pelo menos um serviço.',
      });
  });
export type ItemClubeEntrada = z.infer<typeof itemClubeSchema>;

export const adesaoClubeSchema = z.object({
  clienteId: z.uuid(),
  itemClubeId: z.uuid(),
  inicio: z.iso.date(),
  /** Padrão: um ciclo do plano depois do início. */
  vencimento: z.iso.date().optional(),
});
export type AdesaoClubeEntrada = z.infer<typeof adesaoClubeSchema>;

export const cancelarAdesaoSchema = z.object({
  motivo: z.string().trim().min(3, { error: 'Conte o motivo em poucas palavras.' }).max(300),
});

export interface ItemClubeDetalhe {
  id: string;
  unidadeId: string;
  unidade: string;
  tipo: TipoItemClube;
  nome: string;
  descricao: string | null;
  valor: number;
  ciclo: CicloClube;
  limiteUsoMes: number | null;
  ativo: boolean;
  servicos: {
    servicoId: string;
    nome: string;
    quantidade: number | null;
    comissaoValorFixo: number | null;
  }[];
  assinantes: number;
}

export interface AdesaoDetalhe {
  id: string;
  cliente: { id: string; nome: string };
  plano: { id: string; nome: string; tipo: TipoItemClube; valor: number; ciclo: CicloClube };
  situacao: SituacaoAdesao;
  inicio: DataISO;
  vencimento: DataISO;
  usosNoCiclo: number;
  restantes: { servicoId: string; servico: string; restam: number | null }[];
}

// ─── Mensalidade ──────────────────────────────────────────────────────────

/**
 * Vencimento depois da baixa: um ciclo adiante (no mensal, mantendo o dia). Se a adesão ficou
 * vencida mais de um ciclo, recomeça a partir de hoje (não cobra o tempo parado).
 */
export function vencimentoDepoisDaBaixa(
  vencimento: DataISO,
  hoje: DataISO,
  ciclo: CicloClube = 'mensal',
): DataISO {
  const proximo = somarCiclos(vencimento, 1, ciclo);
  return proximo <= hoje ? somarCiclos(hoje, 1, ciclo) : proximo;
}

export const FORMAS_MENSALIDADE = ['pix', 'dinheiro', 'debito', 'credito'] as const;

export const baixaMensalidadeSchema = z.object({
  forma: z.enum(FORMAS_MENSALIDADE),
  /** Padrão: o valor do plano. */
  valor: z.number().int().min(0).max(10_000_000).optional(),
});
export type BaixaMensalidadeEntrada = z.infer<typeof baixaMensalidadeSchema>;

/** O que a recepção mostra para o cliente pagar: QR/copia e cola do Pix da barbearia. */
export interface MensalidadePix {
  valor: number;
  vencimento: DataISO;
  /** null quando a conta não cadastrou a chave Pix. */
  copiaECola: string | null;
}

// ─── No bot ───────────────────────────────────────────────────────────────

export interface ClubeNoBot {
  planos: readonly { nome: string; valor: number; ciclo?: CicloClube; inclusos: string }[];
  /** O plano de quem está conversando, se for assinante desta unidade. */
  assinatura: {
    plano: string;
    vencimento: DataISO;
    emDia: boolean;
    ciclo?: CicloClube;
    restantes: readonly { servico: string; restam: number | null }[];
  } | null;
  /** Clube online: link para assinar pelo celular (Pix ou cartão). */
  linkAssinar?: string | null;
}

const ddmm = (d: DataISO) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Resposta da opção "Clube" do bot: o plano do assinante ou os planos para quem não é. */
export function textoClubeNoBot(c: ClubeNoBot, moeda: (v: number) => string): string {
  if (c.assinatura) {
    const a = c.assinatura;
    return [
      `Seu plano: ${a.plano}`,
      a.emDia
        ? `Renova em ${ddmm(a.vencimento)}.`
        : `Venceu em ${ddmm(a.vencimento)}. Fale com a recepção para renovar.`,
      '',
      a.ciclo && a.ciclo !== 'mensal' ? 'Até renovar ainda tem:' : 'Neste mês ainda tem:',
      ...a.restantes.map((r) => `• ${r.servico}: ${r.restam === null ? 'à vontade' : r.restam}`),
    ].join('\n');
  }
  if (c.planos.length === 0) return 'Ainda não temos clube por aqui. Pergunte na recepção!';
  return [
    'Nossos planos:',
    '',
    ...c.planos.map(
      (p) => `• ${p.nome}: ${moeda(p.valor)} ${POR_CICLO[p.ciclo ?? 'mensal']} (${p.inclusos})`,
    ),
    '',
    c.linkAssinar
      ? `Para assinar agora, no Pix ou no cartão: ${c.linkAssinar}`
      : 'Para entrar, fale com a recepção ou responda ATENDENTE.',
  ].join('\n');
}

// ─── Relatório do clube ───────────────────────────────────────────────────

export interface LinhaPlanoNoRelatorio {
  planoId: string;
  plano: string;
  ativos: number;
  mensalidades: number;
  /** Atendimentos cobertos pelo plano no período (soma das quantidades). */
  atendimentos: number;
  comissoes: number;
  custoProdutos: number;
  /** Mensalidades − (comissões + custo de produto dos atendimentos do clube). */
  lucro: number;
}

export interface RelatorioClube {
  ativos: number;
  vencidos: number;
  novos: number;
  cancelamentos: number;
  motivosCancelamento: string[];
  mensalidades: number;
  atendimentos: number;
  comissoes: number;
  custoProdutos: number;
  lucro: number;
  porPlano: LinhaPlanoNoRelatorio[];
}

/**
 * Se o clube dá lucro: o que entrou de mensalidade (receita do clube, separada da de serviço)
 * contra o que custaram os atendimentos cobertos (comissão + produto), por plano e no total.
 */
export function resumirClube(d: {
  planos: readonly { id: string; nome: string; ativos: number }[];
  mensalidades: readonly { planoId: string; valor: number }[];
  atendimentos: readonly { planoId: string; quantidade: number; comissao: number; custo: number }[];
}): Pick<
  RelatorioClube,
  'mensalidades' | 'atendimentos' | 'comissoes' | 'custoProdutos' | 'lucro' | 'porPlano'
> {
  const porPlano = d.planos.map((p): LinhaPlanoNoRelatorio => {
    const mensalidades = d.mensalidades
      .filter((m) => m.planoId === p.id)
      .reduce((s, m) => s + m.valor, 0);
    const doPlano = d.atendimentos.filter((a) => a.planoId === p.id);
    const comissoes = doPlano.reduce((s, a) => s + a.comissao, 0);
    const custoProdutos = doPlano.reduce((s, a) => s + a.custo, 0);
    return {
      planoId: p.id,
      plano: p.nome,
      ativos: p.ativos,
      mensalidades,
      atendimentos: doPlano.reduce((s, a) => s + a.quantidade, 0),
      comissoes,
      custoProdutos,
      lucro: mensalidades - comissoes - custoProdutos,
    };
  });
  const soma = (k: 'mensalidades' | 'atendimentos' | 'comissoes' | 'custoProdutos' | 'lucro') =>
    porPlano.reduce((s, l) => s + l[k], 0);
  return {
    mensalidades: soma('mensalidades'),
    atendimentos: soma('atendimentos'),
    comissoes: soma('comissoes'),
    custoProdutos: soma('custoProdutos'),
    lucro: soma('lucro'),
    porPlano,
  };
}
