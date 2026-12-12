// Pedido de exclusão de dados que a Meta manda (ADR 0026, I5): apaga as conversas do Direct da
// pessoa em todas as contas. Se o id for o de uma conta conectada, apaga o token e avisa o dono.
import { randomBytes } from 'node:crypto';
import {
  contatoInstagram,
  type PedidoExclusaoPublico,
  type TrabalhoNotificacao,
} from '@pente-fino/shared';
import { avisarInstagramCaiu, contasParaAvisos } from './central-avisos.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// 32 letras: cada byte (mod 32) sem viés.
const novoCodigo = () => [...randomBytes(20)].map((b) => LETRAS[b % 32]).join('');

/** Abre o pedido e devolve o código; a Meta repetindo a chamada recebe o mesmo. */
export async function abrirPedidoDeExclusao(prisma: PrismaClient, metaId: string): Promise<string> {
  const p = await prisma.pedidoExclusaoInstagram.upsert({
    where: { metaId },
    create: { metaId, codigo: novoCodigo() },
    update: {},
    select: { codigo: true },
  });
  return p.codigo;
}

export async function pedidoDeExclusao(
  prisma: PrismaClient,
  codigo: string,
): Promise<PedidoExclusaoPublico | null> {
  const p = await prisma.pedidoExclusaoInstagram.findUnique({ where: { codigo } });
  return (
    p && {
      codigo: p.codigo,
      recebidoEm: p.criadoEm.toISOString(),
      concluidoEm: p.concluidoEm?.toISOString() ?? null,
      encontrou: p.encontrou,
    }
  );
}

/** Conclui os pedidos abertos. Cair no meio não perde nada: o pedido segue aberto e recomeça. */
export async function concluirPedidosDeExclusao(
  prisma: PrismaClient,
  d: {
    /** O que fica no lugar do token da conexão apagada (cifrado com a chave da conta). */
    tokenVazio: (contaId: string) => string;
    avisar: (n: TrabalhoNotificacao[]) => Promise<unknown>;
    agora?: Date;
  },
): Promise<number> {
  const abertos = await prisma.pedidoExclusaoInstagram.findMany({
    where: { concluidoEm: null, metaId: { not: null } },
    orderBy: { criadoEm: 'asc' },
    take: 100,
  });
  if (!abertos.length) return 0;
  const contas = await contasParaAvisos(prisma);
  for (const p of abertos) {
    const metaId = p.metaId!;
    const telefone = contatoInstagram(metaId);
    for (const contaId of contas) {
      const r = await naConta(prisma, contaId, async (tx) => {
        const doContato = { canal: 'instagram', telefone };
        const mensagens = await tx.mensagem.deleteMany({ where: doContato });
        const conversas = await tx.botSessao.deleteMany({ where: doContato });
        const c = await tx.instagramConexao.findUnique({ where: { igUsuarioId: metaId } });
        if (c)
          await tx.instagramConexao.update({
            where: { id: c.id },
            data: {
              status: 'desconectado',
              tokenCifrado: d.tokenVazio(contaId),
              tokenExpiraEm: null,
            },
          });
        const achou = mensagens.count + conversas.count > 0 || c !== null;
        // Marca junto com a exclusão: se parar depois, o resultado não se perde.
        if (achou)
          await tx.pedidoExclusaoInstagram.update({
            where: { id: p.id },
            data: { encontrou: true },
          });
        return c?.status === 'conectado' ? avisarInstagramCaiu(tx, contaId, c) : [];
      });
      if (r.length) await d.avisar(r);
    }
    // O id da pessoa também sai: o pedido concluído guarda só o código e as datas.
    await prisma.pedidoExclusaoInstagram.update({
      where: { id: p.id },
      data: { concluidoEm: d.agora ?? new Date(), metaId: null },
    });
  }
  return abertos.length;
}
