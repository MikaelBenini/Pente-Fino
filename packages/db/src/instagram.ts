import type { PrismaClient } from './generated/prisma/client.js';

/**
 * Webhook do Instagram (ADR 0026): chega com o id da conta do Instagram. A transação declara o
 * id (app.instagram_conta) e enxerga só aquela conexão, para descobrir a conta; o resto do
 * trabalho é dentro da conta (naConta), como no WhatsApp.
 */
export function conexaoDoInstagram(prisma: PrismaClient, igUsuarioId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.instagram_conta', ${igUsuarioId}, true)`;
    return tx.instagramConexao.findUnique({
      where: { igUsuarioId },
      select: { id: true, contaId: true, unidadeId: true },
    });
  });
}
