// Clientes para recuperar: nota baixa sem resolver, faltou e não voltou, sumiu. Fonte única da
// aba "Para recuperar" (Clientes) e do cartão "Para recuperar" da Saúde dos clientes (Fase 2, I8).
// Na academia (Fase 1c, A3), o check-in também é visita: o aluno que parou de entrar "sumiu".
import type { Prisma, Transacao } from '@pente-fino/db';
import {
  intervaloDeRetorno,
  lerAutomacoes,
  motivosParaRecuperar,
  NOTA_BAIXA,
  RECUPERAR_JANELA_DIAS,
  type ClienteParaRecuperar,
  type MotivoRecuperar,
} from '@pente-fino/shared';

export async function clientesParaRecuperar(
  tx: Transacao,
  porUnidade: Prisma.ComandaWhereInput &
    Prisma.AvaliacaoWhereInput &
    Prisma.AgendamentoWhereInput &
    Prisma.CheckInWhereInput,
  agora: Date,
): Promise<ClienteParaRecuperar[]> {
  const janela = new Date(agora.getTime() - RECUPERAR_JANELA_DIAS * 86_400_000);
  const conta = await tx.conta.findFirstOrThrow({ select: { automacoes: true } });
  const padraoDias = lerAutomacoes(conta.automacoes).retornoDiasPadrao;
  const [fechadas, baixas, faltas, entradas] = await Promise.all([
    tx.comanda.findMany({
      where: {
        ...porUnidade,
        status: 'fechada',
        clienteId: { not: null },
        fechadaEm: { gte: new Date(agora.getTime() - 365 * 86_400_000) },
      },
      select: {
        clienteId: true,
        fechadaEm: true,
        itens: { select: { servico: { select: { retornoDias: true } } } },
      },
      orderBy: { fechadaEm: 'desc' },
    }),
    tx.avaliacao.findMany({
      where: {
        ...porUnidade,
        status: 'respondida',
        tratadaEm: null,
        respondidaEm: { gte: janela },
        OR: [{ notaAtendimento: { lte: NOTA_BAIXA } }, { notaBarbearia: { lte: NOTA_BAIXA } }],
      },
      orderBy: { respondidaEm: 'desc' },
    }),
    tx.agendamento.findMany({
      where: {
        ...porUnidade,
        status: 'falta',
        inicio: { gte: janela },
        clienteId: { not: null },
      },
      select: { clienteId: true, inicio: true },
    }),
    tx.checkIn.findMany({
      where: { ...porUnidade, criadoEm: { gte: new Date(agora.getTime() - 365 * 86_400_000) } },
      select: { clienteId: true, criadoEm: true },
    }),
  ]);
  const visitas = new Map<string, Date[]>();
  // Retorno próprio dos serviços da última visita (fechadas vem da mais recente para a mais antiga).
  const retornos = new Map<string, (number | null)[]>();
  for (const c of fechadas)
    if (!retornos.has(c.clienteId!))
      retornos.set(
        c.clienteId!,
        c.itens.map((i) => i.servico?.retornoDias ?? null),
      );
  for (const c of fechadas)
    visitas.set(c.clienteId!, [...(visitas.get(c.clienteId!) ?? []), c.fechadaEm!]);
  for (const e of entradas)
    visitas.set(e.clienteId, [...(visitas.get(e.clienteId) ?? []), e.criadoEm]);
  const baixaPorCliente = new Map<string, (typeof baixas)[number]>();
  for (const b of baixas)
    if (!baixaPorCliente.has(b.clienteId)) baixaPorCliente.set(b.clienteId, b);
  const faltaPorCliente = new Map<string, Date>();
  for (const f of faltas) {
    const atual = faltaPorCliente.get(f.clienteId!);
    if (!atual || f.inicio > atual) faltaPorCliente.set(f.clienteId!, f.inicio);
  }
  const ids = [
    ...new Set([...visitas.keys(), ...baixaPorCliente.keys(), ...faltaPorCliente.keys()]),
  ];
  const [clientes, futuros] = await Promise.all([
    tx.cliente.findMany({
      where: { id: { in: ids } },
      select: { id: true, nome: true, telefone: true, retornoConvidadoEm: true },
    }),
    tx.agendamento.findMany({
      where: {
        clienteId: { in: ids },
        inicio: { gt: agora },
        status: { in: ['agendado', 'confirmado'] },
      },
      select: { clienteId: true },
    }),
  ]);
  const comHorario = new Set(futuros.map((f) => f.clienteId));
  const ordem: Record<MotivoRecuperar, number> = { nota_baixa: 0, faltou: 1, sumiu: 2 };
  return clientes
    .map((c): ClienteParaRecuperar => {
      const v = visitas.get(c.id) ?? [];
      const baixa = baixaPorCliente.get(c.id);
      const ultima = v.reduce<Date | null>((m, x) => (!m || x > m ? x : m), null);
      return {
        id: c.id,
        nome: c.nome,
        telefone: c.telefone,
        motivos: motivosParaRecuperar({
          visitas: v,
          padraoDias,
          retornoDosServicos: retornos.get(c.id) ?? [],
          temHorarioMarcado: comHorario.has(c.id),
          notaBaixaAberta: !!baixa,
          ultimaFalta: faltaPorCliente.get(c.id) ?? null,
          agora,
        }),
        ultimaVisita: ultima?.toISOString() ?? null,
        diasSemVir: ultima ? Math.floor((agora.getTime() - ultima.getTime()) / 86_400_000) : null,
        intervaloDias: v.length
          ? intervaloDeRetorno(v, padraoDias, retornos.get(c.id) ?? [])
          : null,
        conviteRetornoEm: c.retornoConvidadoEm?.toISOString() ?? null,
        notaBaixa: baixa
          ? {
              nota: Math.min(baixa.notaAtendimento ?? 5, baixa.notaBarbearia ?? 5),
              comentario: baixa.comentario,
              em: baixa.respondidaEm!.toISOString(),
            }
          : null,
      };
    })
    .filter((c) => c.motivos.length > 0)
    .sort(
      (a, b) =>
        ordem[a.motivos[0]!] - ordem[b.motivos[0]!] || (b.diasSemVir ?? 0) - (a.diasSemVir ?? 0),
    )
    .slice(0, 100);
}
