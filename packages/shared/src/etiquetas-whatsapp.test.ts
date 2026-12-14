import { describe, expect, it } from 'vitest';
import {
  contatosDaEtiqueta,
  etiquetaDoNomeWhatsapp,
  mudancasDaEtiqueta,
  nomeDaEtiquetaWhatsapp,
} from './etiquetas-whatsapp.js';

describe('nome da etiqueta', () => {
  const nossas = [{ nome: 'Cliente' }, { nome: 'Família' }, { nome: '⭐' }];
  it('casa sem diferenciar maiúsculas e com os acentos que a Evolution perde', () => {
    expect(etiquetaDoNomeWhatsapp('cliente', nossas)?.nome).toBe('Cliente');
    expect(etiquetaDoNomeWhatsapp(' Famlia ', nossas)?.nome).toBe('Família');
    expect(etiquetaDoNomeWhatsapp('VIP', nossas)).toBeNull();
    // Só emoji dos dois lados não é o mesmo nome.
    expect(etiquetaDoNomeWhatsapp('', nossas)).toBeNull();
  });
  it('cabe em 30 letras e nunca fica vazio', () => {
    expect(nomeDaEtiquetaWhatsapp('  Novo   cliente ', '1')).toBe('Novo cliente');
    expect(nomeDaEtiquetaWhatsapp('', '7')).toBe('Etiqueta 7');
    expect(nomeDaEtiquetaWhatsapp('x'.repeat(50), '7')).toHaveLength(30);
  });
});

describe('quem tem a etiqueta', () => {
  it('junta telefone e número escondido, ignora grupo e conta quem está sem número', () => {
    const r = contatosDaEtiqueta(
      '5',
      [
        { jid: '551188887777@s.whatsapp.net', etiquetas: ['5'] },
        { jid: '900@lid', etiquetas: ['1', '5'] },
        { jid: '901@lid', etiquetas: ['5'] },
        { jid: '120363@g.us', etiquetas: ['5'] },
        { jid: '5511911112222@s.whatsapp.net', etiquetas: [] },
        { jid: '5511933334444@s.whatsapp.net', etiquetas: null },
        // O 900 também aparece pelo telefone, sem a etiqueta: vale a que tem.
        { jid: '5511955556666@s.whatsapp.net', etiquetas: [] },
      ],
      new Map([['900', '5511955556666']]),
    );
    expect([...r.com.keys()]).toEqual(['5511988887777', '5511955556666']);
    expect([...r.sem]).toEqual(['5511911112222']);
    expect(r.semNumero).toBe(1);
  });
});

describe('mudanças', () => {
  const marca = (t: string) => `#${t}`;
  it('põe só em quem é novo e tira só de quem perdeu lá', () => {
    const atual = {
      com: new Map([
        ['1', []],
        ['2', []],
      ]),
      sem: new Set(['3', '4']),
    };
    expect(mudancasDaEtiqueta(atual, new Set(['#1', '#3', '#9']), marca)).toEqual({
      por: ['2'],
      tirar: ['3'],
    });
  });
});
