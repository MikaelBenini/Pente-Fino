import { describe, expect, it } from 'vitest';
import {
  textoAulasDoDia,
  textoDiasDeAula,
  textoGradeSemReserva,
  type AulaParaReservar,
} from './turmas-bot.js';

const aula = (d: Partial<AulaParaReservar>): AulaParaReservar => ({
  turmaId: 't1',
  nome: 'Funcional',
  instrutor: 'Bia',
  dia: '2026-12-01',
  horaInicio: '18:00',
  restam: 3,
  minhaReservaId: null,
  ...d,
});

describe('aulas pelo bot', () => {
  it('lista os dias sem repetir e mostra as vagas que o aluno já tem', () => {
    const t = textoDiasDeAula(
      [aula({}), aula({ horaInicio: '19:00' }), aula({ dia: '2026-12-03', minhaReservaId: 'r' })],
      '2026-12-01',
    );
    expect(t).toContain('Suas vagas:\n• Funcional, Quinta, 03/12, às 18:00');
    expect(t).toContain('1. Hoje (ter, 01/12)\n2. Quinta, 03/12');
    expect(t).not.toContain('3. ');
  });

  it('diz as vagas de cada aula', () => {
    const t = textoAulasDoDia(
      [aula({}), aula({ restam: 1 }), aula({ restam: 0 }), aula({ minhaReservaId: 'r' })],
      '2026-12-01',
    );
    expect(t).toContain('1. 18:00 · Funcional com Bia (3 vagas)');
    expect(t).toContain('2. 18:00 · Funcional com Bia (1 vaga)');
    expect(t).toContain('3. 18:00 · Funcional com Bia (lotada)');
    expect(t).toContain('4. 18:00 · Funcional com Bia (você já tem vaga ✅)');
  });

  it('sem plano: a grade e o motivo', () => {
    expect(
      textoGradeSemReserva(
        [{ nome: 'Yoga', horaInicio: '07:00', diasSemana: [1, 3] }],
        'é preciso ter um plano.',
      ),
    ).toBe(
      'Nossas turmas:\n• Yoga: Seg, Qua, às 07:00\n\nPara reservar a vaga por aqui: é preciso ter um plano.',
    );
  });
});
