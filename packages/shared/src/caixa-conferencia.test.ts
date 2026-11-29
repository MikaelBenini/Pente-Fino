import { describe, expect, it } from 'vitest';
import { conferirCaixa, textoConferencia } from './esquemas-operacao.js';

describe('conferência do caixa (Fase 2, I4)', () => {
  const caixa = {
    dinheiroEsperado: 30000,
    porForma: [
      { forma: 'pix', total: 50000 },
      { forma: 'credito', total: 20000 },
    ],
  };

  it('compara cada forma conferida; sem informar, fica sem conferência', () => {
    expect(conferirCaixa(caixa, { dinheiro: 29000, pix: 50000, credito: 21000 })).toEqual([
      { forma: 'dinheiro', esperado: 30000, informado: 29000, diferenca: -1000 },
      { forma: 'pix', esperado: 50000, informado: 50000, diferenca: 0 },
      { forma: 'debito', esperado: 0, informado: null, diferenca: null },
      { forma: 'credito', esperado: 20000, informado: 21000, diferenca: 1000 },
    ]);
  });

  it('bateu, falta ou sobra', () => {
    expect(textoConferencia(0)).toBe('Bateu');
    expect(textoConferencia(-1000)).toMatch(/^Falta R\$\s10,00$/);
    expect(textoConferencia(250)).toMatch(/^Sobra R\$\s2,50$/);
    expect(textoConferencia(null)).toBeNull();
  });
});
