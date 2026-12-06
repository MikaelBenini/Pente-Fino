import { describe, expect, it } from 'vitest';
import {
  cobradoEmMilesimos,
  comprarCreditosIaSchema,
  configIaSchema,
  RECADO_IA_MAXIMO,
  custoEmMilesimos,
  estimativaMensalIa,
  faixaDeAlertaIa,
  iaNoMomento,
  resumoDaConfigIa,
  lerConfigIa,
  milesimosParaCentavos,
  respostasNoPacoteIa,
  salvarConfigIaSchema,
} from './ia.js';

describe('IA do bot (Fase 4)', () => {
  it('começa desligada; configuração inválida volta à padrão', () => {
    expect(lerConfigIa(null).modo).toBe('desligada');
    expect(lerConfigIa({ modo: 'outra' }).modo).toBe('desligada');
    expect(lerConfigIa({ modo: 'creditos' })).toMatchObject({
      modo: 'creditos',
      quando: 'nao_entender_ou_pedido',
      horario: 'qualquer',
      limiteMensalCentavos: 5000,
    });
  });

  it('custo em milésimos de centavo, sem float no resultado', () => {
    // 1 milhão de tokens de entrada no Haiku: US$ 0,10 × 5,5 = R$ 0,55 = 55.000 milésimos.
    expect(
      custoEmMilesimos({ entrada: 1_000_000, saida: 0, cacheLeitura: 0, cacheEscrita: 0 }),
    ).toBe(55_000);
    const uma = custoEmMilesimos({
      entrada: 1500,
      saida: 150,
      cacheLeitura: 2500,
      cacheEscrita: 0,
    });
    expect(Number.isInteger(uma)).toBe(true);
    expect(milesimosParaCentavos(1)).toBe(1);
    expect(milesimosParaCentavos(2000)).toBe(2);
  });

  it('alertas de 50, 80 e 100% do limite', () => {
    expect(faixaDeAlertaIa(2000, 5000)).toBeNull();
    expect(faixaDeAlertaIa(2500, 5000)).toBe(50);
    expect(faixaDeAlertaIa(4000, 5000)).toBe(80);
    expect(faixaDeAlertaIa(5000, 5000)).toBe(100);
  });

  it('estimativa: 3.000 mensagens no mês, 10% para a IA', () => {
    const centavos = estimativaMensalIa({ mensagensMes: 3000, fracaoParaIa: 0.1 });
    expect(centavos).toBeGreaterThan(0);
    expect(centavos).toBeLessThan(1000);
  });

  it('a chave precisa ser da Anthropic; o limite tem mínimo', () => {
    expect(salvarConfigIaSchema.safeParse({ chave: 'abc' }).success).toBe(false);
    expect(
      salvarConfigIaSchema.safeParse({ chave: 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz' }).success,
    ).toBe(true);
    expect(configIaSchema.safeParse({ limiteMensalCentavos: 100 }).success).toBe(false);
  });

  it('créditos: margem sobre o custo; só os pacotes à venda', () => {
    expect(cobradoEmMilesimos(1000, 'creditos')).toBe(1500);
    expect(cobradoEmMilesimos(1000, 'chave_propria')).toBe(1000);
    expect(comprarCreditosIaSchema.safeParse({ valorCentavos: 5000 }).success).toBe(true);
    expect(comprarCreditosIaSchema.safeParse({ valorCentavos: 1234 }).success).toBe(false);
  });

  it('painel simples: o formato antigo vira o "quando" certo', () => {
    expect(
      lerConfigIa({ modo: 'creditos', quandoNaoEntender: true, quandoClientePedir: false }).quando,
    ).toBe('nao_entender');
    expect(
      lerConfigIa({ modo: 'creditos', quandoNaoEntender: true, quandoClientePedir: true }).quando,
    ).toBe('nao_entender_ou_pedido');
  });

  it('quando e em que horário a IA entra', () => {
    const c = lerConfigIa({ modo: 'creditos', quando: 'sempre', horario: 'fechado' });
    expect(iaNoMomento(c, true)).toBeNull();
    expect(iaNoMomento(c, false)).toEqual({ naoEntender: true, pedido: true, sempre: true });
    expect(iaNoMomento(lerConfigIa({ modo: 'creditos', quando: 'nao_entender' }), true)).toEqual({
      naoEntender: true,
      pedido: false,
      sempre: false,
    });
    expect(iaNoMomento(lerConfigIa({}), false)).toBeNull();
  });

  it('o resumo em uma frase', () => {
    expect(
      resumoDaConfigIa(lerConfigIa({ modo: 'creditos', horario: 'fechado' }), 'R$ 50,00'),
    ).toBe(
      'O assistente vai responder quando o bot não entender ou o cliente pedir, só fora do horário de funcionamento, gastando no máximo R$ 50,00 por mês.',
    );
  });

  it('recado do dono: opcional e com tamanho máximo', () => {
    expect(lerConfigIa({}).recado).toBe('');
    expect(
      configIaSchema.safeParse({ recado: 'Sempre ofereça o combo corte + barba.' }).success,
    ).toBe(true);
    expect(configIaSchema.safeParse({ recado: 'x'.repeat(RECADO_IA_MAXIMO + 1) }).success).toBe(
      false,
    );
  });

  it('pacote de R$ 5 para experimentar: aceito e rende umas 2 mil respostas', () => {
    expect(comprarCreditosIaSchema.safeParse({ valorCentavos: 500 }).success).toBe(true);
    expect(comprarCreditosIaSchema.safeParse({ valorCentavos: 300 }).success).toBe(false);
    // Resposta média: 138 milésimos de custo, 207 com a margem; os R$ 0,50 do mínimo ficam parados.
    expect(respostasNoPacoteIa(500)).toBe(2_170);
    expect(respostasNoPacoteIa(2_000)).toBe(9_420);
    expect(respostasNoPacoteIa(40)).toBe(0);
  });
});
