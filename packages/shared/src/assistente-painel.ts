// Assistente do painel (Fase 4, IA5; ADR 0027): o que ele pode propor, o que precisa de confirmação
// reforçada, o texto de antes e depois e o que nunca vai para o provedor da IA. Os números e as
// alterações saem sempre das rotas da API, com o login de quem perguntou; aqui só há regra pura.
import { z } from 'zod';
import { formatarData, formatarMoeda } from './formatacao.js';

export const PERGUNTA_ASSISTENTE_MAXIMO = 600;
/** Mensagens da conversa que vão junto (a conversa fica só na tela; o servidor não a guarda). */
export const HISTORICO_ASSISTENTE_PAINEL = 10;
/** Voltas de ferramenta por pergunta (consulta, cruza e responde). */
export const PASSOS_ASSISTENTE_PAINEL = 8;
/** A proposta vale por este tempo: depois, os números podem ter mudado. */
export const PROPOSTA_VALE_MIN = 30;
/** Preços numa proposta só ("aumente todos em 10%"). */
export const ITENS_POR_PROPOSTA = 40;

export const perguntaAssistenteSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(2, { error: 'Escreva a pergunta.' })
    .max(PERGUNTA_ASSISTENTE_MAXIMO, { error: `No máximo ${PERGUNTA_ASSISTENTE_MAXIMO} letras.` }),
  /** A unidade aberta no painel; nula = todas. */
  unidadeId: z.uuid().nullable().default(null),
  historico: z
    .array(z.object({ de: z.enum(['cliente', 'bot']), texto: z.string().max(4_000) }))
    .max(HISTORICO_ASSISTENTE_PAINEL)
    .default([]),
});
export type PerguntaAssistente = z.infer<typeof perguntaAssistenteSchema>;

// ─── Alterações ───────────────────────────────────────────────────────────

export const TIPOS_ALTERACAO = [
  'preco',
  'despesa',
  'despesa_paga',
  'bloqueio',
  'dia',
  'meta',
] as const;
export type TipoAlteracao = (typeof TIPOS_ALTERACAO)[number];

export const ESTADOS_ALTERACAO = [
  'pendente',
  'executando',
  'feita',
  'desfeita',
  'recusada',
] as const;
export type EstadoAlteracao = (typeof ESTADOS_ALTERACAO)[number];

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const centavos = z.number().int().min(0).max(100_000_000);

/** O que cada alteração guarda para fazer, desfazer e refazer. */
export const DADOS_ALTERACAO = {
  preco: z.object({
    itens: z
      .array(z.object({ servicoId: z.uuid(), unidadeId: z.uuid(), valor: centavos }))
      .min(1)
      .max(ITENS_POR_PROPOSTA),
  }),
  despesa: z.object({
    unidadeId: z.uuid().nullable(),
    categoriaId: z.uuid(),
    descricao: z.string().trim().min(2).max(120),
    valor: centavos.min(1),
    competencia: mes,
    vencimento: dia.nullable(),
    pago: z.boolean(),
  }),
  despesa_paga: z.object({ despesaId: z.uuid(), mes, pago: z.boolean() }),
  bloqueio: z.object({
    profissionalId: z.uuid(),
    dia,
    das: hora,
    ate: hora,
    motivo: z.string().trim().max(80),
  }),
  dia: z.object({
    unidadeId: z.uuid(),
    dia,
    trabalha: z.boolean(),
    motivo: z.string().trim().max(80),
  }),
  meta: z.object({
    unidadeId: z.uuid(),
    mes,
    tipo: z.enum(['faturamento', 'servico']),
    servicoId: z.uuid().nullable(),
    objetivo: z.number().int().min(1).max(1_000_000_000),
  }),
} as const satisfies Record<TipoAlteracao, z.ZodType>;
export type DadosAlteracao<T extends TipoAlteracao = TipoAlteracao> = z.infer<
  (typeof DADOS_ALTERACAO)[T]
>;

/** Uma linha do quadro "antes → depois" que a pessoa confere. */
export interface LinhaAlteracao {
  rotulo: string;
  /** Nulo quando a coisa não existe ainda (despesa nova, bloqueio novo). */
  antes: string | null;
  depois: string;
}

/**
 * Mexe em dinheiro ou em várias coisas de uma vez? Pede a confirmação reforçada: marcar que
 * conferiu os valores, além do botão. A API recusa sem isso.
 */
export const pedeConferencia = (tipo: TipoAlteracao, linhas: number): boolean =>
  tipo === 'preco' || tipo === 'despesa' || tipo === 'despesa_paga' || linhas > 1;

export interface AlteracaoDoAssistente {
  id: string;
  tipo: TipoAlteracao;
  resumo: string;
  linhas: LinhaAlteracao[];
  reforcada: boolean;
  estado: EstadoAlteracao;
  criadoEm: string;
  /** Quem pediu (o dono vê as de todos). */
  quem: string;
  /** Só quem pediu confirma, desfaz e refaz. */
  minha: boolean;
}

export const confirmarAlteracaoSchema = z.object({
  /** "Conferi os valores": obrigatório quando a alteração é reforçada. */
  conferido: z.boolean().default(false),
});

export interface RespostaAssistente {
  texto: string;
  propostas: AlteracaoDoAssistente[];
}

export type MotivoSemAssistente =
  'desligado' | 'sem_chave' | 'sem_saldo' | 'limite_do_mes' | 'conta_parada' | 'plano';

export interface SituacaoAssistentePainel {
  disponivel: boolean;
  motivo: MotivoSemAssistente | null;
  alteracoes: AlteracaoDoAssistente[];
}

export const TEXTO_SEM_ASSISTENTE: Readonly<Record<MotivoSemAssistente, string>> = {
  desligado: 'O assistente do painel está desligado. O dono liga em Bot → Assistente com IA.',
  sem_chave: 'Falta a chave da IA. O dono cadastra em Bot → Assistente com IA.',
  sem_saldo: 'Os créditos de IA acabaram. O dono compra mais em Bot → Assistente com IA.',
  limite_do_mes:
    'O limite de gasto do mês foi atingido. O dono pode aumentar em Bot → Assistente com IA.',
  conta_parada: 'A conta está só para consulta. Regularize a assinatura para usar o assistente.',
  plano: 'O assistente com IA vem com as Automações, no Pro e no Premium.',
};

/** Compara o valor de agora com o de quando a proposta nasceu (ordem das chaves não importa). */
export function mesmoValor(a: unknown, b: unknown): boolean {
  const ordenar = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(ordenar)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([x], [y]) => x.localeCompare(y))
              .map(([k, x]) => [k, ordenar(x)]),
          )
        : (v ?? null);
  return JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b));
}

export const propostaVencida = (criadaEm: Date, agora: Date) =>
  agora.getTime() - criadaEm.getTime() > PROPOSTA_VALE_MIN * 60_000;

/** Textos do quadro, iguais na proposta e no histórico. */
export const textoDaDespesa = (d: DadosAlteracao<'despesa'>, categoria: string) =>
  `${formatarMoeda(d.valor)} · ${categoria} · ${d.competencia.slice(5)}/${d.competencia.slice(0, 4)}${
    d.vencimento ? ` · vence ${formatarData(`${d.vencimento}T12:00:00Z`)}` : ''
  } · ${d.pago ? 'paga' : 'a pagar'}`;

// ─── O que vai para o provedor da IA ──────────────────────────────────────

/** Nunca saem daqui: contato, documento, anotação e endereço de arquivo. */
const CAMPO_PESSOAL =
  /telefone|celular|e-?mail|cpf|cnpj|documento|nascimento|anivers|endereco|anotac|observac|foto|^logo|url$|token|senha|hash|chave|respostasDoCliente/i;
const ITENS_POR_LISTA = 60;
const TEXTO_MAXIMO = 24_000;

/**
 * O resultado de uma rota, pronto para a IA: sem dados de contato nem documento de ninguém, sem
 * campos vazios e com as listas cortadas (com o aviso de que há mais).
 */
export function enxugarParaIa(valor: unknown): unknown {
  if (Array.isArray(valor)) {
    const itens = valor.slice(0, ITENS_POR_LISTA).map(enxugarParaIa);
    return valor.length > ITENS_POR_LISTA
      ? [...itens, { aviso: `mostrando ${ITENS_POR_LISTA} de ${valor.length}` }]
      : itens;
  }
  if (valor && typeof valor === 'object')
    return Object.fromEntries(
      Object.entries(valor)
        .filter(([k, v]) => v !== null && v !== undefined && !CAMPO_PESSOAL.test(k))
        .map(([k, v]) => [k, enxugarParaIa(v)]),
    );
  return valor;
}

/** Resposta grande demais para caber no pedido: a ferramenta recusa e pede um recorte menor. */
export const cabeNoPedido = (valor: unknown) => JSON.stringify(valor).length <= TEXTO_MAXIMO;

/** Perguntas prontas para começar (dono vê as de lucro e de mudança). */
export function sugestoesDoAssistente(dono: boolean, financeiro: boolean): string[] {
  return [
    ...(financeiro
      ? ['Como está o mês comparado com o anterior?', 'Onde estou perdendo dinheiro?']
      : ['Como está a agenda desta semana?']),
    'Quem está com a agenda mais vazia hoje?',
    ...(dono ? ['O que mudou no sistema esta semana, e quem mudou?'] : []),
  ];
}
