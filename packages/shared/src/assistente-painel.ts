// Assistente do painel (Fase 4, IA5; ADR 0027): o que ele pode propor, o que precisa de confirmação
// reforçada, o texto de antes e depois e o que nunca vai para o provedor da IA. Os números e as
// alterações saem sempre das rotas da API, com o login de quem perguntou; aqui só há regra pura.
import { z } from 'zod';
import { formatarData, formatarMoeda } from './formatacao.js';
import { type IdMenu, ITENS_MENU } from './menu.js';
import type { Papel } from './papeis.js';
import { perguntasAgendamentoSchema } from './perguntas-agendamento.js';

export const PERGUNTA_ASSISTENTE_MAXIMO = 1_500;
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
  /** As telas do menu de quem pergunta: o assistente só oferece botão para elas. */
  telas: z.array(z.string().max(30)).max(60).default([]),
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
  'servicos_novos',
  'servico',
  'produto_novo',
  'cliente_novo',
  'convite',
  'horario_novo',
  'horario_mudar',
  'horario_cancelar',
  'expediente',
  'funcionamento',
  'perguntas',
  'bot_mensagens',
  'bot_ligar',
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

const turnos = z
  .array(
    z.object({
      diaSemana: z.number().int().min(0).max(6),
      inicioMin: z.number().int().min(0).max(1440),
      fimMin: z.number().int().min(0).max(1440),
    }),
  )
  .max(28);
/** O que se liga e desliga no bot pelo assistente. */
export const CHAVES_DO_BOT = ['pesquisa', 'fotos', 'retorno', 'aniversario'] as const;
export type ChaveDoBot = (typeof CHAVES_DO_BOT)[number];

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
  servicos_novos: z.object({
    itens: z
      .array(
        z.object({
          nome: z.string().trim().min(2).max(80),
          duracaoMin: z.number().int().min(5).max(600),
          preco: centavos,
          custoProduto: centavos,
          ehExtra: z.boolean(),
          categoria: z.string().trim().max(40),
          descricao: z.string().trim().max(300),
        }),
      )
      .min(1)
      .max(20),
    unidadeIds: z.array(z.uuid()).min(1).max(200),
  }),
  servico: z.object({
    servicoId: z.uuid(),
    muda: z.object({
      nome: z.string().trim().min(2).max(80).optional(),
      duracaoMin: z.number().int().min(5).max(600).optional(),
      descricao: z.string().trim().max(300).optional(),
      ativo: z.boolean().optional(),
    }),
  }),
  produto_novo: z.object({
    nome: z.string().trim().min(2).max(80),
    precoVenda: centavos,
    custo: centavos,
    unidadeIds: z.array(z.uuid()).min(1).max(200),
  }),
  cliente_novo: z.object({
    nome: z.string().trim().min(2).max(120),
    telefone: z.string().max(20).nullable(),
  }),
  convite: z.object({
    nome: z.string().trim().min(2).max(120),
    email: z.email(),
    telefone: z.string().max(20).nullable(),
    papel: z.enum(['dono', 'gestor', 'recepcao', 'profissional']),
    unidadeId: z.uuid().nullable(),
    /** Só para quem atende: a comissão, em pontos-base. */
    comissaoServicoBp: z.number().int().min(0).max(10_000),
    comissaoProdutoBp: z.number().int().min(0).max(10_000),
  }),
  horario_novo: z.object({
    unidadeId: z.uuid(),
    profissionalId: z.uuid(),
    clienteId: z.uuid().nullable(),
    clienteNovo: z
      .object({ nome: z.string().trim().min(2).max(120), telefone: z.string().max(20).nullable() })
      .nullable(),
    dia,
    hora,
    servicoIds: z.array(z.uuid()).min(1).max(10),
  }),
  horario_mudar: z.object({
    agendamentoId: z.uuid(),
    unidadeId: z.uuid(),
    diaDeAntes: dia,
    dia,
    hora,
    profissionalId: z.uuid(),
    avisarCliente: z.boolean(),
  }),
  horario_cancelar: z.object({
    agendamentoId: z.uuid(),
    comandaId: z.uuid(),
    unidadeId: z.uuid(),
    dia,
    motivo: z.string().trim().min(3).max(200),
    avisarCliente: z.boolean(),
  }),
  expediente: z.object({ profissionalId: z.uuid(), turnos }),
  funcionamento: z.object({ unidadeId: z.uuid(), turnos }),
  perguntas: perguntasAgendamentoSchema,
  bot_mensagens: z.object({ mensagens: z.record(z.string().max(40), z.string().max(1_000)) }),
  bot_ligar: z.object({ chave: z.enum(CHAVES_DO_BOT), ligado: z.boolean() }),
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
  COM_CONFERENCIA.includes(tipo) || linhas > 1;

/** Dinheiro e acesso de gente ao sistema. */
const COM_CONFERENCIA: readonly TipoAlteracao[] = [
  'preco',
  'despesa',
  'despesa_paga',
  'servicos_novos',
  'produto_novo',
  'convite',
];

/**
 * O que não volta com um botão: o cliente cadastrado sai pela ficha dele, o convite já foi enviado
 * e o cliente já pode ter sido avisado do cancelamento. A tela diz isso antes de confirmar.
 */
const SEM_DESFAZER: readonly TipoAlteracao[] = ['cliente_novo', 'convite', 'horario_cancelar'];
export const podeDesfazer = (tipo: TipoAlteracao): boolean => !SEM_DESFAZER.includes(tipo);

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
  /** Falso: depois de confirmada, não há botão de desfazer. */
  desfazivel: boolean;
  /** Só na resposta de quem confirmou (não fica guardado): mandar o convite pelo WhatsApp. */
  link?: { rotulo: string; url: string };
}

export const confirmarAlteracaoSchema = z.object({
  /** "Conferi os valores": obrigatório quando a alteração é reforçada. */
  conferido: z.boolean().default(false),
});

export interface RespostaAssistente {
  texto: string;
  propostas: AlteracaoDoAssistente[];
  /** Botões que abrem a tela certa, logo abaixo da resposta. */
  atalhos: AtalhoDoAssistente[];
}

// ─── Botões para as telas ─────────────────────────────────────────────────

interface TelaDoAssistente {
  rotulo: string;
  rota: string;
  /** Tela do menu a que pertence; nula = todo mundo abre (Perfil). */
  menu: IdMenu | null;
  soDono?: true;
  /** Para a IA escolher. */
  serve: string;
}

/** Tudo que o assistente sabe abrir. Endereço novo precisa existir em `apps/web/src/app/(app)`. */
export const TELAS_DO_ASSISTENTE = {
  agenda_google: {
    rotulo: 'Conectar a Agenda Google',
    rota: '/perfil?aba=integracoes',
    menu: null,
    serve: 'conectar ou desconectar a própria Agenda Google',
  },
  notificacoes: {
    rotulo: 'Ativar notificações',
    rota: '/perfil?aba=notificacoes',
    menu: null,
    serve: 'ligar as notificações neste aparelho e escolher os avisos',
  },
  senha: {
    rotulo: 'Trocar a senha',
    rota: '/perfil?aba=seguranca',
    menu: null,
    serve: 'trocar a senha',
  },
  whatsapp: {
    rotulo: 'Conectar o WhatsApp',
    rota: '/bot?aba=conexao',
    menu: 'bot',
    serve:
      'conectar o número do WhatsApp pelo QR Code, escolher a quem o bot responde, usar as etiquetas do WhatsApp Business, prazo das conversas',
  },
  bot_respostas: {
    rotulo: 'Editar as respostas do bot',
    rota: '/bot?aba=respostas',
    menu: 'bot',
    serve: 'montar o menu de opções do bot, palavras-chave, foto ou PDF na resposta',
  },
  bot_testar: {
    rotulo: 'Testar o bot',
    rota: '/bot?aba=testar',
    menu: 'bot',
    serve: 'conversar com o bot como se fosse um cliente',
  },
  instagram: {
    rotulo: 'Conectar o Instagram',
    rota: '/instagram?aba=conta',
    menu: 'instagram',
    soDono: true,
    serve: 'conectar a conta do Instagram e ligar o bot no Direct',
  },
  instagram_postagens: {
    rotulo: 'Criar uma postagem',
    rota: '/instagram?aba=postagens',
    menu: 'instagram',
    serve: 'criar ou agendar postagem no Instagram',
  },
  link_agendamento: {
    rotulo: 'Abrir Link de agendamento',
    rota: '/configuracoes?aba=link',
    menu: 'configuracoes',
    serve: 'ligar e copiar o link de agendamento',
  },
  regras_agendamento: {
    rotulo: 'Abrir Regras de horários',
    rota: '/configuracoes?aba=regras',
    menu: 'configuracoes',
    serve: 'antecedência, cancelamento, lembretes e perguntas antes de marcar',
  },
  unidades: {
    rotulo: 'Abrir Unidades',
    rota: '/configuracoes?aba=unidades',
    menu: 'configuracoes',
    serve: 'endereço, telefone e nova unidade',
  },
  calendario: {
    rotulo: 'Abrir o calendário',
    rota: '/configuracoes?aba=calendario',
    menu: 'configuracoes',
    serve: 'folgas e feriados do ano',
  },
  assinatura: {
    rotulo: 'Abrir Assinatura',
    rota: '/configuracoes?aba=assinatura',
    menu: 'configuracoes',
    soDono: true,
    serve: 'plano, faturas, pagar, trocar de plano ou cancelar',
  },
  importar: {
    rotulo: 'Importar planilha',
    rota: '/configuracoes?aba=importar',
    menu: 'configuracoes',
    soDono: true,
    serve: 'trazer clientes, serviços ou histórico de uma planilha',
  },
  equipe: {
    rotulo: 'Abrir Equipe',
    rota: '/equipe',
    menu: 'equipe',
    serve: 'comissão, salário, acessos, desativar alguém',
  },
  servicos: {
    rotulo: 'Abrir Serviços',
    rota: '/servicos',
    menu: 'servicos',
    serve: 'foto do serviço, preço livre e o resto do catálogo',
  },
  produtos: { rotulo: 'Abrir Produtos', rota: '/produtos', menu: 'produtos', serve: 'produtos' },
  clube: {
    rotulo: 'Abrir o Clube',
    rota: '/clube',
    menu: 'clube',
    serve: 'planos de assinatura dos clientes',
  },
  pacotes: {
    rotulo: 'Abrir Pacotes',
    rota: '/pacotes',
    menu: 'pacotes',
    serve: 'criar e vender pacotes de sessões',
  },
  fichas: {
    rotulo: 'Abrir Fichas',
    rota: '/fichas',
    menu: 'fichas',
    serve: 'ficha de saúde (anamnese), com as respostas cifradas',
  },
  turmas: { rotulo: 'Abrir Turmas', rota: '/turmas', menu: 'turmas', serve: 'turmas e vagas' },
  pagina: {
    rotulo: 'Abrir Minha página',
    rota: '/pagina',
    menu: 'pagina',
    serve: 'site e visual da página de agendamento',
  },
  agenda: { rotulo: 'Abrir a Agenda', rota: '/agenda', menu: 'agenda', serve: 'ver a agenda' },
  comandas: {
    rotulo: 'Abrir Comandas',
    rota: '/comandas',
    menu: 'comandas',
    serve: 'lançar, receber e fechar comanda',
  },
  caixa: {
    rotulo: 'Abrir o Caixa',
    rota: '/caixa',
    menu: 'caixa',
    serve: 'abrir e fechar o caixa do dia',
  },
  clientes: {
    rotulo: 'Abrir Clientes',
    rota: '/clientes',
    menu: 'clientes',
    serve: 'ficha, etiquetas e dados do cliente',
  },
  conversas: {
    rotulo: 'Abrir Conversas',
    rota: '/conversas',
    menu: 'conversas',
    serve: 'responder clientes no WhatsApp',
  },
  financeiro: {
    rotulo: 'Abrir o Financeiro',
    rota: '/financeiro',
    menu: 'financeiro',
    serve: 'despesas e fluxo de caixa',
  },
  resultados: {
    rotulo: 'Abrir Resultados',
    rota: '/resultados',
    menu: 'resultados',
    serve: 'os números do mês em detalhe',
  },
  ajuda: {
    rotulo: 'Abrir a Ajuda',
    rota: '/ajuda',
    menu: 'ajuda',
    serve: 'passo a passo e falar com o suporte',
  },
} as const satisfies Record<string, TelaDoAssistente>;
export type IdTelaAssistente = keyof typeof TELAS_DO_ASSISTENTE;

export interface AtalhoDoAssistente {
  id: IdTelaAssistente;
  rotulo: string;
  rota: string;
}

/** As telas que a pessoa pode abrir: pelo papel e, quando o painel manda, pelo menu dela. */
export function telasDoAssistente(
  papeis: readonly Papel[],
  menu: readonly string[],
): IdTelaAssistente[] {
  const doPapel = new Set(
    ITENS_MENU.filter((i) => i.papeis.some((p) => papeis.includes(p))).map((i) => i.id as string),
  );
  return (Object.keys(TELAS_DO_ASSISTENTE) as IdTelaAssistente[]).filter((id) => {
    const t: TelaDoAssistente = TELAS_DO_ASSISTENTE[id];
    if (t.soDono && !papeis.includes('dono')) return false;
    return !t.menu || (doPapel.has(t.menu) && (!menu.length || menu.includes(t.menu)));
  });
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
  plano: 'O assistente com IA vem no Pro, no Premium e no Básico com o Bot que marca sozinho.',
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
    ...(dono
      ? ['Quero criar um serviço', 'O que mudou no sistema esta semana, e quem mudou?']
      : []),
  ];
}
