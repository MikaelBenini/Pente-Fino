// Turmas (Fase 1c, A4; função "turmas"): aula em grupo com dias da semana, horário, instrutor e
// vagas. O aluno reserva a vaga de um dia (recepção, link ou bot); a recepção ou o instrutor marca
// a presença na lista. Vaga = vagas − reservas não canceladas do dia. Pelo link e pelo bot, só com
// o plano de acesso em dia (a recepção reserva para qualquer um, por exemplo a aula experimental).
import { z } from 'zod';
import { diaDaSemana } from './agenda.js';
import type { DataISO } from './vigencia.js';

export const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export const STATUS_RESERVA = ['reservada', 'presente', 'faltou', 'cancelada'] as const;
export type StatusReserva = (typeof STATUS_RESERVA)[number];
export const ORIGENS_RESERVA = ['recepcao', 'link', 'bot'] as const;
export type OrigemReserva = (typeof ORIGENS_RESERVA)[number];

/** Até quantos dias à frente o aluno reserva pelo link e pelo bot. */
export const DIAS_RESERVA_A_FRENTE = 7;

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Hora no formato 07:30.' });

export const turmaSchema = z.object({
  unidadeId: z.uuid({ error: 'Escolha a unidade.' }),
  nome: z.string().trim().min(2, { error: 'Dê um nome à turma.' }).max(60),
  profissionalId: z.uuid().nullable().default(null),
  diasSemana: z
    .array(z.number().int().min(0).max(6))
    .min(1, { error: 'Escolha pelo menos um dia.' })
    .transform((d) => [...new Set(d)].sort()),
  horaInicio: hora,
  duracaoMin: z.number().int().min(15).max(240),
  vagas: z
    .number()
    .int()
    .min(1, { error: 'Pelo menos 1 vaga.' })
    .max(200, { error: 'No máximo 200 vagas.' }),
  ativa: z.boolean().default(true),
});
export type TurmaEntrada = z.infer<typeof turmaSchema>;

export const reservaSchema = z.object({
  turmaId: z.uuid(),
  clienteId: z.uuid(),
  dia: z.iso.date(),
});
export type ReservaEntrada = z.infer<typeof reservaSchema>;

export const presencaSchema = z.object({
  status: z.enum(['presente', 'faltou', 'reservada']),
});

export type MotivoSemReserva =
  'turma_inativa' | 'sem_aula_no_dia' | 'aula_passou' | 'longe_demais' | 'lotada' | 'ja_reservou';

export const TEXTO_SEM_RESERVA: Readonly<Record<MotivoSemReserva, string>> = {
  turma_inativa: 'Esta turma não está mais ativa.',
  sem_aula_no_dia: 'Esta turma não tem aula neste dia.',
  aula_passou: 'A aula já começou ou passou.',
  longe_demais: `Dá para reservar até ${DIAS_RESERVA_A_FRENTE} dias antes.`,
  lotada: 'A turma está lotada neste dia.',
  ja_reservou: 'Você já tem vaga nesta aula.',
};

export interface TurmaParaReservar {
  ativa: boolean;
  diasSemana: readonly number[];
  horaInicio: string;
  vagas: number;
}

/**
 * Confere a reserva de um dia. `agora` é a data e a hora local (America/Sao_Paulo); a recepção
 * não tem o limite de dias à frente (`balcao`).
 */
export function conferirReserva(d: {
  turma: TurmaParaReservar;
  dia: DataISO;
  hoje: DataISO;
  horaAgora: string;
  ocupadas: number;
  jaReservou: boolean;
  balcao: boolean;
}): { ok: true; restam: number } | { ok: false; motivo: MotivoSemReserva } {
  if (!d.turma.ativa) return { ok: false, motivo: 'turma_inativa' };
  if (!d.turma.diasSemana.includes(diaDaSemana(d.dia)))
    return { ok: false, motivo: 'sem_aula_no_dia' };
  if (d.dia < d.hoje || (d.dia === d.hoje && d.horaAgora >= d.turma.horaInicio))
    return { ok: false, motivo: 'aula_passou' };
  const distancia =
    (Date.parse(`${d.dia}T00:00:00Z`) - Date.parse(`${d.hoje}T00:00:00Z`)) / 86_400_000;
  if (!d.balcao && distancia > DIAS_RESERVA_A_FRENTE) return { ok: false, motivo: 'longe_demais' };
  if (d.jaReservou) return { ok: false, motivo: 'ja_reservou' };
  if (d.ocupadas >= d.turma.vagas) return { ok: false, motivo: 'lotada' };
  return { ok: true, restam: d.turma.vagas - d.ocupadas - 1 };
}

/** As próximas aulas da turma a partir de hoje (inclusive), até `dias` dias à frente. */
export function proximasAulas(
  turma: { diasSemana: readonly number[] },
  hoje: DataISO,
  dias = DIAS_RESERVA_A_FRENTE,
): DataISO[] {
  const r: DataISO[] = [];
  const base = Date.parse(`${hoje}T12:00:00Z`);
  for (let i = 0; i <= dias; i++) {
    const d = new Date(base + i * 86_400_000).toISOString().slice(0, 10) as DataISO;
    if (turma.diasSemana.includes(diaDaSemana(d))) r.push(d);
  }
  return r;
}

/** Presença da turma no período: presentes ÷ (presentes + faltas), em %, inteiro. */
export function presencaDaTurma(reservas: readonly { status: StatusReserva }[]): {
  presentes: number;
  faltas: number;
  percentual: number | null;
} {
  const presentes = reservas.filter((r) => r.status === 'presente').length;
  const faltas = reservas.filter((r) => r.status === 'faltou').length;
  const total = presentes + faltas;
  return { presentes, faltas, percentual: total ? Math.round((presentes / total) * 100) : null };
}

export interface TurmaDetalhe {
  id: string;
  unidadeId: string;
  nome: string;
  profissional: { id: string; nome: string } | null;
  diasSemana: number[];
  horaInicio: string;
  duracaoMin: number;
  vagas: number;
  ativa: boolean;
  /** Presença nos últimos 30 dias (lista marcada). */
  presenca: { presentes: number; faltas: number; percentual: number | null };
}

export interface AulaDoDia {
  turma: TurmaDetalhe;
  dia: DataISO;
  reservas: {
    id: string;
    cliente: { id: string; nome: string };
    status: StatusReserva;
    origem: OrigemReserva;
  }[];
  ocupadas: number;
}

// ─── Pelo link (o mesmo QR fixo da unidade) ─────────────────────────────────

const telefoneDoAluno = z
  .string()
  .transform((t) => t.replace(/\D/g, ''))
  .pipe(z.string().min(10, { error: 'Digite o celular com DDD.' }).max(13));

export const aulasDoLinkSchema = z.object({ telefone: telefoneDoAluno });
export const reservaDoLinkSchema = z.object({
  telefone: telefoneDoAluno,
  turmaId: z.uuid(),
  dia: z.iso.date(),
});
export const cancelarDoLinkSchema = z.object({ telefone: telefoneDoAluno, reservaId: z.uuid() });

export interface AulaDoLink {
  turmaId: string;
  nome: string;
  instrutor: string | null;
  dia: DataISO;
  horaInicio: string;
  duracaoMin: number;
  restam: number;
  /** A reserva do aluno nesta aula, se tiver. */
  minhaReservaId: string | null;
}

export interface AulasDoLink {
  negocio: string;
  unidade: string;
  primeiroNome: string;
  /** Sem o plano de acesso em dia, o aluno vê as aulas mas não reserva (o motivo vem aqui). */
  semReserva: string | null;
  aulas: AulaDoLink[];
}
