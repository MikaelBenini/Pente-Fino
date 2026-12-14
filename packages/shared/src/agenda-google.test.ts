import { describe, expect, it } from 'vitest';
import {
  diferencaDaAgenda,
  diferencaDosOcupados,
  eventoDoHorario,
  marcaDoEvento,
} from './agenda-google.js';

const agora = new Date('2026-12-15T12:00:00Z');
const as = (h: number) => new Date(agora.getTime() + h * 3_600_000);
const horario = (id: string, h = 1) => ({
  id,
  inicio: as(h),
  fim: as(h + 0.5),
  cliente: 'Maria Souza Lima',
  servicos: ['Corte', 'Barba'],
  unidade: 'Centro',
});
const enviado = (id: string, h = 1) => {
  const e = eventoDoHorario(horario(id, h));
  return { eventoId: e.id, marca: marcaDoEvento(e), fim: e.fim };
};

describe('agenda no Google', () => {
  it('leva o serviço e só o primeiro nome', () => {
    const e = eventoDoHorario(horario('0b6a1c4e-1f2a'));
    expect(e).toMatchObject({ id: '0b6a1c4e1f2a', titulo: 'Corte + Barba · Maria' });
    expect(JSON.stringify(e)).not.toContain('Souza');
    expect(eventoDoHorario({ ...horario('a'), cliente: null, servicos: [] }).titulo).toBe(
      'Atendimento',
    );
  });

  it('cria o novo, muda o remarcado, apaga o cancelado e deixa o que já passou', () => {
    const d = diferencaDaAgenda(
      [horario('novo'), horario('igual'), horario('mudou', 3)].map(eventoDoHorario),
      [enviado('igual'), enviado('mudou', 2), enviado('cancelado'), enviado('passado', -5)],
      agora,
    );
    expect(d.criar.map((e) => e.id)).toEqual(['novo']);
    expect(d.mudar.map((e) => e.id)).toEqual(['mudou']);
    expect(d.apagar).toEqual(['cancelado']);
    expect(d.esquecer).toEqual(['passado']);
  });

  it('ocupado do Google vira bloqueio uma vez só, e sai quando some de lá', () => {
    const p = { inicio: as(1), fim: as(2) };
    expect(diferencaDosOcupados([p], [{ id: 'b', ...p }])).toEqual({ criar: [], apagar: [] });
    expect(diferencaDosOcupados([p], [{ id: 'b', inicio: as(4), fim: as(5) }])).toEqual({
      criar: [p],
      apagar: ['b'],
    });
  });
});
