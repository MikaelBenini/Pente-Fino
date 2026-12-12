import { describe, expect, it } from 'vitest';
import {
  contarHashtags,
  contarMencoes,
  corteParaInstagram,
  desistiuDaPostagem,
  erroDaLegenda,
  erroDoHorarioDaPostagem,
  postagemInstagramSchema,
  PROPORCAO_MAXIMA_INSTAGRAM,
  PROPORCAO_MINIMA_INSTAGRAM,
} from './postagem-instagram.js';

const agora = new Date('2026-12-12T12:00:00Z');
const daqui = (min: number) => new Date(agora.getTime() + min * 60_000);
const U = '0b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e';
const F = '0b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2f';

describe('legenda', () => {
  it('conta hashtags com acento e menções, sem contar e-mail', () => {
    expect(contarHashtags('Corte #degradê #barba_feita # solto')).toBe(2);
    expect(contarMencoes('com @joao.silva, fale em contato@exemplo.com')).toBe(1);
  });
  it('até 2.200 letras, 30 hashtags e 20 menções', () => {
    expect(erroDaLegenda('a'.repeat(2200))).toBeNull();
    expect(erroDaLegenda('a'.repeat(2201))).toContain('2.200');
    expect(erroDaLegenda('#a '.repeat(30))).toBeNull();
    expect(erroDaLegenda('#a '.repeat(31))).toContain('30 hashtags');
    expect(erroDaLegenda('@a '.repeat(21))).toContain('20 menções');
  });
});

describe('horário', () => {
  it('de 10 minutos a 180 dias à frente', () => {
    expect(erroDoHorarioDaPostagem(daqui(9), agora)).toContain('10 minutos');
    expect(erroDoHorarioDaPostagem(daqui(10), agora)).toBeNull();
    expect(erroDoHorarioDaPostagem(daqui(181 * 1440), agora)).toContain('180 dias');
    expect(erroDoHorarioDaPostagem(new Date('x'), agora)).toBe('Escolha o dia e a hora.');
  });
  it('desiste um dia depois do horário escolhido', () => {
    expect(desistiuDaPostagem(daqui(-23 * 60), agora)).toBe(false);
    expect(desistiuDaPostagem(daqui(-25 * 60), agora)).toBe(true);
  });
});

describe('corte da foto', () => {
  it('a que serve fica inteira', () => {
    expect(corteParaInstagram(1080, 1350)).toEqual({ x: 0, y: 0, largura: 1080, altura: 1350 });
    expect(corteParaInstagram(1000, 1000)).toEqual({ x: 0, y: 0, largura: 1000, altura: 1000 });
  });
  it('a do celular em pé (9:16) e a panorâmica entram na faixa, cortadas no meio', () => {
    for (const [l, a] of [
      [901, 1600],
      [1600, 533],
      [1441, 3001],
    ] as const) {
      const c = corteParaInstagram(l, a);
      const p = c.largura / c.altura;
      expect(p).toBeGreaterThanOrEqual(PROPORCAO_MINIMA_INSTAGRAM);
      expect(p).toBeLessThanOrEqual(PROPORCAO_MAXIMA_INSTAGRAM);
      expect(Math.abs(l - c.largura - 2 * c.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(a - c.altura - 2 * c.y)).toBeLessThanOrEqual(1);
    }
  });
});

describe('postagem enviada', () => {
  const base = { unidadeId: U, legenda: 'Oi', fotos: [F], acao: 'agora' };
  const erros = (d: object) =>
    postagemInstagramSchema.safeParse({ ...base, ...d }).error?.issues.map((i) => i.path[0]);
  it('publicar ou agendar pede foto; agendar pede a hora', () => {
    expect(erros({})).toBeUndefined();
    expect(erros({ fotos: [] })).toEqual(['fotos']);
    expect(erros({ acao: 'agendar' })).toEqual(['agendadaPara']);
    expect(erros({ fotos: [F, F] })).toEqual(['fotos']);
  });
  it('rascunho aceita só a legenda ou só a foto, nunca vazio', () => {
    expect(erros({ acao: 'rascunho', fotos: [] })).toBeUndefined();
    expect(erros({ acao: 'rascunho', legenda: '' })).toBeUndefined();
    expect(erros({ acao: 'rascunho', legenda: ' ', fotos: [] })).toEqual(['legenda']);
  });
});
