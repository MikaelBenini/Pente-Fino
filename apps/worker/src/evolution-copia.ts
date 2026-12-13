// A Evolution API guarda uma cópia das mensagens para reenviar o que não chegou ao destino. Ela segue
// o prazo das conversas (ADR 0029): 90 dias para todos, ou o prazo menor que a unidade escolheu.
import { criarPrisma, type PrazoDaCopia, type PrismaClient } from '@pente-fino/db';
import { DIAS_GUARDA } from '@pente-fino/shared';

const LOTE = 2_000;
interface Opcoes {
  agora?: Date;
  lote?: number;
}

export function conectarEvolution(url: string | undefined): PrismaClient | null {
  return url ? criarPrisma(url) : null;
}

/** Apaga em lotes o que passou de `horas` nos números cujo nome casa com um dos padrões (LIKE). */
async function apagar(
  evolution: PrismaClient,
  padroes: string[],
  horas: number,
  opcoes: Opcoes,
): Promise<number> {
  const corte = Math.floor((opcoes.agora ?? new Date()).getTime() / 1000) - horas * 3600;
  const lote = opcoes.lote ?? LOTE;
  let total = 0;
  for (;;) {
    // O histórico de leitura (MessageUpdate) e a mídia saem junto, pela chave estrangeira.
    const n = await evolution.$executeRaw`
      DELETE FROM evolution_api."Message" WHERE id IN (
        SELECT m.id FROM evolution_api."Message" m
        JOIN evolution_api."Instance" i ON i.id = m."instanceId"
        WHERE i.name LIKE ANY(${padroes}::text[]) AND m."messageTimestamp" < ${corte}::int
        LIMIT ${lote}::int)`;
    total += n;
    if (n < lote) return total;
  }
}

/** Os números com prazo menor, cada um com o seu. */
export async function apagarCopiaNoPrazo(
  evolution: PrismaClient,
  prazos: PrazoDaCopia[],
  opcoes: Opcoes = {},
): Promise<number> {
  let total = 0;
  for (const horas of new Set(prazos.map((p) => p.horas)))
    total += await apagar(
      evolution,
      prazos.filter((p) => p.horas === horas).map((p) => p.instancia),
      horas,
      opcoes,
    );
  return total;
}

/**
 * O prazo de todas as contas. Vale para todo número do sistema (`instanciaDaUnidade`), até o que
 * ficou na Evolution depois de a conexão sair daqui.
 */
export const apagarCopiaAntiga = (evolution: PrismaClient, opcoes: Opcoes = {}): Promise<number> =>
  apagar(evolution, ['pf-%'], DIAS_GUARDA * 24, opcoes);
