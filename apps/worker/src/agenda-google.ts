// Agenda Google (ADR 0030): deixa o calendário do Pente Fino, na conta Google de quem atende, igual
// à agenda do sistema e, se a pessoa ligou, traz os períodos ocupados dela como bloqueio.
import {
  avisarAgendaGoogleCaiu,
  avisarMudancaNoGoogle,
  cancelarPeloGoogle,
  chaveDaConta,
  contaParada,
  contasParaAvisos,
  decifrar,
  ErroAgenda,
  lembretesDoAgendamento,
  naConta,
  remarcarPeloGoogle,
  vagaDe,
  type PrismaClient,
} from '@pente-fino/db';
import {
  ErroGoogle,
  type EventoGoogle,
  type ProvedorAgendaGoogle,
} from '@pente-fino/google-agenda';
import {
  APAGADOS_DE_UMA_VEZ,
  avisoDaMudancaNoGoogle,
  CONFERIR_GOOGLE_MIN,
  dataLocal,
  DESFAZER_MOVER_S,
  diferencaDaAgenda,
  diferencaDosOcupados,
  DIAS_NO_GOOGLE,
  eventoDoHorario,
  idDoEvento,
  LER_OCUPADO_MIN,
  marcaDoEvento,
  mexidosNoGoogle,
  mudancaNoGoogle,
  MOTIVO_GOOGLE,
  type EventoDaAgenda,
  type MudancaNoGoogle,
  type TrabalhoNotificacao,
  type TrabalhoWhatsappEntrada,
} from '@pente-fino/shared';

/** Mudanças por pessoa em cada passada: uma agenda cheia não segura a das outras. */
const POR_PASSADA = 100;

export interface TrabalhoNaFila {
  dados: TrabalhoWhatsappEntrada;
  atrasoMs: number;
  jobId: string;
}

export interface DependenciasAgendaGoogle {
  prisma: PrismaClient;
  provedor: ProvedorAgendaGoogle;
  chavePlataforma: Buffer;
  avisar: (n: TrabalhoNotificacao[]) => Promise<unknown>;
  /** Lembretes, aviso ao cliente e lista de espera (fila do WhatsApp). */
  whatsapp: (t: TrabalhoNaFila[]) => Promise<unknown>;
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
  const querido = dados.horarios.map((h) =>
    eventoDoHorario({
      id: h.id,
      inicio: h.inicio,
      fim: h.fim,
      cliente: h.cliente?.nome ?? null,
      servicos: h.comanda?.itens.flatMap((i) => i.servico?.nome ?? []) ?? [],
      unidade: h.unidade.nome,
    }),
  );
  const idDoAgendamento = new Map(dados.horarios.map((h) => [idDoEvento(h.id), h.id]));
  const falta = diferencaDaAgenda(querido, c.eventos, agora);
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
  // Só o que já estava lá igual a aqui: o que acabou de mudar vai agora e se confere na próxima.
  const enviados = new Map(c.eventos.map((e) => [e.eventoId, e.marca]));
  const iguais = querido.filter((e) => enviados.get(e.id) === marcaDoEvento(e));
  const conferir =
    !!c.calendarioId &&
    iguais.length > 0 &&
    (!c.conferidaEm || agora.getTime() - c.conferidaEm.getTime() >= CONFERIR_GOOGLE_MIN * 60_000);
  // Nada a fazer: nenhuma chamada ao Google (a passada é de minuto em minuto).
  if (c.calendarioId && !mudancas && !lerOcupado && !conferir) return;

  // Chamadas ao Google sempre fora da transação: a rede não segura conexão do banco.
  const g = d.provedor;
  const acesso = await g.acesso(
    decifrar(c.tokenCifrado, chaveDaConta(d.chavePlataforma, contaId, 'google-agenda')),
  );
  let calendarioId = c.calendarioId;
  if (!calendarioId) {
    calendarioId = await g.criarCalendario(acesso, `Pente Fino · ${dados.conta}`);
    await naConta(d.prisma, contaId, (tx) =>
      tx.agendaGoogle.updateMany({
        where: { id: c.id },
        data: { calendarioId, conferidaEm: agora },
      }),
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
    if (conferir) {
      const la = await g.listarEventos(acesso, cal, agora, ate);
      const mudancas: { e: EventoDaAgenda; m: MudancaNoGoogle }[] = [];
      for (const e of mexidosNoGoogle(iguais, la).slice(0, POR_PASSADA)) {
        // Fora da lista: apagado, ou movido para fora do período. O Google diz qual dos dois.
        const agoraLa = la.find((x) => x.id === e.id) ?? (await g.buscarEvento(acesso, cal, e.id));
        mudancas.push({ e, m: mudancaNoGoogle(e, agoraLa, agora) });
      }
      const voltam = await aplicarMudancas(d, contaId, c, mudancas, idDoAgendamento, agora);
      for (const e of voltam) await enviar(e, false);
      await naConta(d.prisma, contaId, (tx) =>
        tx.agendaGoogle.updateMany({ where: { id: c.id }, data: { conferidaEm: agora } }),
      );
    }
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

/**
 * O que a pessoa mudou no Google vale aqui: mover remarca e apagar cancela, com as conferências da
 * Agenda. Devolve os eventos que precisam voltar ao horário do sistema. Cada mudança na própria
 * transação: uma recusada não desfaz as outras.
 */
async function aplicarMudancas(
  d: DependenciasAgendaGoogle,
  contaId: string,
  conexao: { id: string; usuarioId: string; conferidaEm: Date | null },
  mudancas: { e: EventoDaAgenda; m: MudancaNoGoogle }[],
  idDoAgendamento: ReadonlyMap<string, string>,
  agora: Date,
): Promise<EventoDaAgenda[]> {
  if (!mudancas.length) return [];
  const todos = mudancas.map((x) => x.e);
  // Primeira leitura (mudança antiga, de antes de valer) e conta só para consulta: só acerta lá.
  if (!conexao.conferidaEm || (await naConta(d.prisma, contaId, (tx) => contaParada(tx, agora))))
    return todos;
  const avisar = async (aviso: { titulo: string; texto: string }, chave: string) => {
    const n = await naConta(d.prisma, contaId, (tx) =>
      avisarMudancaNoGoogle(
        tx,
        contaId,
        conexao.usuarioId,
        aviso,
        `${chave}:${agora.toISOString()}`,
      ),
    );
    if (n.length) await d.avisar(n);
  };
  const apagados = mudancas.filter((x) => x.m.tipo === 'cancelar').length;
  const engano = apagados > APAGADOS_DE_UMA_VEZ;
  if (engano)
    await avisar(
      {
        titulo: 'Nenhum horário foi cancelado',
        texto: `Você apagou ${apagados} horários de uma vez no Google. Por segurança, todos voltaram. Para cancelar vários, use a Agenda do sistema.`,
      },
      conexao.id,
    );
  const voltam: EventoDaAgenda[] = [];
  for (const { e, m } of mudancas) {
    const agendamentoId = idDoAgendamento.get(e.id)!;
    let feito: MudancaNoGoogle = m;
    if (m.tipo === 'cancelar' && engano) feito = { tipo: 'voltar', motivo: null };
    else if (m.tipo !== 'voltar')
      try {
        await d.whatsapp(await gravar(d, contaId, conexao.usuarioId, agendamentoId, m, agora));
      } catch (erro) {
        if (!(erro instanceof ErroAgenda)) throw erro;
        feito = { tipo: 'voltar', motivo: erro.message };
      }
    if (feito.tipo === 'voltar') voltam.push(e);
    const aviso = avisoDaMudancaNoGoogle(e, feito);
    if (aviso) await avisar(aviso, e.id);
  }
  return voltam;
}

/** Remarca ou cancela e devolve o que vai para a fila: cliente, lembretes e lista de espera. */
function gravar(
  d: DependenciasAgendaGoogle,
  contaId: string,
  usuarioId: string,
  agendamentoId: string,
  m: Exclude<MudancaNoGoogle, { tipo: 'voltar' }>,
  agora: Date,
): Promise<TrabalhoNaFila[]> {
  const selo = agora.getTime();
  return naConta(d.prisma, contaId, async (tx) => {
    const vaga = (a: Parameters<typeof vagaDe>[1]): TrabalhoNaFila => ({
      dados: vagaDe(contaId, a),
      atrasoMs: 0,
      jobId: `vaga_${a.profissionalId}_${a.inicio.getTime()}_${selo}`,
    });
    if (m.tipo === 'cancelar')
      return [
        vaga(await cancelarPeloGoogle(tx, agendamentoId, usuarioId)),
        {
          dados: { tipo: 'horario_cancelado', contaId, agendamentoId },
          atrasoMs: 0,
          jobId: `horario_cancelado_${agendamentoId}`,
        },
      ];
    const r = await remarcarPeloGoogle(tx, agendamentoId, m.inicio, usuarioId);
    return [
      vaga({ unidadeId: r.unidadeId, ...r.antes }),
      {
        dados: {
          tipo: 'horario_mudou',
          contaId,
          agendamentoId,
          inicio: m.inicio.toISOString(),
          profissionalId: r.antes.profissionalId,
          mudouHorario: true,
        },
        atrasoMs: (DESFAZER_MOVER_S + 5) * 1000,
        jobId: `horario_mudou_${agendamentoId}_${selo}`,
      },
      ...(await lembretesDoAgendamento(tx, contaId, agendamentoId, agora)),
    ];
  });
}
