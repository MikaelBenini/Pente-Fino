// Vários números de WhatsApp na mesma unidade (ADR 0042). O principal é a conexão que a unidade
// já tinha: por ele saem as automáticas, e as conversas dele têm a linha vazia. Cada número
// adicional tem nome e a própria linha (o id da conexão), e a conversa é única por
// (unidade, linha, telefone): o mesmo cliente em dois números são duas conversas.
import { z } from 'zod';
import type { ConexaoOficial } from './esquemas-bot.js';
import type { StatusConexaoWhatsapp } from './filas.js';
import type { Licenca } from './licencas.js';
import type { PrecoPlano, TabelaPrecosPlanos } from './planos.js';

/** A linha do número principal (e do Instagram, que não tem número). */
export const LINHA_PRINCIPAL = '';

/** A linha das conversas de uma conexão: vazia no principal, o id da conexão nos adicionais. */
export const linhaDaConexao = (c: { id: string; unidadePrincipalId: string | null }) =>
  c.unidadePrincipalId ? LINHA_PRINCIPAL : c.id;

/** Nome da instância de um número adicional no provedor (o principal segue `pf-<unidade>`). */
export const instanciaAdicional = (conexaoId: string) => `pf-n-${conexaoId}`;

/** Quantos números uma unidade pode ter, contando o principal (proteção contra excesso). */
export const MAXIMO_NUMEROS_POR_UNIDADE = 5;

export const nomeNumeroSchema = z
  .string({ error: 'Dê um nome ao número.' })
  .trim()
  .min(1, { error: 'Dê um nome ao número.' })
  .max(40, { error: 'Use até 40 letras no nome do número.' });

export const novoNumeroSchema = z.object({ nome: nomeNumeroSchema });
export type NovoNumeroEntrada = z.infer<typeof novoNumeroSchema>;

/** Um número da unidade, como a tela Bot → Conexão lista. */
export interface NumeroWhatsapp {
  id: string;
  nome: string;
  /** O principal: por ele saem as automáticas; não se remove (só desconecta). */
  principal: boolean;
  status: StatusConexaoWhatsapp;
  numero: string | null;
  caiuEm: string | null;
  tipo: 'qr' | 'oficial';
}

/** O estado de um número a mais, com o QR Code enquanto espera a leitura. */
export interface EstadoNumeroWhatsapp extends NumeroWhatsapp {
  qr: string | null;
  /** O provedor não respondeu ou o número já está em outro lugar. */
  erro: string | null;
  /** WhatsApp de teste (sem celular): o QR é de mentira. */
  teste: boolean;
  /** Número ligado pela API oficial da Meta: modelos, gasto e saúde dele. */
  oficial: ConexaoOficial | null;
}

export interface NumerosDaUnidade {
  unidadeId: string;
  numeros: NumeroWhatsapp[];
  maximo: number;
  /** Preço de cada número a mais no ciclo da conta (centavos por mês). */
  precoCada: number;
  ciclo: 'mensal' | 'anual';
  /** Por que não dá para pôr outro número agora (nulo: dá). */
  bloqueio: string | null;
  /**
   * A Meta disse que a empresa ainda não é verificada em algum número já ligado pela API oficial:
   * sem a verificação, ela costuma aceitar só 2 números por empresa.
   */
  metaSemVerificacao: boolean;
}

/** Por que a unidade não pode ter mais um número (nulo: pode). Regra única da API e da tela. */
export function bloqueioNovoNumero(d: {
  temPrincipal: boolean;
  quantos: number;
  cancelamentoMarcado: boolean;
}): string | null {
  if (!d.temPrincipal) return 'Conecte primeiro o número principal da unidade.';
  if (d.cancelamentoMarcado)
    return 'O cancelamento está marcado. Para pôr outro número, continue com a assinatura.';
  if (d.quantos >= MAXIMO_NUMEROS_POR_UNIDADE)
    return `Cada unidade tem até ${MAXIMO_NUMEROS_POR_UNIDADE} números de WhatsApp.`;
  return null;
}

/**
 * Número a mais na mesma unidade (decisão do dono em 18/12/2026): nas licenças com plano, o preço
 * do Instagram adicional (R$ 10,00, anual R$ 8,25); no Bot de WhatsApp, o de cada número a mais.
 */
export const PRECO_NUMERO_ADICIONAL: PrecoPlano = { mensal: 1000, anualPorMes: 825 };

/** O preço de cada número adicional na licença, pela tabela que a conta contratou. */
export const precoDoNumeroAdicional = (licenca: Licenca, tabela: TabelaPrecosPlanos): PrecoPlano =>
  licenca === 'atendimento' ? tabela.bot.numeroExtra : tabela.numeroAdicional;

/** Quanto os números adicionais somam por mês (centavos), fora do cupom, como o Instagram. */
export function valorDosNumeros(
  licenca: Licenca,
  numeros: number,
  periodo: keyof PrecoPlano,
  tabela: TabelaPrecosPlanos,
): number {
  if (numeros <= 0) return 0;
  return numeros * precoDoNumeroAdicional(licenca, tabela)[periodo];
}
