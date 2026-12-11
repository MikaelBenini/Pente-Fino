import { describe, expect, it } from 'vitest';
import { conectarInstagramSchema, instagramIncluso, valorDoInstagram } from './instagram.js';

describe('Instagram adicional (ADR 0026)', () => {
  it('incluído no Pro e no Premium; pagam Agenda, Básico e a Licença Atendimento', () => {
    expect(instagramIncluso('pro', 'barbearia')).toBe(true);
    expect(instagramIncluso('premium', 'estetica')).toBe(true);
    expect(instagramIncluso('basico', 'barbearia')).toBe(false);
    expect(instagramIncluso('agenda', 'beleza')).toBe(false);
    expect(instagramIncluso('agenda', 'atendimento')).toBe(false);
  });

  it('R$ 10,00 por conta conectada (anual R$ 8,25), zero quando incluso ou sem conta', () => {
    expect(valorDoInstagram('basico', 'barbearia', 1)).toBe(1000);
    expect(valorDoInstagram('agenda', 'atendimento', 2)).toBe(2000);
    expect(valorDoInstagram('agenda', 'atendimento', 2, 'anualPorMes')).toBe(1650);
    expect(valorDoInstagram('premium', 'barbearia', 3)).toBe(0);
    expect(valorDoInstagram('basico', 'barbearia', 0)).toBe(0);
  });

  it('token: inteiro, sem espaços', () => {
    expect(
      conectarInstagramSchema.safeParse({ token: '  IGAAx'.padEnd(40, 'a') + '  ' }).success,
    ).toBe(true);
    expect(conectarInstagramSchema.safeParse({ token: 'curto' }).success).toBe(false);
    expect(conectarInstagramSchema.safeParse({ token: 'abc def'.padEnd(40, 'x') }).success).toBe(
      false,
    );
  });
});
