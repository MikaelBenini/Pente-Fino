import { z } from 'zod';
import type { Licenca } from './licencas.js';
import type { PlanoConta, PrecoPlano } from './planos.js';

/**
 * Instagram adicional (ADR 0026): R$ 10,00 por mês (anual R$ 8,25) por conta do Instagram
 * conectada, igual à Agenda adicional. Incluído no Pro e no Premium (respostas do dono em
 * 11/12/2026); pagam o Agenda, o Básico e a Licença Atendimento.
 */
export const PRECO_INSTAGRAM: PrecoPlano = { mensal: 1000, anualPorMes: 825 };

/** Pro e Premium trazem o Instagram sem custo a mais (fora da Licença Atendimento, que não os tem). */
export const instagramIncluso = (plano: PlanoConta, licenca: Licenca) =>
  licenca !== 'atendimento' && (plano === 'pro' || plano === 'premium');

/** Quanto o Instagram soma por mês (centavos): contas conectadas × preço, quando não vem incluso. */
export function valorDoInstagram(
  plano: PlanoConta,
  licenca: Licenca,
  contas: number,
  periodo: keyof PrecoPlano = 'mensal',
): number {
  if (contas <= 0 || instagramIncluso(plano, licenca)) return 0;
  return contas * PRECO_INSTAGRAM[periodo];
}

/** Token colado pelo dono (gerado no painel do aplicativo na Meta). */
export const conectarInstagramSchema = z.object({
  token: z
    .string()
    .trim()
    .min(20, 'Cole o token inteiro, como a Meta mostrou.')
    .max(2000, 'Esse texto é grande demais para um token.')
    .regex(/^\S+$/, 'O token não tem espaços. Copie de novo, sem quebras de linha.'),
});
export type ConectarInstagramEntrada = z.infer<typeof conectarInstagramSchema>;

/** Como a tela vê a conta do Instagram de uma unidade (o token nunca volta). */
export interface ConexaoInstagram {
  unidadeId: string;
  unidade: string;
  conectada: {
    usuario: string;
    status: 'conectado' | 'desconectado';
    tokenExpiraEm: string | null;
    ultimoWebhookEm: string | null;
    conectadaEm: string;
  } | null;
}

/** O que a tela Configurações → Instagram mostra. */
export interface EstadoInstagram {
  /** URL de callback e se o servidor já tem a chave e o token de verificação no .env. */
  webhook: { url: string; pronto: boolean };
  unidades: ConexaoInstagram[];
}
