// Vagas das turmas (Fase 1c, A4): a reserva usada pelo balcão, pelo link e pelo bot, e o passo a
// passo do bot (A4b). Regras em packages/shared (turmas.ts, checkin.ts e turmas-bot.ts).
import {
  conferirCheckin,
  conferirReserva,
  dataLocal,
  formatarHora,
  funcoesDaConta,
  lerNumeros,
  normalizar,
  proximasAulas,
  respostaSimNao,
  TEXTO_PLANO_PARA_RESERVAR,
  TEXTO_SEM_AULAS,
  TEXTO_SEM_RESERVA,
  TEXTO_VAGA_CANCELADA,
  TEXTO_VAGA_MANTIDA,
  textoAulasDoDia,
  textoCancelarVaga,
  textoDiasDeAula,
  textoGradeSemReserva,
  textoVagaReservada,
  type AulaParaReservar,
  type AulasNaConversa,
  type ConferenciaCheckin,
  type DataISO,
  type MotivoSemReserva,
  type OrigemReserva,
  type ReservaEntrada,
  lerCicloClube,
} from '@pente-fino/shared';
import { checkinsDoCiclo } from './clube.js';
import type { Prisma } from './generated/prisma/client.js';

type Tx = Prisma.TransactionClient;
const data = (d: string) => new Date(`${d}T00:00:00Z`);
const dataTexto = (d: Date) => d.toISOString().slice(0, 10) as DataISO;

export async function temFuncaoTurmas(tx: Tx): Promise<boolean> {
  const conta = await tx.conta.findFirst({ select: { segmento: true, funcoes: true } });
  return funcoesDaConta(
    conta?.segmento,
    Array.isArray(conta?.funcoes) ? (conta.funcoes as string[]) : null,
  ).includes('turmas');
}

/** Confere o plano de acesso do aluno na unidade (check-in e reserva pelo link e pelo bot). */
export async function conferirPlanoDoAluno(
  tx: Tx,
  clienteId: string,
  unidadeId: string,
  hoje: DataISO,
): Promise<ConferenciaCheckin> {
  // O clube guarda um plano ativo por cliente; os vencidos ainda explicam o motivo.
  const adesoes = await tx.adesaoClube.findMany({
    where: { clienteId, status: { not: 'cancelada' }, itemClube: { tipo: 'acesso', unidadeId } },
    orderBy: { vencimento: 'desc' },
    include: { itemClube: { select: { limiteUsoMes: true, ciclo: true } } },
  });
  const paraConferir = [];
  for (const a of adesoes) {
    const vencimento = dataTexto(a.vencimento);
    paraConferir.push({
      id: a.id,
      status: a.status,
      vencimento,
      limite: a.itemClube.limiteUsoMes,
      usadas: await checkinsDoCiclo(tx, a.id, vencimento, lerCicloClube(a.itemClube.ciclo)),
    });
  }
  const conta = await tx.conta.findFirstOrThrow({ select: { checkinCarenciaDias: true } });
  return conferirCheckin(paraConferir, hoje, conta.checkinCarenciaDias);
}

/** A regra não deixou reservar: quem chamou mostra o texto do motivo. */
export class ErroReserva extends Error {
  constructor(readonly motivo: MotivoSemReserva | 'turma_nao_encontrada') {
    super(motivo === 'turma_nao_encontrada' ? 'Turma não encontrada.' : TEXTO_SEM_RESERVA[motivo]);
  }
}

/** Reserva a vaga de um dia. Cancelada antes, volta a valer. */
export async function reservarVagaNaTurma(
  tx: Tx,
  d: ReservaEntrada,
  origem: OrigemReserva,
  criadoPorId: string | null,
  agora = new Date(),
): Promise<{ id: string; restam: number }> {
  // Trava a turma até o fim da transação: dois alunos na última vaga não passam juntos.
  await tx.$queryRaw`SELECT id FROM turma WHERE id = ${d.turmaId}::uuid FOR UPDATE`;
  const turma = await tx.turma.findUnique({ where: { id: d.turmaId } });
  if (!turma) throw new ErroReserva('turma_nao_encontrada');
  const dia = data(d.dia);
  const existente = await tx.reservaTurma.findUnique({
    where: { turmaId_clienteId_dia: { turmaId: d.turmaId, clienteId: d.clienteId, dia } },
  });
  const ocupadas = await tx.reservaTurma.count({
    where: { turmaId: d.turmaId, dia, status: { not: 'cancelada' } },
  });
  const r = conferirReserva({
    turma,
    dia: d.dia as DataISO,
    hoje: dataLocal(agora) as DataISO,
    horaAgora: formatarHora(agora),
    ocupadas,
    jaReservou: !!existente && existente.status !== 'cancelada',
    balcao: origem === 'recepcao',
  });
  if (!r.ok) throw new ErroReserva(r.motivo);
  const reserva = existente
    ? await tx.reservaTurma.update({
        where: { id: existente.id },
        data: { status: 'reservada', origem, criadoPorId },
      })
    : await tx.reservaTurma.create({
        data: { turmaId: d.turmaId, clienteId: d.clienteId, dia, origem, criadoPorId },
      });
  return { id: reserva.id, restam: r.restam };
}

/** Aulas que ainda não começaram, dos próximos 7 dias, com as vagas e a reserva do aluno. */
export async function aulasParaReservar(
  tx: Tx,
  unidadeId: string,
  clienteId: string | null,
  agora: Date,
): Promise<(AulaParaReservar & { duracaoMin: number })[]> {
  const hoje = dataLocal(agora) as DataISO;
  const hora = formatarHora(agora);
  const turmas = await tx.turma.findMany({
    where: { unidadeId, ativa: true },
    include: { profissional: { select: { usuario: { select: { nome: true } } } } },
  });
  const dias = [...new Set(turmas.flatMap((t) => proximasAulas(t, hoje)))];
  const reservas = await tx.reservaTurma.findMany({
    where: {
      turmaId: { in: turmas.map((t) => t.id) },
      dia: { in: dias.map(data) },
      status: { not: 'cancelada' },
    },
    select: { id: true, turmaId: true, dia: true, clienteId: true },
  });
  return turmas
    .flatMap((t) =>
      proximasAulas(t, hoje)
        .filter((dia) => dia > hoje || t.horaInicio > hora)
        .map((dia) => {
          const daAula = reservas.filter((r) => r.turmaId === t.id && dataTexto(r.dia) === dia);
          return {
            turmaId: t.id,
            nome: t.nome,
            instrutor: t.profissional?.usuario.nome.split(' ')[0] ?? null,
            dia,
            horaInicio: t.horaInicio,
            duracaoMin: t.duracaoMin,
            restam: Math.max(0, t.vagas - daAula.length),
            minhaReservaId:
              (clienteId && daAula.find((r) => r.clienteId === clienteId)?.id) || null,
          };
        }),
    )
    .sort((a, b) => (a.dia + a.horaInicio).localeCompare(b.dia + b.horaInicio));
}

export interface PassoDasAulas {
  respostas: string[];
  /** null = terminou. */
  aulas: AulasNaConversa | null;
  voltarAoMenu: boolean;
}

/** Um passo da conversa; `estado` null começa pela lista de dias. */
export async function passoDasAulas(
  tx: Tx,
  estado: AulasNaConversa | null,
  entrada: string,
  d: { unidadeId: string; clienteId: string; agora: Date; simulacao?: boolean },
): Promise<PassoDasAulas> {
  const hoje = dataLocal(d.agora) as DataISO;
  const fim = (respostas: string[], voltarAoMenu = false): PassoDasAulas => ({
    respostas,
    aulas: null,
    voltarAoMenu,
  });
  if (!(await temFuncaoTurmas(tx))) return fim([TEXTO_SEM_AULAS], true);
  const aulas = await aulasParaReservar(tx, d.unidadeId, d.clienteId || null, d.agora);
  if (!aulas.length) return fim([TEXTO_SEM_AULAS], true);
  const mostrarDias = (antes: string[] = []): PassoDasAulas => ({
    respostas: [...antes, textoDiasDeAula(aulas, hoje)],
    aulas: { passo: 'dia', opcoes: [...new Set(aulas.map((a) => a.dia))], dia: null, erros: 0 },
    voltarAoMenu: false,
  });

  // Conferido a cada passo: o plano pode vencer ou esgotar no meio da conversa. O simulador do
  // painel não tem aluno e mostra o caminho de quem está em dia.
  const plano = d.simulacao
    ? null
    : d.clienteId
      ? await conferirPlanoDoAluno(tx, d.clienteId, d.unidadeId, hoje)
      : ({ ok: false, motivo: 'sem_plano' } as const);
  const semReserva = plano && !plano.ok ? TEXTO_PLANO_PARA_RESERVAR[plano.motivo] : null;

  if (!estado) {
    // Sem plano em dia, mas com vaga marcada (pelo balcão): ainda consegue cancelar.
    if (semReserva && !aulas.some((a) => a.minhaReservaId)) {
      const turmas = await tx.turma.findMany({
        where: { unidadeId: d.unidadeId, ativa: true },
        orderBy: [{ horaInicio: 'asc' }, { nome: 'asc' }],
      });
      return fim([textoGradeSemReserva(turmas, semReserva)]);
    }
    return mostrarDias();
  }

  const texto = normalizar(entrada);
  if (['menu', 'inicio'].includes(texto)) return fim([], true);
  const numeros = lerNumeros(entrada);
  const n = numeros.length === 1 ? numeros[0]! : null;
  const voltar = n === 0 || texto === 'voltar';
  const naoServiu = (): PassoDasAulas =>
    estado.erros >= 1
      ? fim([], true)
      : {
          respostas: ['Não entendi. Responda só o número da opção, ou 0 para voltar.'],
          aulas: { ...estado, erros: estado.erros + 1 },
          voltarAoMenu: false,
        };

  if (estado.passo === 'cancelar') {
    // "cancelar" aqui é sim: respostaSimNao lê a palavra como desistência.
    const sim = n ?? (texto.startsWith('cancel') ? 1 : respostaSimNao(texto));
    if (voltar || sim === 2 || sim === 0) return fim([TEXTO_VAGA_MANTIDA]);
    if (sim !== 1) return naoServiu();
    if (!d.simulacao) {
      // Só a vaga do próprio aluno e só de aula que ainda não começou (está em `aulas`).
      const minha = aulas.find((a) => a.minhaReservaId === estado.opcoes[0]);
      if (!minha) return fim(['Esta aula já começou ou a vaga não está mais reservada.']);
      await tx.reservaTurma.update({
        where: { id: minha.minhaReservaId! },
        data: { status: 'cancelada' },
      });
    }
    return fim([TEXTO_VAGA_CANCELADA]);
  }

  if (estado.passo === 'dia') {
    if (voltar) return fim([], true);
    const dia = n ? estado.opcoes[n - 1] : undefined;
    if (!dia) return naoServiu();
    const doDia = aulas.filter((a) => a.dia === dia);
    if (!doDia.length) return mostrarDias(['As aulas deste dia já começaram.']);
    return {
      respostas: [textoAulasDoDia(doDia, hoje)],
      aulas: { passo: 'aula', opcoes: doDia.map((a) => a.turmaId), dia, erros: 0 },
      voltarAoMenu: false,
    };
  }

  if (voltar) return mostrarDias();
  const turmaId = n ? estado.opcoes[n - 1] : undefined;
  if (!turmaId || !estado.dia) return naoServiu();
  const escolhida = aulas.find((a) => a.turmaId === turmaId && a.dia === estado.dia);
  if (!escolhida) return mostrarDias([TEXTO_SEM_RESERVA.aula_passou]);
  if (escolhida.minhaReservaId)
    return {
      respostas: [textoCancelarVaga(escolhida, hoje)],
      aulas: { passo: 'cancelar', opcoes: [escolhida.minhaReservaId], dia: estado.dia, erros: 0 },
      voltarAoMenu: false,
    };
  if (semReserva) return fim([`Para reservar a vaga por aqui: ${semReserva}`]);
  if (d.simulacao) return fim([textoVagaReservada(escolhida, hoje)]);
  try {
    await reservarVagaNaTurma(
      tx,
      { turmaId, clienteId: d.clienteId, dia: estado.dia },
      'bot',
      null,
      d.agora,
    );
  } catch (e) {
    if (e instanceof ErroReserva) return mostrarDias([e.message]);
    throw e;
  }
  return fim([textoVagaReservada(escolhida, hoje)]);
}
