// Check-in na entrada (Fase 1c, A1 e A2; função "checkin"). O aluno entra com um plano de acesso
// (tipo "acesso" do clube): a mensalidade dá entrada, não serviços na comanda. O limite de usos do
// plano (limiteUsoMes) vira o limite de check-ins no ciclo. Um check-in por dia e unidade; repetir
// no mesmo dia devolve o que já existe. Fora da regra (sem plano, vencido, no limite), o balcão
// pode liberar com motivo, e o motivo fica gravado.
import { z } from 'zod';
import { cicloDaAdesao, situacaoDaAdesao, type SituacaoAdesao } from './clube.js';
import type { DataISO } from './vigencia.js';

export const ORIGENS_CHECKIN = ['recepcao', 'aluno'] as const;
export type OrigemCheckin = (typeof ORIGENS_CHECKIN)[number];

export type MotivoSemCheckin = 'sem_plano' | 'plano_vencido' | 'limite_do_ciclo';

export const TEXTO_SEM_CHECKIN: Readonly<Record<MotivoSemCheckin, string>> = {
  sem_plano: 'Não tem plano de acesso nesta unidade.',
  plano_vencido: 'A mensalidade está vencida.',
  limite_do_ciclo: 'Já usou todas as entradas do plano neste mês.',
};

export interface AdesaoParaCheckin {
  id: string;
  status: SituacaoAdesao;
  vencimento: DataISO;
  /** Entradas por ciclo; null = livre. */
  limite: number | null;
  /** Check-ins já feitos no ciclo atual desta adesão. */
  usadas: number;
}

export type ConferenciaCheckin =
  | { ok: true; adesaoId: string; restam: number | null }
  | { ok: false; motivo: MotivoSemCheckin; adesaoId: string | null };

/**
 * Confere a entrada contra os planos de acesso do aluno na unidade. Vale o primeiro plano em dia e
 * com entrada sobrando; sem nenhum, explica o motivo mais útil (vencido antes de limite).
 */
export function conferirCheckin(
  adesoes: readonly AdesaoParaCheckin[],
  hoje: DataISO,
): ConferenciaCheckin {
  const vivas = adesoes.filter((a) => a.status !== 'cancelada');
  if (vivas.length === 0) return { ok: false, motivo: 'sem_plano', adesaoId: null };
  const emDia = vivas.filter((a) => situacaoDaAdesao(a.status, a.vencimento, hoje) === 'ativa');
  if (emDia.length === 0) return { ok: false, motivo: 'plano_vencido', adesaoId: vivas[0]!.id };
  const comVaga = emDia.find((a) => a.limite === null || a.usadas < a.limite);
  if (!comVaga) return { ok: false, motivo: 'limite_do_ciclo', adesaoId: emDia[0]!.id };
  return {
    ok: true,
    adesaoId: comVaga.id,
    restam: comVaga.limite === null ? null : comVaga.limite - comVaga.usadas - 1,
  };
}

/** O ciclo em que os check-ins contam para o limite (o mesmo ciclo da mensalidade). */
export const cicloDoCheckin = cicloDaAdesao;

export const checkinSchema = z.object({
  unidadeId: z.uuid(),
  clienteId: z.uuid(),
  /** Entrada fora da regra, liberada pelo balcão: o motivo fica gravado. */
  liberar: z
    .object({
      motivo: z.string().trim().min(3, { error: 'Conte o motivo em poucas palavras.' }).max(200),
    })
    .optional(),
});
export type CheckinEntrada = z.infer<typeof checkinSchema>;

export interface CheckinDetalhe {
  id: string;
  cliente: { id: string; nome: string };
  /** Hora local da entrada (HH:MM). */
  hora: string;
  origem: OrigemCheckin;
  plano: string | null;
  /** Preenchido quando o balcão liberou fora da regra. */
  liberadoMotivo: string | null;
}

export interface ResultadoCheckin {
  checkin: CheckinDetalhe;
  /** Já tinha entrado hoje: devolve o mesmo check-in. */
  repetido: boolean;
  /** Entradas que sobram no ciclo; null = livre ou liberado fora da regra. */
  restam: number | null;
}

// ─── Check-in pelo próprio aluno (QR fixo no balcão) ──────────────────────────

/** O aluno lê o QR da unidade e digita o celular do cadastro. */
export const checkinAlunoSchema = z.object({
  telefone: z
    .string()
    .transform((t) => t.replace(/\D/g, ''))
    .pipe(z.string().min(10, { error: 'Digite o celular com DDD.' }).max(13)),
});
export type CheckinAlunoEntrada = z.infer<typeof checkinAlunoSchema>;

/** O que a página do QR mostra antes de entrar. */
export interface QrDoCheckin {
  negocio: string;
  unidade: string;
}

/** Resposta para o aluno: só o primeiro nome, nada do cadastro. */
export interface CheckinDoAluno {
  primeiroNome: string;
  hora: string;
  repetido: boolean;
  restam: number | null;
}
