import { LIMITES_MODO_ESTRITO, usoDoModoEstrito } from '@pente-fino/ia';
import { vocabulario } from '@pente-fino/shared';
import { ferramentasDoPainel } from './ferramentas.js';

// A IA falsa dos testes não recusa pedido grande; a API recusa (400) e o assistente inteiro para.
describe('ferramentas do assistente do painel', () => {
  it.each([true, false])('cabem no modo estrito da API (dono: %s)', (dono) => {
    const f = ferramentasDoPainel({
      chamar: async () => [] as never,
      dono,
      mudancas: async () => [],
      propor: async () => {},
      vocabulario: vocabulario('barbearia'),
      papeis: [dono ? 'dono' : 'gestor'],
      telas: [],
      oferecer: () => {},
    });
    const uso = usoDoModoEstrito(f);
    for (const k of ['ferramentas', 'opcionais', 'unioes'] as const)
      expect(uso[k]).toBeLessThanOrEqual(LIMITES_MODO_ESTRITO[k]);
    expect(new Set(f.map((x) => x.nome)).size).toBe(f.length);
  });
});
