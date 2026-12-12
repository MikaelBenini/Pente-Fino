import { describe, expect, it } from 'vitest';
import {
  cabeNoPedido,
  enxugarParaIa,
  mesmoValor,
  pedeConferencia,
  perguntaAssistenteSchema,
  propostaVencida,
  sugestoesDoAssistente,
} from './assistente-painel.js';

describe('o que vai para a IA', () => {
  it('tira contato e documento em qualquer nível e mantém os números', () => {
    expect(
      enxugarParaIa({
        nome: 'Ana',
        telefone: '11999990000',
        email: 'a@b.c',
        dados: [{ cpf: '1', total: 4500, catalogo: 'corte', formas: { pix: 100 } }],
        vazio: null,
      }),
    ).toEqual({
      nome: 'Ana',
      dados: [{ total: 4500, catalogo: 'corte', formas: { pix: 100 } }],
    });
  });

  it('corta lista longa avisando quantos há', () => {
    const r = enxugarParaIa(Array.from({ length: 75 }, (_, i) => i)) as unknown[];
    expect(r).toHaveLength(61);
    expect(r.at(-1)).toEqual({ aviso: 'mostrando 60 de 75' });
    expect(cabeNoPedido('x'.repeat(30_000))).toBe(false);
  });
});

describe('alterações', () => {
  it('dinheiro e várias de uma vez pedem conferência; bloqueio só o botão', () => {
    expect(pedeConferencia('preco', 1)).toBe(true);
    expect(pedeConferencia('despesa', 1)).toBe(true);
    expect(pedeConferencia('bloqueio', 1)).toBe(false);
    expect(pedeConferencia('bloqueio', 2)).toBe(true);
  });

  it('compara sem ligar para a ordem das chaves; a proposta vence em 30 min', () => {
    expect(mesmoValor({ a: 1, b: null }, { b: null, a: 1 })).toBe(true);
    expect(mesmoValor([100, 200], [200, 100])).toBe(false);
    expect(mesmoValor(undefined, null)).toBe(true);
    const t = new Date('2026-12-12T12:00:00Z');
    expect(propostaVencida(t, new Date('2026-12-12T12:29:00Z'))).toBe(false);
    expect(propostaVencida(t, new Date('2026-12-12T12:31:00Z'))).toBe(true);
  });
});

it('pergunta vazia é recusada; quem não é dono não recebe a sugestão de mudanças', () => {
  expect(perguntaAssistenteSchema.safeParse({ texto: ' ' }).success).toBe(false);
  expect(sugestoesDoAssistente(false, true).join()).not.toMatch(/mudou no sistema/);
});
