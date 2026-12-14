import { describe, expect, it } from 'vitest';
import {
  dizQueEhIa,
  GRUPOS_MENSAGEM_BOT,
  MENSAGENS_BOT_PADRAO,
  MENSAGENS_DESLIGAVEIS,
  menuBotPadrao,
  responder,
  TIPOS_MENSAGEM_BOT,
  type ContextoConversa,
  type MensagensBot,
} from './bot.js';
import { mensagensBotSchema } from './esquemas-bot.js';
import { textoAvisoIa } from './ia.js';
import { vocabulario } from './vocabulario.js';

const ctx: ContextoConversa = {
  cliente: 'Ana Souza',
  barbearia: 'Aurora',
  unidade: 'Centro',
  endereco: 'Rua A, 10',
  horario: 'de segunda a sábado, das 9h às 19h',
  link: 'https://exemplo.dev/b/aurora',
  precos: [],
  dentroDoHorario: true,
  pedirConsentimento: false,
  agora: new Date('2026-12-14T15:00:00Z'),
};
const menu = menuBotPadrao(vocabulario('barbearia'), true);
const semNada: MensagensBot = {
  ...MENSAGENS_BOT_PADRAO,
  ...Object.fromEntries(MENSAGENS_DESLIGAVEIS.map((t) => [t, ''])),
};

describe('mensagens prontas: o dono edita e desliga', () => {
  it('cada mensagem aparece uma vez só na tela', () => {
    const nosGrupos = GRUPOS_MENSAGEM_BOT.flatMap((g) => g.tipos);
    expect([...nosGrupos].sort()).toEqual([...TIPOS_MENSAGEM_BOT].sort());
  });

  it('desligadas, o bot manda só o menu e as respostas do dono', () => {
    const oi = responder(menu, semNada, null, 'oi', { ...ctx, dentroDoHorario: false });
    expect(oi.respostas).toHaveLength(1);
    expect(oi.respostas[0]).toContain(menu.menu.texto);
    // Não entendeu: ficam só as opções, sem linha vazia em cima.
    const erro = responder(menu, semNada, oi.sessao, 'xyzw', ctx);
    expect(erro.respostas).toHaveLength(1);
    expect(erro.respostas[0]).toMatch(/^\S/);
    expect(responder(menu, semNada, oi.sessao, 'obrigado', ctx).respostas).toEqual([]);
    const preco = responder(menu, semNada, oi.sessao, 'preços', ctx);
    expect(preco.respostas.join()).not.toContain('Digite 0');
  });

  it('o texto do dono entra no lugar do que era fixo', () => {
    const m = { ...MENSAGENS_BOT_PADRAO, digite_zero: 'Mande 0 e volte ao começo, {cliente}.' };
    const oi = responder(menu, m, null, 'oi', ctx);
    expect(responder(menu, m, oi.sessao, 'preços', ctx).respostas.at(-1)).toBe(
      'Mande 0 e volte ao começo, Ana.',
    );
  });

  it('só pode ficar vazia a que dá para desligar', () => {
    const vale = (mensagens: object) => mensagensBotSchema.safeParse({ mensagens }).success;
    expect(vale({ boas_vindas: '', digite_zero: '' })).toBe(true);
    for (const t of ['saida_avisos', 'lembrete_primeiro', 'aviso_ia'])
      expect(vale({ [t]: '' })).toBe(false);
  });

  it('o aviso da IA é livre, mas diz que é uma IA', () => {
    const vale = (aviso_ia: string) =>
      mensagensBotSchema.safeParse({ mensagens: { aviso_ia } }).success;
    expect(vale('Oi! Aqui é a Bia.')).toBe(false);
    expect(vale('Oi, dia bom! Sou a Maria.')).toBe(false);
    expect(vale('Oi! Sou a IA da Aurora.')).toBe(true);
    expect(vale('Aqui é {assistente}.')).toBe(true);
    expect(dizQueEhIa('Uso inteligência artificial para responder.')).toBe(true);
    expect(textoAvisoIa('Bia', 'Aqui é {assistente}!')).toBe(
      'Aqui é Bia, o atendimento automático (IA)!',
    );
    // Texto apagado no banco: vale o de fábrica.
    expect(dizQueEhIa(textoAvisoIa(null, ''))).toBe(true);
  });
});
