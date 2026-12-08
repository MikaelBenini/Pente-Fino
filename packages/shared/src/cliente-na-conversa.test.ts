import { describe, expect, it } from 'vitest';
import { seloDoCliente, type HistoricoNaConversa } from './cliente-na-conversa.js';

// Quem é o cliente na conversa (08/12/2026).
const agora = new Date('2026-12-08T15:00:00Z'); // 12:00 em São Paulo
const vazio: HistoricoNaConversa = {
  atendimentos: 0,
  ultimo: null,
  proximo: null,
  primeiraConversa: '2026-12-08T14:50:00Z',
};

describe('seloDoCliente', () => {
  it('primeira conversa hoje e nenhum atendimento: cliente novo (e do anúncio)', () => {
    expect(seloDoCliente(vazio, agora)).toEqual({
      tipo: 'novo',
      titulo: 'Cliente novo',
      detalhes: [],
    });
    expect(seloDoCliente(vazio, agora, { doAnuncio: true }).titulo).toBe(
      'Cliente novo, veio do anúncio',
    );
  });

  it('com atendimentos: quantos, o último com os serviços e o próximo horário', () => {
    const s = seloDoCliente(
      {
        atendimentos: 5,
        ultimo: { em: '2026-11-12T18:00:00Z', servicos: ['Corte', 'Barba'] },
        proximo: '2026-12-11T18:00:00Z',
        primeiraConversa: '2026-08-01T12:00:00Z',
      },
      agora,
    );
    expect(s).toEqual({
      tipo: 'cliente',
      titulo: '5 atendimentos',
      detalhes: ['Último em 12/11 (Corte + Barba)', 'Próximo: sexta, 11 de dezembro às 15:00'],
    });
    expect(seloDoCliente({ ...vazio, atendimentos: 1, ultimo: null }, agora).titulo).toBe(
      '1 atendimento',
    );
  });

  it('sem atendimento, mas conversou antes de hoje: já conversou antes, desde quando', () => {
    const s = seloDoCliente({ ...vazio, primeiraConversa: '2026-11-03T13:00:00Z' }, agora);
    expect(s).toEqual({
      tipo: 'conhecido',
      titulo: 'Já conversou antes',
      detalhes: ['Primeira conversa em 03/11'],
    });
  });

  it('novo com horário marcado mostra o horário (não oferecer marcar de novo)', () => {
    const s = seloDoCliente({ ...vazio, proximo: '2026-12-09T13:30:00Z' }, agora);
    expect(s.tipo).toBe('novo');
    expect(s.detalhes).toEqual(['Próximo: quarta, 9 de dezembro às 10:30']);
  });

  it('o dia vira à meia-noite de São Paulo, não de UTC', () => {
    // 01:00 UTC do dia 8 ainda é dia 7 em São Paulo: conversa de "ontem" para as 12:00 do dia 8.
    const s = seloDoCliente({ ...vazio, primeiraConversa: '2026-12-08T01:00:00Z' }, agora);
    expect(s.tipo).toBe('conhecido');
  });
});
