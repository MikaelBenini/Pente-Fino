// Mentoria financeira (Fase 3, aprovada pelo dono em 29/11/2026). Contas determinísticas, sem IA:
// sempre com a conta aberta e o aviso de que são estimativas. Dinheiro em centavos.
//
// F1 · Custo da hora: despesas fixas e de manutenção do mês (média dos últimos meses lançados; o
//      salário fixo de cada profissional já entra como despesa fixa) ÷ horas de trabalho do mês
//      (horário de cada profissional nos dias de trabalho da unidade).
// F2 · Custo real do serviço: tempo × custo da hora + comissão + produto. Preço mínimo (empata) e
//      sugerido (com a margem alvo).

/** Meses de despesa usados na média do custo da hora. */
export const MESES_BASE_CUSTO_HORA = 3;
/** Margem alvo de partida (o dono muda na tela). */
export const MARGEM_ALVO_PADRAO = 20;

export interface HorarioSemanal {
  /** 0 = domingo … 6 = sábado. */
  diaSemana: number;
  inicioMin: number;
  fimMin: number;
}

/** Minutos de trabalho de um profissional nos dias do mês (AAAA-MM-DD) em que a unidade abre. */
export function minutosDoProfissional(
  dias: readonly string[],
  horarios: readonly HorarioSemanal[],
): number {
  let total = 0;
  for (const dia of dias) {
    const semana = new Date(`${dia}T12:00:00Z`).getUTCDay();
    for (const h of horarios)
      if (h.diaSemana === semana) total += Math.max(0, h.fimMin - h.inicioMin);
  }
  return total;
}

export interface CustoDaHora {
  /** Centavos por hora; null sem horas ou sem despesa lançada. */
  porHora: number | null;
  despesasMes: number;
  horasMes: number;
  /** Quantos meses de despesa entraram na média (0 a MESES_BASE_CUSTO_HORA). */
  mesesBase: number;
  confianca: 'boa' | 'baixa' | 'sem_dados';
  /** O que falta para a conta valer (frases para a tela). */
  faltando: string[];
}

/**
 * Custo da hora. `despesasPorMes` = soma das despesas fixas e de manutenção de cada mês recente
 * que tem algum lançamento (os meses vazios não entram, para não puxar a média para baixo).
 */
export function custoDaHora(e: {
  despesasPorMes: readonly number[];
  minutosMes: number;
}): CustoDaHora {
  const meses = e.despesasPorMes.filter((v) => v > 0).slice(0, MESES_BASE_CUSTO_HORA);
  const despesasMes = meses.length
    ? Math.round(meses.reduce((s, v) => s + v, 0) / meses.length)
    : 0;
  const horasMes = Math.round((e.minutosMes / 60) * 10) / 10;
  const faltando: string[] = [];
  if (!meses.length) faltando.push('Lance as despesas fixas do mês (aluguel, luz, salários).');
  if (e.minutosMes <= 0) faltando.push('Cadastre o horário de trabalho da equipe.');
  const porHora =
    meses.length && e.minutosMes > 0 ? Math.round((despesasMes * 60) / e.minutosMes) : null;
  return {
    porHora,
    despesasMes,
    horasMes,
    mesesBase: meses.length,
    confianca:
      porHora === null ? 'sem_dados' : meses.length >= MESES_BASE_CUSTO_HORA ? 'boa' : 'baixa',
    faltando,
  };
}

/** Regra de comissão típica da equipe: percentual (pontos-base) ou valor fixo por serviço. */
export type ComissaoTipica = { percentualBp: number } | { valorFixo: number } | null;

/**
 * A comissão que a conta usa: a mediana das regras de serviço dos profissionais ativos. Com
 * regras percentuais e fixas misturadas, vale o tipo da maioria.
 */
export function comissaoTipica(
  regras: readonly ({ percentualBp: number | null; valorFixo: number | null } | null)[],
): ComissaoTipica {
  const mediana = (v: number[]) => {
    const o = [...v].sort((a, b) => a - b);
    const m = Math.floor(o.length / 2);
    return o.length % 2 ? o[m]! : Math.round((o[m - 1]! + o[m]!) / 2);
  };
  const pcts = regras.filter((r) => r?.percentualBp != null).map((r) => r!.percentualBp!);
  const fixos = regras.filter((r) => r?.valorFixo != null).map((r) => r!.valorFixo!);
  if (!pcts.length && !fixos.length) return null;
  return pcts.length >= fixos.length
    ? { percentualBp: mediana(pcts) }
    : { valorFixo: mediana(fixos) };
}

export type SituacaoServico = 'prejuizo' | 'apertado' | 'saudavel';

export const NOME_SITUACAO_SERVICO: Readonly<Record<SituacaoServico, string>> = {
  prejuizo: 'No prejuízo',
  apertado: 'Abaixo da margem',
  saudavel: 'Saudável',
};

export interface AnaliseServico {
  /** Parte do custo da hora que o tempo do serviço consome. */
  custoTempo: number;
  comissao: number;
  produto: number;
  /** Preço − comissão − produto − custo do tempo. */
  lucro: number;
  /** Lucro ÷ preço, em %, uma casa (null sem preço). */
  margemPct: number | null;
  /** Preço que empata (lucro zero); null quando a comissão sozinha come o preço inteiro. */
  precoMinimo: number | null;
  /** Preço com a margem alvo; null quando comissão + margem passam de 100%. */
  precoSugerido: number | null;
  situacao: SituacaoServico;
}

/**
 * Custo real e preço de um serviço (F2). Sem custo da hora (falta dado), o tempo entra como zero
 * e a tela avisa. Preço com comissão percentual c e margem m: preço = (produto + tempo) ÷ (1 − c − m).
 */
export function analisarServico(e: {
  preco: number;
  duracaoMin: number;
  produto: number;
  custoHora: number | null;
  comissao: ComissaoTipica;
  margemAlvoPct: number;
}): AnaliseServico {
  const custoTempo = e.custoHora ? Math.round((e.duracaoMin * e.custoHora) / 60) : 0;
  const produto = Math.max(0, e.produto);
  const base = custoTempo + produto;
  // Tudo em pontos-base inteiros: 1 − 0,4 − 0,2 em número quebrado arredonda errado.
  const bp = e.comissao && 'percentualBp' in e.comissao ? e.comissao.percentualBp : 0;
  const fixo = e.comissao && 'valorFixo' in e.comissao ? e.comissao.valorFixo : 0;
  const comissao = Math.round((e.preco * bp) / 10_000) + fixo;
  const lucro = e.preco - comissao - produto - custoTempo;
  const margemBp = Math.round(Math.min(95, Math.max(0, e.margemAlvoPct)) * 100);
  const precoCom = (mBp: number) => {
    const resto = 10_000 - bp - mBp;
    return resto > 0 ? Math.ceil(((base + fixo) * 10_000) / resto) : null;
  };
  const precoSugerido = precoCom(margemBp);
  const margemPct = e.preco > 0 ? Math.round((lucro / e.preco) * 1000) / 10 : null;
  return {
    custoTempo,
    comissao,
    produto,
    lucro,
    margemPct,
    precoMinimo: precoCom(0),
    precoSugerido,
    situacao: lucro < 0 ? 'prejuizo' : (margemPct ?? 0) < e.margemAlvoPct ? 'apertado' : 'saudavel',
  };
}

/** Um serviço como a API entrega para a tela calcular com a margem que o dono escolher. */
export interface ServicoParaMentoria {
  id: string;
  nome: string;
  duracaoMin: number;
  /** Preço de tabela vigente na unidade (centavos); null sem preço. */
  preco: number | null;
  produto: number;
  /** Quantas vezes saiu nas comandas fechadas dos últimos 3 meses. */
  vendidos: number;
}

export interface DadosMentoriaPrecos {
  unidadeId: string;
  custoHora: CustoDaHora;
  comissao: ComissaoTipica;
  servicos: ServicoParaMentoria[];
}
