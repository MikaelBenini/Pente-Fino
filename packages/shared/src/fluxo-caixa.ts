// Fluxo de caixa dos próximos 3 meses (Fase 2, I6): uma previsão simples e com a conta aberta,
// para o dono ver se algum mês fecha no vermelho e quanto guardar. Dinheiro em centavos.
//
// Entradas: no mês atual, a projeção do faturamento (ritmo do mês); nos seguintes, a média dos
// últimos meses fechados. Comissões: a proporção de hoje (comissões ÷ faturamento). Despesas: as
// já lançadas no mês (inclusive parcelas), mais as fixas que se repetem e os salários que ainda
// não entraram. Reserva sugerida: 1 mês de custo fixo.

export interface MesDoFluxo {
  /** AAAA-MM */
  mes: string;
  /** Despesas já lançadas no mês (todas as categorias, inclusive parcelas). */
  despesasLancadas: number;
  /** Fixas que se repetem e salários que ainda não foram lançados neste mês. */
  despesasPrevistas: number;
}

export interface LinhaDoFluxo extends MesDoFluxo {
  entradas: number;
  comissoes: number;
  saidas: number;
  /** Entradas − saídas do mês. */
  saldo: number;
  /** Soma dos saldos até este mês. */
  acumulado: number;
}

export interface FluxoDeCaixa {
  meses: LinhaDoFluxo[];
  /** 1 mês de custo fixo (fixas e manutenção, média dos últimos meses). */
  reservaSugerida: number;
  /** Os meses que fecham no vermelho (saldo do mês negativo). */
  mesesNoVermelho: string[];
}

export function calcularFluxoDeCaixa(e: {
  meses: readonly MesDoFluxo[];
  /** Projeção do faturamento do mês atual (o primeiro da lista). */
  projecaoMesAtual: number;
  /** Faturamento médio dos últimos meses fechados (para os meses seguintes). */
  faturamentoMedio: number;
  /** Comissões ÷ faturamento hoje (0 a 1). */
  taxaComissao: number;
  custoFixoMes: number;
}): FluxoDeCaixa {
  let acumulado = 0;
  const meses = e.meses.map((m, i) => {
    const entradas = Math.max(0, Math.round(i === 0 ? e.projecaoMesAtual : e.faturamentoMedio));
    const comissoes = Math.round(entradas * Math.min(1, Math.max(0, e.taxaComissao)));
    const saidas = comissoes + m.despesasLancadas + m.despesasPrevistas;
    const saldo = entradas - saidas;
    acumulado += saldo;
    return { ...m, entradas, comissoes, saidas, saldo, acumulado };
  });
  return {
    meses,
    reservaSugerida: Math.max(0, Math.round(e.custoFixoMes)),
    mesesNoVermelho: meses.filter((m) => m.saldo < 0).map((m) => m.mes),
  };
}

/** Os 3 meses do fluxo a partir do mês de hoje (AAAA-MM). */
export function mesesDoFluxo(hoje: string, quantos = 3): string[] {
  const [ano, mes] = hoje.slice(0, 7).split('-').map(Number) as [number, number];
  return Array.from({ length: quantos }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes - 1 + i, 1));
    return d.toISOString().slice(0, 7);
  });
}
