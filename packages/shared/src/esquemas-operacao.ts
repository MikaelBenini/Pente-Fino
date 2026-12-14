// Esquemas de entrada da operação (Etapa 6B): clientes, agenda, comanda e caixa.
import type { RespostaAgendamento } from './perguntas-agendamento.js';
import type { Etiqueta } from './etiquetas.js';
import { z } from 'zod';
import { telefoneCanonico } from './whatsapp.js';
import type { StatusComanda } from './comanda.js';

const uuid = (rotulo: string) => z.uuid({ error: `${rotulo} inválido.` });
const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida (use AAAA-MM-DD).' });
const centavos = z.number({ error: 'Informe o valor.' }).int().min(0).max(100_000_000);
const telefone = z
  .string()
  .transform((t) => t.replace(/\D/g, ''))
  .transform((d) => (d === '' ? null : telefoneCanonico(d)))
  .pipe(
    z
      .string()
      .regex(/^\d{12,13}$/, { error: 'Telefone inválido: informe DDD e número.' })
      .nullable(),
  );

// ─── Clientes ─────────────────────────────────────────────────────────────

export const clienteSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome do cliente.' }).max(120),
  telefone: telefone.optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === '' ? null : v))
    .pipe(z.email({ error: 'E-mail inválido.' }).nullable())
    .optional(),
  aniversario: dataIso.nullable().optional(),
  origemLead: z.string().trim().max(40).nullable().optional(),
  consentimentoMsg: z.boolean().optional(),
});
export type ClienteEntrada = z.infer<typeof clienteSchema>;

export const notaClienteSchema = z.object({
  texto: z.string().trim().min(2, { error: 'Escreva a anotação.' }).max(1000),
});

export const buscaClientesSchema = z.object({
  busca: z.string().trim().max(80).optional(),
  pagina: z.coerce.number().int().min(1).max(500).default(1),
  etiquetaId: z.uuid({ error: 'Etiqueta inválida.' }).optional(),
});

export interface ClienteResumo {
  id: string;
  nome: string;
  /** null quando oculto para o barbeiro. */
  telefone: string | null;
  email: string | null;
  aniversario: string | null;
  ultimaVisita: string | null;
  visitas: number;
  etiquetas: Etiqueta[];
}

export interface ClienteDetalhe extends ClienteResumo {
  origemLead: string | null;
  consentimentoMsg: boolean;
  /** Quando o cliente escolheu (pelo WhatsApp ou no cadastro). */
  consentimentoEm: string | null;
  telefoneOculto: boolean;
  notas: { id: string; texto: string; autor: string | null; criadoEm: string }[];
  historico: {
    comandaId: string;
    fechadaEm: string;
    unidade: string;
    profissional: string;
    servicos: string[];
    total: number;
  }[];
  /** Respostas às perguntas de antes de marcar, por horário, do mais novo ao mais antigo. */
  respostasDoCliente: { inicio: string; respostas: RespostaAgendamento[] }[];
}

// ─── Agenda ───────────────────────────────────────────────────────────────

export const clienteNovoSchema = z.object({
  nome: clienteSchema.shape.nome,
  telefone: telefone.optional(),
});

export const novoAgendamentoSchema = z
  .object({
    unidadeId: uuid('Unidade'),
    profissionalId: uuid('Profissional'),
    clienteId: uuid('Cliente').optional(),
    clienteNovo: clienteNovoSchema.optional(),
    inicio: z.iso.datetime({ offset: true, error: 'Horário inválido.' }),
    servicoIds: z
      .array(uuid('Serviço'))
      .min(1, { error: 'Escolha pelo menos um serviço.' })
      .max(10),
    origem: z.enum(['balcao', 'bot', 'app', 'link']).default('balcao'),
    observacao: z.string().trim().max(300).optional(),
    /** Encaixe: qualquer horário, mesmo fora da grade (só a recepção). */
    encaixe: z.boolean().default(false),
    /** A recepção viu os avisos do encaixe e confirmou. */
    confirmarEncaixe: z.boolean().default(false),
  })
  .refine((d) => d.clienteId || d.clienteNovo, {
    error: 'Escolha o cliente ou cadastre um novo.',
    path: ['clienteId'],
  });
export type NovoAgendamentoEntrada = z.infer<typeof novoAgendamentoSchema>;

export const remarcarSchema = z.object({
  inicio: z.iso.datetime({ offset: true, error: 'Horário inválido.' }),
  profissionalId: uuid('Profissional').optional(),
  /** Mudou o horário: avisa, salvo false (o desfazer). Mudou só o barbeiro: avisa se true. */
  avisarCliente: z.boolean().optional(),
});

export const cancelarSchema = z.object({
  motivo: z.string().trim().min(3, { error: 'Diga o motivo.' }).max(200),
  falta: z.boolean().default(false),
  /** Cancelado pela barbearia (não falta): manda o aviso ao cliente pelo WhatsApp. */
  avisarCliente: z.boolean().default(false),
  /** Com sinal: devolve agora (sai do caixa hoje). Sem marcar, o sinal fica retido. */
  devolverSinal: z.boolean().default(false),
});

/** Receber adiantado (sinal), com a comanda aberta. */
export const receberSinalSchema = z.object({
  forma: z.enum(['dinheiro', 'pix', 'debito', 'credito'], { error: 'Escolha a forma.' }),
  valor: z
    .number({ error: 'Informe o valor.' })
    .int()
    .min(1, { error: 'Informe o valor.' })
    .max(100_000_000),
});

/** Devolver o sinal ao cliente (sai do caixa hoje). */
export const devolverSinalSchema = z.object({
  motivo: z.string().trim().min(3, { error: 'Diga o motivo.' }).max(200),
});

export const consultaAgendaSchema = z.object({
  unidadeId: uuid('Unidade'),
  de: dataIso,
  ate: dataIso,
});

export const consultaLivresSchema = z.object({
  unidadeId: uuid('Unidade'),
  data: dataIso,
  duracaoMin: z.coerce.number().int().min(5).max(600),
  profissionalId: uuid('Profissional').optional(),
});

export interface AgendaItem {
  agendamentoId: string;
  comandaId: string | null;
  profissionalId: string;
  cliente: string;
  servicos: string[];
  inicio: string;
  fim: string;
  status: StatusComanda;
  origem: string;
  /** O cliente respondeu "Confirmo" ao lembrete do WhatsApp. */
  confirmado: boolean;
  /** Passou da tolerância sem começar: "Cliente não chegou?". */
  atrasado: boolean;
  /**
   * O cliente avisou pela conversa que está a caminho (bot, 01/12/2026): os minutos que disse, 0
   * se não disse quantos; null sem aviso.
   */
  atrasoAvisadoMin: number | null;
}

export interface AgendaProfissional {
  id: string;
  nome: string;
  horarios: { diaSemana: number; inicioMin: number; fimMin: number }[];
}

export interface Agenda {
  profissionais: AgendaProfissional[];
  itens: AgendaItem[];
  bloqueios: {
    id: string;
    profissionalId: string;
    inicio: string;
    fim: string;
    motivo: string | null;
    /** Vem de um bloqueio que repete toda semana (o id é o dele). */
    recorrente?: boolean;
  }[];
  /** Dias fechados da unidade no período. */
  fechados: string[];
  diasTrabalho: number[];
}

export interface HorarioLivre {
  profissionalId: string;
  inicios: string[];
}

// ─── Comanda ──────────────────────────────────────────────────────────────

export const novaComandaSchema = z
  .object({
    unidadeId: uuid('Unidade'),
    profissionalId: uuid('Profissional'),
    clienteId: uuid('Cliente').optional(),
    clienteNovo: clienteNovoSchema.optional(),
    servicoIds: z.array(uuid('Serviço')).max(10).default([]),
  })
  .refine((d) => d.clienteId || d.clienteNovo, {
    error: 'Escolha o cliente ou cadastre um novo.',
    path: ['clienteId'],
  });
export type NovaComandaEntrada = z.infer<typeof novaComandaSchema>;

export const novoItemSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('servico'),
    servicoId: uuid('Serviço'),
    quantidade: z.number().int().min(1).max(20).default(1),
    /** Só para serviço com preço livre; sem ele, vale o preço da tabela. */
    valor: centavos.optional(),
  }),
  z.object({
    tipo: z.literal('produto'),
    produtoId: uuid('Produto'),
    quantidade: z.number().int().min(1).max(50).default(1),
  }),
  z.object({
    tipo: z.literal('nao_operacional'),
    descricao: z.string().trim().min(2).max(120),
    valor: centavos.min(1),
  }),
]);
export type NovoItemEntrada = z.infer<typeof novoItemSchema>;

export const alterarItemSchema = z.object({
  quantidade: z.number().int().min(1).max(50).optional(),
  desconto: centavos.optional(),
  /** Cliente trocou de serviço na cadeira. */
  servicoId: uuid('Serviço').optional(),
  /** Valor digitado de um serviço com preço livre. */
  precoUnitario: centavos.optional(),
});

export const FORMAS_PAGAMENTO = ['dinheiro', 'pix', 'debito', 'credito'] as const;
export type FormaPagamento = (typeof FORMAS_PAGAMENTO)[number] | 'clube';
export const NOME_FORMA: Record<FormaPagamento, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
  clube: 'Clube',
};

export const fecharComandaSchema = z.object({
  /** Desconto dado no balcão, rateado entre os itens. */
  desconto: centavos.default(0),
  pagamentos: z
    .array(
      z.object({
        forma: z.enum(FORMAS_PAGAMENTO),
        valor: centavos.min(1, { error: 'Valor precisa ser maior que zero.' }),
      }),
    )
    .max(FORMAS_PAGAMENTO.length)
    // Cada forma uma vez: dois cartões de crédito somam na mesma linha.
    .refine((ps) => new Set(ps.map((p) => p.forma)).size === ps.length, {
      error: 'Cada forma de pagamento aparece uma vez só; some os valores na mesma linha.',
    }),
});
export type FecharComandaEntrada = z.infer<typeof fecharComandaSchema>;

export const reabrirSchema = z.object({
  motivo: z.string().trim().min(5, { error: 'Explique o motivo (fica registrado).' }).max(300),
});

export const consultaComandasSchema = z.object({
  unidadeId: uuid('Unidade').optional(),
  data: dataIso.optional(),
  status: z.string().max(80).optional(),
});

export interface ItemComandaDetalhe {
  id: string;
  tipo: 'servico' | 'produto' | 'nao_operacional';
  servicoId: string | null;
  produtoId: string | null;
  descricao: string;
  quantidade: number;
  precoUnitario: number;
  desconto: number;
  ehExtra: boolean;
  /** Coberto pelo plano do clube: entra com valor zero e conta no uso do mês. */
  cobertoClube: boolean;
  /** Sessão de um pacote pago antes (Fase 1d): valor zero, conta no saldo do pacote. */
  cobertoPacote: boolean;
  comissaoValor: number;
  /** Serviço com preço livre (fora do clube): a faixa e se quem vê pode trocar o valor. */
  precoLivre: { minimo: number | null; maximo: number | null; podeAlterar: boolean } | null;
}

export interface ComandaResumo {
  id: string;
  unidadeId: string;
  profissionalId: string;
  profissional: string;
  cliente: string | null;
  clienteId: string | null;
  status: StatusComanda;
  inicio: string | null;
  fim: string | null;
  totalLiquido: number;
  servicos: string[];
}

export interface ComandaDetalhe extends ComandaResumo {
  agendamentoId: string | null;
  totalBruto: number;
  desconto: number;
  itens: ItemComandaDetalhe[];
  /** Pagamentos do fechamento (sem os sinais). */
  pagamentos: { forma: FormaPagamento; valor: number }[];
  /** Sinais recebidos adiantado (devolvidoEm preenchido = devolvido ao cliente). */
  sinais: {
    id: string;
    forma: FormaPagamento;
    valor: number;
    recebidoEm: string;
    devolvidoEm: string | null;
  }[];
  /** Total menos os sinais que não foram devolvidos (o que falta receber no fechamento). */
  aReceber: number;
  fechadaEm: string | null;
  motivoCancelamento: string | null;
  /** Passou da tolerância sem começar: mostra "Cliente não chegou?" (Chegou / Não veio). */
  atrasado: boolean;
  /** "Não veio" por atraso há menos de 5 min: ainda dá para desfazer. */
  podeDesfazerNaoVeio: boolean;
  /** O que o cliente respondeu antes de marcar (ADR 0031). */
  respostasDoCliente: RespostaAgendamento[];
}

// ─── Produtos ─────────────────────────────────────────────────────────────

export const produtoSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome do produto.' }).max(80),
  categoria: z.string().trim().max(40).nullable().optional(),
  precoVenda: centavos,
  custo: centavos,
  ativo: z.boolean().default(true),
  /** Unidades em que o produto está. Sem a lista, a API usa todas as que existem agora. */
  unidadeIds: z
    .array(uuid('Unidade'))
    .min(1, { error: 'Escolha pelo menos uma unidade.' })
    .max(200)
    .optional(),
});
export type ProdutoEntrada = z.infer<typeof produtoSchema>;
export interface ProdutoDetalhe extends Omit<ProdutoEntrada, 'unidadeIds'> {
  id: string;
  unidadeIds: string[];
}

/** "Copiar catálogo de outra unidade": serviços (com os preços de hoje) e produtos. */
export const copiarCatalogoSchema = z.object({ deUnidadeId: uuid('Unidade') });

/**
 * "Copiar de outra unidade" (aprovado pelo dono em 16/11/2026): a pessoa escolhe o que vem. As
 * mensagens do WhatsApp, o menu do bot, a equipe e o clube já valem para a conta inteira; o
 * endereço, o endereço do site, o domínio, o link do Google e a conexão do WhatsApp são de cada
 * unidade e nunca são copiados. O catálogo tem a cópia própria.
 */
export const ITENS_COPIA_UNIDADE = [
  'funcionamento',
  'calendario',
  'regras',
  'bot',
  'site',
  'visual',
  'metas',
] as const;
export type ItemCopiaUnidade = (typeof ITENS_COPIA_UNIDADE)[number];

export const NOME_ITEM_COPIA_UNIDADE: Readonly<
  Record<ItemCopiaUnidade, { nome: string; detalhe: string }>
> = {
  funcionamento: {
    nome: 'Horário de funcionamento',
    detalhe: 'Os turnos de cada dia e os dias em que abre.',
  },
  calendario: {
    nome: 'Folgas e feriados',
    detalhe: 'Os dias marcados de hoje em diante; os que esta unidade já marcou ficam como estão.',
  },
  regras: {
    nome: 'Regras de agendamento',
    detalhe: 'Antecedência, janela, intervalo, prazo para mudar e os lembretes.',
  },
  bot: { nome: 'Horário do bot', detalhe: 'Quando o bot responde sozinho nesta unidade.' },
  site: {
    nome: 'Site (rascunho)',
    detalhe: 'Textos, cores e blocos vão para o rascunho; você confere e publica.',
  },
  visual: {
    nome: 'Visual da página de agendamento',
    detalhe: 'Cores e aparência do link de agendamento.',
  },
  metas: {
    nome: 'Metas deste mês',
    detalhe: 'Só se esta unidade ainda não tem meta no mês.',
  },
};

export const copiarConfiguracoesSchema = z.object({
  deUnidadeId: uuid('Unidade'),
  itens: z
    .array(z.enum(ITENS_COPIA_UNIDADE))
    .min(1, { error: 'Marque pelo menos um item para copiar.' })
    .max(ITENS_COPIA_UNIDADE.length),
});
export type CopiarConfiguracoesEntrada = z.infer<typeof copiarConfiguracoesSchema>;
/** Quantos itens vieram de cada parte (1 = copiado; folgas e metas contam cada uma). */
export type ResultadoCopiaConfiguracoes = Partial<Record<ItemCopiaUnidade, number>>;

// ─── Caixa ────────────────────────────────────────────────────────────────

export const abrirCaixaSchema = z.object({
  unidadeId: uuid('Unidade'),
  data: dataIso,
  valorAbertura: centavos,
});
export const fecharCaixaSchema = z.object({
  unidadeId: uuid('Unidade'),
  data: dataIso,
  /** Contagem do dinheiro na gaveta (troco inicial + recebido em dinheiro). */
  totalInformado: centavos,
  /**
   * Conferência das outras formas (Fase 2, I4): o total que o banco (Pix) e a maquininha
   * (débito, crédito) mostram no dia. Opcional: quem não confere deixa em branco.
   */
  conferencia: z
    .object({ pix: centavos.optional(), debito: centavos.optional(), credito: centavos.optional() })
    .optional(),
});

export const FORMAS_CONFERIDAS = ['pix', 'debito', 'credito'] as const;
export type FormaConferida = (typeof FORMAS_CONFERIDAS)[number];

export interface LinhaConferencia {
  forma: 'dinheiro' | FormaConferida;
  esperado: number;
  /** null = não conferido. */
  informado: number | null;
  /** informado − esperado (negativo = falta; positivo = sobra); null sem conferência. */
  diferenca: number | null;
}

/**
 * Conferência do fechamento (Fase 2, I4): o dinheiro da gaveta (troco + recebido) e cada forma
 * que o dono quis conferir, contra o que o sistema registrou no dia.
 */
export function conferirCaixa(
  c: { dinheiroEsperado: number; porForma: readonly { forma: string; total: number }[] },
  informado: {
    dinheiro: number | null;
    pix?: number | null;
    debito?: number | null;
    credito?: number | null;
  },
): LinhaConferencia[] {
  const linha = (
    forma: LinhaConferencia['forma'],
    esperado: number,
    v: number | null | undefined,
  ): LinhaConferencia => ({
    forma,
    esperado,
    informado: v ?? null,
    diferenca: v === null || v === undefined ? null : v - esperado,
  });
  return [
    linha('dinheiro', c.dinheiroEsperado, informado.dinheiro),
    ...FORMAS_CONFERIDAS.map((f) =>
      linha(f, c.porForma.find((p) => p.forma === f)?.total ?? 0, informado[f]),
    ),
  ];
}

/** O que diz cada linha da conferência: bateu, falta ou sobra. */
export function textoConferencia(diferenca: number | null): string | null {
  if (diferenca === null) return null;
  if (diferenca === 0) return 'Bateu';
  const v = (Math.abs(diferenca) / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  return diferenca < 0 ? `Falta ${v}` : `Sobra ${v}`;
}

export interface CaixaDia {
  unidadeId: string;
  data: string;
  situacao: 'nao_aberto' | 'aberto' | 'fechado';
  valorAbertura: number;
  porForma: { forma: FormaPagamento; total: number; quantidade: number }[];
  totalRecebido: number;
  /** Troco + dinheiro recebido: o que deve estar na gaveta. */
  dinheiroEsperado: number;
  totalInformado: number | null;
  divergencia: number | null;
  /** Conferência das outras formas no fechamento (Fase 2, I4); null se não houve. */
  conferencia: { pix?: number; debito?: number; credito?: number } | null;
  aReceber: { quantidade: number; total: number };
  fechadas: number;
  /** Sinais recebidos no dia (já nas entradas) e devolvidos no dia (já descontados). */
  sinais: { recebidos: number; devolvidos: number };
}

/**
 * Lançamento rápido (Fase 2, I3; ADR 0018): cada atendimento contado no "+" vira uma comanda
 * fechada (sem cliente), com o mesmo fechamento de sempre (comissão, preço, caixa do dia).
 */
export const LIMITE_LANCAMENTO_RAPIDO = 30;
export const lancamentoRapidoSchema = z
  .object({
    unidadeId: uuid('Unidade'),
    profissionalId: uuid('Profissional'),
    forma: z.enum(FORMAS_PAGAMENTO, { error: 'Escolha a forma de pagamento.' }),
    itens: z
      .array(
        z.object({
          servicoId: uuid('Serviço'),
          quantidade: z.number().int().min(1).max(LIMITE_LANCAMENTO_RAPIDO),
        }),
      )
      .min(1, { error: 'Conte pelo menos um atendimento.' })
      .max(20),
  })
  .refine((d) => d.itens.reduce((s, i) => s + i.quantidade, 0) <= LIMITE_LANCAMENTO_RAPIDO, {
    error: `No máximo ${LIMITE_LANCAMENTO_RAPIDO} atendimentos por lançamento.`,
    path: ['itens'],
  });
export type LancamentoRapidoEntrada = z.infer<typeof lancamentoRapidoSchema>;
