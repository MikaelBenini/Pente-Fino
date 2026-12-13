import { expect, it } from 'vitest';
import { iniciaisDoNegocio } from './iniciais';

it('iniciais do negócio: pula "do" e os sinais', () => {
  expect(iniciaisDoNegocio('Barbearia do Zé (Centro)')).toBe('BZ');
  expect(iniciaisDoNegocio('Barbearia Pente Fino (demonstração)')).toBe('BP');
  expect(iniciaisDoNegocio('(Navalha)')).toBe('N');
  expect(iniciaisDoNegocio('Estúdio 7')).toBe('E7');
  expect(iniciaisDoNegocio('zé')).toBe('Z');
  expect(iniciaisDoNegocio('***')).toBe('');
});
