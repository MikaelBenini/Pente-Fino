// Apaga as conversas no prazo de cada unidade (ADR 0029). Roda com a rotina dos avisos, a cada 15
// minutos, e na limpeza diária. O prazo padrão (90 dias) é da limpeza de sempre.
import {
  cortesDaGuarda,
  DIAS_GUARDA,
  horasDaCopia,
  LOTE_LIMPEZA,
  variantesTelefone,
  type SessaoBot,
} from '@pente-fino/shared';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';
import { instanciaDaUnidade } from './bot.js';
import { naConta } from './index.js';

type Tx = Prisma.TransactionClient;

/** Apaga a conversa inteira de um contato na unidade: mensagens e sessão. */
export async function apagarConversaDoContato(
  tx: Tx,
  d: { unidadeId: string; telefones: string[] },
): Promise<number> {
  const onde = { unidadeId: d.unidadeId, telefone: { in: d.telefones } };
  const { count } = await tx.mensagem.deleteMany({ where: onde });
  await tx.botSessao.deleteMany({ where: onde });
  return count;
}

export async function apagarConversasVencidas(
  prisma: PrismaClient,
  contaId: string,
  opcoes: { agora?: Date; lote?: number } = {},
): Promise<{ mensagens: number; conversas: number }> {
  const agora = opcoes.agora ?? new Date();
  const lote = opcoes.lote ?? LOTE_LIMPEZA;
  const total = { mensagens: 0, conversas: 0 };
  // Tela de agendamento vencida (ADR 0039): guarda o telefone e o que o cliente escolheu.
  await naConta(prisma, contaId, (tx) =>
    tx.telaAgendamento.deleteMany({ where: { venceEm: { lte: agora } } }),
  );
  const unidades = await naConta(prisma, contaId, (tx) =>
    tx.unidade.findMany({
      where: { conversasDias: { lt: DIAS_GUARDA } },
      select: { id: true, conversasDias: true },
    }),
  );
  if (!unidades.length) return total;
  // A conversa da equipe com o assistente do negócio não é conversa de cliente.
  const equipe = await naConta(prisma, contaId, async (tx) =>
    (
      await tx.assistenteEquipe.findMany({
        where: { telefone: { not: null } },
        select: { telefone: true },
      })
    ).flatMap((a) => variantesTelefone(a.telefone!)),
  );
  const telefone = { notIn: equipe };

  for (const u of unidades) {
    const { antesDe, paradaDesde } = cortesDaGuarda(u.conversasDias, agora);
    for (;;) {
      const n = await naConta(prisma, contaId, async (tx) => {
        const l = await tx.mensagem.findMany({
          where: { unidadeId: u.id, telefone, criadoEm: { lt: antesDe } },
          select: { id: true },
          take: lote,
        });
        return (await tx.mensagem.deleteMany({ where: { id: { in: l.map((m) => m.id) } } })).count;
      });
      total.mensagens += n;
      if (n < lote) break;
    }
    await naConta(prisma, contaId, async (tx) => {
      const sessoes = await tx.botSessao.findMany({
        where: { unidadeId: u.id, telefone, atualizadoEm: { lt: paradaDesde ?? antesDe } },
        select: {
          id: true,
          telefone: true,
          atendenteDesde: true,
          sessao: true,
          atualizadoEm: true,
        },
      });
      const comEquipe = new Set(
        sessoes
          .filter(
            (s) =>
              s.atualizadoEm >= antesDe &&
              (s.atendenteDesde ||
                (s.sessao as unknown as Partial<SessaoBot> | null)?.comAtendente === true),
          )
          .map((s) => s.telefone),
      );
      if (paradaDesde) {
        const conversas = await tx.mensagem.groupBy({
          by: ['telefone'],
          where: { unidadeId: u.id, telefone },
          _max: { criadoEm: true },
        });
        const paradas = conversas
          .filter((c) => c._max.criadoEm! < paradaDesde && !comEquipe.has(c.telefone))
          .map((c) => c.telefone);
        total.mensagens += (
          await tx.mensagem.deleteMany({
            where: {
              unidadeId: u.id,
              telefone: { in: paradas },
              // Chegou mensagem entre a leitura e agora: fica para a próxima volta.
              criadoEm: { lt: paradaDesde },
              // Ainda na fila (segurada de madrugada): sai do banco depois de ir.
              status: { not: 'pendente' },
            },
          })
        ).count;
      }
      total.conversas += (
        await tx.botSessao.deleteMany({
          where: {
            id: { in: sessoes.filter((s) => !comEquipe.has(s.telefone)).map((s) => s.id) },
            atualizadoEm: { lt: paradaDesde ?? antesDe },
          },
        })
      ).count;
    });
  }
  return total;
}

export interface PrazoDaCopia {
  instancia: string;
  horas: number;
}

/** Números com prazo menor que os 90 dias de todos para a cópia das mensagens na Evolution. */
export async function prazosDaCopia(
  prisma: PrismaClient,
  contaId: string,
): Promise<PrazoDaCopia[]> {
  const unidades = await naConta(prisma, contaId, (tx) =>
    tx.unidade.findMany({
      where: { OR: [{ conversasDias: { lt: DIAS_GUARDA } }, { botEtiquetaId: { not: null } }] },
      select: {
        id: true,
        conversasDias: true,
        botEtiquetaId: true,
        botConexao: { select: { instancia: true, provedor: true } },
      },
    }),
  );
  return unidades.map((u) => ({
    // Na API oficial, o que houver de cópia na Evolution é de antes, com o nome da unidade.
    instancia:
      u.botConexao && u.botConexao.provedor !== 'oficial'
        ? u.botConexao.instancia
        : instanciaDaUnidade(u.id),
    horas: horasDaCopia(u.conversasDias, u.botEtiquetaId !== null),
  }));
}
