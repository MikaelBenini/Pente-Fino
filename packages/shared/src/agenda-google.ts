// Agenda Google (pedido do dono em 13/12/2026, ADR 0030): o que vai para o calendário de quem
// atende e o que volta de lá. Regras puras; quem conversa com o Google é @pente-fino/google-agenda.
import { z } from 'zod';

/** Dias à frente que vão para o Google e que são lidos de lá. */
export const DIAS_NO_GOOGLE = 60;
/** Os períodos ocupados do Google são lidos de novo depois deste tempo. */
export const LER_OCUPADO_MIN = 5;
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
    descricao: `${h.unidade}. Marcado no Pente Fino: para mudar ou cancelar, use a agenda do sistema.`,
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
