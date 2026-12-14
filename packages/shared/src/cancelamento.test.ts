import { describe, expect, it } from 'vitest';
import { situacaoAssinatura } from './assinatura.js';
import {
  type ContaParaCancelar,
  desfazerCancelamento,
  planejarCancelamento,
  textoDoMotivo,
} from './cancelamento.js';

const hoje = '2026-12-14';
const paga = (periodoFim: string, pagaEm = '2026-01-10T12:00:00Z') => ({
  status: 'paga' as const,
  periodoFim,
  pagaEm,
});
const conta = (x: Partial<ContaParaCancelar> = {}): ContaParaCancelar => ({
  status: 'ativa',
  cobrancaAutomatica: true,
  cancelaEm: null,
  cortesiaAte: null,
  faturas: [paga('2026-12-04'), paga('2027-01-04')],
  ...x,
});

describe('planejarCancelamento', () => {
  it('período pago pela frente: usa até o fim dele e os dados ficam mais 90 dias', () => {
    expect(planejarCancelamento(conta(), hoje)).toEqual({
      pode: true,
      tipo: 'agendado',
      ate: '2027-01-04',
      apagaEm: '2027-04-05',
      arrependimento: false,
    });
  });

  it('o último dia pago ainda conta; sem período pago (atraso), vale agora', () => {
    expect(planejarCancelamento(conta({ faturas: [paga(hoje)] }), hoje)).toMatchObject({
      tipo: 'agendado',
      ate: hoje,
    });
    expect(planejarCancelamento(conta({ faturas: [paga('2026-12-04')] }), hoje)).toMatchObject({
      tipo: 'agora',
      ate: null,
      apagaEm: '2027-03-14',
    });
  });

  it('a cortesia conta como período; fatura em aberto não dá mais tempo', () => {
    const aberta = { status: 'aberta' as const, periodoFim: '2027-02-04', pagaEm: null };
    expect(planejarCancelamento(conta({ faturas: [aberta] }), hoje)).toMatchObject({
      tipo: 'agora',
    });
    expect(
      planejarCancelamento(conta({ faturas: [], cortesiaAte: '2027-01-31' }), hoje),
    ).toMatchObject({ ate: '2027-01-31' });
  });

  it('teste: só cancela quem já assinou, e volta ao teste como estava', () => {
    const teste = { status: 'teste' as const, faturas: [] };
    expect(planejarCancelamento(conta(teste), hoje)).toMatchObject({ pode: true, tipo: 'teste' });
    expect(planejarCancelamento(conta({ ...teste, cobrancaAutomatica: false }), hoje).pode).toBe(
      false,
    );
  });

  it('já marcado, cancelada ou suspensa: não cancela de novo', () => {
    for (const x of [
      { cancelaEm: '2027-01-04' },
      { status: 'cancelada' as const },
      { status: 'suspensa' as const },
    ])
      expect(planejarCancelamento(conta(x), hoje).pode).toBe(false);
  });

  it('primeira mensalidade paga há até 7 dias: direito de arrependimento', () => {
    const com = (dia: string) =>
      planejarCancelamento(conta({ faturas: [paga('2027-01-06', `${dia}T12:00:00Z`)] }), hoje);
    expect(com('2026-12-07')).toMatchObject({ arrependimento: true });
    expect(com('2026-12-06')).toMatchObject({ arrependimento: false });
  });
});

describe('desfazer e a situação da conta', () => {
  it('até o último dia de uso desfaz, e a cobrança volta no dia seguinte', () => {
    const c = { status: 'ativa' as const, cancelaEm: '2027-01-04' };
    expect(desfazerCancelamento(c, '2027-01-04')).toEqual({
      pode: true,
      proximaCobranca: '2027-01-05',
    });
    expect(desfazerCancelamento(c, '2027-01-05').pode).toBe(false);
    expect(desfazerCancelamento({ ...c, cancelaEm: null }, hoje).pode).toBe(false);
  });

  it('marcado: segue usando até o dia; no seguinte, só consulta (mesmo sem a rotina rodar)', () => {
    const c = { status: 'ativa' as const, testeAte: null, cancelaEm: '2027-01-04' };
    const em = (d: string) => situacaoAssinatura(c, [], new Date(`${d}T15:00:00Z`));
    expect(em('2027-01-04')).toMatchObject({ situacao: 'ativa', somenteLeitura: false });
    expect(em('2027-01-04').mensagem).toContain('04/01/2027');
    expect(em('2027-01-05')).toMatchObject({ situacao: 'cancelada', somenteLeitura: true });
  });

  it('motivo guardado com o detalhe, quando há', () => {
    expect(textoDoMotivo({ motivo: 'caro' })).toBe('Está caro para mim');
    expect(textoDoMotivo({ motivo: 'outro', detalhe: 'viagem' })).toBe('Outro motivo: viagem');
  });
});
