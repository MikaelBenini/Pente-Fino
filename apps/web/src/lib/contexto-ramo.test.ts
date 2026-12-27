import { describe, expect, it } from 'vitest';
import { extraDoCadastro, PAGINAS_RAMO } from '../conteudo/paginas-ramo';
import { comRamoDaPagina } from './contexto-ramo';

describe('comRamoDaPagina', () => {
  it('toda página de ramo leva a licença e o tipo de negócio dela ao cadastro', () => {
    for (const p of PAGINAS_RAMO)
      expect(comRamoDaPagina('', p.caminho)).toBe(extraDoCadastro(p.licenca, p.segmento));
  });

  it('soma ao que o botão já leva, sem trocar a licença escolhida', () => {
    expect(comRamoDaPagina('origem=x', '/sistema-para-estudio-de-tatuagem')).toBe(
      'licenca=tatuagem&segmento=tatuagem&origem=x',
    );
    expect(comRamoDaPagina('licenca=beleza', '/barbearia')).toBe('licenca=beleza');
    expect(comRamoDaPagina('', '/')).toBe('');
    expect(comRamoDaPagina('plano=pro', null)).toBe('plano=pro');
  });
});
