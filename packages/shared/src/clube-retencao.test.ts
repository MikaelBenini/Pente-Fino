import { describe, expect, it } from 'vitest';
import {
  cicloDaAdesao,
  itemClubeSchema,
  somarCiclos,
  textoClubeNoBot,
  valorPorMes,
  vencimentoDepoisDaBaixa,
} from './clube.js';
import { textoInclui } from './clube-online.js';
import {
  falhaDoEvento,
  preverClube,
  riscoDoAssinante,
  textoParaAssinante,
} from './clube-retencao.js';

describe('plano semanal e quinzenal', () => {
  it('o ciclo e o vencimento andam 7 e 14 dias; o mensal mantém o dia', () => {
    expect(somarCiclos('2026-12-28', 1, 'semanal')).toBe('2027-01-04');
    expect(somarCiclos('2026-12-28', 1, 'quinzenal')).toBe('2027-01-11');
    expect(somarCiclos('2026-01-31', 1)).toBe('2026-02-28');
    expect(cicloDaAdesao('2026-12-20', 'semanal')).toEqual({ de: '2026-12-13', ate: '2026-12-19' });
    expect(cicloDaAdesao('2026-12-20')).toEqual({ de: '2026-11-20', ate: '2026-12-19' });
  });

  it('a baixa anda um ciclo; parado há mais de um ciclo, recomeça hoje', () => {
    expect(vencimentoDepoisDaBaixa('2026-12-10', '2026-12-13', 'semanal')).toBe('2026-12-17');
    expect(vencimentoDepoisDaBaixa('2026-12-01', '2026-12-13', 'semanal')).toBe('2026-12-20');
  });

  it('quanto rende por mês e como aparece no texto', () => {
    expect(valorPorMes(3_000, 'semanal')).toBe(13_000);
    expect(valorPorMes(6_000, 'quinzenal')).toBe(13_000);
    expect(valorPorMes(9_990, 'mensal')).toBe(9_990);
    expect(textoInclui('Corte', 1, 'semanal')).toBe('1× Corte por semana');
    expect(
      textoClubeNoBot(
        {
          planos: [{ nome: 'Semanal', valor: 3_000, ciclo: 'semanal', inclusos: '1 corte' }],
          assinatura: null,
        },
        (v) => `R$ ${v / 100}`,
      ),
    ).toContain('Semanal: R$ 30 por semana');
  });

  it('sem ciclo (tela antiga), o plano é mensal', () => {
    const r = itemClubeSchema.parse({
      unidadeId: '0198a5b0-0000-7000-8000-000000000001',
      tipo: 'acesso',
      nome: 'Livre',
      valor: 100,
      limiteUsoMes: null,
      servicos: [],
    });
    expect(r.ciclo).toBe('mensal');
  });
});

describe('falhaDoEvento', () => {
  it.each([
    ['PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', 'PENDING', 'cartao_recusado'],
    ['PAYMENT_OVERDUE', 'OVERDUE', 'nao_pagou'],
    // Pagou antes de o aviso chegar.
    ['PAYMENT_OVERDUE', 'RECEIVED', null],
    ['PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', 'CONFIRMED', null],
    ['PAYMENT_CREATED', 'PENDING', null],
  ] as const)('%s com status %s → %s', (e, s, r) => expect(falhaDoEvento(e, s)).toBe(r));
});

describe('riscoDoAssinante', () => {
  const base = {
    vencimento: '2026-12-20' as const,
    inicio: '2026-06-20' as const,
    ultimaVisita: '2026-12-05' as const,
    falha: null,
    ciclo: 'mensal' as const,
    hoje: '2026-12-13' as const,
  };
  it('em dia e vindo: sem risco', () => expect(riscoDoAssinante(base).motivos).toEqual([]));
  it('cartão recusado vem primeiro e não repete como vencida', () => {
    const r = riscoDoAssinante({
      ...base,
      falha: 'cartao_recusado',
      vencimento: '2026-12-10',
      ultimaVisita: '2026-11-01',
    });
    expect(r).toEqual({ motivos: ['cartao_recusado', 'sem_vir'], diasAtraso: 3, diasSemVir: 42 });
  });
  it('quem acabou de entrar e ainda não veio não é sumido', () => {
    expect(riscoDoAssinante({ ...base, inicio: '2026-12-01', ultimaVisita: null }).motivos).toEqual(
      [],
    );
    expect(riscoDoAssinante({ ...base, inicio: '2026-11-13', ultimaVisita: null }).motivos).toEqual(
      ['sem_vir'],
    );
  });
  it('o semanal preocupa antes do mensal', () => {
    const d = { ...base, ultimaVisita: '2026-11-21' as const };
    expect(riscoDoAssinante(d).motivos).toEqual([]);
    expect(riscoDoAssinante({ ...d, ciclo: 'semanal' }).motivos).toEqual(['sem_vir']);
  });
});

describe('preverClube', () => {
  it('soma o que entrou e as renovações até o fim do mês; o atrasado fica à parte', () => {
    expect(
      preverClube({
        recebido: 50_000,
        hoje: '2026-12-13',
        fim: '2026-12-31',
        adesoes: [
          { vencimento: '2026-12-20', valor: 10_000, ciclo: 'mensal' },
          { vencimento: '2027-01-05', valor: 10_000, ciclo: 'mensal' },
          // 14, 21 e 28/12.
          { vencimento: '2026-12-14', valor: 3_000, ciclo: 'semanal' },
          { vencimento: '2026-12-01', valor: 8_000, ciclo: 'mensal' },
        ],
      }),
    ).toEqual({ recebido: 50_000, aReceber: 19_000, atrasado: 8_000, total: 69_000 });
  });
});

describe('textoParaAssinante', () => {
  const d = {
    cliente: 'Paulo Pagante',
    barbearia: 'Navalha',
    plano: 'Clube Corte',
    valor: 9_990,
    ciclo: 'mensal' as const,
    vencimento: '2026-12-10' as const,
  };
  it('com link, manda a página para pagar; sem link, oferece o Pix', () => {
    const t = textoParaAssinante({ ...d, motivo: 'cartao_recusado', linkPagamento: 'https://x/i' });
    expect(t).toContain('Oi, Paulo!');
    expect(t).toContain('não passou');
    expect(t).toContain('https://x/i');
    expect(textoParaAssinante({ ...d, motivo: 'vencida', linkPagamento: null })).toContain(
      'venceu em 10/12',
    );
    expect(textoParaAssinante({ ...d, motivo: 'sem_vir', linkPagamento: null })).not.toContain(
      'mensalidade',
    );
  });
});
