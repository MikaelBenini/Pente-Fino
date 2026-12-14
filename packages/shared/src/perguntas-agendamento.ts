// Perguntas antes de marcar (ADR 0031, pedido do dono em 14/12/2026): o dono monta quantas perguntas
// quiser; o cliente responde na conversa do WhatsApp ou no link de agendamento, antes de escolher o
// horário, e as respostas ficam no agendamento. Regras puras, usadas pelo bot, pela IA, pela API
// pública e pelas telas. Pergunta de saúde não entra aqui: é da Ficha (ADR 0017), que é cifrada.
import { z } from 'zod';
import { lerNumeros, respostaSimNao } from './agendar-bot.js';
import { normalizar } from './bot.js';

export const TIPOS_PERGUNTA_AGENDA = ['texto', 'sim_nao', 'opcoes', 'varias'] as const;
export type TipoPerguntaAgenda = (typeof TIPOS_PERGUNTA_AGENDA)[number];
export const NOME_TIPO_PERGUNTA_AGENDA: Readonly<Record<TipoPerguntaAgenda, string>> = {
  texto: 'Resposta escrita',
  sim_nao: 'Sim ou não',
  opcoes: 'Escolher uma opção',
  varias: 'Escolher uma ou mais opções',
};

/** Onde o cliente responde. `link`: o bot não pergunta na conversa, manda o link de agendamento. */
export const ONDE_PERGUNTAR = ['desligado', 'ambos', 'link'] as const;
export type OndePerguntar = (typeof ONDE_PERGUNTAR)[number];

/** Limite técnico (o estado da conversa guarda as respostas), bem acima do que um cliente responde. */
export const PERGUNTAS_AGENDA_MAXIMO = 50;
export const OPCOES_PERGUNTA_MAXIMO = 20;
export const RESPOSTA_AGENDA_MAXIMO = 500;
export const ABERTURA_PERGUNTAS_PADRAO = 'Antes de marcar, me responda umas perguntas rápidas. 🙂';

export const perguntaAgendamentoSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{4,40}$/, { error: 'Pergunta inválida.' }),
    texto: z.string().trim().min(2, { error: 'Escreva a pergunta.' }).max(200),
    tipo: z.enum(TIPOS_PERGUNTA_AGENDA),
    opcoes: z
      .array(z.string().trim().min(1, { error: 'Escreva a opção.' }).max(60))
      .max(OPCOES_PERGUNTA_MAXIMO)
      .default([]),
    obrigatoria: z.boolean().default(true),
    /** Serviços em que a pergunta aparece; vazio = todos. */
    servicoIds: z.array(z.uuid()).max(300).default([]),
  })
  .superRefine((p, ctx) => {
    if (p.tipo !== 'opcoes' && p.tipo !== 'varias') return;
    if (p.opcoes.length < 2)
      ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Escreva pelo menos 2 opções.' });
    if (new Set(p.opcoes.map(normalizar)).size !== p.opcoes.length)
      ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'Há opções repetidas.' });
  });
export type PerguntaAgendamento = z.infer<typeof perguntaAgendamentoSchema>;

export const perguntasAgendamentoSchema = z.object({
  onde: z.enum(ONDE_PERGUNTAR).default('desligado'),
  /** Frase antes da primeira pergunta (ou do link); vazia = nenhuma. */
  abertura: z.string().trim().max(300).default(ABERTURA_PERGUNTAS_PADRAO),
  perguntas: z
    .array(perguntaAgendamentoSchema)
    .max(PERGUNTAS_AGENDA_MAXIMO, { error: `No máximo ${PERGUNTAS_AGENDA_MAXIMO} perguntas.` })
    .refine((ps) => new Set(ps.map((p) => p.id)).size === ps.length, {
      error: 'Há perguntas repetidas.',
    })
    .default([]),
});
export type PerguntasAgendamento = z.infer<typeof perguntasAgendamentoSchema>;
export const PERGUNTAS_AGENDAMENTO_PADRAO: PerguntasAgendamento = perguntasAgendamentoSchema.parse(
  {},
);

/** Lê o que está gravado na conta (JSON); inválido ou ausente, nenhuma pergunta. */
export function lerPerguntasAgendamento(valor: unknown): PerguntasAgendamento {
  const r = perguntasAgendamentoSchema.safeParse(valor ?? {});
  return r.success ? r.data : PERGUNTAS_AGENDAMENTO_PADRAO;
}

/** Resposta por pergunta enquanto o cliente responde; texto vazio = pulou. */
export type RespostasDadas = Record<string, string | string[]>;
export const respostasDadasSchema = z
  .record(
    z.string().max(40),
    z.union([
      z.string().max(RESPOSTA_AGENDA_MAXIMO, {
        error: `No máximo ${RESPOSTA_AGENDA_MAXIMO} letras.`,
      }),
      z.array(z.string().max(60)).max(OPCOES_PERGUNTA_MAXIMO),
    ]),
  )
  .refine((r) => Object.keys(r).length <= PERGUNTAS_AGENDA_MAXIMO, {
    error: 'Respostas demais.',
  });

/** O que fica gravado no agendamento: a pergunta como estava no dia e a resposta em texto. */
export interface RespostaAgendamento {
  perguntaId: string;
  pergunta: string;
  resposta: string;
}
const respostasGravadasSchema = z.array(
  z.object({ perguntaId: z.string(), pergunta: z.string(), resposta: z.string() }),
);
export function lerRespostasAgendamento(valor: unknown): RespostaAgendamento[] {
  const r = respostasGravadasSchema.safeParse(valor);
  return r.success ? r.data : [];
}

/** Perguntas que valem para os serviços escolhidos, na ordem do dono. */
export function perguntasDosServicos(
  c: PerguntasAgendamento,
  servicoIds: readonly string[],
): PerguntaAgendamento[] {
  if (c.onde === 'desligado') return [];
  return c.perguntas.filter(
    (p) => p.servicoIds.length === 0 || p.servicoIds.some((id) => servicoIds.includes(id)),
  );
}

/** A primeira pergunta ainda sem resposta (pulada conta como respondida), com a posição dela. */
export function proximaPergunta(
  perguntas: readonly PerguntaAgendamento[],
  respostas: RespostasDadas,
): { pergunta: PerguntaAgendamento; numero: number; total: number } | null {
  const i = perguntas.findIndex((p) => respostas[p.id] === undefined);
  return i < 0 ? null : { pergunta: perguntas[i]!, numero: i + 1, total: perguntas.length };
}

const opcoesDa = (p: PerguntaAgendamento) => (p.tipo === 'sim_nao' ? ['Sim', 'Não'] : p.opcoes);

/** A pergunta como o bot manda: uma por mensagem, com as opções numeradas. */
export function textoPerguntaAgenda(p: PerguntaAgendamento, numero: number, total: number): string {
  const rodape = [
    ...(p.tipo === 'varias' ? ['Pode escolher mais de uma (por exemplo: 1 e 3).'] : []),
    ...(p.obrigatoria ? [] : ['Responda 0 para pular.']),
  ];
  return [
    `${total > 1 ? `(${numero}/${total}) ` : ''}${p.texto}`,
    ...(p.tipo === 'texto' ? [] : ['', ...opcoesDa(p).map((o, i) => `${i + 1}. ${o}`)]),
    ...(rodape.length ? ['', ...rodape] : []),
  ].join('\n');
}

type Lida = { valor: string | string[] } | { erro: string };

/** O texto que o cliente mandou no WhatsApp vira a resposta, ou a dica do que falta. */
export function lerRespostaAgenda(p: PerguntaAgendamento, entrada: string): Lida {
  const texto = entrada.trim();
  const numeros = lerNumeros(texto);
  if (!p.obrigatoria && (texto === '0' || normalizar(texto) === 'pular')) return { valor: '' };
  if (!texto) return { erro: 'Não consegui ler. Escreva a resposta em texto.' };
  if (p.tipo === 'texto')
    return texto.length > RESPOSTA_AGENDA_MAXIMO
      ? { erro: `Ficou grande demais. Resuma em até ${RESPOSTA_AGENDA_MAXIMO} letras.` }
      : { valor: texto };
  const opcoes = opcoesDa(p);
  const dita = opcoes.find((o) => normalizar(o) === normalizar(texto));
  if (dita) return { valor: p.tipo === 'varias' ? [dita] : dita };
  if (p.tipo === 'sim_nao' && numeros.length === 0) {
    const r = respostaSimNao(normalizar(texto));
    if (r !== null) return { valor: r === 1 ? 'Sim' : 'Não' };
  }
  const validos = numeros.length > 0 && numeros.every((n) => n >= 1 && n <= opcoes.length);
  if (p.tipo === 'varias')
    return validos
      ? { valor: [...new Set(numeros)].sort((a, b) => a - b).map((n) => opcoes[n - 1]!) }
      : { erro: 'Responda com os números das opções (por exemplo: 1, ou 1 e 3).' };
  return validos && numeros.length === 1
    ? { valor: opcoes[numeros[0]! - 1]! }
    : { erro: 'Responda com o número da opção.' };
}

/**
 * Confere o conjunto de respostas (link, IA e gravação): só o que vale para os serviços, opção que
 * existe e obrigatória respondida. Devolve o que gravar no agendamento, sem as puladas.
 */
export function conferirRespostasAgenda(
  c: PerguntasAgendamento,
  servicoIds: readonly string[],
  dadas: RespostasDadas,
): { respostas: RespostaAgendamento[]; erros: { perguntaId: string; mensagem: string }[] } {
  const respostas: RespostaAgendamento[] = [];
  const erros: { perguntaId: string; mensagem: string }[] = [];
  for (const p of perguntasDosServicos(c, servicoIds)) {
    const lista = [dadas[p.id] ?? []].flat().map((x) => x.trim());
    const ditas = lista.filter(Boolean);
    if (ditas.length === 0) {
      if (p.obrigatoria) erros.push({ perguntaId: p.id, mensagem: `Responda: ${p.texto}` });
      continue;
    }
    const opcoes = opcoesDa(p);
    const deFora = p.tipo !== 'texto' && ditas.some((x) => !opcoes.includes(x));
    if (deFora || (p.tipo !== 'varias' && ditas.length > 1)) {
      erros.push({ perguntaId: p.id, mensagem: `Escolha uma das opções: ${p.texto}` });
      continue;
    }
    respostas.push({ perguntaId: p.id, pergunta: p.texto, resposta: ditas.join(', ') });
  }
  return { respostas, erros };
}

/** Bot no modo "só no link": a frase do dono e o link, em vez das perguntas na conversa. */
export const textoPerguntasNoLink = (abertura: string, link: string): string =>
  [abertura, `Responda e escolha o horário por aqui:\n${link}`].filter(Boolean).join('\n\n');

/** Para a IA: o que perguntar antes de marcar, com o formato de cada resposta. */
export const perguntasParaIa = (perguntas: readonly PerguntaAgendamento[]) =>
  perguntas.map((p) => ({
    pergunta_id: p.id,
    pergunta: p.texto,
    ...(p.tipo === 'texto' ? {} : { opcoes: opcoesDa(p) }),
    ...(p.tipo === 'varias' ? { pode_mais_de_uma: true } : {}),
    ...(p.obrigatoria ? {} : { opcional: true }),
  }));
