// Reservar a vaga da turma pela conversa (Fase 1c, A4b): dia, aula e pronto. As regras são as do
// link (conferirReserva, plano em dia); aqui ficam só o passo a passo e os textos.
import { rotuloDoDia } from './agendar-bot.js';
import { DIAS_SEMANA } from './turmas.js';

export interface AulasNaConversa {
  passo: 'dia' | 'aula' | 'cancelar';
  /** O que cada número da última lista quer dizer: dias, turmas ou a reserva a cancelar. */
  opcoes: string[];
  dia: string | null;
  erros: number;
}

export interface AulaParaReservar {
  turmaId: string;
  nome: string;
  instrutor: string | null;
  dia: string;
  horaInicio: string;
  restam: number;
  minhaReservaId: string | null;
}

const lista = (itens: readonly string[]) => itens.map((t, i) => `${i + 1}. ${t}`).join('\n');

const vagas = (a: AulaParaReservar) =>
  a.minhaReservaId
    ? 'você já tem vaga ✅'
    : a.restam === 0
      ? 'lotada'
      : a.restam === 1
        ? '1 vaga'
        : `${a.restam} vagas`;

const aula = (a: AulaParaReservar) =>
  `${a.horaInicio} · ${a.nome}${a.instrutor ? ` com ${a.instrutor}` : ''}`;

const quando = (a: AulaParaReservar, hoje: string) =>
  `${a.nome}, ${rotuloDoDia(a.dia, hoje)}, às ${a.horaInicio}`;

export function textoDiasDeAula(aulas: readonly AulaParaReservar[], hoje: string): string {
  const dias = [...new Set(aulas.map((a) => a.dia))];
  const minhas = aulas.filter((a) => a.minhaReservaId);
  return [
    ...(minhas.length ? ['Suas vagas:', ...minhas.map((a) => `• ${quando(a, hoje)}`), ''] : []),
    'Para qual dia você quer ver as aulas?',
    '',
    lista(dias.map((d) => rotuloDoDia(d, hoje))),
    '',
    'Responda o número do dia, ou 0 para voltar ao menu.',
  ].join('\n');
}

export function textoAulasDoDia(doDia: readonly AulaParaReservar[], hoje: string): string {
  return [
    `Aulas de ${rotuloDoDia(doDia[0]!.dia, hoje).toLowerCase()}:`,
    '',
    lista(doDia.map((a) => `${aula(a)} (${vagas(a)})`)),
    '',
    doDia.some((a) => a.minhaReservaId)
      ? 'Responda o número da aula para reservar (ou para cancelar a que você já tem), ou 0 para escolher outro dia.'
      : 'Responda o número da aula para reservar, ou 0 para escolher outro dia.',
  ].join('\n');
}

export const textoVagaReservada = (a: AulaParaReservar, hoje: string) =>
  `Vaga reservada! ✅\n${quando(a, hoje)}.\n\nSe não puder vir, abra as aulas de novo e cancele: a vaga fica para outra pessoa.`;

export const textoCancelarVaga = (a: AulaParaReservar, hoje: string) =>
  `Você já tem vaga em ${quando(a, hoje)}.\n\n1. Cancelar a vaga\n2. Manter`;

export const TEXTO_VAGA_CANCELADA = 'Vaga cancelada. Quando quiser, é só abrir as aulas de novo.';
export const TEXTO_VAGA_MANTIDA = 'Combinado, a sua vaga continua reservada.';
export const TEXTO_SEM_AULAS = 'Não há aulas abertas para reservar nos próximos dias.';

/** Quem ainda não tem o plano em dia vê a grade e o motivo, sem reservar. */
export function textoGradeSemReserva(
  turmas: readonly { nome: string; horaInicio: string; diasSemana: readonly number[] }[],
  motivo: string,
): string {
  return [
    'Nossas turmas:',
    ...turmas.map(
      (t) =>
        `• ${t.nome}: ${t.diasSemana.map((d) => DIAS_SEMANA[d]).join(', ')}, às ${t.horaInicio}`,
    ),
    '',
    `Para reservar a vaga por aqui: ${motivo}`,
  ].join('\n');
}

/** O motivo de conferirCheckin dito ao próprio aluno. */
export const TEXTO_PLANO_PARA_RESERVAR = {
  sem_plano: 'é preciso ter um plano ativo nesta unidade. Responda ATENDENTE para saber mais.',
  plano_vencido: 'a sua mensalidade está vencida. Responda ATENDENTE para acertar.',
  limite_do_ciclo:
    'você já usou todas as entradas do plano neste mês. Responda ATENDENTE se precisar de ajuda.',
} as const;
