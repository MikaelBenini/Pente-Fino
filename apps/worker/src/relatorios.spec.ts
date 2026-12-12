import { describe, expect, it, vi } from 'vitest';
import { dispararRelatorios, trabalhosDeRelatorio } from './relatorios.js';

describe('relatórios para o dono', () => {
  it('dia 1º: o do mês; segunda: o raio-X; dia comum: nada', () => {
    expect(trabalhosDeRelatorio('2026-12-01', ['a', 'b']).map((t) => t.opcoes.jobId)).toEqual([
      'mensal_a_2026-11',
      'mensal_b_2026-11',
    ]);
    expect(trabalhosDeRelatorio('2026-12-14', ['a']).map((t) => t.opcoes.jobId)).toEqual([
      'semanal_a_2026-12-07',
    ]);
    expect(trabalhosDeRelatorio('2026-12-10', ['a'])).toEqual([]);
    // Nos dias 1º a 3, o id é o mesmo: não sai duas vezes.
    expect(trabalhosDeRelatorio('2026-12-03', ['a'])[0]!.opcoes.jobId).toBe('mensal_a_2026-11');
  });

  it('o que já saiu não se repete; o que falhou tenta de novo', async () => {
    const add = vi.fn();
    const retry = vi.fn();
    const getJob = vi.fn(async (id: string) =>
      id.includes('_a_')
        ? { isFailed: async () => false, retry }
        : id.includes('_b_')
          ? { isFailed: async () => true, retry }
          : undefined,
    );
    const n = await dispararRelatorios(
      { add, getJob } as never,
      trabalhosDeRelatorio('2026-12-02', ['a', 'b', 'c']),
    );
    expect(n).toBe(2);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
  });
});
