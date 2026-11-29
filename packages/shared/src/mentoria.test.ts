import { describe, expect, it } from 'vitest';
import {
  analisarServico,
  comissaoTipica,
  custoDaHora,
  custoPorAtendimentoDoPlano,
  minutosDoProfissional,
  simularClube,
  simularEse,
} from './mentoria.js';

describe('custo da hora (Fase 3, F1)', () => {
  it('soma o horário de cada dia de trabalho do mês', () => {
    // Seg 30/11/2026 e ter 01/12/2026; horário de seg 9h–18h e ter 9h–12h.
    const h = [
      { diaSemana: 1, inicioMin: 540, fimMin: 1080 },
      { diaSemana: 2, inicioMin: 540, fimMin: 720 },
    ];
    expect(minutosDoProfissional(['2026-11-30', '2026-12-01', '2026-12-06'], h)).toBe(540 + 180);
  });

  it('média dos meses com despesa ÷ horas; sem dado, diz o que falta', () => {
    const c = custoDaHora({ despesasPorMes: [600000, 0, 540000, 660000], minutosMes: 400 * 60 });
    // Média de 600, 540 e 660 mil centavos (o mês zerado não entra) = R$ 6.000 ÷ 400 h = R$ 15/h.
    expect(c).toMatchObject({ porHora: 1500, despesasMes: 600000, mesesBase: 3, confianca: 'boa' });
    expect(custoDaHora({ despesasPorMes: [600000], minutosMes: 400 * 60 }).confianca).toBe('baixa');
    const vazio = custoDaHora({ despesasPorMes: [], minutosMes: 0 });
    expect(vazio).toMatchObject({ porHora: null, confianca: 'sem_dados' });
    expect(vazio.faltando).toHaveLength(2);
  });
});

describe('comissão típica', () => {
  it('mediana das regras; vale o tipo da maioria', () => {
    expect(
      comissaoTipica([
        { percentualBp: 4000, valorFixo: null },
        { percentualBp: 5000, valorFixo: null },
        { percentualBp: null, valorFixo: 1500 },
      ]),
    ).toEqual({ percentualBp: 4500 });
    expect(comissaoTipica([{ percentualBp: null, valorFixo: 1500 }])).toEqual({ valorFixo: 1500 });
    expect(comissaoTipica([null])).toBeNull();
  });
});

describe('custo real e preço do serviço (Fase 3, F2)', () => {
  const corte = {
    preco: 5000,
    duracaoMin: 40,
    produto: 300,
    custoHora: 1500,
    comissao: { percentualBp: 4000 },
    margemAlvoPct: 20,
  } as const;

  it('corte de R$ 50: tempo R$ 10, comissão R$ 20, produto R$ 3, lucro R$ 17', () => {
    const a = analisarServico(corte);
    expect(a).toMatchObject({
      custoTempo: 1000,
      comissao: 2000,
      produto: 300,
      lucro: 1700,
      margemPct: 34,
      situacao: 'saudavel',
    });
    // Mínimo: 1300 ÷ 0,6 = 2167; sugerido com 20%: 1300 ÷ 0,4 = 3250.
    expect(a.precoMinimo).toBe(2167);
    expect(a.precoSugerido).toBe(3250);
  });

  it('abaixo do custo é prejuízo; abaixo da margem é apertado', () => {
    expect(analisarServico({ ...corte, preco: 2000 }).situacao).toBe('prejuizo');
    expect(analisarServico({ ...corte, preco: 3000 }).situacao).toBe('apertado');
  });

  it('comissão fixa entra inteira; comissão + margem ≥ 100% não tem preço', () => {
    const fixa = analisarServico({ ...corte, comissao: { valorFixo: 1500 } });
    expect(fixa.comissao).toBe(1500);
    expect(fixa.precoMinimo).toBe(1000 + 300 + 1500);
    expect(
      analisarServico({ ...corte, comissao: { percentualBp: 9000 } }).precoSugerido,
    ).toBeNull();
  });

  it('sem custo da hora, o tempo entra como zero', () => {
    expect(analisarServico({ ...corte, custoHora: null }).custoTempo).toBe(0);
  });
});

describe('simulador do clube (Fase 3, F3)', () => {
  const corte = {
    servicoId: 'c',
    nome: 'Corte',
    preco: 5000,
    duracaoMin: 40,
    produto: 300,
    comissaoValorFixo: null,
    usos: 30,
  };
  const barba = { ...corte, servicoId: 'b', nome: 'Barba', preco: 3000, duracaoMin: 20, usos: 10 };

  it('custo por atendimento pesado pelo uso; comissão fixa do plano vale no lugar da regra', () => {
    // Corte: 1000 + 2000 + 300 = 3300; barba: 500 + 1200 + 300 = 2000. Pesos 3/4 e 1/4: 2975.
    expect(custoPorAtendimentoDoPlano([corte, barba], 1500, { percentualBp: 4000 })).toBe(2975);
    expect(
      custoPorAtendimentoDoPlano([{ ...corte, comissaoValorFixo: 1000 }], 1500, {
        percentualBp: 4000,
      }),
    ).toBe(1000 + 1000 + 300);
  });

  it('equilíbrio, lucro e risco', () => {
    const s = simularClube({
      preco: 9990,
      assinantes: 20,
      usoMedioMes: 2,
      custoPorAtendimento: 3300,
    });
    expect(s).toMatchObject({ receitaMes: 199800, custoMes: 132000, lucroMes: 67800 });
    expect(s.equilibrioUso).toBe(3);
    expect(s.risco).toBe('seguro');
    expect(
      simularClube({ preco: 9990, assinantes: 20, usoMedioMes: 2.8, custoPorAtendimento: 3300 })
        .risco,
    ).toBe('atencao');
    const ruim = simularClube({
      preco: 9990,
      assinantes: 20,
      usoMedioMes: 4,
      custoPorAtendimento: 3300,
    });
    expect(ruim.risco).toBe('arriscado');
    expect(ruim.lucroMes).toBeLessThan(0);
  });
});

describe('simulador "e se" (Fase 3, F4)', () => {
  // Mês de base: R$ 20.000 em serviços, R$ 0 em produtos, comissão 40%, lucro R$ 5.000, 400 atend.
  const base = {
    receitaServicos: 2_000_000,
    receitaProdutos: 0,
    comissoes: 800_000,
    lucro: 500_000,
    atendimentos: 400,
  };

  it('aumentar 10% o preço perdendo 5% dos atendimentos', () => {
    // 20.000 × 1,1 × 0,95 = 20.900 → +900; comissão +360; lucro +540.
    const r = simularEse(base, { tipo: 'preco', aumentoPct: 10, perdaPct: 5 });
    expect(r).toMatchObject({ diferenca: 54_000, lucroNovo: 554_000 });
    expect(r.contas).toHaveLength(2);
  });

  it('contratar: salário contra atendimentos novos; diz quanto precisa para empatar', () => {
    // 60 × R$ 50 = 3.000; comissão 40% = 1.200; salário 2.000 → −200; empata com 67.
    const r = simularEse(base, {
      tipo: 'contratar',
      salario: 200_000,
      atendimentosMes: 60,
      comissaoPct: 40,
    });
    expect(r.diferenca).toBe(-20_000);
    expect(r.contas.at(-1)).toContain('67 atendimentos');
  });

  it('mudar a comissão e dar desconto', () => {
    expect(simularEse(base, { tipo: 'comissao', novaPct: 35 }).diferenca).toBe(100_000);
    // 10% de desconto em 50%: −1.000 em serviços, comissão −400, lucro −600.
    expect(simularEse(base, { tipo: 'desconto', descontoPct: 10, partePct: 50 }).diferenca).toBe(
      -60_000,
    );
  });
});
