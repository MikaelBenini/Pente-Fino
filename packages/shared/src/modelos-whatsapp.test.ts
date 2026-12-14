import { describe, expect, it } from 'vitest';
import {
  lerModelosNaMeta,
  lerUsoDeModelo,
  modeloWhatsapp,
  nomeNaMeta,
  situacaoDoModelo,
  textoDoModelo,
  tipoDoNomeNaMeta,
  TIPOS_MODELO,
  usarModelo,
} from './modelos-whatsapp.js';
import { LIMITES_TOQUE } from './whatsapp-oficial.js';

describe('modelos da API oficial', () => {
  it.each(TIPOS_MODELO)('%s segue as regras da Meta', (tipo) => {
    const m = modeloWhatsapp(tipo);
    const variaveis = [...m.texto.matchAll(/\{\{(\d+)\}\}/g)].map((x) => Number(x[1]));
    // Em ordem, sem pular, e cada uma com o seu exemplo.
    expect(variaveis).toEqual(m.exemplos.map((_, i) => i + 1));
    // Variável no começo ou no fim: a Meta recusa.
    expect(m.texto).not.toMatch(/^\s*\{\{|\}\}\W*$/);
    expect(m.texto.length).toBeLessThanOrEqual(1024);
    expect(m.botoes.length).toBeLessThanOrEqual(LIMITES_TOQUE.botoes);
    for (const b of m.botoes) expect([...b.rotulo].length).toBeLessThanOrEqual(20);
    expect(nomeNaMeta(tipo)).toMatch(/^[a-z0-9_]+$/);
    expect(tipoDoNomeNaMeta(nomeNaMeta(tipo))).toBe(tipo);
  });

  it('marketing sempre tem como parar de receber', () => {
    for (const t of TIPOS_MODELO.filter((t) => modeloWhatsapp(t).categoria === 'MARKETING'))
      expect(modeloWhatsapp(t).botoes.map((b) => b.valor)).toContain('SAIR');
  });

  it('valor com quebra de linha, espaços demais ou vazio é arrumado', () => {
    const u = usarModelo('retorno', ['Ana\nMaria', '   ']);
    expect(u.valores).toEqual(['Ana Maria', '-']);
    expect(textoDoModelo(usarModelo('retorno', ['Ana', 'Studio']))).toContain(
      'Oi, Ana! Faz um tempinho que você não passa na Studio.',
    );
    expect(() => usarModelo('retorno', ['Ana'])).toThrow();
  });

  it('lê o que está gravado e descarta o que não serve', () => {
    expect(lerUsoDeModelo(usarModelo('retorno', ['A', 'B']))?.tipo).toBe('retorno');
    expect(lerUsoDeModelo({ tipo: 'retorno', valores: ['A'] })).toBeNull();
    expect(lerUsoDeModelo(null)).toBeNull();
    expect(
      lerModelosNaMeta({
        retorno: { situacao: 'aprovado', categoria: 'MARKETING' },
        outro: 1,
        vaga: { situacao: 'x' },
      }),
    ).toEqual({ retorno: { situacao: 'aprovado', categoria: 'MARKETING' } });
  });

  it('só APPROVED é aprovado', () => {
    expect(['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'NOVO'].map(situacaoDoModelo)).toEqual([
      'aprovado',
      'em_analise',
      'recusado',
      'pausado',
      'em_analise',
    ]);
  });
});
