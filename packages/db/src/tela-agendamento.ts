// Agendar numa tela dentro do WhatsApp (ADR 0039): guarda o que o cliente escolhe em cada tela, com
// os mesmos serviços, horários e perguntas da conversa. Marcar continua com o passo a passo do bot
// (passo "confirmar"), quando a Meta avisa que o cliente terminou.
import { randomBytes } from 'node:crypto';
import {
  agendaNova,
  conferirRespostasAgenda,
  dadosDasPerguntas,
  dadosDosDias,
  dadosDosHorarios,
  dadosDosProfissionais,
  dadosDosServicos,
  dataLocal,
  DIAS_NA_TELA,
  ehTelaAgendamento,
  formatarHora,
  formatarMoeda,
  lerRegrasAgendamento,
  perguntasDosServicos,
  respostasDaTela,
  rotuloDoDia,
  SEM_PREFERENCIA,
  servicosEscolhidos,
  umDe,
  VALIDADE_TELA_HORAS,
  variantesTelefone,
  type AgendaNaConversa,
  type TelaAgendamento as NomeDaTela,
} from '@pente-fino/shared';
import {
  horariosDoDia,
  perguntasDaConta,
  profissionaisDaUnidade,
  proximosDiasLivres,
  resumoDaEscolha,
  servicosParaAgendar,
  type DadosDaConversa,
} from './agendar-bot.js';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';
import { conexoesDaWaba } from './whatsapp-oficial.js';
import { naConta } from './index.js';

type Tx = Prisma.TransactionClient;
const json = (v: unknown) => structuredClone(v) as Prisma.InputJsonValue;

/** A Meta pede resposta em menos de 1 segundo: a busca de dias para antes disso. */
const TEMPO_DOS_DIAS_MS = 500;

/**
 * A unidade ligou a tela, ela existe na Meta e não está suspensa. A tela é só do número principal
 * (ADR 0042): no adicional, o agendamento segue pela conversa.
 */
export async function telaDaUnidade(tx: Tx, unidadeId: string, linha = ''): Promise<boolean> {
  if (linha !== '') return false;
  const o = await tx.whatsappOficial.findFirst({
    where: { unidadeId, conexao: { unidadePrincipalId: unidadeId } },
    select: { telaLigada: true, telaFlowId: true, telaProblema: true },
  });
  return !!o?.telaLigada && !!o.telaFlowId && !o.telaProblema;
}

/** Cada botão mandado tem o próprio código, que ninguém adivinha e vence sozinho. */
export async function criarTela(
  tx: Tx,
  d: { unidadeId: string; telefone: string; mensagemId: string; agora: Date },
): Promise<void> {
  await tx.telaAgendamento.create({
    data: {
      unidadeId: d.unidadeId,
      telefone: d.telefone,
      mensagemId: d.mensagemId,
      codigo: randomBytes(24).toString('base64url'),
      agenda: json(agendaNova()),
      venceEm: new Date(d.agora.getTime() + VALIDADE_TELA_HORAS * 3_600_000),
    },
  });
}

export interface PedidoDaTela {
  action: string;
  screen: string | null;
  data: Record<string, unknown>;
  codigo: string;
}
export type RespostaDaTela =
  | { screen: NomeDaTela; data: Record<string, unknown> }
  /** O cliente terminou: o WhatsApp fecha a tela e manda a mensagem de volta para a conversa. */
  | { fim: true }
  /** A tela não vale mais: o botão da conversa fica apagado, com esta frase. */
  | { vencida: string };

const VENCEU = 'Esta tela não vale mais. Escreva AGENDAR na conversa para abrir outra.';

export async function responderNaTela(
  tx: Tx,
  unidadeId: string,
  p: PedidoDaTela,
  agora = new Date(),
): Promise<RespostaDaTela> {
  const t = await tx.telaAgendamento.findUnique({ where: { codigo: p.codigo } });
  if (!t || t.unidadeId !== unidadeId || t.venceEm <= agora) return { vencida: VENCEU };
  if (t.confirmadaEm)
    // A resposta da confirmação se perdeu no caminho e o WhatsApp pediu de novo.
    return p.screen === 'CONFIRMAR' ? { fim: true } : { vencida: VENCEU };

  const u = await tx.unidade.findUniqueOrThrow({
    where: { id: unidadeId },
    select: { regrasAgendamento: true },
  });
  const d: DadosDaConversa = {
    unidadeId,
    clienteId: '',
    barbearia: '',
    link: null,
    agora,
    regras: lerRegrasAgendamento(u.regrasAgendamento),
  };
  const hoje = dataLocal(agora);
  const a = t.agenda as unknown as AgendaNaConversa;
  // O WhatsApp só chega a estas telas passando pelas de antes.
  const semDia = !a.dia && ['HORARIO', 'PERGUNTAS', 'CONFIRMAR'].includes(p.screen ?? '');
  const semHora = !a.escolha && ['PERGUNTAS', 'CONFIRMAR'].includes(p.screen ?? '');
  if (semDia || semHora) return { vencida: VENCEU };
  const servicos = await servicosParaAgendar(tx, unidadeId, hoje);
  const ir = async (
    agenda: AgendaNaConversa,
    screen: NomeDaTela,
    data: Record<string, unknown>,
    erro?: string,
  ): Promise<RespostaDaTela> => {
    await tx.telaAgendamento.update({ where: { id: t.id }, data: { agenda: json(agenda) } });
    return { screen, data: { ...data, ...(erro ? { error_message: erro } : {}) } };
  };
  const inicio = (erro?: string) =>
    ir({ ...a, servicoIds: [] }, 'SERVICOS', dadosDosServicos(servicos), erro);

  if (p.action !== 'data_exchange' || !ehTelaAgendamento(p.screen)) return inicio();

  const profissionais = await profissionaisDaUnidade(tx, unidadeId);
  const telaDosDias = (agenda: AgendaNaConversa, dias: readonly string[], erro?: string) =>
    ir(
      agenda,
      'DIA',
      dadosDosDias(dias.map((dia) => ({ dia, rotulo: rotuloDoDia(dia, hoje) }))),
      erro,
    );
  const diasLivres = (agenda: AgendaNaConversa) =>
    proximosDiasLivres(tx, agenda, d, DIAS_NA_TELA, TEMPO_DOS_DIAS_MS);
  const telaDosHorarios = async (agenda: AgendaNaConversa, erro?: string) => {
    const livres = await horariosDoDia(tx, agenda, d, agenda.dia!);
    if (!livres.length) return null;
    return ir(
      { ...agenda, escolha: null },
      'HORARIO',
      dadosDosHorarios(
        rotuloDoDia(agenda.dia!, hoje),
        livres.map((h) => ({ id: h.inicio, hora: formatarHora(h.inicio) })),
      ),
      erro,
    );
  };
  const telaDeConfirmar = async (agenda: AgendaNaConversa, erro?: string) => {
    const r = await resumoDaEscolha(tx, agenda, d);
    return ir(
      agenda,
      'CONFIRMAR',
      {
        servicos: r.servicos.join(' + '),
        quando: `${r.diaRotulo}, às ${formatarHora(r.inicio)}`,
        profissional: `Com ${r.profissional}`,
        total: formatarMoeda(r.total),
      },
      erro,
    );
  };

  switch (p.screen) {
    case 'SERVICOS': {
      const servicoIds = servicosEscolhidos(p.data, servicos);
      if (!servicoIds.length) return inicio('Escolha pelo menos um serviço.');
      const agenda: AgendaNaConversa = { ...agendaNova(), servicoIds, respostas: a.respostas };
      if (profissionais.length > 1)
        return ir(agenda, 'PROFISSIONAL', dadosDosProfissionais(profissionais));
      agenda.profissionalId = profissionais[0]?.id ?? null;
      const dias = await diasLivres(agenda);
      return dias.length
        ? telaDosDias(agenda, dias)
        : inicio('Não achei horário livre para isso. Fale com a gente pela conversa.');
    }
    case 'PROFISSIONAL': {
      const dito = umDe(p.data.profissional);
      const escolhido = profissionais.find((x) => x.id === dito);
      const repetir = (erro: string) =>
        ir(a, 'PROFISSIONAL', dadosDosProfissionais(profissionais), erro);
      if (!escolhido && dito !== SEM_PREFERENCIA) return repetir('Escolha com quem marcar.');
      const agenda = { ...a, profissionalId: escolhido?.id ?? null };
      const dias = await diasLivres(agenda);
      return dias.length
        ? telaDosDias(agenda, dias)
        : repetir('Não achei horário livre. Escolha outra pessoa ou outro serviço.');
    }
    case 'DIA': {
      const dia = umDe(p.data.dia) ?? '';
      const r = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? await telaDosHorarios({ ...a, dia }) : null;
      return r ?? telaDosDias(a, await diasDaTela(diasLivres, a, hoje), 'Escolha outro dia.');
    }
    case 'HORARIO': {
      const dito = umDe(p.data.horario);
      const livre = (await horariosDoDia(tx, a, d, a.dia!)).find((h) => h.inicio === dito);
      if (!livre)
        return (
          (await telaDosHorarios(a, 'Esse horário acabou de ser ocupado. Escolha outro.')) ??
          ir(
            a,
            'HORARIO',
            dadosDosHorarios(rotuloDoDia(a.dia!, hoje), [{ id: '-', hora: 'Sem horário' }]),
            'Esse dia acabou de lotar. Volte e escolha outro dia.',
          )
        );
      const agenda: AgendaNaConversa = { ...a, escolha: livre };
      const c = await perguntasDaConta(tx);
      const perguntas = perguntasDosServicos(c, a.servicoIds);
      return perguntas.length
        ? ir(agenda, 'PERGUNTAS', dadosDasPerguntas(c.abertura, perguntas))
        : telaDeConfirmar(agenda);
    }
    case 'PERGUNTAS': {
      const c = await perguntasDaConta(tx);
      const perguntas = perguntasDosServicos(c, a.servicoIds);
      const lidas = respostasDaTela(p.data, perguntas);
      const erro =
        'erro' in lidas
          ? lidas.erro
          : conferirRespostasAgenda(c, a.servicoIds, lidas.respostas).erros[0]?.mensagem;
      if (erro || 'erro' in lidas)
        return ir(a, 'PERGUNTAS', dadosDasPerguntas(c.abertura, perguntas), erro);
      return telaDeConfirmar({ ...a, respostas: lidas.respostas });
    }
    case 'CONFIRMAR': {
      const livre = (await horariosDoDia(tx, a, d, a.dia!)).some(
        (h) => h.inicio === a.escolha!.inicio,
      );
      if (!livre)
        return telaDeConfirmar(a, 'Esse horário acabou de ser ocupado. Volte e escolha outro.');
      await tx.telaAgendamento.update({ where: { id: t.id }, data: { confirmadaEm: agora } });
      return { fim: true };
    }
  }
}

/** O dia escolhido lotou: os outros; se nenhum sobrou, hoje (a lista da Meta nunca vai vazia). */
async function diasDaTela(
  buscar: (a: AgendaNaConversa) => Promise<string[]>,
  a: AgendaNaConversa,
  hoje: string,
) {
  const dias = await buscar(a);
  return dias.length ? dias : [hoje];
}

/**
 * O cliente terminou na tela: a escolha volta para o passo a passo no ponto de confirmar. As outras
 * telas abertas dele deixam de valer. Nulo: já foi usada ou não é deste número.
 */
export async function escolhaDaTela(
  tx: Tx,
  d: { unidadeId: string; telefone: string; codigo: string },
): Promise<AgendaNaConversa | null> {
  const telefone = { in: variantesTelefone(d.telefone) };
  const t = await tx.telaAgendamento.findFirst({
    where: {
      codigo: d.codigo,
      unidadeId: d.unidadeId,
      telefone,
      confirmadaEm: { not: null },
    },
  });
  if (!t) return null;
  await tx.telaAgendamento.deleteMany({ where: { unidadeId: d.unidadeId, telefone } });
  return { ...(t.agenda as unknown as AgendaNaConversa), passo: 'confirmar', opcoes: [], erros: 0 };
}

const TELA_SUSPENSA =
  'A Meta suspendeu a tela de agendamento por enquanto. O bot marca pela conversa até ela voltar.';

/** A Meta suspendeu ou devolveu a tela de uma unidade. */
export async function registrarSituacaoDaTela(
  prisma: PrismaClient,
  d: { wabaId: string; flowId: string; situacao: string },
): Promise<void> {
  const suspensa = ['THROTTLED', 'BLOCKED', 'DEPRECATED'].includes(d.situacao);
  if (!suspensa && d.situacao !== 'PUBLISHED') return;
  for (const c of await conexoesDaWaba(prisma, d.wabaId))
    await naConta(prisma, c.contaId, (tx) =>
      tx.whatsappOficial.updateMany({
        where: { conexaoId: c.conexaoId, telaFlowId: d.flowId },
        data: { telaProblema: suspensa ? TELA_SUSPENSA : null },
      }),
    );
}
