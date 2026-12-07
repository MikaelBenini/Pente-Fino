import { describe, expect, it } from 'vitest';
import { HORA_IA, HORARIOS_IA_MAXIMO, horariosNaFaixaIa } from './horarios-ia.js';

/** De 15 em 15 minutos, de `de` até `ate` (inclusive). */
const grade = (de: string, ate: string) => {
  const [hd, md] = de.split(':').map(Number);
  const [ha, ma] = ate.split(':').map(Number);
  const r: { hora: string }[] = [];
  for (let m = hd! * 60 + md!; m <= ha! * 60 + ma!; m += 15)
    r.push({
      hora: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
    });
  return r;
};

describe('horariosNaFaixaIa', () => {
  // O caso da auditoria: manhã livre (9h–12h45) e tarde livre (14h–15h45).
  const dia = [...grade('09:00', '12:45'), ...grade('14:00', '15:45')];

  it('a faixa vem antes do limite: das 14h às 16h devolve a tarde inteira', () => {
    const r = horariosNaFaixaIa(dia, { de: '14:00', ate: '16:00' });
    expect(r.horarios.map((h) => h.hora)).toEqual(grade('14:00', '15:45').map((h) => h.hora));
    expect(r).toMatchObject({ total: 8, mais: false });
  });

  it('sem faixa e com mais horários que o limite, espalha pelo dia (a tarde aparece)', () => {
    const r = horariosNaFaixaIa(dia, { de: null, ate: null });
    expect(r.total).toBe(24);
    expect(r.mais).toBe(true);
    expect(r.horarios).toHaveLength(HORARIOS_IA_MAXIMO);
    expect(r.horarios[0]!.hora).toBe('09:00');
    expect(r.horarios.at(-1)!.hora).toBe('15:45');
    expect(r.horarios.some((h) => h.hora >= '14:00')).toBe(true);
  });

  it('manhã toda ocupada: pela manhã total zero, à tarde os horários', () => {
    const tarde = grade('14:00', '17:45');
    expect(horariosNaFaixaIa(tarde, { de: null, ate: '12:00' })).toEqual({
      horarios: [],
      total: 0,
      mais: false,
    });
    expect(horariosNaFaixaIa(tarde, { de: '13:00', ate: null }).total).toBe(16);
  });

  it('dia sem horário: total zero', () => {
    expect(horariosNaFaixaIa([], { de: null, ate: null })).toEqual({
      horarios: [],
      total: 0,
      mais: false,
    });
  });

  it('"de" inclui o horário; "ate" é o fim do período (16h não entra em "das 14h às 16h")', () => {
    expect(horariosNaFaixaIa(dia, { de: '15:45', ate: null }).horarios).toEqual([
      { hora: '15:45' },
    ]);
    expect(horariosNaFaixaIa(dia, { de: null, ate: '09:15' }).horarios).toHaveLength(1);
    const comDezesseis = [...grade('14:00', '16:00')];
    expect(horariosNaFaixaIa(comDezesseis, { de: '14:00', ate: '16:00' }).total).toBe(8);
  });

  it('HORA_IA aceita HH:MM e recusa o resto', () => {
    expect(HORA_IA.test('14:00')).toBe(true);
    expect(HORA_IA.test('23:59')).toBe(true);
    expect(HORA_IA.test('24:00')).toBe(false);
    expect(HORA_IA.test('14h')).toBe(false);
  });
});
