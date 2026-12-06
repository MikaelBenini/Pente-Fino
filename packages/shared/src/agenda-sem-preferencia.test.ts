import { describe, expect, it } from 'vitest';
import { ordemSemPreferencia } from './agenda.js';

describe('ordemSemPreferencia', () => {
  it('quem tem menos atendimentos no dia vem primeiro', () => {
    const r = ordemSemPreferencia([
      { id: 'b', marcadosNoDia: 3 },
      { id: 'a', marcadosNoDia: 5 },
      { id: 'c', marcadosNoDia: 1 },
    ]);
    expect(r.map((p) => p.id)).toEqual(['c', 'b', 'a']);
  });

  it('empate: sempre a mesma ordem (pelo id), não a do banco', () => {
    const um = ordemSemPreferencia([
      { id: 'z', marcadosNoDia: 2 },
      { id: 'k', marcadosNoDia: 2 },
    ]);
    const outro = ordemSemPreferencia([
      { id: 'k', marcadosNoDia: 2 },
      { id: 'z', marcadosNoDia: 2 },
    ]);
    expect(um.map((p) => p.id)).toEqual(['k', 'z']);
    expect(outro).toEqual(um);
  });
});
