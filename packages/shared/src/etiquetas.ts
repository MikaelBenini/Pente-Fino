// Etiquetas de cliente (pedido do dono em 13/12/2026, ADR 0028): marcam o cliente, dizem a quem o
// bot responde (por unidade) e podem ter um fluxo próprio.
import { z } from 'zod';
import { lerNumeros, respostaSimNao } from './agendar-bot.js';
import { normalizar, type SessaoBot } from './bot.js';

/** Por conta: mais que isto ninguém acha na lista. */
export const MAXIMO_ETIQUETAS = 30;

export interface Etiqueta {
  id: string;
  nome: string;
}

export interface EtiquetaDetalhe extends Etiqueta {
  /** Quantos clientes têm a etiqueta. */
  clientes: number;
  /** Unidades em que o bot só responde a quem tem esta etiqueta. */
  unidades: string[];
  /** Tem fluxo próprio (rascunho ou publicado). */
  temFluxo: boolean;
}

export const etiquetaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(1, { error: 'Dê um nome para a etiqueta.' })
    .max(30, { error: 'Nome muito longo (até 30 letras).' })
    .transform((v) => v.replace(/\s+/g, ' ')),
});
export type EtiquetaEntrada = z.infer<typeof etiquetaSchema>;

const idEtiqueta = z.uuid({ error: 'Etiqueta inválida.' });

export const etiquetasDoClienteSchema = z.object({
  etiquetaIds: z.array(idEtiqueta).max(MAXIMO_ETIQUETAS),
});
export type EtiquetasDoClienteEntrada = z.infer<typeof etiquetasDoClienteSchema>;

/** Quem o bot responde na unidade: nulo = todos. */
export const quemRespondeSchema = z.object({ etiquetaId: idEtiqueta.nullable() });
export type QuemRespondeEntrada = z.infer<typeof quemRespondeSchema>;

const SESSAO_MS = 30 * 60_000;

/**
 * Com o bot só para uma etiqueta, quem não a tem ainda é atendido quando responde a algo que o
 * próprio sistema mandou (lembrete, oferta da lista de espera, pesquisa), quando está no meio da
 * troca de horário que começou no lembrete e quando pede SAIR ou RECEBER: senão, o "1 para
 * confirmar" ficaria sem efeito e ninguém conseguiria parar os avisos.
 */
export function atendeSemEtiqueta(sessao: SessaoBot | null, entrada: string, agora: Date): boolean {
  const texto = normalizar(entrada);
  if (texto === 'sair' || texto === 'receber' || texto === 'receber lembretes') return true;
  if (!sessao || sessao.comAtendente) return false;
  if (sessao.pesquisa?.passo === 'comentario') return true;
  const escolheu = lerNumeros(entrada).length === 1 || respostaSimNao(texto) !== null;
  if (sessao.lembrete || sessao.oferta || sessao.pesquisa) return escolheu;
  return !!sessao.agenda && agora.getTime() - Date.parse(sessao.ultimaEm) < SESSAO_MS;
}
