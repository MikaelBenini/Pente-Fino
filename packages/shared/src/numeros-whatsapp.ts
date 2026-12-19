// Vários números de WhatsApp na mesma unidade (ADR 0042). O principal é a conexão que a unidade
// já tinha: por ele saem as automáticas, e as conversas dele têm a linha vazia. Cada número
// adicional tem nome e a própria linha (o id da conexão), e a conversa é única por
// (unidade, linha, telefone): o mesmo cliente em dois números são duas conversas.
import { z } from 'zod';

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
