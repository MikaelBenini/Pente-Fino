import { LIMITES_MODO_ESTRITO, usoDoModoEstrito } from '@pente-fino/ia';
import { ferramentasDoPainel } from './ferramentas.js';

// A IA falsa dos testes não recusa pedido grande; a API recusa (400) e o assistente inteiro para.
describe('ferramentas do assistente do painel', () => {
  it.each([true, false])('cabem no modo estrito da API (dono: %s)', (dono) => {
    const f = ferramentasDoPainel({
      chamar: async () => [] as never,
      dono,
      mudancas: async () => [],
      propor: async () => {},
    });
    const uso = usoDoModoEstrito(f);
    for (const k of ['ferramentas', 'opcionais', 'unioes'] as const)
      expect(uso[k]).toBeLessThanOrEqual(LIMITES_MODO_ESTRITO[k]);
    // O que muda algo continua com o formato forçado.
    expect(f.filter((x) => x.nome.startsWith('propor_') && x.estrita === false)).toEqual([]);
  });
});
