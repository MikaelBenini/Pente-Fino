import { describe, expect, it } from 'vitest';
import { valorDaCobranca } from './assinatura.js';
import {
  LINHA_PRINCIPAL,
  bloqueioNovoNumero,
  instanciaAdicional,
  linhaDaConexao,
  novoNumeroSchema,
  precoDoNumeroAdicional,
  valorDosNumeros,
} from './numeros-whatsapp.js';
import { TABELA_ATUAL, lerTabelasPreco, tabelaVigente } from './planos.js';

describe('vários números na unidade (ADR 0042)', () => {
  it('o principal fala na linha vazia; o adicional, na linha do próprio id', () => {
    expect(linhaDaConexao({ id: 'c1', unidadePrincipalId: 'u1' })).toBe(LINHA_PRINCIPAL);
    expect(linhaDaConexao({ id: 'c2', unidadePrincipalId: null })).toBe('c2');
    expect(instanciaAdicional('c2')).toBe('pf-n-c2');
  });

  it('o número a mais custa o do Instagram nos planos e o número extra no Bot', () => {
    expect(precoDoNumeroAdicional('barbearia', TABELA_ATUAL)).toEqual({
      mensal: 1000,
      anualPorMes: 825,
    });
    expect(precoDoNumeroAdicional('atendimento', TABELA_ATUAL)).toEqual(
      TABELA_ATUAL.bot.numeroExtra,
    );
    expect(valorDosNumeros('beleza', 2, 'mensal', TABELA_ATUAL)).toBe(2000);
    expect(valorDosNumeros('atendimento', 1, 'anualPorMes', TABELA_ATUAL)).toBe(2490);
    expect(valorDosNumeros('barbearia', 0, 'mensal', TABELA_ATUAL)).toBe(0);
  });

  it('soma na cobrança fora do cupom, também no Pro (não vem incluso)', () => {
    // Pro mensal R$ 149,90 com 50% de cupom e dois números a mais.
    expect(
      valorDaCobranca('pro', 'mensal', 1, TABELA_ATUAL, 5000, false, 'barbearia', false, 0, 2),
    ).toBe(7495 + 2000);
    // No anual, os 12 meses de uma vez.
    expect(
      valorDaCobranca('basico', 'anual', 1, TABELA_ATUAL, 0, false, 'barbearia', false, 0, 1),
    ).toBe((6690 + 825) * 12);
  });

  it('tabela gravada antes do campo vale o preço de fábrica', () => {
    const antiga: Record<string, unknown> = { ...TABELA_ATUAL, desde: '2027-02-01' };
    delete antiga.numeroAdicional;
    const t = tabelaVigente(lerTabelasPreco([antiga]), '2027-02-01');
    expect(t.numeroAdicional).toEqual({ mensal: 1000, anualPorMes: 825 });
  });

  it('o nome do número tem de 1 a 40 letras', () => {
    expect(novoNumeroSchema.safeParse({ nome: '  Vendas ' }).data).toEqual({ nome: 'Vendas' });
    expect(novoNumeroSchema.safeParse({ nome: ' ' }).success).toBe(false);
    expect(novoNumeroSchema.safeParse({ nome: 'x'.repeat(41) }).success).toBe(false);
  });

  it('outro número só com o principal, sem cancelamento marcado e até o máximo', () => {
    const ok = { temPrincipal: true, quantos: 1, cancelamentoMarcado: false };
    expect(bloqueioNovoNumero(ok)).toBeNull();
    expect(bloqueioNovoNumero({ ...ok, temPrincipal: false })).toMatch(/principal/);
    expect(bloqueioNovoNumero({ ...ok, cancelamentoMarcado: true })).toMatch(/cancelamento/);
    expect(bloqueioNovoNumero({ ...ok, quantos: 5 })).toMatch(/até 5/);
  });
});
