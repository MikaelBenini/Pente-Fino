import { describe, expect, it } from 'vitest';
import {
  checkinSchema,
  conferirCheckin,
  frequenciaDoAluno,
  type AdesaoParaCheckin,
} from './checkin.js';

const hoje = '2027-03-10';
const plano = (p: Partial<AdesaoParaCheckin> = {}): AdesaoParaCheckin => ({
  id: 'a1',
  status: 'ativa',
  vencimento: '2027-03-20',
  limite: null,
  usadas: 0,
  ...p,
});

describe('conferirCheckin', () => {
  it('sem plano de acesso na unidade', () => {
    expect(conferirCheckin([], hoje)).toEqual({ ok: false, motivo: 'sem_plano', adesaoId: null });
    expect(conferirCheckin([plano({ status: 'cancelada' })], hoje)).toMatchObject({
      motivo: 'sem_plano',
    });
  });

  it('plano livre em dia entra, sem contar o que resta', () => {
    expect(conferirCheckin([plano()], hoje)).toEqual({
      ok: true,
      adesaoId: 'a1',
      restam: null,
      vencidaEm: null,
    });
  });

  it('no dia do vencimento, sem baixa, está vencido', () => {
    expect(conferirCheckin([plano({ vencimento: hoje })], hoje)).toEqual({
      ok: false,
      motivo: 'plano_vencido',
      adesaoId: 'a1',
    });
  });

  it('plano de 3 entradas: a terceira entra e diz que não resta nenhuma; a quarta não', () => {
    expect(conferirCheckin([plano({ limite: 3, usadas: 2 })], hoje)).toEqual({
      ok: true,
      adesaoId: 'a1',
      restam: 0,
      vencidaEm: null,
    });
    expect(conferirCheckin([plano({ limite: 3, usadas: 3 })], hoje)).toMatchObject({
      ok: false,
      motivo: 'limite_do_ciclo',
    });
  });

  it('com dois planos, usa o que está em dia e com entrada sobrando', () => {
    const r = conferirCheckin(
      [
        plano({ id: 'vencido', vencimento: '2027-03-01' }),
        plano({ id: 'cheio', limite: 2, usadas: 2 }),
        plano({ id: 'livre' }),
      ],
      hoje,
    );
    expect(r).toEqual({ ok: true, adesaoId: 'livre', restam: null, vencidaEm: null });
  });
});

describe('tolerância depois do vencimento (A5)', () => {
  it('com 3 dias, entra até o 3º dia depois de vencer e avisa o dia; no 4º, não', () => {
    const vencido = [plano({ vencimento: '2027-03-08' })];
    expect(conferirCheckin(vencido, '2027-03-10', 3)).toEqual({
      ok: true,
      adesaoId: 'a1',
      restam: null,
      vencidaEm: '2027-03-08',
    });
    expect(conferirCheckin(vencido, '2027-03-11', 3)).toMatchObject({ motivo: 'plano_vencido' });
    expect(conferirCheckin(vencido, '2027-03-10', 0)).toMatchObject({ motivo: 'plano_vencido' });
  });
});

describe('checkinSchema', () => {
  it('liberar exige o motivo', () => {
    const base = {
      unidadeId: '0190c0de-0000-7000-8000-000000000001',
      clienteId: '0190c0de-0000-7000-8000-000000000002',
    };
    expect(checkinSchema.safeParse(base).success).toBe(true);
    expect(checkinSchema.safeParse({ ...base, liberar: { motivo: '' } }).success).toBe(false);
  });
});

describe('frequenciaDoAluno', () => {
  it('sem entradas', () => {
    expect(frequenciaDoAluno([], '2027-03-10')).toEqual({
      ultimos30: 0,
      porSemana: 0,
      semanas: [0, 0, 0, 0, 0, 0, 0, 0],
      ultimaEntrada: null,
      diasSemVir: null,
    });
  });

  it('3 vezes por semana nas últimas 2 semanas e uma entrada antiga', () => {
    const f = frequenciaDoAluno(
      [
        '2027-03-10',
        '2027-03-08',
        '2027-03-06',
        '2027-03-03',
        '2027-03-01',
        '2027-02-27',
        '2027-01-05',
        '2027-03-10',
      ],
      '2027-03-10',
    );
    expect(f.semanas.slice(6)).toEqual([3, 3]);
    expect(f.ultimos30).toBe(6);
    expect(f.porSemana).toBe(1.5);
    expect(f).toMatchObject({ ultimaEntrada: '2027-03-10', diasSemVir: 0 });
  });
});
