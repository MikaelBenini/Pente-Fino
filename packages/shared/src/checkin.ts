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
  | {
      ok: true;
      adesaoId: string;
      restam: number | null;
      /** Entrou na tolerância depois do vencimento: o dia em que venceu (para a recepção cobrar). */
      vencidaEm: DataISO | null;
    }
  | { ok: false; motivo: MotivoSemCheckin; adesaoId: string | null };

/** Dias de tolerância depois do vencimento em que o aluno ainda entra (Fase 1c, A5). */
export const CARENCIA_MAXIMA_DIAS = 15;

export const carenciaCheckinSchema = z.object({
  carenciaDias: z
    .number()
    .int()
    .min(0)
    .max(CARENCIA_MAXIMA_DIAS, { error: `No máximo ${CARENCIA_MAXIMA_DIAS} dias.` }),
});

const somarDiasData = (dia: DataISO, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) as DataISO;

/**
 * Confere a entrada contra os planos de acesso do aluno na unidade. Vale o primeiro plano em dia e
 * com entrada sobrando; sem nenhum, explica o motivo mais útil (vencido antes de limite). Com
 * tolerância (`carenciaDias`, escolha do dono), a mensalidade vencida há menos dias ainda entra,
 * e a resposta traz o dia em que venceu para a recepção cobrar.
 */
export function conferirCheckin(
  adesoes: readonly AdesaoParaCheckin[],
  hoje: DataISO,
  carenciaDias = 0,
): ConferenciaCheckin {
  const vivas = adesoes.filter((a) => a.status !== 'cancelada');
  if (vivas.length === 0) return { ok: false, motivo: 'sem_plano', adesaoId: null };
  const valendo = vivas.filter(
    (a) =>
      situacaoDaAdesao(a.status, a.vencimento, hoje) === 'ativa' ||
      (a.status === 'ativa' && hoje < somarDiasData(a.vencimento, carenciaDias)),
  );
  if (valendo.length === 0) return { ok: false, motivo: 'plano_vencido', adesaoId: vivas[0]!.id };
  const comVaga = valendo.find((a) => a.limite === null || a.usadas < a.limite);
  if (!comVaga) return { ok: false, motivo: 'limite_do_ciclo', adesaoId: valendo[0]!.id };
  return {
    ok: true,
    adesaoId: comVaga.id,
    restam: comVaga.limite === null ? null : comVaga.limite - comVaga.usadas - 1,
    vencidaEm: hoje >= comVaga.vencimento ? comVaga.vencimento : null,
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
  /** Entrou na tolerância: o dia em que a mensalidade venceu. */
  vencidaEm: DataISO | null;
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
  /** Entrou na tolerância: o dia em que a mensalidade venceu (o aluno vê para pagar). */
  vencidaEm: DataISO | null;
}

// ─── Frequência (Fase 1c, A3) ────────────────────────────────────────────────

export interface FrequenciaDoAluno {
  /** Entradas nos últimos 30 dias (contando hoje). */
  ultimos30: number;
  /** Média por semana nas últimas 4 semanas, com uma casa (ex.: 2,5). */
  porSemana: number;
  /** Entradas por semana, da mais antiga à desta semana (8 semanas de 7 dias até hoje). */
  semanas: number[];
  ultimaEntrada: DataISO | null;
  diasSemVir: number | null;
}

const diaNum = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

/** Frequência a partir dos dias de check-in (um por dia e unidade; dias repetidos contam uma vez). */
export function frequenciaDoAluno(dias: readonly DataISO[], hoje: DataISO): FrequenciaDoAluno {
  const h = diaNum(hoje);
  const unicos = [...new Set(dias)].map(diaNum).filter((d) => d <= h);
  const semanas = Array.from({ length: 8 }, (_, i) => {
    const fim = h - (7 - i) * 7;
    return unicos.filter((d) => d > fim - 7 && d <= fim).length;
  });
  const ultima = unicos.length ? Math.max(...unicos) : null;
  const ultimas4 = semanas.slice(4).reduce((s, n) => s + n, 0);
  return {
    ultimos30: unicos.filter((d) => d > h - 30).length,
    porSemana: Math.round((ultimas4 / 4) * 10) / 10,
    semanas,
    ultimaEntrada:
      ultima === null
        ? null
        : (new Date(ultima * 86_400_000).toISOString().slice(0, 10) as DataISO),
    diasSemVir: ultima === null ? null : h - ultima,
  };
}
