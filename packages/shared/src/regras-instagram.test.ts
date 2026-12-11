import { describe, expect, it } from 'vitest';
import {
  MAXIMO_BYTES_TEXTO_INSTAGRAM,
  partirTextoInstagram,
  podeEnviarNoInstagram,
} from './regras-instagram.js';

const agora = new Date('2026-12-11T15:00:00Z');
const ha = (horas: number) => new Date(agora.getTime() - horas * 3_600_000);

describe('regras da Meta para responder no Direct (ADR 0026)', () => {
  it('ninguém escreve primeiro: sem mensagem do cliente, nem o bot nem a equipe', () => {
    for (const quem of ['bot', 'equipe'] as const)
      expect(podeEnviarNoInstagram({ ultimaDoCliente: null, agora, quem })).toEqual({
        pode: false,
        motivo: 'sem_mensagem_do_cliente',
      });
  });

  it('até 24 horas: bot e equipe respondem, sem marca', () => {
    for (const quem of ['bot', 'equipe'] as const) {
      const r = podeEnviarNoInstagram({ ultimaDoCliente: ha(24), agora, quem });
      expect(r.pode && r.autorizacao.tag).toBeNull();
    }
    // Relógio adiantado do lado da Meta: conta como agora.
    expect(podeEnviarNoInstagram({ ultimaDoCliente: ha(-1), agora, quem: 'bot' }).pode).toBe(true);
  });

  it('depois de 24 horas o bot para, sempre', () => {
    expect(
      podeEnviarNoInstagram({
        ultimaDoCliente: ha(24.01),
        agora,
        quem: 'bot',
        humanoLiberado: true,
      }),
    ).toEqual({ pode: false, motivo: 'janela_fechada' });
  });

  it('a equipe até 7 dias só com a permissão da Meta, e com a marca HUMAN_AGENT', () => {
    expect(podeEnviarNoInstagram({ ultimaDoCliente: ha(30), agora, quem: 'equipe' })).toEqual({
      pode: false,
      motivo: 'sem_permissao_humano',
    });
    const r = podeEnviarNoInstagram({
      ultimaDoCliente: ha(7 * 24),
      agora,
      quem: 'equipe',
      humanoLiberado: true,
    });
    expect(r.pode && r.autorizacao.tag).toBe('HUMAN_AGENT');
    expect(
      podeEnviarNoInstagram({
        ultimaDoCliente: ha(7 * 24 + 0.01),
        agora,
        quem: 'equipe',
        humanoLiberado: true,
      }),
    ).toEqual({ pode: false, motivo: 'janela_humano_fechada' });
  });
});

describe('texto em partes de até 1.000 bytes', () => {
  const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
  it('curto fica inteiro; vazio some', () => {
    expect(partirTextoInstagram('  Oi! Tudo bem?  ')).toEqual(['Oi! Tudo bem?']);
    expect(partirTextoInstagram('   ')).toEqual([]);
  });
  it('longo com acento e emoji: cada parte cabe e nada se perde', () => {
    const texto = Array.from({ length: 300 }, (_, i) => `ação${i} 😀`).join(' ');
    const partes = partirTextoInstagram(texto);
    expect(partes.length).toBeGreaterThan(1);
    for (const p of partes) expect(bytes(p)).toBeLessThanOrEqual(MAXIMO_BYTES_TEXTO_INSTAGRAM);
    expect(partes.join(' ').replace(/\s+/g, ' ')).toBe(texto);
  });
  it('palavra maior que o limite é cortada por caractere, sem quebrar o emoji', () => {
    const partes = partirTextoInstagram('😀'.repeat(300), 100);
    for (const p of partes) {
      expect(bytes(p)).toBeLessThanOrEqual(100);
      expect(p).toMatch(/^(😀)+$/u);
    }
    expect(partes.join('')).toBe('😀'.repeat(300));
  });
});
