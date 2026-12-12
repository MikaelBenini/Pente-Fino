// Postagens no Instagram (ADR 0026, I4): o que o worker grava antes e depois de falar com a Meta.
// A reserva (`proxima_em` lá na frente) deixa uma passada só mexer em cada postagem, e o contêiner
// é guardado antes de publicar: cair no meio nunca publica duas vezes.
import { RESERVA_POSTAGEM_MIN, type TrabalhoNotificacao } from '@pente-fino/shared';
import { contaParada } from './assinatura.js';
import { gravarAviso } from './central-avisos.js';
import { caminhoDaFotoInstagram } from './cifra.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';

const daqui = (agora: Date, min: number) => new Date(agora.getTime() + min * 60_000);

/** O que chegou na hora, em todas as contas (só os ids; o resto é dentro da conta). */
export async function postagensNaHora(
  prisma: PrismaClient,
  agora = new Date(),
): Promise<{ contaId: string; id: string }[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.rotina', 'instagram_postagens', true)`;
    return tx.instagramPostagem.findMany({
      where: { status: { in: ['agendada', 'publicando'] }, proximaEm: { lte: agora } },
      orderBy: { proximaEm: 'asc' },
      take: 200,
      select: { contaId: true, id: true },
    });
  });
}

export interface PostagemReservada {
  id: string;
  legenda: string;
  agendadaPara: Date;
  tentativas: number;
  midiaId: string | null;
  midiaEm: Date | null;
  /** Caminhos assinados das fotos (/f/ig-...), na ordem. */
  fotos: string[];
  contaIg: string;
  tokenCifrado: string;
}

/**
 * Reserva a postagem para publicar. null: outra passada já pegou, mudou ou ainda não é hora.
 * `impedida`: não dá para publicar e o motivo é de quem usa (sem conexão, conta parada).
 */
export async function reservarPostagem(
  prisma: PrismaClient,
  contaId: string,
  id: string,
  chavePlataforma: Buffer,
  agora = new Date(),
): Promise<PostagemReservada | { impedida: string } | null> {
  return naConta(prisma, contaId, async (tx) => {
    const { count } = await tx.instagramPostagem.updateMany({
      where: { id, status: { in: ['agendada', 'publicando'] }, proximaEm: { lte: agora } },
      data: { status: 'publicando', proximaEm: daqui(agora, RESERVA_POSTAGEM_MIN) },
    });
    if (count === 0) return null;
    const p = await tx.instagramPostagem.findUniqueOrThrow({
      where: { id },
      include: { fotos: { orderBy: { ordem: 'asc' }, select: { id: true } } },
    });
    const c = await tx.instagramConexao.findUnique({ where: { unidadeId: p.unidadeId } });
    if (!c || c.status !== 'conectado')
      return { impedida: 'O Instagram desta unidade está desconectado. Conecte e tente de novo.' };
    if (await contaParada(tx, agora))
      return { impedida: 'A assinatura está parada. Regularize e tente de novo.' };
    if (p.fotos.length === 0) return { impedida: 'A postagem ficou sem foto.' };
    return {
      id: p.id,
      legenda: p.legenda,
      agendadaPara: p.agendadaPara ?? agora,
      tentativas: p.tentativas,
      midiaId: p.midiaId,
      midiaEm: p.midiaEm,
      fotos: p.fotos.map((f) => caminhoDaFotoInstagram(chavePlataforma, f.id, agora)),
      contaIg: c.igUsuarioId,
      tokenCifrado: c.tokenCifrado,
    };
  });
}

/** Contêiner criado na Meta (ou descartado, com null). */
export async function guardarMidiaDaPostagem(
  prisma: PrismaClient,
  contaId: string,
  id: string,
  midiaId: string | null,
  agora = new Date(),
): Promise<void> {
  await naConta(prisma, contaId, (tx) =>
    tx.instagramPostagem.updateMany({
      where: { id, status: 'publicando' },
      data: { midiaId, midiaEm: midiaId ? agora : null },
    }),
  );
}

/**
 * Volta para a fila. `status: 'agendada'` deixa a pessoa mudar ou apagar enquanto espera;
 * 'publicando' segura quando a Meta pode já ter recebido o pedido de publicar.
 */
export async function adiarPostagem(
  prisma: PrismaClient,
  contaId: string,
  id: string,
  d: {
    status: 'agendada' | 'publicando';
    proximaEm: Date;
    erro?: string | null;
    contarTentativa?: boolean;
  },
): Promise<void> {
  await naConta(prisma, contaId, (tx) =>
    tx.instagramPostagem.updateMany({
      where: { id, status: 'publicando' },
      data: {
        status: d.status,
        proximaEm: d.proximaEm,
        erro: d.erro ?? null,
        ...(d.contarTentativa ? { tentativas: { increment: 1 } } : {}),
      },
    }),
  );
}

export async function registrarPublicada(
  prisma: PrismaClient,
  contaId: string,
  id: string,
  d: { publicacaoId: string | null; link: string | null },
  agora = new Date(),
): Promise<void> {
  await naConta(prisma, contaId, (tx) =>
    tx.instagramPostagem.updateMany({
      where: { id, status: 'publicando' },
      data: { status: 'publicada', publicadaEm: agora, proximaEm: null, erro: null, ...d },
    }),
  );
}

/** Não saiu: guarda o motivo e avisa dono e gestor (central e celular), uma vez por tentativa. */
export async function registrarFalhaDaPostagem(
  prisma: PrismaClient,
  contaId: string,
  id: string,
  erro: string,
  agora = new Date(),
): Promise<TrabalhoNotificacao[]> {
  return naConta(prisma, contaId, async (tx) => {
    const { count } = await tx.instagramPostagem.updateMany({
      where: { id, status: 'publicando' },
      data: { status: 'falhou', erro, proximaEm: null },
    });
    if (count === 0) return [];
    const p = await tx.instagramPostagem.findUniqueOrThrow({
      where: { id },
      select: { unidadeId: true, unidade: { select: { nome: true } } },
    });
    return gravarAviso(tx, contaId, p.unidadeId, {
      tipo: 'instagram_postagem_falhou',
      titulo: `Postagem do Instagram não saiu (${p.unidade.nome})`,
      texto: erro,
      link: '/instagram?aba=postagens',
      chave: `instagram_postagem_falhou:${id}:${agora.toISOString()}`,
    });
  });
}

export const TEXTO_DESISTIU_DA_POSTAGEM =
  'Passou um dia do horário escolhido e o Instagram não liberou a publicação. Escolha outro horário.';
