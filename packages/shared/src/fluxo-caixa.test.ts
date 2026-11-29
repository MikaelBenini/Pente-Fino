import { describe, expect, it } from 'vitest';
import { calcularFluxoDeCaixa, mesesDoFluxo } from './fluxo-caixa.js';

describe('fluxo de caixa (Fase 2, I6)', () => {
  it('três meses a partir de hoje, virando o ano', () => {
    expect(mesesDoFluxo('2026-11-29')).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('entradas, comissões, despesas, saldo e acumulado; avisa o mês no vermelho', () => {
    const f = calcularFluxoDeCaixa({
      meses: [
        { mes: '2026-12', despesasLancadas: 800000, despesasPrevistas: 0 },
        { mes: '2027-01', despesasLancadas: 300000, despesasPrevistas: 500000 },
        { mes: '2027-02', despesasLancadas: 0, despesasPrevistas: 500000 },
      ],
      projecaoMesAtual: 2000000,
      faturamentoMedio: 1200000,
      taxaComissao: 0.4,
      custoFixoMes: 500000,
    });
    // Dez: 20.000 − 8.000 comissão − 8.000 despesas = 4.000.
    // Jan: 12.000 − 4.800 − 8.000 = −800 (vermelho). Fev: 12.000 − 4.800 − 5.000 = 2.200.
    expect(f.meses.map((m) => [m.saldo, m.acumulado])).toEqual([
      [400000, 400000],
      [-80000, 320000],
      [220000, 540000],
    ]);
    expect(f.mesesNoVermelho).toEqual(['2027-01']);
    expect(f.reservaSugerida).toBe(500000);
  });
});
