// Instagram adicional (ADR 0026), I1 parte 2: renova todo dia o token que está perto de vencer
// (ele dura 60 dias) e avisa o dono quando a Meta não aceita mais o token.
import {
  avisarInstagramCaiu,
  chaveDaConta,
  cifrar,
  contasParaAvisos,
  decifrar,
  naConta,
  type PrismaClient,
} from '@pente-fino/db';
import { ErroInstagram, type ProvedorInstagram } from '@pente-fino/instagram';
import { deveRenovarTokenInstagram, type TrabalhoNotificacao } from '@pente-fino/shared';

export interface ResultadoTokensInstagram {
  renovados: number;
  recusados: number;
  /** A Meta pediu para esperar: a rotina parou e tenta de novo amanhã. */
  limite: boolean;
}

export async function renovarTokensDoInstagram(
  prisma: PrismaClient,
  d: {
    provedor: ProvedorInstagram;
    chavePlataforma: Buffer;
    agora: Date;
    avisar: (n: TrabalhoNotificacao[]) => Promise<unknown>;
    log: (texto: string) => void;
  },
): Promise<ResultadoTokensInstagram> {
  const r: ResultadoTokensInstagram = { renovados: 0, recusados: 0, limite: false };
  for (const contaId of await contasParaAvisos(prisma)) {
    const conexoes = await naConta(prisma, contaId, (tx) =>
      tx.instagramConexao.findMany({
        where: { status: 'conectado' },
        select: {
          id: true,
          unidadeId: true,
          usuario: true,
          tokenCifrado: true,
          tokenDesde: true,
          tokenExpiraEm: true,
        },
      }),
    );
    const chave = chaveDaConta(d.chavePlataforma, contaId, 'instagram');
    for (const c of conexoes) {
      if (!deveRenovarTokenInstagram({ ...c, agora: d.agora })) continue;
      const token = decifrar(c.tokenCifrado, chave);
      // Chamada à Meta fora da transação: a rede não segura conexão do banco.
      try {
        const novo = await d.provedor.renovarToken(token, d.agora);
        await naConta(prisma, contaId, (tx) =>
          tx.instagramConexao.update({
            where: { id: c.id },
            data: {
              tokenCifrado: cifrar(novo.token, chave),
              tokenExpiraEm: novo.expiraEm,
              tokenDesde: d.agora,
            },
          }),
        );
        r.renovados++;
        continue;
      } catch (e) {
        if (!(e instanceof ErroInstagram)) throw e;
        if (e.limite) return { ...r, limite: true };
      }
      // Não renovou: o token do login unificado não se renova por aqui, mas segue valendo. Só
      // desconecta se a Meta recusar o token de vez.
      try {
        await d.provedor.conta(token);
      } catch (e) {
        if (!(e instanceof ErroInstagram)) throw e;
        if (e.limite) return { ...r, limite: true };
        if (!e.tokenRecusado) {
          d.log(`@${c.usuario}: a Meta não respondeu agora (${e.message}).`);
          continue;
        }
        const notificacoes = await naConta(prisma, contaId, async (tx) => {
          await tx.instagramConexao.update({
            where: { id: c.id },
            data: { status: 'desconectado' },
          });
          return avisarInstagramCaiu(tx, contaId, c);
        });
        if (notificacoes.length) await d.avisar(notificacoes);
        r.recusados++;
      }
    }
  }
  return r;
}
