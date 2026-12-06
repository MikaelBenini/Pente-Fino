// Esquemas da Etapa 6C: despesas, comissões, metas e indicadores.
import { z } from 'zod';
import type { Indicadores, LucroProduto, LucroServico, Projecao } from './indicadores.js';
import type { AgendaItem } from './esquemas-operacao.js';
import { somarMeses } from './clube.js';
import type { DataISO } from './vigencia.js';

const uuid = (rotulo: string) => z.uuid({ error: `${rotulo} inválido.` });
const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida (use AAAA-MM-DD).' });
const mesIso = z.string().regex(/^\d{4}-\d{2}$/, { error: 'Mês inválido (use AAAA-MM).' });
const centavos = z.number({ error: 'Informe o valor.' }).int().min(0).max(1_000_000_000);

export const GRUPOS_DESPESA = [
  'fixa',
  'variavel',
  'manutencao',
  'investimento',
  'retirada_dono',
  'cartao_resgate',
] as const;
export const NOME_GRUPO_DESPESA: Record<(typeof GRUPOS_DESPESA)[number], string> = {
  fixa: 'Fixa',
  variavel: 'Variável',
  manutencao: 'Manutenção',
  investimento: 'Investimento',
  retirada_dono: 'Retirada do dono',
  cartao_resgate: 'Cartão e resgates',
};
/** Ficam fora do % de despesas operacionais. */
export const GRUPOS_FORA_OPERACIONAL = ['investimento', 'retirada_dono', 'cartao_resgate'] as const;

export const periodoSchema = z
  .object({ de: dataIso, ate: dataIso, unidadeId: uuid('Unidade').optional() })
  .refine((p) => p.de <= p.ate, { error: 'O início precisa ser antes do fim.', path: ['ate'] });

/** Parcelas de uma despesa parcelada (Fase 2, I5). */
export const MAXIMO_PARCELAS = 36;

export const despesaSchema = z.object({
  unidadeId: uuid('Unidade').nullable(),
  categoriaId: uuid('Categoria'),
  descricao: z.string().trim().min(2, { error: 'Descreva a despesa.' }).max(120),
  valor: centavos.min(1, { error: 'O valor precisa ser maior que zero.' }),
  competencia: mesIso,
  vencimento: dataIso.nullable().optional(),
  pago: z.boolean().default(false),
  /** "Repetir todo mês": a rotina diária lança a cópia no mês seguinte. */
  repetir: z.boolean().default(false),
  /**
   * Parcelada em X vezes (Fase 2, I5): o valor é o total; uma despesa por mês a partir da
   * competência. 1 = à vista. Não combina com "Repetir todo mês".
   */
  parcelas: z
    .number()
    .int()
    .min(1)
    .max(MAXIMO_PARCELAS, { error: `No máximo ${MAXIMO_PARCELAS} parcelas.` })
    .default(1),
});
export type DespesaEntrada = z.infer<typeof despesaSchema>;

// ─── Despesa parcelada (Fase 2, I5) ────────────────────────────────────────

/** Divide o total em parcelas de centavos exatos; o que sobra da divisão vai na primeira. */
export function dividirEmParcelas(total: number, parcelas: number): number[] {
  const n = Math.max(1, Math.floor(parcelas));
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === 0 ? total - base * (n - 1) : base));
}

/** As despesas de um parcelamento: uma por mês, com a descrição "(i/n)" e o vencimento andando. */
export function parcelasDaDespesa(d: {
  descricao: string;
  valor: number;
  competencia: string;
  vencimento: string | null;
  parcelas: number;
}): {
  parcela: number;
  descricao: string;
  valor: number;
  competencia: string;
  vencimento: string | null;
}[] {
  const valores = dividirEmParcelas(d.valor, d.parcelas);
  return valores.map((valor, i) => ({
    parcela: i + 1,
    descricao: valores.length > 1 ? `${d.descricao} (${i + 1}/${valores.length})` : d.descricao,
    valor,
    competencia: somarMeses(`${d.competencia.slice(0, 7)}-01` as DataISO, i).slice(0, 7),
    vencimento: d.vencimento ? somarMeses(d.vencimento as DataISO, i) : null,
  }));
}

// ─── Despesas fixas no mês seguinte (pedido do dono em 11/11/2026) ────────

/** Vencimento da cópia: o mesmo dia no mês seguinte (31/01 vira 28 ou 29/02). */
export function vencimentoNoMesSeguinte(vencimento: string | null): string | null {
  return vencimento ? somarMeses(vencimento as DataISO, 1) : null;
}

/** Uma fixa do mês anterior que ainda não veio para este mês (prévia do "Copiar"). */
export interface FixaParaCopiar {
  /** Despesa fixa do mês anterior; nulo na linha de salário. */
  origemId: string | null;
  /** Linha de salário: o barbeiro com valor fixo cadastrado em Equipe (decisão de 16/11/2026). */
  profissionalId: string | null;
  unidadeId: string | null;
  categoria: string;
  descricao: string;
  valor: number;
  /** Já no mês de destino. */
  vencimento: string | null;
  repetir: boolean;
  /** Já existe neste mês uma igual (mesma categoria, unidade e descrição), lançada à mão. */
  jaLancada: boolean;
}

/** O que a pessoa confirmou na prévia: quais copiar e com que valor e vencimento. */
export const copiarFixasSchema = z.object({
  mes: mesIso,
  itens: z
    .array(
      z
        .object({
          origemId: uuid('Despesa').optional(),
          profissionalId: uuid('Profissional').optional(),
          valor: centavos.min(1, { error: 'O valor precisa ser maior que zero.' }),
          vencimento: dataIso.nullable(),
        })
        .refine((i) => !i.origemId !== !i.profissionalId, {
          error: 'Cada item é uma despesa do mês anterior ou o salário de alguém da equipe.',
        }),
    )
    .min(1, { error: 'Marque pelo menos uma despesa.' })
    .max(200),
});
export type CopiarFixasEntrada = z.infer<typeof copiarFixasSchema>;

/** Categoria das linhas de salário na cópia das fixas (criada na conta se não existir). */
export const CATEGORIA_SALARIOS = 'Salários e encargos';
/** Descrição da despesa de salário de um barbeiro. */
export const descricaoSalario = (nome: string) => `Salário: ${nome}`;

export const categoriaDespesaSchema = z.object({
  nome: z.string().trim().min(2).max(60),
  grupo: z.enum(GRUPOS_DESPESA),
});

export interface DespesaDetalhe {
  id: string;
  unidadeId: string | null;
  categoriaId: string;
  categoria: string;
  grupo: (typeof GRUPOS_DESPESA)[number];
  descricao: string;
  valor: number;
  competencia: string;
  vencimento: string | null;
  pago: boolean;
  repetir: boolean;
}

export const pagamentoComissaoSchema = z
  .object({
    profissionalId: uuid('Profissional'),
    periodoInicio: dataIso,
    periodoFim: dataIso,
    valor: centavos.min(1, { error: 'O valor precisa ser maior que zero.' }),
  })
  .refine((p) => p.periodoInicio <= p.periodoFim, {
    error: 'Período inválido.',
    path: ['periodoFim'],
  });
export type PagamentoComissaoEntrada = z.infer<typeof pagamentoComissaoSchema>;

export interface ResumoComissao {
  profissionalId: string;
  nome: string;
  unidadeId: string;
  /** Comandas ainda abertas, estimado pela regra vigente. */
  previsto: number;
  /** Comissão de comandas fechadas no período. */
  fechado: number;
  pago: number;
  aReceber: number;
}

export interface ExtratoComissao {
  resumo: ResumoComissao;
  itens: {
    comandaId: string;
    fechadaEm: string;
    cliente: string | null;
    descricao: string;
    valor: number;
    comissao: number;
  }[];
  pagamentos: {
    id: string;
    periodoInicio: string;
    periodoFim: string;
    valor: number;
    pagoEm: string;
  }[];
}

export const metaSchema = z
  .object({
    unidadeId: uuid('Unidade'),
    mes: mesIso,
    tipo: z.enum(['faturamento', 'servico']),
    servicoId: uuid('Serviço').nullable().default(null),
    objetivo: z
      .number()
      .int()
      .min(1, { error: 'Defina um objetivo maior que zero.' })
      .max(1_000_000_000),
  })
  .refine((m) => (m.tipo === 'servico') === (m.servicoId !== null), {
    error: 'Meta de serviço precisa do serviço.',
    path: ['servicoId'],
  });
export type MetaEntrada = z.infer<typeof metaSchema>;

export interface MetaDetalhe {
  id: string;
  unidadeId: string;
  mes: string;
  tipo: 'faturamento' | 'servico';
  servicoId: string | null;
  servico: string | null;
  objetivo: number;
  /** Calculado das comandas fechadas, nunca guardado. */
  atual: number;
  fracaoDoMes: number;
}

export interface RespostaIndicadores {
  de: string;
  ate: string;
  atual: Indicadores;
  anterior: Indicadores;
  /** Só quando o período é o mês corrente. */
  projecao: Projecao | null;
}

export interface RespostaLucratividade {
  servicos: (LucroServico & { nome: string })[];
  produtos: (LucroProduto & { nome: string })[];
}

export interface PainelBarbeiro {
  hoje: string;
  agenda: AgendaItem[];
  comissaoDia: number;
  comissaoMes: number;
  metas: MetaDetalhe[];
}

export interface DesempenhoBarbeiro {
  mes: string;
  atual: {
    faturamento: number;
    clientes: number;
    ticketMedio: number;
    extrasQuantidade: number;
    percentualExtras: number;
    comissao: number;
    atendimentos: number;
  };
  anterior: DesempenhoBarbeiro['atual'];
}
