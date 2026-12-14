// O dono cancela a assinatura deste negócio (ADR 0037): a cobrança para na hora, o sistema segue
// até o fim do período já pago e, depois, os dados ficam guardados por 90 dias. Até lá dá para
// desfazer. Regra pura; quem fala com o Asaas e grava é a API.
import { z } from 'zod';
import type { StatusFatura } from './assinatura.js';
import { DIAS_CONTA_PARADA } from './limpeza.js';
import type { StatusConta } from './situacao-conta.js';

export const MOTIVOS_CANCELAMENTO = [
  'caro',
  'uso_pouco',
  'falta_funcao',
  'outro_sistema',
  'fechou',
  'outro',
] as const;
export type MotivoCancelamento = (typeof MOTIVOS_CANCELAMENTO)[number];
export const NOME_MOTIVO_CANCELAMENTO: Readonly<Record<MotivoCancelamento, string>> = {
  caro: 'Está caro para mim',
  uso_pouco: 'Uso pouco',
  falta_funcao: 'Faltou alguma função',
  outro_sistema: 'Vou usar outro sistema',
  fechou: 'O negócio fechou ou mudou de dono',
  outro: 'Outro motivo',
};

export const cancelarAssinaturaSchema = z.object({
  motivo: z.enum(MOTIVOS_CANCELAMENTO, { error: 'Escolha o motivo.' }),
  detalhe: z.string().trim().max(300).optional(),
});
export type CancelarAssinaturaEntrada = z.infer<typeof cancelarAssinaturaSchema>;

/** Como o motivo fica guardado (os cancelamentos da administração agrupam por ele). */
export const textoDoMotivo = (d: CancelarAssinaturaEntrada) =>
  `${NOME_MOTIVO_CANCELAMENTO[d.motivo]}${d.detalhe ? `: ${d.detalhe}` : ''}`;

/** Direito de arrependimento (Código de Defesa do Consumidor, art. 49). */
export const DIAS_ARREPENDIMENTO = 7;

const somarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface ContaParaCancelar {
  status: StatusConta;
  /** Assinatura viva no Asaas. */
  cobrancaAutomatica: boolean;
  /** Último dia de uso de um cancelamento já pedido. */
  cancelaEm: string | null;
  cortesiaAte: string | null;
  faturas: readonly { status: StatusFatura; periodoFim: string; pagaEm: string | null }[];
}

export type PlanoDoCancelamento =
  | { pode: false; motivo: string }
  | {
      pode: true;
      /**
       * teste: assinou e ainda não pagou, volta ao teste como estava;
       * agendado: usa até `ate` (inclusive); agora: não há período pago pela frente.
       */
      tipo: 'teste' | 'agendado' | 'agora';
      ate: string | null;
      /** Quando os dados são apagados (null no teste: vale o prazo do teste). */
      apagaEm: string | null;
      /** Primeira contratação paga há até 7 dias: pode pedir o dinheiro de volta. */
      arrependimento: boolean;
    };

/** O que acontece se o dono cancelar hoje. */
export function planejarCancelamento(c: ContaParaCancelar, hoje: string): PlanoDoCancelamento {
  if (c.status === 'cancelada') return { pode: false, motivo: 'A assinatura já foi cancelada.' };
  if (c.status === 'suspensa')
    return { pode: false, motivo: 'A conta está suspensa: para cancelar, fale com o suporte.' };
  if (c.cancelaEm) return { pode: false, motivo: 'O cancelamento já está marcado.' };
  const pagas = c.faturas.filter((f) => f.status === 'paga');
  if (c.status === 'teste' && pagas.length === 0)
    return c.cobrancaAutomatica
      ? { pode: true, tipo: 'teste', ate: null, apagaEm: null, arrependimento: false }
      : { pode: false, motivo: 'O teste grátis não cobra nada: não há o que cancelar.' };
  const fim = [...pagas.map((f) => f.periodoFim), ...(c.cortesiaAte ? [c.cortesiaAte] : [])]
    .sort()
    .at(-1);
  const agendado = fim !== undefined && fim >= hoje;
  const primeira = pagas.length === 1 ? pagas[0]!.pagaEm : null;
  return {
    pode: true,
    tipo: agendado ? 'agendado' : 'agora',
    ate: agendado ? fim : null,
    // A conta vira "cancelada" no dia seguinte ao último de uso.
    apagaEm: somarDias(agendado ? somarDias(fim, 1) : hoje, DIAS_CONTA_PARADA),
    arrependimento:
      primeira !== null && somarDias(primeira.slice(0, 10), DIAS_ARREPENDIMENTO) >= hoje,
  };
}

/** Desfazer vale até o último dia de uso; a cobrança volta no dia seguinte a ele. */
export function desfazerCancelamento(
  c: { status: StatusConta; cancelaEm: string | null },
  hoje: string,
): { pode: true; proximaCobranca: string } | { pode: false; motivo: string } {
  if (!c.cancelaEm) return { pode: false, motivo: 'Não há cancelamento marcado.' };
  if (c.status === 'cancelada' || c.cancelaEm < hoje)
    return { pode: false, motivo: 'O período pago já terminou: para voltar, assine de novo.' };
  return { pode: true, proximaCobranca: somarDias(c.cancelaEm, 1) };
}

/** Aba Assinatura: o que a tela precisa para cancelar ou desfazer. */
export interface CancelamentoNaTela {
  /** Último dia de uso, com o cancelamento marcado; null = não há. */
  marcadoPara: string | null;
  plano: PlanoDoCancelamento;
  /** Mensalidades do clube cobradas pelo link, que também param. */
  clubeOnline: number;
}
