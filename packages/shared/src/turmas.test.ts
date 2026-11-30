import { describe, expect, it } from 'vitest';
import { diaDaSemana } from './agenda.js';
import { conferirReserva, presencaDaTurma, proximasAulas, turmaSchema } from './turmas.js';

// 2027-03-10 é quarta-feira.
const hoje = '2027-03-10';
const turma = { ativa: true, diasSemana: [1, 3, 5], horaInicio: '19:00', vagas: 2 };
const base = { turma, dia: hoje, hoje, horaAgora: '08:00', ocupadas: 0, jaReservou: false };

describe('turmas', () => {
  it('dia da semana', () => {
    expect(diaDaSemana(hoje)).toBe(3);
  });

  it('reserva com vaga; a última vaga diz que não resta nenhuma; lotada recusa', () => {
    expect(conferirReserva({ ...base, balcao: false })).toEqual({ ok: true, restam: 1 });
    expect(conferirReserva({ ...base, ocupadas: 1, balcao: false })).toEqual({
      ok: true,
      restam: 0,
    });
    expect(conferirReserva({ ...base, ocupadas: 2, balcao: false })).toEqual({
      ok: false,
      motivo: 'lotada',
    });
  });

  it('sem aula no dia, aula que já começou e reserva repetida', () => {
    expect(conferirReserva({ ...base, dia: '2027-03-11', balcao: false })).toMatchObject({
      motivo: 'sem_aula_no_dia',
    });
    expect(conferirReserva({ ...base, horaAgora: '19:00', balcao: true })).toMatchObject({
      motivo: 'aula_passou',
    });
    expect(conferirReserva({ ...base, jaReservou: true, balcao: true })).toMatchObject({
      motivo: 'ja_reservou',
    });
  });

  it('pelo link, até 7 dias à frente; a recepção reserva mais longe', () => {
    const longe = { ...base, dia: '2027-03-19' };
    expect(conferirReserva({ ...longe, balcao: false })).toMatchObject({ motivo: 'longe_demais' });
    expect(conferirReserva({ ...longe, balcao: true })).toEqual({ ok: true, restam: 1 });
  });

  it('próximas aulas de seg, qua e sex a partir de quarta', () => {
    expect(proximasAulas({ diasSemana: [1, 3, 5] }, hoje)).toEqual([
      '2027-03-10',
      '2027-03-12',
      '2027-03-15',
      '2027-03-17',
    ]);
  });

  it('presença em %', () => {
    expect(
      presencaDaTurma([{ status: 'presente' }, { status: 'presente' }, { status: 'faltou' }]),
    ).toEqual({ presentes: 2, faltas: 1, percentual: 67 });
    expect(presencaDaTurma([{ status: 'reservada' }]).percentual).toBeNull();
  });

  it('schema ordena os dias e exige pelo menos um', () => {
    const t = turmaSchema.parse({
      unidadeId: '0190c0de-0000-7000-8000-000000000001',
      nome: 'Funcional',
      diasSemana: [5, 1, 3, 1],
      horaInicio: '07:30',
      duracaoMin: 50,
      vagas: 12,
    });
    expect(t.diasSemana).toEqual([1, 3, 5]);
    expect(turmaSchema.safeParse({ ...t, diasSemana: [] }).success).toBe(false);
  });
});
