// Agenda Google (ADR 0030): deixa o calendário do Pente Fino, na conta Google de quem atende, igual
// à agenda do sistema e, se a pessoa ligou, traz os períodos ocupados dela como bloqueio.
import {
  avisarAgendaGoogleCaiu,
  chaveDaConta,
  contasParaAvisos,
  decifrar,
  naConta,
  type PrismaClient,
} from '@pente-fino/db';
import {
  ErroGoogle,
  type EventoGoogle,
  type ProvedorAgendaGoogle,
} from '@pente-fino/google-agenda';
import {
  dataLocal,
  diferencaDaAgenda,
  diferencaDosOcupados,
  DIAS_NO_GOOGLE,
  eventoDoHorario,
  LER_OCUPADO_MIN,
  marcaDoEvento,
  MOTIVO_GOOGLE,
  type TrabalhoNotificacao,
} from '@pente-fino/shared';

/** Mudanças por pessoa em cada passada: uma agenda cheia não segura a das outras. */
const POR_PASSADA = 100;

export interface DependenciasAgendaGoogle {
  prisma: PrismaClient;
  provedor: ProvedorAgendaGoogle;
  chavePlataforma: Buffer;
  avisar: (n: TrabalhoNotificacao[]) => Promise<unknown>;
  log: (texto: string) => void;
  agora?: Date;
}

/** Uma passada por todas as contas. Uma pessoa com problema não para as outras. */
export async function sincronizarAgendas(d: DependenciasAgendaGoogle): Promise<string> {
  let certas = 0;
  let falhas = 0;
  for (const contaId of await contasParaAvisos(d.prisma)) {
    const conexoes = await naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogle.findMany({ where: { status: 'conectado' }, select: { id: true } }),
    );
    for (const c of conexoes)
      if (await sincronizarAgenda(d, contaId, c.id)) certas++;
      else falhas++;
  }
  return `${certas} agendas em dia${falhas ? `, ${falhas} com falha` : ''}`;
}

export async function sincronizarAgenda(
  d: DependenciasAgendaGoogle,
  contaId: string,
  conexaoId: string,
): Promise<boolean> {
  const agora = d.agora ?? new Date();
  const gravar = (data: object) =>
    naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogle.updateMany({ where: { id: conexaoId }, data }),
    );
  try {
    await passada(d, contaId, conexaoId, agora);
    await gravar({ sincronizadaEm: agora, erro: null });
    return true;
  } catch (e) {
    const texto = (e as Error).message.slice(0, 200);
    d.log(`agenda ${conexaoId}: ${texto}`);
    if (e instanceof ErroGoogle && e.motivo === 'acessoRecusado') {
      const n = await naConta(d.prisma, contaId, (tx) =>
        avisarAgendaGoogleCaiu(tx, contaId, conexaoId),
      );
      if (n.length) await d.avisar(n);
    } else await gravar({ erro: texto });
    return false;
  }
}

async function passada(
  d: DependenciasAgendaGoogle,
  contaId: string,
  conexaoId: string,
  agora: Date,
): Promise<void> {
  const ate = new Date(agora.getTime() + DIAS_NO_GOOGLE * 86_400_000);
  const dados = await naConta(d.prisma, contaId, async (tx) => {
    const c = await tx.agendaGoogle.findUnique({
      where: { id: conexaoId },
      include: { eventos: { select: { eventoId: true, marca: true, fim: true } } },
    });
    if (!c || c.status !== 'conectado') return null;
    const conta = await tx.conta.findFirstOrThrow({ select: { nome: true } });
    // Quem saiu da equipe fica sem profissional ativo: os horários futuros saem do Google dele.
    const profissionais = await tx.profissional.findMany({
      where: { usuarioId: c.usuarioId, ativo: true },
      select: { id: true },
    });
    const horarios = await tx.agendamento.findMany({
      where: {
        profissionalId: { in: profissionais.map((p) => p.id) },
        status: { notIn: ['cancelado', 'falta'] },
        fim: { gt: agora },
        inicio: { lt: ate },
      },
      orderBy: { inicio: 'asc' },
      select: {
        id: true,
        inicio: true,
        fim: true,
        unidade: { select: { nome: true } },
        cliente: { select: { nome: true } },
        comanda: {
          select: {
            itens: { where: { tipo: 'servico' }, select: { servico: { select: { nome: true } } } },
          },
        },
      },
    });
    return { c, conta: conta.nome, profissionais: profissionais.map((p) => p.id), horarios };
  });
  if (!dados) return;
  const { c, profissionais } = dados;
  const falta = diferencaDaAgenda(
    dados.horarios.map((h) =>
      eventoDoHorario({
        id: h.id,
        inicio: h.inicio,
        fim: h.fim,
        cliente: h.cliente?.nome ?? null,
        servicos: h.comanda?.itens.flatMap((i) => i.servico?.nome ?? []) ?? [],
        unidade: h.unidade.nome,
      }),
    ),
    c.eventos,
    agora,
  );
  if (falta.esquecer.length)
    await naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogleEvento.deleteMany({
        where: { agendaGoogleId: c.id, eventoId: { in: falta.esquecer } },
      }),
    );
  const lerOcupado =
    c.ocupar &&
    c.podeOcupar &&
    profissionais.length > 0 &&
    (!c.ocupadoLidoEm || agora.getTime() - c.ocupadoLidoEm.getTime() >= LER_OCUPADO_MIN * 60_000);
  const mudancas = falta.criar.length + falta.mudar.length + falta.apagar.length;
  // Nada a fazer: nenhuma chamada ao Google (a passada é de minuto em minuto).
  if (c.calendarioId && !mudancas && !lerOcupado) return;

  // Chamadas ao Google sempre fora da transação: a rede não segura conexão do banco.
  const g = d.provedor;
  const acesso = await g.acesso(
    decifrar(c.tokenCifrado, chaveDaConta(d.chavePlataforma, contaId, 'google-agenda')),
  );
  let calendarioId = c.calendarioId;
  if (!calendarioId) {
    calendarioId = await g.criarCalendario(acesso, `Pente Fino · ${dados.conta}`);
    await naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogle.updateMany({ where: { id: c.id }, data: { calendarioId } }),
    );
  }
  const cal = calendarioId;
  /** Grava o evento por qualquer caminho: novo, repetido (caiu no meio) ou apagado lá pela pessoa. */
  const enviar = async (e: EventoGoogle, novo: boolean) => {
    const [primeiro, outro, trocar] = novo
      ? (['criarEvento', 'mudarEvento', 'jaExiste'] as const)
      : (['mudarEvento', 'criarEvento', 'naoEncontrado'] as const);
    try {
      await g[primeiro](acesso, cal, e);
    } catch (erro) {
      if (!(erro instanceof ErroGoogle) || erro.motivo !== trocar) throw erro;
      await g[outro](acesso, cal, e);
    }
    const dadosDoEvento = { marca: marcaDoEvento(e), fim: e.fim };
    await naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogleEvento.upsert({
        where: { agendaGoogleId_eventoId: { agendaGoogleId: c.id, eventoId: e.id } },
        create: { agendaGoogleId: c.id, eventoId: e.id, ...dadosDoEvento },
        update: dadosDoEvento,
      }),
    );
  };
  let restam = POR_PASSADA;
  try {
    for (const eventoId of falta.apagar) {
      if (restam-- <= 0) break;
      await g.apagarEvento(acesso, cal, eventoId).catch((e: unknown) => {
        // A pessoa já tinha apagado.
        if (!(e instanceof ErroGoogle) || e.motivo !== 'naoEncontrado') throw e;
      });
      await naConta(d.prisma, contaId, (tx) =>
        tx.agendaGoogleEvento.deleteMany({ where: { agendaGoogleId: c.id, eventoId } }),
      );
    }
    for (const e of falta.mudar) if (restam-- > 0) await enviar(e, false);
    for (const e of falta.criar) if (restam-- > 0) await enviar(e, true);
  } catch (e) {
    // O calendário sumiu (a pessoa apagou no Google): a próxima passada cria outro com tudo.
    if (e instanceof ErroGoogle && e.motivo === 'naoEncontrado')
      await naConta(d.prisma, contaId, async (tx) => {
        await tx.agendaGoogle.updateMany({ where: { id: c.id }, data: { calendarioId: null } });
        await tx.agendaGoogleEvento.deleteMany({ where: { agendaGoogleId: c.id } });
      });
    throw e;
  }
  if (!lerOcupado) return;

  // Desde o começo do dia: o compromisso em andamento não muda de início a cada leitura.
  const de = new Date(`${dataLocal(agora)}T00:00:00-03:00`);
  const ocupados = await g.ocupados(acesso, de, ate);
  await naConta(d.prisma, contaId, async (tx) => {
    // Desligou ou desconectou enquanto o Google respondia: não volta nada.
    const { count } = await tx.agendaGoogle.updateMany({
      where: { id: c.id, ocupar: true },
      data: { ocupadoLidoEm: agora },
    });
    if (!count) return;
    for (const profissionalId of profissionais) {
      const atuais = await tx.bloqueioAgenda.findMany({
        where: { profissionalId, doGoogle: true, fim: { gt: de } },
        select: { id: true, inicio: true, fim: true },
      });
      const b = diferencaDosOcupados(ocupados, atuais);
      if (b.apagar.length) await tx.bloqueioAgenda.deleteMany({ where: { id: { in: b.apagar } } });
      if (b.criar.length)
        await tx.bloqueioAgenda.createMany({
          data: b.criar.map((p) => ({
            profissionalId,
            inicio: p.inicio,
            fim: p.fim,
            motivo: MOTIVO_GOOGLE,
            doGoogle: true,
          })),
        });
    }
  });
}
