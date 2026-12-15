// Modelos de mensagem da API oficial do WhatsApp (ADR 0038): fora das 24 horas só sai um texto que a
// Meta aprovou antes. Os textos são fixos e iguais para todas as contas; só os valores mudam.
import { z } from 'zod';
import { VALIDADE_OFERTA_MIN } from './espera.js';

export type CategoriaModelo = 'UTILITY' | 'MARKETING';
/** `valor`: o que volta para o bot quando o cliente toca, como se ele tivesse digitado. */
export interface BotaoDeModelo {
  rotulo: string;
  valor: string;
}
export interface ModeloWhatsapp {
  nome: string;
  categoria: CategoriaModelo;
  /** {{1}}, {{2}}...: a Meta recusa variável no começo ou no fim do texto. */
  texto: string;
  exemplos: readonly string[];
  botoes: readonly BotaoDeModelo[];
}

const AGENDAR: BotaoDeModelo = { rotulo: 'Agendar', valor: 'AGENDAR' };
/** A Meta não deixa mudar um modelo à vontade: texto novo é modelo novo. Suba a versão. */
const VERSAO = 1;

export const MODELOS_WHATSAPP = {
  lembrete_primeiro: {
    nome: 'Lembrete do horário',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Lembrete do seu horário na {{2}}: {{3}}, às {{4}}, com {{5}}. Serviço: {{6}}. Toque em um dos botões para responder.',
    exemplos: ['Ana', 'Studio Central', 'Amanhã (sex, 07/11)', '14:00', 'Rafael', 'Corte'],
    botoes: [
      { rotulo: 'Confirmo', valor: '1' },
      { rotulo: 'Remarcar', valor: '2' },
      { rotulo: 'Cancelar', valor: '3' },
    ],
  },
  lembrete_segundo: {
    nome: 'Segundo lembrete',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Seu horário na {{2}} está chegando: {{3}}, às {{4}}, com {{5}}. Serviço: {{6}}. Toque no botão para confirmar.',
    exemplos: ['Ana', 'Studio Central', 'Hoje (sex, 07/11)', '14:00', 'Rafael', 'Corte'],
    botoes: [{ rotulo: 'Confirmo', valor: '1' }],
  },
  horario_mudou: {
    nome: 'Horário mudou',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Seu horário na {{2}} foi alterado. Agora é {{3}}, às {{4}}, com {{5}}. Se não der para você, é só responder esta mensagem.',
    exemplos: ['Ana', 'Studio Central', 'Amanhã (sex, 07/11)', '15:00', 'Rafael'],
    botoes: [],
  },
  horario_cancelado: {
    nome: 'Horário cancelado',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Precisamos cancelar o seu horário na {{2}} de {{3}}, às {{4}}. Desculpe o transtorno. Para marcar outro, toque no botão.',
    exemplos: ['Ana', 'Studio Central', 'Amanhã (sex, 07/11)', '14:00'],
    botoes: [AGENDAR],
  },
  atraso: {
    nome: 'Cancelado por atraso',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Seu horário das {{2}} na {{3}} foi cancelado porque passou do tempo de tolerância. Para marcar outro, toque no botão.',
    exemplos: ['Ana', '14:00', 'Studio Central'],
    botoes: [AGENDAR],
  },
  vaga: {
    nome: 'Vaga da lista de espera',
    categoria: 'UTILITY',
    texto: `Oi, {{1}}! Vagou na {{2}} um horário que você pediu: {{3}}, às {{4}}, com {{5}}. A oferta vale por ${VALIDADE_OFERTA_MIN} minutos e quem responder primeiro leva.`,
    exemplos: ['Ana', 'Studio Central', 'Amanhã (sex, 07/11)', '14:00', 'Rafael'],
    botoes: [
      { rotulo: 'Quero', valor: '1' },
      { rotulo: 'Não, obrigado', valor: '2' },
    ],
  },
  pesquisa: {
    nome: 'Pesquisa depois do atendimento',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Obrigado pela visita na {{2}}. De 1 a 5, que nota você dá para o atendimento de {{3}}? Responda só com o número.',
    exemplos: ['Ana', 'Studio Central', 'Rafael'],
    botoes: [],
  },
  aviso_clube: {
    nome: 'Aviso de vencimento do clube',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Seu plano {{2}} na {{3}} renova em {{4}}, no valor de {{5}}. Pague na recepção ou responda esta mensagem para falar com a equipe.',
    exemplos: ['Ana', 'Corte do mês', 'Studio Central', '10/12', 'R$ 89,90'],
    botoes: [],
  },
  cobranca_clube: {
    nome: 'Cobrança do clube que não passou',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! A mensalidade do seu plano {{2}} na {{3}}, no valor de {{4}}, não foi paga. Acesse {{5}} para pagar no Pix ou trocar o cartão e continuar no plano.',
    exemplos: ['Ana', 'Corte do mês', 'Studio Central', 'R$ 89,90', 'https://www.asaas.com/i/123'],
    botoes: [],
  },
  retorno: {
    nome: 'Convite de retorno',
    categoria: 'MARKETING',
    texto:
      'Oi, {{1}}! Faz um tempinho que você não passa na {{2}}. Vamos marcar o próximo horário? Toque no botão para ver os dias livres.',
    exemplos: ['Ana', 'Studio Central'],
    botoes: [AGENDAR, { rotulo: 'Parar avisos', valor: 'SAIR' }],
  },
  aniversario: {
    nome: 'Aniversário',
    categoria: 'MARKETING',
    texto:
      'Feliz aniversário, {{1}}! A equipe da {{2}} deseja um dia incrível para você. Quando quiser marcar um horário, toque no botão.',
    exemplos: ['Ana', 'Studio Central'],
    botoes: [AGENDAR, { rotulo: 'Parar avisos', valor: 'SAIR' }],
  },
  // Depois das 24 horas, a mensagem da equipe espera a resposta do cliente: este aviso o chama.
  chamar_cliente: {
    nome: 'Resposta da equipe',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! A equipe da {{2}} respondeu a sua mensagem. Toque no botão para ver a resposta.',
    exemplos: ['Ana', 'Studio Central'],
    botoes: [{ rotulo: 'Ver resposta', valor: 'VER RESPOSTA' }],
  },
  // O mesmo para quem ligou o assistente da equipe: os avisos dele esperam o toque no botão.
  aviso_equipe: {
    nome: 'Avisos para a equipe',
    categoria: 'UTILITY',
    texto:
      'Oi, {{1}}! Você tem avisos novos da {{2}} no assistente da equipe. Toque no botão para receber.',
    exemplos: ['Rafael', 'Studio Central'],
    botoes: [{ rotulo: 'Receber avisos', valor: 'RECEBER AVISOS' }],
  },
} as const satisfies Record<string, ModeloWhatsapp>;

export type TipoModelo = keyof typeof MODELOS_WHATSAPP;
export const TIPOS_MODELO = Object.keys(MODELOS_WHATSAPP) as [TipoModelo, ...TipoModelo[]];
export const modeloWhatsapp = (tipo: TipoModelo): ModeloWhatsapp => MODELOS_WHATSAPP[tipo];
/** O nome do modelo na conta da Meta. */
export const nomeNaMeta = (tipo: TipoModelo) => `pf_${tipo}_v${VERSAO}`;
export const tipoDoNomeNaMeta = (nome: string): TipoModelo | null =>
  TIPOS_MODELO.find((t) => nomeNaMeta(t) === nome) ?? null;

/** O que fica em `mensagem.modelo`: serve se a conversa estiver fechada na hora de enviar. */
export interface UsoDeModelo {
  tipo: TipoModelo;
  valores: string[];
}

/** A Meta recusa valor vazio, com quebra de linha ou com muitos espaços seguidos. */
const limpar = (v: string) =>
  [...v.replace(/\s+/g, ' ').trim()].slice(0, 200).join('').trim() || '-';

export function usarModelo(tipo: TipoModelo, valores: readonly string[]): UsoDeModelo {
  const esperados = modeloWhatsapp(tipo).exemplos.length;
  if (valores.length !== esperados)
    throw new Error(`O modelo ${tipo} tem ${esperados} valores, vieram ${valores.length}.`);
  return { tipo, valores: valores.map(limpar) };
}

const usoSchema = z.object({ tipo: z.enum(TIPOS_MODELO), valores: z.array(z.string()) });
export function lerUsoDeModelo(v: unknown): UsoDeModelo | null {
  const r = usoSchema.safeParse(v);
  return r.success && r.data.valores.length === modeloWhatsapp(r.data.tipo).exemplos.length
    ? r.data
    : null;
}

/** O texto que o cliente recebe, para o histórico de Conversas. */
export const textoDoModelo = (u: UsoDeModelo): string =>
  modeloWhatsapp(u.tipo).texto.replace(/\{\{(\d+)\}\}/g, (_, n) => u.valores[Number(n) - 1] ?? '');

// ─── Situação na Meta ─────────────────────────────────────────────────────

export const SITUACOES_MODELO = ['em_analise', 'aprovado', 'recusado', 'pausado'] as const;
export type SituacaoModelo = (typeof SITUACOES_MODELO)[number];
export const NOME_SITUACAO_MODELO: Readonly<Record<SituacaoModelo, string>> = {
  em_analise: 'Em análise na Meta',
  aprovado: 'Aprovado',
  recusado: 'Recusado pela Meta',
  pausado: 'Pausado pela Meta',
};

/** Status da Meta: o que não conhecemos conta como em análise e não envia. */
export function situacaoDoModelo(status: string): SituacaoModelo {
  const s = status.toUpperCase();
  if (s === 'APPROVED') return 'aprovado';
  if (s === 'REJECTED') return 'recusado';
  if (['PAUSED', 'DISABLED', 'ARCHIVED', 'DELETED', 'LIMIT_EXCEEDED'].includes(s)) return 'pausado';
  return 'em_analise';
}

const gravadoSchema = z.object({
  situacao: z.enum(SITUACOES_MODELO),
  /** A Meta pode mudar a categoria, e o preço muda junto. */
  categoria: z.enum(['UTILITY', 'MARKETING']),
});
export type ModeloNaMeta = z.infer<typeof gravadoSchema>;
export type ModelosNaMeta = Partial<Record<TipoModelo, ModeloNaMeta>>;

export function lerModelosNaMeta(v: unknown): ModelosNaMeta {
  const saida: ModelosNaMeta = {};
  if (!v || typeof v !== 'object') return saida;
  for (const t of TIPOS_MODELO) {
    const r = gravadoSchema.safeParse((v as Record<string, unknown>)[t]);
    if (r.success) saida[t] = r.data;
  }
  return saida;
}
