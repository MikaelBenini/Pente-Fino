import { describe, expect, it } from 'vitest';
import {
  metricasDoAtendimento,
  tempoDeResposta,
  type EventoParaMetrica,
  type MensagemParaMetrica,
} from './metricas-atendimento.js';

const em = (hhmm: string, dia = '2026-12-18') => new Date(`${dia}T${hhmm}:00-03:00`);
const entra = (telefone: string, hhmm: string, dia?: string): MensagemParaMetrica => ({
  telefone,
  direcao: 'entrada',
  criadoEm: em(hhmm, dia),
  autorId: null,
  peloCelular: false,
});
const bot = (telefone: string, hhmm: string): MensagemParaMetrica => ({
  telefone,
  direcao: 'saida',
  criadoEm: em(hhmm),
  autorId: null,
  peloCelular: false,
});
const equipe = (telefone: string, hhmm: string, autorId: string | null): MensagemParaMetrica => ({
  telefone,
  direcao: 'saida',
  criadoEm: em(hhmm),
  autorId,
  peloCelular: autorId === null,
});
const pediu = (telefone: string, hhmm: string): EventoParaMetrica => ({
  telefone,
  para: 'aguardando',
  criadoEm: em(hhmm),
});

describe('métricas do atendimento', () => {
  it('conta conversas, novos, quem pediu a equipe e o que o bot resolveu', () => {
    const r = metricasDoAtendimento(
      [
        entra('a', '09:00'),
        bot('a', '09:00'),
        entra('b', '10:00'),
        bot('b', '10:00'),
        entra('c', '11:00'),
        entra('a', '15:00', '2026-12-19'),
      ],
      [pediu('b', '10:01')],
      new Set(['a', 'x']),
    );
    expect(r).toMatchObject({
      conversas: 3,
      novos: 1,
      pediramEquipe: 1,
      resolvidasPeloBot: 2,
      semResposta: 1,
      primeiraRespostaMin: null,
    });
    expect(r.porDia).toEqual([
      { dia: '2026-12-18', conversas: 3, pediramEquipe: 1 },
      { dia: '2026-12-19', conversas: 1, pediramEquipe: 0 },
    ]);
  });

  it('tempo até a primeira resposta da equipe, por pessoa e no geral (mediana)', () => {
    const r = metricasDoAtendimento(
      [
        entra('a', '09:00'),
        equipe('a', '09:10', 'ana'),
        equipe('a', '09:12', 'ana'),
        entra('b', '10:00'),
        equipe('b', '10:30', 'bruno'),
        entra('c', '11:00'),
        equipe('c', '11:04', null),
      ],
      [pediu('a', '09:00'), pediu('b', '10:00'), pediu('c', '11:00')],
      new Set(),
    );
    expect(r.primeiraRespostaMin).toBe(10);
    expect(r.semResposta).toBe(0);
    expect(r.porPessoa).toEqual([
      { usuarioId: 'ana', conversas: 1, mensagens: 2, primeiras: 1, primeiraRespostaMin: 10 },
      { usuarioId: 'bruno', conversas: 1, mensagens: 1, primeiras: 1, primeiraRespostaMin: 30 },
      { usuarioId: null, conversas: 1, mensagens: 1, primeiras: 1, primeiraRespostaMin: 4 },
    ]);
  });

  it('pedido repetido antes da resposta conta uma vez; depois da resposta, conta de novo', () => {
    const r = metricasDoAtendimento(
      [
        entra('a', '09:00'),
        equipe('a', '09:20', 'ana'),
        entra('a', '12:00'),
        equipe('a', '12:05', 'ana'),
      ],
      [pediu('a', '09:00'), pediu('a', '09:10'), pediu('a', '12:00')],
      new Set(),
    );
    expect(r.porPessoa[0]).toMatchObject({ primeiras: 2 });
    expect(r.primeiraRespostaMin).toBe(13);
  });

  it('o tempo na tela', () => {
    expect([null, 0, 5, 60, 80, 1440, 4000].map(tempoDeResposta)).toEqual([
      '—',
      'menos de 1 min',
      '5 min',
      '1 h',
      '1 h 20 min',
      '1 dia',
      '3 dias',
    ]);
  });
});
