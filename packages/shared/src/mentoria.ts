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

// ─── F3 · Simulador do clube ─────────────────────────────────────────────────

/** Um serviço que o plano cobre, com o uso real dele no plano (para pesar a média). */
export interface ServicoDoPlano {
  servicoId: string;
  nome: string;
  /** Preço de tabela da unidade hoje (a comissão do clube é sobre ele). */
  preco: number;
  duracaoMin: number;
  produto: number;
  /** Comissão fixa que o dono definiu no plano para este serviço (null = a regra do profissional). */
  comissaoValorFixo: number | null;
  /** Vezes que saiu coberto pelo plano nos últimos 3 meses. */
  usos: number;
}

/**
 * Custo real médio de um atendimento do plano: tempo × custo da hora + comissão do clube (sobre o
 * preço de tabela, ou o fixo do plano) + produto, pesado pelo uso real de cada serviço (sem uso
 * ainda, todos pesam igual).
 */
export function custoPorAtendimentoDoPlano(
  servicos: readonly ServicoDoPlano[],
  custoHora: number | null,
  comissao: ComissaoTipica,
): number {
  if (!servicos.length) return 0;
  const totalUsos = servicos.reduce((s, x) => s + x.usos, 0);
  let soma = 0;
  for (const s of servicos) {
    const a = analisarServico({
      preco: s.preco,
      duracaoMin: s.duracaoMin,
      produto: s.produto,
      custoHora,
      comissao: s.comissaoValorFixo !== null ? { valorFixo: s.comissaoValorFixo } : comissao,
      margemAlvoPct: 0,
    });
    const peso = totalUsos > 0 ? s.usos / totalUsos : 1 / servicos.length;
    soma += (a.custoTempo + a.comissao + a.produto) * peso;
  }
  return Math.round(soma);
}

export type RiscoClube = 'seguro' | 'atencao' | 'arriscado';

export const NOME_RISCO_CLUBE: Readonly<Record<RiscoClube, string>> = {
  seguro: 'Seguro',
  atencao: 'Atenção',
  arriscado: 'Arriscado',
};

export interface SimulacaoClube {
  receitaMes: number;
  custoMes: number;
  lucroMes: number;
  /** Atendimentos por assinante no mês até a mensalidade empatar com o custo (null sem custo). */
  equilibrioUso: number | null;
  risco: RiscoClube;
  /** A explicação em uma frase, para a tela. */
  explicacao: string;
}

/**
 * Simulador do clube (F3): mensalidade × assinantes contra uso médio × assinantes × custo por
 * atendimento. Risco pelo quanto o uso chega perto do equilíbrio: até 70% seguro, até 100%
 * atenção, acima disso arriscado (cada assinante custa mais do que paga).
 */
export function simularClube(e: {
  preco: number;
  assinantes: number;
  usoMedioMes: number;
  custoPorAtendimento: number;
}): SimulacaoClube {
  const assinantes = Math.max(0, Math.round(e.assinantes));
  const uso = Math.max(0, e.usoMedioMes);
  const receitaMes = e.preco * assinantes;
  const custoMes = Math.round(uso * assinantes * e.custoPorAtendimento);
  const equilibrioUso =
    e.custoPorAtendimento > 0 ? Math.round((e.preco / e.custoPorAtendimento) * 10) / 10 : null;
  const proporcao = equilibrioUso ? uso / equilibrioUso : 0;
  const risco: RiscoClube = proporcao <= 0.7 ? 'seguro' : proporcao <= 1 ? 'atencao' : 'arriscado';
  const usoTexto = uso.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const explicacao =
    equilibrioUso === null
      ? 'Sem o custo dos atendimentos ainda: lance as despesas e o horário da equipe.'
      : risco === 'arriscado'
        ? `Cada assinante usa ${usoTexto} vezes por mês, mas a mensalidade só paga ${equilibrioUso.toLocaleString('pt-BR')}: cada um custa mais do que paga.`
        : risco === 'atencao'
          ? `O uso (${usoTexto} por mês) está perto do limite de ${equilibrioUso.toLocaleString('pt-BR')} em que a mensalidade empata. Pouca folga.`
          : `A mensalidade paga até ${equilibrioUso.toLocaleString('pt-BR')} atendimentos por mês; o uso é ${usoTexto}. Sobra folga.`;
  return {
    receitaMes,
    custoMes,
    lucroMes: receitaMes - custoMes,
    equilibrioUso,
    risco,
    explicacao,
  };
}

/** Um plano como a API entrega para o simulador. */
export interface PlanoParaSimular {
  id: string;
  nome: string;
  valor: number;
  ativos: number;
  /** Uso médio real por assinante por mês nos últimos 3 meses (null sem assinante ou sem uso). */
  usoMedioMes: number | null;
  servicos: ServicoDoPlano[];
}

export interface DadosMentoriaClube {
  unidadeId: string;
  custoHora: CustoDaHora;
  comissao: ComissaoTipica;
  planos: PlanoParaSimular[];
}

// ─── F4 · Simulador "e se" ───────────────────────────────────────────────────

/** O mês de base (um mês fechado, dos indicadores). */
export interface BaseEse {
  receitaServicos: number;
  receitaProdutos: number;
  comissoes: number;
  lucro: number;
  atendimentos: number;
}

export type MudancaEse =
  /** Aumentar o preço dos serviços em X%, perdendo Y% dos atendimentos. */
  | { tipo: 'preco'; aumentoPct: number; perdaPct: number }
  /** Contratar alguém: salário fixo e quantos atendimentos a mais por mês, com a comissão dele. */
  | { tipo: 'contratar'; salario: number; atendimentosMes: number; comissaoPct: number }
  /** Mudar a comissão (média) para X% das vendas. */
  | { tipo: 'comissao'; novaPct: number }
  /** Dar X% de desconto para Y% dos atendimentos. */
  | { tipo: 'desconto'; descontoPct: number; partePct: number };

export interface ResultadoEse {
  lucroAtual: number;
  lucroNovo: number;
  diferenca: number;
  /** A conta, linha a linha, para a tela. */
  contas: string[];
}

const reais = (c: number) =>
  `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pctTexto = (p: number) => `${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/**
 * Efeito de uma mudança no lucro de um mês como o de base (F4). A comissão acompanha a receita
 * na proporção de hoje (comissões ÷ vendas); o resto das despesas não muda.
 */
export function simularEse(base: BaseEse, m: MudancaEse): ResultadoEse {
  const vendas = base.receitaServicos + base.receitaProdutos;
  const taxaComissao = vendas > 0 ? base.comissoes / vendas : 0;
  const porAtendimento = base.atendimentos > 0 ? base.receitaServicos / base.atendimentos : 0;
  let diferenca: number;
  const contas: string[] = [];
  if (m.tipo === 'preco') {
    const nova =
      base.receitaServicos * (1 + m.aumentoPct / 100) * (1 - Math.min(100, m.perdaPct) / 100);
    const delta = nova - base.receitaServicos;
    const comissao = delta * taxaComissao;
    diferenca = delta - comissao;
    contas.push(
      `Serviços: ${reais(base.receitaServicos)} → ${reais(Math.round(nova))} (preço +${pctTexto(m.aumentoPct)}, ${pctTexto(m.perdaPct)} de atendimentos a menos).`,
      `Comissão acompanha: ${delta >= 0 ? '+' : '−'}${reais(Math.round(Math.abs(comissao)))}.`,
    );
  } else if (m.tipo === 'contratar') {
    const receita = m.atendimentosMes * porAtendimento;
    const comissao = receita * (m.comissaoPct / 100);
    diferenca = receita - comissao - m.salario;
    contas.push(
      `${m.atendimentosMes} atendimentos a mais × ${reais(Math.round(porAtendimento))} (média por atendimento) = ${reais(Math.round(receita))}.`,
      `Menos a comissão dele (${pctTexto(m.comissaoPct)}): ${reais(Math.round(comissao))}. Menos o salário: ${reais(m.salario)}.`,
    );
    if (diferenca < 0 && porAtendimento > 0) {
      const empate = Math.ceil(m.salario / (porAtendimento * (1 - m.comissaoPct / 100)));
      contas.push(`Para empatar, ele precisa fazer ${empate} atendimentos por mês.`);
    }
  } else if (m.tipo === 'comissao') {
    const nova = vendas * (m.novaPct / 100);
    diferenca = base.comissoes - nova;
    contas.push(
      `Hoje a comissão é ${pctTexto(Math.round(taxaComissao * 1000) / 10)} das vendas: ${reais(base.comissoes)}.`,
      `Com ${pctTexto(m.novaPct)}: ${reais(Math.round(nova))}.`,
    );
  } else {
    const delta = -base.receitaServicos * (m.partePct / 100) * (m.descontoPct / 100);
    const comissao = delta * taxaComissao;
    diferenca = delta - comissao;
    contas.push(
      `${pctTexto(m.descontoPct)} de desconto em ${pctTexto(m.partePct)} dos atendimentos: ${reais(Math.round(-delta))} a menos em serviços.`,
      `A comissão cai junto: ${reais(Math.round(-comissao))}.`,
    );
  }
  diferenca = Math.round(diferenca);
  return { lucroAtual: base.lucro, lucroNovo: base.lucro + diferenca, diferenca, contas };
}
