// Link da ficha na confirmação do agendamento (Fase 1d; pedido do dono em 28/11/2026: o cliente
// responde as perguntas padrão sozinho, sem a equipe passar o roteiro). Vale quando a função
// "Ficha e anamnese" está ligada, um serviço marcado pede a ficha (ou a ficha vale para todos) e o
// cliente não respondeu essa ficha no último ano. Reaproveita o link ainda válido.
import { DIAS_FICHA_VALIDA, DIAS_LINK_FICHA, funcoesDaConta } from '@pente-fino/shared';
import { assinarLinkFicha } from './cifra.js';
import type { Prisma } from './generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

export async function linkDaFichaDoAgendamento(
  tx: Tx,
  d: { chave: Buffer; appUrl: string; clienteId: string; servicoIds: string[]; agora: Date },
): Promise<string | null> {
  const conta = await tx.conta.findFirst({ select: { id: true, segmento: true, funcoes: true } });
  if (!conta) return null;
  const ligadas = funcoesDaConta(
    conta.segmento,
    Array.isArray(conta.funcoes) ? (conta.funcoes as string[]) : null,
  );
  if (!ligadas.includes('anamnese')) return null;
  const modelos = await tx.fichaModelo.findMany({
    where: {
      ativo: true,
      OR: [{ servicoIds: { hasSome: d.servicoIds } }, { servicoIds: { isEmpty: true } }],
    },
    orderBy: { criadoEm: 'asc' },
  });
  // A ficha pedida pelo serviço vem antes da que vale para todos.
  const modelo =
    modelos.find((m) => m.servicoIds.some((s) => d.servicoIds.includes(s))) ?? modelos[0];
  if (!modelo) return null;
  const desde = new Date(d.agora.getTime() - DIAS_FICHA_VALIDA * 86_400_000);
  const respondida = await tx.fichaCliente.findFirst({
    where: { clienteId: d.clienteId, modeloId: modelo.id, criadoEm: { gte: desde } },
    select: { id: true },
  });
  if (respondida) return null;
  const aberto = await tx.linkFicha.findFirst({
    where: {
      clienteId: d.clienteId,
      modeloId: modelo.id,
      usadoEm: null,
      expiraEm: { gt: new Date(d.agora.getTime() + 86_400_000) },
    },
    orderBy: { criadoEm: 'desc' },
  });
  const link =
    aberto ??
    (await tx.linkFicha.create({
      data: {
        clienteId: d.clienteId,
        modeloId: modelo.id,
        expiraEm: new Date(d.agora.getTime() + DIAS_LINK_FICHA * 86_400_000),
      },
    }));
  return `${d.appUrl}/ficha?t=${assinarLinkFicha(d.chave, conta.id, link.id)}`;
}
