import { describe, expect, it } from 'vitest';
import { despesaSchema, dividirEmParcelas, parcelasDaDespesa } from './esquemas-resultados.js';

describe('despesa parcelada (Fase 2, I5)', () => {
  it('divide em centavos exatos; a sobra vai na primeira', () => {
    expect(dividirEmParcelas(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(dividirEmParcelas(100000, 3).reduce((s, v) => s + v, 0)).toBe(100000);
    expect(dividirEmParcelas(5000, 1)).toEqual([5000]);
  });

  it('uma por mês, com (i/n) e o vencimento andando (31/01 vira o fim de fevereiro)', () => {
    const p = parcelasDaDespesa({
      descricao: 'Cadeira nova',
      valor: 90000,
      competencia: '2026-12',
      vencimento: '2026-12-31',
      parcelas: 3,
    });
    expect(p.map((x) => [x.descricao, x.valor, x.competencia, x.vencimento])).toEqual([
      ['Cadeira nova (1/3)', 30000, '2026-12', '2026-12-31'],
      ['Cadeira nova (2/3)', 30000, '2027-01', '2027-01-31'],
      ['Cadeira nova (3/3)', 30000, '2027-02', '2027-02-28'],
    ]);
  });

  it('à vista não muda a descrição; o esquema aceita até 36 parcelas', () => {
    expect(
      parcelasDaDespesa({
        descricao: 'Luz',
        valor: 100,
        competencia: '2026-12',
        vencimento: null,
        parcelas: 1,
      })[0]!.descricao,
    ).toBe('Luz');
    const base = {
      unidadeId: null,
      categoriaId: '0195f2a0-0000-7000-8000-000000000001',
      descricao: 'Reforma',
      valor: 100,
      competencia: '2026-12',
    };
    expect(despesaSchema.safeParse({ ...base, parcelas: 36 }).success).toBe(true);
    expect(despesaSchema.safeParse({ ...base, parcelas: 37 }).success).toBe(false);
  });
});
