import { describe, expect, it } from 'vitest';
import { lerSaude, taxaDeFaltas, type SaudeDoNegocio } from './saude-do-negocio.js';

describe('saúde dos clientes (Fase 2, I8)', () => {
  it('faltas contam só o que chegou ao dia (atendido ou falta)', () => {
    expect(
      taxaDeFaltas(['atendido', 'falta', 'cancelado', 'agendado', 'atendido', 'atendido']),
    ).toEqual({
      marcados: 4,
      faltas: 1,
      fracao: 0.25,
    });
    expect(taxaDeFaltas(['cancelado'])).toEqual({ marcados: 0, faltas: 0, fracao: 0 });
  });

  const base: SaudeDoNegocio = {
    retorno: { atendidos: 100, novos: 20, voltaramNoPrazo: 60, taxa: 0.6 },
    faltas: { marcados: 200, faltas: 6, fracao: 0.03 },
    emRisco: 0,
    clube: { ativos: 40, novos: 5, cancelamentos: 2, recorrenteMes: 400000 },
  };

  it('tudo bem: explica o número e não pede ação', () => {
    const l = lerSaude(base);
    expect(l.retorno.significa).toBe(
      'De 100 clientes atendidos, 60 voltaram no prazo e 20 vieram pela primeira vez.',
    );
    expect(Object.values(l).some((x) => x.acao)).toBe(false);
  });

  it('pede atenção: o que fazer e para onde ir', () => {
    const l = lerSaude({
      retorno: { atendidos: 100, novos: 50, voltaramNoPrazo: 30, taxa: 0.3 },
      faltas: { marcados: 100, faltas: 12, fracao: 0.12 },
      emRisco: 7,
      clube: { ativos: 30, novos: 1, cancelamentos: 4, recorrenteMes: 300000 },
    });
    expect(l.retorno.acao).toEqual({ texto: 'Ligar o lembrete de retorno', href: '/bot' });
    expect(l.faltas.acao?.href).toBe('/bot');
    expect(l.faltas.significa).toContain('12 não vieram');
    expect(l.emRisco.acao).toEqual({ texto: 'Ver quem sumiu', href: '/clientes?aba=recuperar' });
    expect(l.clube.acao?.href).toBe('/clube');
  });
});
