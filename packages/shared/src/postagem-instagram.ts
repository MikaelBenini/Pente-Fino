// Postagens no Instagram (ADR 0026, I4): as regras da Meta para publicar, conferidas antes de
// mandar (documentação lida em 12/12/2026). Usadas pela tela, pela API e pelo worker.
import { z } from 'zod';

export const MAXIMO_LEGENDA_INSTAGRAM = 2200;
export const MAXIMO_HASHTAGS_INSTAGRAM = 30;
export const MAXIMO_MENCOES_INSTAGRAM = 20;
/** A Meta aceita até 20 no carrossel; ficamos em 10, que cabe na tela e no 4G. */
export const MAXIMO_FOTOS_POSTAGEM = 10;
/** Agendar com folga: o worker passa de minuto em minuto e a Meta prepara as fotos. */
export const ANTECEDENCIA_POSTAGEM_MIN = 10;
export const MAXIMO_DIAS_POSTAGEM = 180;

/** Proporções aceitas (largura ÷ altura): de 4:5 (em pé) a 1,91:1 (deitada). */
export const PROPORCAO_MINIMA_INSTAGRAM = 4 / 5;
export const PROPORCAO_MAXIMA_INSTAGRAM = 1.91;
export const LARGURA_MINIMA_INSTAGRAM = 320;
export const LARGURA_MAXIMA_INSTAGRAM = 1440;

export const STATUS_POSTAGEM = [
  'rascunho',
  'agendada',
  'publicando',
  'publicada',
  'falhou',
] as const;
export type StatusPostagem = (typeof STATUS_POSTAGEM)[number];
/** Só estas mudam ou são apagadas: a que está saindo ou já saiu é da Meta. */
export const POSTAGEM_EDITAVEL: readonly StatusPostagem[] = ['rascunho', 'agendada', 'falhou'];

export const contarHashtags = (t: string) => (t.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
/** "@usuario", sem contar o meio de um e-mail. */
export const contarMencoes = (t: string) => (t.match(/(?<![\p{L}\p{N}._-])@[\w.]+/gu) ?? []).length;

/** O que falta corrigir na legenda, ou null. */
export function erroDaLegenda(texto: string): string | null {
  if (texto.length > MAXIMO_LEGENDA_INSTAGRAM)
    return `A legenda passou de ${MAXIMO_LEGENDA_INSTAGRAM.toLocaleString('pt-BR')} letras.`;
  if (contarHashtags(texto) > MAXIMO_HASHTAGS_INSTAGRAM)
    return `O Instagram aceita até ${MAXIMO_HASHTAGS_INSTAGRAM} hashtags.`;
  if (contarMencoes(texto) > MAXIMO_MENCOES_INSTAGRAM)
    return `O Instagram aceita até ${MAXIMO_MENCOES_INSTAGRAM} menções com @.`;
  return null;
}

/** O que falta corrigir no horário escolhido, ou null. */
export function erroDoHorarioDaPostagem(quando: Date, agora: Date): string | null {
  const min = (quando.getTime() - agora.getTime()) / 60_000;
  if (Number.isNaN(min)) return 'Escolha o dia e a hora.';
  if (min < ANTECEDENCIA_POSTAGEM_MIN)
    return `Escolha um horário pelo menos ${ANTECEDENCIA_POSTAGEM_MIN} minutos à frente.`;
  if (min > MAXIMO_DIAS_POSTAGEM * 24 * 60)
    return `Dá para agendar até ${MAXIMO_DIAS_POSTAGEM} dias à frente.`;
  return null;
}

/**
 * Corte centralizado que deixa a foto na proporção que o Instagram aceita. A que já serve fica
 * inteira; a alta demais perde em cima e embaixo, a larga demais perde dos lados.
 */
export function corteParaInstagram(
  largura: number,
  altura: number,
): { x: number; y: number; largura: number; altura: number } {
  const p = largura / altura;
  if (p < PROPORCAO_MINIMA_INSTAGRAM) {
    // floor: arredondar para cima deixaria a foto um pouco abaixo de 4:5.
    const a = Math.floor(largura / PROPORCAO_MINIMA_INSTAGRAM);
    return { x: 0, y: Math.floor((altura - a) / 2), largura, altura: a };
  }
  if (p > PROPORCAO_MAXIMA_INSTAGRAM) {
    const l = Math.floor(altura * PROPORCAO_MAXIMA_INSTAGRAM);
    return { x: Math.floor((largura - l) / 2), y: 0, largura: l, altura };
  }
  return { x: 0, y: 0, largura, altura };
}

export const ACOES_POSTAGEM = ['rascunho', 'agora', 'agendar'] as const;
export type AcaoPostagem = (typeof ACOES_POSTAGEM)[number];

export const postagemInstagramSchema = z
  .object({
    unidadeId: z.uuid(),
    legenda: z.string().trim().default(''),
    /** Ids das fotos enviadas, na ordem. No carrossel, todas saem na proporção da primeira. */
    fotos: z
      .array(z.uuid())
      .max(MAXIMO_FOTOS_POSTAGEM, `Até ${MAXIMO_FOTOS_POSTAGEM} fotos por postagem.`),
    acao: z.enum(ACOES_POSTAGEM),
    agendadaPara: z.iso.datetime({ offset: true, error: 'Escolha o dia e a hora.' }).optional(),
  })
  .superRefine((d, ctx) => {
    const legenda = erroDaLegenda(d.legenda);
    if (legenda) ctx.addIssue({ code: 'custom', path: ['legenda'], message: legenda });
    if (new Set(d.fotos).size !== d.fotos.length)
      ctx.addIssue({ code: 'custom', path: ['fotos'], message: 'A mesma foto entrou duas vezes.' });
    if (d.acao !== 'rascunho' && d.fotos.length === 0)
      ctx.addIssue({ code: 'custom', path: ['fotos'], message: 'Escolha pelo menos uma foto.' });
    if (d.acao === 'rascunho' && d.fotos.length === 0 && !d.legenda)
      ctx.addIssue({
        code: 'custom',
        path: ['legenda'],
        message: 'Escreva a legenda ou escolha uma foto para guardar.',
      });
    if (d.acao === 'agendar' && !d.agendadaPara)
      ctx.addIssue({
        code: 'custom',
        path: ['agendadaPara'],
        message: 'Escolha o dia e a hora.',
      });
  });
export type PostagemInstagramEntrada = z.infer<typeof postagemInstagramSchema>;

/** Foto da postagem com o endereço assinado (vale um dia). */
export interface FotoPostagem {
  id: string;
  url: string;
  largura: number;
  altura: number;
}

export interface PostagemInstagram {
  id: string;
  unidadeId: string;
  legenda: string;
  status: StatusPostagem;
  agendadaPara: string | null;
  publicadaEm: string | null;
  link: string | null;
  /** Por que não saiu, ou por que está esperando. */
  erro: string | null;
  fotos: FotoPostagem[];
}

export interface PostagensInstagram {
  /** Contas do Instagram em que a pessoa pode publicar. */
  contas: { unidadeId: string; unidade: string; usuario: string; conectado: boolean }[];
  postagens: PostagemInstagram[];
}

// ─── Publicação (worker) ─────────────────────────────────────────────────────

/** Um trabalho da fila instagram-postagens; sem postagem, é a passada de minuto em minuto. */
export interface TrabalhoInstagramPostagem {
  contaId?: string;
  postagemId?: string;
}

/** Tempo reservado para quem está publicando: se o worker cair no meio, outra passada retoma. */
export const RESERVA_POSTAGEM_MIN = 15;
/** Limite da Meta: tenta de novo a cada 30 minutos, até um dia depois do horário. */
export const ESPERA_LIMITE_POSTAGEM_MIN = 30;
export const DESISTE_POSTAGEM_HORAS = 24;
/** A primeira tentativa e mais uma. */
export const TENTATIVAS_POSTAGEM = 2;
/** A Meta demora segundos para preparar as fotos; depois disto, conta como falha. */
export const MAXIMO_PREPARO_POSTAGEM_MIN = 10;

/** Com o limite do dia cheio: espera ou desiste (passou um dia do horário escolhido). */
export const desistiuDaPostagem = (agendadaPara: Date, agora: Date) =>
  agora.getTime() - agendadaPara.getTime() > DESISTE_POSTAGEM_HORAS * 3_600_000;

/** Nome do arquivo da foto de postagem em /f/ (só com a assinatura). */
export const NOME_ARQUIVO_FOTO_INSTAGRAM =
  /^ig-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/;
