import { describe, expect, it } from 'vitest';
import { vagasNosInicios } from './resumo-dia.js';

const as = (...h: string[]) => h.map((x) => `2026-12-07T${x}:00-03:00`);

describe('vagasNosInicios', () => {
  it('inícios de 15 em 15 min das 14h às 15h30: 4 vagas de 30 min sem sobrepor', () => {
    expect(vagasNosInicios(as('14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30'))).toBe(
      4,
    );
  });

  it('buracos separados contam cada um; sem inícios, zero', () => {
    expect(vagasNosInicios(as('09:00', '11:00', '11:15'))).toBe(2);
    expect(vagasNosInicios([])).toBe(0);
  });
});
