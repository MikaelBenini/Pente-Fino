// Privacidade das conversas (pedido do dono em 13/12/2026, ADR 0029): por quanto tempo a conversa
// fica guardada em cada unidade e se quem escreve vira cliente sozinho.
import { z } from 'zod';
import { DIAS_GUARDA } from './limpeza.js';

/**
 * "Não apagar" (pedido do dono em 18/12/2026): o negócio que quer o histórico inteiro guarda a
 * conversa sem prazo. É um número de dias (100 anos) para as contas de corte continuarem certas.
 * Só o texto fica: a cópia da Evolution segue nos 90 dias, e a tela abre as últimas mensagens.
 */
export const GUARDA_SEMPRE = 36_500;

/** Dias de guarda que o dono pode escolher; 0 = não guardar. O padrão é 90 dias. */
export const GUARDAS_DAS_CONVERSAS = [GUARDA_SEMPRE, DIAS_GUARDA, 30, 7, 0] as const;

/** Guarda mais que os 90 dias de todos: a limpeza geral não apaga a conversa desta unidade. */
export const guardaAlemDoPadrao = (dias: number): boolean => dias > DIAS_GUARDA;

export const NOME_GUARDA: Readonly<Record<number, string>> = {
  [GUARDA_SEMPRE]: 'Não apagar',
  90: 'Guardar por 90 dias',
  30: 'Apagar depois de 30 dias',
  7: 'Apagar depois de 7 dias',
  0: 'Não guardar depois da conversa',
};

/** Sem guardar, a conversa sai depois deste tempo sem mensagem nova. */
export const PARADA_SEM_GUARDAR_MIN = 60;
/** Sem guardar, nada passa deste tempo, nem a conversa que ficou com a equipe. */
export const MAXIMO_SEM_GUARDAR_H = 24;
/** A Evolution usa a cópia dela para reenviar o que não chegou: menos que isto, o reenvio falha. */
const COPIA_MINIMA_H = 24;

/**
 * Horas que a cópia da Evolution fica: o prazo que a unidade escolheu. Sem guardar, ou com o bot por
 * etiqueta (há conversa pessoal no número), só o mínimo do reenvio.
 */
export const horasDaCopia = (dias: number, porEtiqueta: boolean): number =>
  porEtiqueta || dias === 0 ? COPIA_MINIMA_H : Math.min(dias, DIAS_GUARDA) * 24;

export const privacidadeConversasSchema = z.object({
  dias: z
    .number()
    .int()
    .refine((d) => (GUARDAS_DAS_CONVERSAS as readonly number[]).includes(d), {
      error: 'Escolha um dos prazos da lista.',
    }),
  salvarContatos: z.boolean(),
});
export type PrivacidadeConversas = z.infer<typeof privacidadeConversasSchema>;

/**
 * O que sai agora: mensagem de antes de `antesDe` sai sempre; `paradaDesde` (só sem guardar) tira
 * a conversa inteira que está sem mensagem nova desde então e não está com a equipe.
 */
export function cortesDaGuarda(
  dias: number,
  agora: Date,
): { antesDe: Date; paradaDesde: Date | null } {
  const menos = (ms: number) => new Date(agora.getTime() - ms);
  return dias === 0
    ? {
        antesDe: menos(MAXIMO_SEM_GUARDAR_H * 3_600_000),
        paradaDesde: menos(PARADA_SEM_GUARDAR_MIN * 60_000),
      }
    : { antesDe: menos(dias * 86_400_000), paradaDesde: null };
}

/** Sem a conversa, o bot não sabe com quem já falou: lembrete, pesquisa e convites não saem. */
export const automaticasDesligadas = (dias: number): boolean => dias === 0;
