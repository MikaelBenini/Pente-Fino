// Agenda Google (pedido do dono em 13/12/2026, ADR 0030): o que vai para o calendário de quem
// atende e o que volta de lá. Regras puras; quem conversa com o Google é @pente-fino/google-agenda.
import { z } from 'zod';
import { formatarDataHora } from './formatacao.js';

/** Dias à frente que vão para o Google e que são lidos de lá. */
export const DIAS_NO_GOOGLE = 60;
/** Os períodos ocupados do Google são lidos de novo depois deste tempo. */
export const LER_OCUPADO_MIN = 5;
/** O que a pessoa mudou no Google é lido de novo depois deste tempo. */
export const CONFERIR_GOOGLE_MIN = 2;
/** O login do Google vale por este tempo. */
export const VALIDADE_LOGIN_GOOGLE_MIN = 15;
export const MOTIVO_GOOGLE = 'Compromisso no Google';

export const retornoGoogleSchema = z.object({
  codigo: z.string().min(1).max(2_000),
  estado: z.string().min(1).max(2_000),
});
export type RetornoGoogleEntrada = z.infer<typeof retornoGoogleSchema>;
export const agendaGoogleSchema = z.object({ ocupar: z.boolean() });
export type AgendaGoogleEntrada = z.infer<typeof agendaGoogleSchema>;

export interface EstadoAgendaGoogle {
  /** A pessoa está na agenda de uma unidade e o login do Google está configurado. */
  disponivel: boolean;
  conectada: {
    status: 'conectado' | 'desconectado';
    /** Compromissos do Google fecham o horário aqui. */
    ocupar: boolean;
    /** A pessoa liberou a leitura dos períodos ocupados no login. */
    podeOcupar: boolean;
    sincronizadaEm: string | null;
    /** A última sincronização não terminou. */
    comErro: boolean;
  } | null;
}

/** O id do evento é o do agendamento sem os traços: repetir o envio nunca cria outro. */
export const idDoEvento = (agendamentoId: string): string => agendamentoId.replaceAll('-', '');

export interface HorarioParaGoogle {
  id: string;
  inicio: Date;
  fim: Date;
  cliente: string | null;
  servicos: readonly string[];
  unidade: string;
}
export interface EventoDaAgenda {
  id: string;
  titulo: string;
  descricao: string;
  inicio: Date;
  fim: Date;
}

/** Serviço e primeiro nome: telefone, sobrenome, valor e observação nunca vão para o Google. */
export function eventoDoHorario(h: HorarioParaGoogle): EventoDaAgenda {
  const nome = h.cliente?.trim().split(/\s+/)[0];
  return {
    id: idDoEvento(h.id),
    titulo: [h.servicos.join(' + ') || 'Atendimento', nome].filter(Boolean).join(' · '),
    descricao: `${h.unidade}. Marcado no Pente Fino. Mover ou apagar aqui remarca ou cancela no sistema.`,
    inicio: h.inicio,
    fim: h.fim,
  };
}

/** Muda quando algo que aparece no Google muda. */
export const marcaDoEvento = (e: EventoDaAgenda): string =>
  [e.inicio.toISOString(), e.fim.toISOString(), e.titulo, e.descricao].join('|');

export interface EventoEnviado {
  eventoId: string;
  marca: string;
  fim: Date;
}

/**
 * O que falta para o Google ficar igual à agenda. O que já passou sai da conta (`esquecer`) e
 * continua no calendário da pessoa, como histórico.
 */
export function diferencaDaAgenda(
  querido: readonly EventoDaAgenda[],
  enviados: readonly EventoEnviado[],
  agora: Date,
): {
  criar: EventoDaAgenda[];
  mudar: EventoDaAgenda[];
  apagar: string[];
  esquecer: string[];
} {
  const la = new Map(enviados.map((e) => [e.eventoId, e]));
  const aqui = new Set(querido.map((e) => e.id));
  const sobram = enviados.filter((e) => !aqui.has(e.eventoId));
  return {
    criar: querido.filter((e) => !la.has(e.id)),
    mudar: querido.filter((e) => la.has(e.id) && la.get(e.id)!.marca !== marcaDoEvento(e)),
    apagar: sobram.filter((e) => e.fim > agora).map((e) => e.eventoId),
    esquecer: sobram.filter((e) => e.fim <= agora).map((e) => e.eventoId),
  };
}

/** Apagar mais do que isto de uma vez parece engano: nada é cancelado e tudo volta. */
export const APAGADOS_DE_UMA_VEZ = 5;

export interface EventoLa {
  id: string;
  apagado: boolean;
  inicio: Date | null;
  fim: Date | null;
}

// Em segundos: o Google não guarda os milésimos.
const mesmaHora = (a: Date, b: Date | null | undefined) =>
  !!b && Math.floor(a.getTime() / 1000) === Math.floor(b.getTime() / 1000);

/**
 * Os eventos cujo horário não é mais o que o sistema mandou. Trocar o título, a cor ou pôr uma nota
 * não conta: fica como a pessoa deixou.
 */
export function mexidosNoGoogle(
  enviados: readonly EventoDaAgenda[],
  noGoogle: readonly EventoLa[],
): EventoDaAgenda[] {
  const la = new Map(noGoogle.map((e) => [e.id, e]));
  return enviados.filter((e) => {
    const g = la.get(e.id);
    return !g || g.apagado || !mesmaHora(e.inicio, g.inicio) || !mesmaHora(e.fim, g.fim);
  });
}

export type MudancaNoGoogle =
  | { tipo: 'remarcar'; inicio: Date }
  | { tipo: 'cancelar' }
  /** O evento volta ao horário do sistema; sem motivo, a pessoa não precisa saber. */
  | { tipo: 'voltar'; motivo: string | null };

/**
 * O que fazer com o que a pessoa mudou no Google (14/12/2026, a pedido do dono: as duas agendas
 * andam juntas). A duração vem dos serviços, então só o início vale. Se o horário está livre quem
 * confere é o banco, como na remarcação pela agenda.
 */
export function mudancaNoGoogle(
  aqui: EventoDaAgenda,
  la: EventoLa | null,
  agora: Date,
): MudancaNoGoogle {
  // O Google não conhece mais o evento: sem certeza de que foi a pessoa, ninguém perde o horário.
  if (!la) return { tipo: 'voltar', motivo: null };
  if (la.apagado) return { tipo: 'cancelar' };
  if (!la.inicio)
    return { tipo: 'voltar', motivo: 'Um atendimento não pode ocupar o dia inteiro.' };
  if (mesmaHora(aqui.inicio, la.inicio))
    return { tipo: 'voltar', motivo: 'A duração vem dos serviços marcados.' };
  if (la.inicio <= agora) return { tipo: 'voltar', motivo: 'Esse horário já passou.' };
  return { tipo: 'remarcar', inicio: la.inicio };
}

/** O aviso para quem mudou no Google: valeu, ou voltou e por quê. */
export function avisoDaMudancaNoGoogle(
  e: EventoDaAgenda,
  m: MudancaNoGoogle,
): { titulo: string; texto: string } | null {
  if (m.tipo === 'remarcar')
    return {
      titulo: 'Remarcado pelo Google',
      texto: `${e.titulo} passou de ${formatarDataHora(e.inicio)} para ${formatarDataHora(m.inicio)}. Foi sem querer? Mova de volta.`,
    };
  if (m.tipo === 'cancelar')
    return {
      titulo: 'Cancelado pelo Google',
      texto: `${e.titulo}, em ${formatarDataHora(e.inicio)}, foi cancelado. Foi sem querer? Marque de novo na Agenda.`,
    };
  if (!m.motivo) return null;
  return {
    titulo: 'A mudança feita no Google não valeu',
    texto: `${e.titulo} continua em ${formatarDataHora(e.inicio)}. ${m.motivo}`,
  };
}

/** Compara os períodos ocupados do Google com os bloqueios que vieram de lá. */
export function diferencaDosOcupados(
  ocupados: readonly { inicio: Date; fim: Date }[],
  bloqueios: readonly { id: string; inicio: Date; fim: Date }[],
): { criar: { inicio: Date; fim: Date }[]; apagar: string[] } {
  const chave = (p: { inicio: Date; fim: Date }) => `${p.inicio.getTime()}-${p.fim.getTime()}`;
  const la = new Set(ocupados.map(chave));
  const aqui = new Set(bloqueios.map(chave));
  return {
    criar: ocupados.filter((o) => o.fim > o.inicio && !aqui.has(chave(o))),
    apagar: bloqueios.filter((b) => !la.has(chave(b))).map((b) => b.id),
  };
}
