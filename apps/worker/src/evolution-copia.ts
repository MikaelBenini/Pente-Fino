// A Evolution API guarda uma cópia das mensagens para reenviar o que não chegou ao destino. Nas
// unidades que escolheram não guardar as conversas, ou limitar o bot por etiqueta (ADR 0029), essa
// cópia sai depois de um dia. As outras unidades não são tocadas.
import { criarPrisma, type PrismaClient } from '@pente-fino/db';
import { COPIA_DA_PONTE_H } from '@pente-fino/shared';

const LOTE = 2_000;

export function conectarEvolution(url: string | undefined): PrismaClient | null {
  return url ? criarPrisma(url) : null;
}

export async function apagarCopiaDaEvolution(
  evolution: PrismaClient,
  instancias: string[],
  opcoes: { agora?: Date; lote?: number } = {},
): Promise<number> {
  if (!instancias.length) return 0;
  const corte = Math.floor((opcoes.agora ?? new Date()).getTime() / 1000) - COPIA_DA_PONTE_H * 3600;
  const lote = opcoes.lote ?? LOTE;
  let total = 0;
  for (;;) {
    // O histórico de leitura (MessageUpdate) e a mídia saem junto, pela chave estrangeira.
    const n = await evolution.$executeRaw`
      DELETE FROM evolution_api."Message" WHERE id IN (
        SELECT m.id FROM evolution_api."Message" m
        JOIN evolution_api."Instance" i ON i.id = m."instanceId"
        WHERE i.name = ANY(${instancias}::text[]) AND m."messageTimestamp" < ${corte}::int
        LIMIT ${lote}::int)`;
    total += n;
    if (n < lote) return total;
  }
}
