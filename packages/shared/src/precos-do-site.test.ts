import { describe, expect, it } from 'vitest';
import { TABELA_ATUAL, TABELA_PADRAO } from './planos.js';
import { comPrecos } from './precos-do-site.js';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

describe('comPrecos', () => {
  it('troca pelo preço da tabela recebida, sem ",00" em valor inteiro', () => {
    const frase =
      'Bot {{bot.mensal}}, anual {{ bot.anual }}; Agenda {{agenda.mensal}} ou {{agenda.ano}} no ano';
    expect(nbsp(comPrecos(frase, TABELA_PADRAO))).toBe(
      'Bot R$ 49,90, anual R$ 41,90; Agenda R$ 10 ou R$ 99 no ano',
    );
    expect(nbsp(comPrecos(frase, TABELA_ATUAL))).toContain('Bot R$ 79,99, anual R$ 66,90');
    expect(nbsp(comPrecos('{{economia}}', TABELA_ATUAL))).toBe('economize até R$ 504/ano');
  });

  it('entra em listas e objetos e não mexe em ícone nem em outros valores', () => {
    const icone = { $$typeof: Symbol.for('react.forward_ref'), render: () => null };
    const fim = comPrecos(
      { icone, n: 3, nada: null, itens: [{ t: 'por {{instagram.mensal}}' }] },
      { ...TABELA_ATUAL, instagram: { mensal: 1250, anualPorMes: 1000 } },
    );
    expect(fim.icone).toBe(icone);
    expect(fim).toMatchObject({ n: 3, nada: null });
    expect(nbsp(fim.itens[0]!.t)).toBe('por R$ 12,50');
  });

  it('marcador errado não vai para o ar', () => {
    for (const m of ['bto.mensal', 'bot.semanal', 'bot', 'toString.mensal'])
      expect(() => comPrecos(`{{${m}}}`, TABELA_ATUAL)).toThrow(/desconhecido/);
  });
});
