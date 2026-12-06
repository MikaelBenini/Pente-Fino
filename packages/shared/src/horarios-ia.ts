// Horários livres que o assistente com IA mostra (auditoria de 06/12/2026: a IA disse que não havia
// vaga das 14h às 16h porque a ferramenta devolvia só os 16 primeiros horários do dia, todos de
// manhã). A faixa pedida pelo cliente é aplicada antes de limitar a lista, e o resultado diz quantos
// horários existem para a IA nunca afirmar "sem vaga" com base numa lista cortada.

/** Quantos horários vão para a IA de uma vez (o resto ela pede com uma faixa menor). */
export const HORARIOS_IA_MAXIMO = 16;

/** "HH:MM" válido (00:00 a 23:59). */
export const HORA_IA = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface FaixaDeHorarios {
  /** Primeiro horário aceito, "HH:MM" local (inclusive). Nulo = desde a abertura. */
  de: string | null;
  /**
   * Fim do período, "HH:MM" local: o início fica antes dele ("das 14h às 16h" vai até 15h45, como
   * a Agenda; auditoria de 06/12/2026). Nulo = até o fim do dia.
   */
  ate: string | null;
}

export interface HorariosParaIa<T> {
  horarios: T[];
  /** Quantos horários livres existem na faixa (todos, não só os devolvidos). */
  total: number;
  /** Há mais horários na faixa do que os devolvidos. */
  mais: boolean;
}

/**
 * Filtra os horários livres pela faixa e limita a lista. Sem caber tudo, escolhe horários
 * espalhados pela faixa (primeiro e último incluídos), nunca só os primeiros.
 */
export function horariosNaFaixaIa<T extends { hora: string }>(
  livres: T[],
  faixa: FaixaDeHorarios,
  maximo = HORARIOS_IA_MAXIMO,
): HorariosParaIa<T> {
  const naFaixa = livres
    .filter((h) => (!faixa.de || h.hora >= faixa.de) && (!faixa.ate || h.hora < faixa.ate))
    .sort((a, b) => a.hora.localeCompare(b.hora));
  const total = naFaixa.length;
  if (total <= maximo) return { horarios: naFaixa, total, mais: false };
  const escolhidos = new Set<number>();
  for (let i = 0; i < maximo; i++) escolhidos.add(Math.round((i * (total - 1)) / (maximo - 1)));
  return {
    horarios: naFaixa.filter((_, i) => escolhidos.has(i)),
    total,
    mais: true,
  };
}
