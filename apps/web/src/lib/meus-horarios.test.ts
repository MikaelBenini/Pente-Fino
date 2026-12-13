import { describe, expect, it } from 'vitest';
import { lerGuardados } from './meus-horarios';

const agora = Date.parse('2026-12-13T12:00:00Z');
const h = (token: string, inicio: string) => ({ slug: 'navalha', token: token.repeat(24), inicio });

describe('horários guardados no aparelho', () => {
  it('ordena pelo mais próximo e larga o que já passou há mais de um dia', () => {
    const texto = JSON.stringify([
      h('c', '2026-12-20T12:00:00Z'),
      h('a', '2026-12-12T11:00:00Z'),
      h('b', '2026-12-13T09:00:00Z'),
    ]);
    expect(lerGuardados(texto, agora).map((x) => x.token[0])).toEqual(['b', 'c']);
  });

  it('texto estragado ou mexido não quebra a página', () => {
    expect(lerGuardados('{', agora)).toEqual([]);
    expect(lerGuardados('{"a":1}', agora)).toEqual([]);
    expect(
      lerGuardados(
        JSON.stringify([null, { slug: 'x', token: '../api', inicio: '2027-01-01' }]),
        agora,
      ),
    ).toEqual([]);
  });
});
