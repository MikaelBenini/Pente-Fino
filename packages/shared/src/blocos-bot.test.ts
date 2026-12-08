// Etapa 3 do fluxo (ADR 0025): foto ou PDF junto, perguntar e guardar, ir para outro menu.
import { describe, expect, it } from 'vitest';
import {
  MENSAGENS_BOT_PADRAO,
  TEXTO_DIGITE_0,
  caminhoAteMenu,
  responder,
  validarMenu,
  type ContextoConversa,
  type MenuBot,
  type SessaoBot,
} from './bot.js';
import { menuBotSchema } from './esquemas-bot.js';
import { menusParaIr, oQueFazDaOpcao, opcaoVazia, trocarOQueFaz } from './fluxo-bot.js';
import { cnpjValido, cpfValido, lerRespostaGuardada, TEXTO_ANOTADO } from './resposta-guardada.js';

const ctx: ContextoConversa = {
  agora: new Date('2026-12-08T14:00:00-03:00'),
  cliente: 'Ana',
  barbearia: 'Doceria Mel',
  unidade: 'Centro',
  endereco: 'Rua A, 10',
  horario: 'de segunda a sábado, das 9h às 19h',
  dentroDoHorario: true,
  link: null,
  precos: [],
};
const ANEXO = {
  id: '0193a5b2-1111-7000-8000-000000000001',
  tipo: 'pdf' as const,
  nome: 'Cardápio.pdf',
};

const menu: MenuBot = {
  menu: {
    texto: 'Como posso ajudar?',
    opcoes: [
      {
        id: 'cardapio',
        rotulo: 'Cardápio',
        resposta: 'Segue o nosso cardápio:',
        acao: null,
        submenu: null,
        anexo: ANEXO,
      },
      {
        id: 'encomendas',
        rotulo: 'Encomendas',
        resposta: '',
        acao: null,
        submenu: {
          texto: 'Encomendas:',
          opcoes: [
            {
              id: 'email',
              rotulo: 'Receber o orçamento por e-mail',
              resposta: 'Qual o seu e-mail?',
              acao: null,
              submenu: null,
              guardar: 'email',
            },
            {
              id: 'bolos',
              rotulo: 'Bolos',
              resposta: '',
              acao: null,
              submenu: { texto: 'Bolos:', opcoes: [opcao('choc', 'Chocolate')] },
            },
          ],
        },
      },
      {
        id: 'atalho',
        rotulo: 'Ver os bolos',
        resposta: '',
        acao: null,
        submenu: null,
        irPara: 'bolos',
      },
    ],
  },
  palavrasChave: [{ id: 'g1', palavras: ['preço'], resposta: 'Tabela', acao: null }],
};
function opcao(id: string, rotulo: string) {
  return { id, rotulo, resposta: `${rotulo}!`, acao: null, submenu: null };
}
const fala = (s: SessaoBot | null, entrada: string) =>
  responder(menu, MENSAGENS_BOT_PADRAO, s, entrada, ctx);
const ate = (...entradas: string[]) =>
  entradas.reduce<SessaoBot | null>((s, e) => fala(s, e).sessao, null);

describe('resposta guardada', () => {
  it('confere CPF e CNPJ pelos dígitos', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('529.982.247-26')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cnpjValido('11.222.333/0001-82')).toBe(false);
  });

  it('tira o dado do meio da frase e formata', () => {
    expect(lerRespostaGuardada('email', 'meu email é Ana@Gmail.com')).toEqual({
      ok: true,
      valor: 'ana@gmail.com',
    });
    expect(lerRespostaGuardada('documento', 'cpf 52998224725')).toEqual({
      ok: true,
      valor: '529.982.247-25',
    });
    expect(lerRespostaGuardada('documento', '11222333000181')).toEqual({
      ok: true,
      valor: '11.222.333/0001-81',
    });
    expect(lerRespostaGuardada('nome', 'meu nome é ana de souza')).toEqual({
      ok: true,
      valor: 'Ana de Souza',
    });
    expect(lerRespostaGuardada('nome', 'Ana McDonald')).toEqual({
      ok: true,
      valor: 'Ana McDonald',
    });
    expect(lerRespostaGuardada('texto', '  sem lactose  ')).toEqual({
      ok: true,
      valor: 'sem lactose',
    });
  });

  it('recusa o que não serve, com a dica', () => {
    expect(lerRespostaGuardada('email', 'ana@gmail').ok).toBe(false);
    expect(lerRespostaGuardada('documento', '123.456.789-00').ok).toBe(false);
    expect(lerRespostaGuardada('nome', '12345').ok).toBe(false);
  });
});

describe('perguntar e guardar', () => {
  it('pergunta, confere e devolve o dado para gravar', () => {
    const s = ate('oi', '2');
    const r = fala(s, '1');
    expect(r.respostas).toEqual(['Qual o seu e-mail?']);
    expect(r.sessao.pergunta).toMatchObject({ campo: 'email' });
    const g = fala(r.sessao, 'ana@gmail.com');
    expect(g.respostas).toEqual([TEXTO_ANOTADO, TEXTO_DIGITE_0]);
    expect(g.dado).toEqual({
      campo: 'email',
      valor: 'ana@gmail.com',
      rotulo: 'Receber o orçamento por e-mail',
    });
    expect(g.sessao.pergunta).toBeUndefined();
  });

  it('resposta errada pede de novo uma vez; na segunda, desiste e segue o menu', () => {
    const s = fala(ate('oi', '2'), '1').sessao;
    const r1 = fala(s, 'ana@gmail');
    expect(r1.respostas[0]).toMatch(/e-mail parece incompleto/);
    expect(r1.dado).toBeUndefined();
    const r2 = fala(r1.sessao, 'ana arroba gmail');
    expect(r2.dado).toBeUndefined();
    expect(r2.sessao.pergunta).toBeUndefined();
  });

  it('0, palavra-chave ou "oi" saem da pergunta sem guardar', () => {
    const s = fala(ate('oi', '2'), '1').sessao;
    expect(fala(s, '0').dado).toBeUndefined();
    expect(fala(s, '0').sessao.pergunta).toBeUndefined();
    expect(fala(s, 'qual o preço?').respostas).toContain('Tabela');
    expect(fala(s, 'oi').sessao.pergunta).toBeUndefined();
  });
});

describe('resposta livre (revisão de 08/12/2026)', () => {
  it('a palavra-chave sozinha sai da pergunta; dentro da frase, é a resposta', () => {
    const livre = structuredClone(menu);
    livre.menu.opcoes[1]!.submenu!.opcoes[0]!.guardar = 'texto';
    const r = (s: SessaoBot | null, e: string) => responder(livre, MENSAGENS_BOT_PADRAO, s, e, ctx);
    const s0 = ['oi', '2', '1'].reduce<SessaoBot | null>((s, e) => r(s, e).sessao, null);
    expect(r(s0, 'preço').dado).toBeUndefined();
    expect(r(s0, 'quero saber o preço do bolo').dado).toMatchObject({
      valor: 'quero saber o preço do bolo',
    });
  });
});

describe('ir para outro menu', () => {
  it('abre o submenu que já existe, onde ele estiver', () => {
    expect(caminhoAteMenu(menu.menu, 'bolos')).toEqual(['encomendas', 'bolos']);
    const r = fala(ate('oi'), '3');
    expect(r.respostas.at(-1)).toMatch(/^Bolos:\n+1\. Chocolate/);
    expect(r.sessao.caminho).toEqual(['encomendas', 'bolos']);
    // 0 volta ao menu de cima do destino, como se o cliente tivesse descido até ele.
    expect(fala(r.sessao, '0').sessao.caminho).toEqual(['encomendas']);
  });

  it('sem destino ou com destino que não existe, não publica', () => {
    const sem = structuredClone(menu);
    sem.menu.opcoes[2]!.irPara = '';
    expect(validarMenu(sem).map((p) => p.mensagem)).toContain(
      'Escolha para qual menu a opção leva.',
    );
    sem.menu.opcoes[2]!.irPara = 'sumiu';
    expect(validarMenu(sem)[0]).toMatchObject({ caminho: [2], alvo: 'opcao' });
    expect(validarMenu(menu)).toEqual([]);
  });
});

describe('foto ou PDF junto', () => {
  it('sai depois do texto e antes do "Digite 0"', () => {
    const r = fala(ate('oi'), '1');
    expect(r.respostas).toEqual(['Segue o nosso cardápio:']);
    expect(r.anexos).toEqual([ANEXO]);
    expect(r.respostasDepois).toEqual([TEXTO_DIGITE_0]);
  });

  it('opção só com o arquivo, sem texto, pode publicar', () => {
    const so = structuredClone(menu);
    so.menu.opcoes[0]!.resposta = '';
    expect(validarMenu(so)).toEqual([]);
  });
});

describe('no editor', () => {
  it('o que a opção faz e a troca limpam o resto', () => {
    const o = opcaoVazia('x');
    const p = trocarOQueFaz(o, 'perguntar', () => 'n');
    expect(p).toMatchObject({ guardar: 'nome', acao: null, irPara: null, submenu: null });
    expect(oQueFazDaOpcao(p)).toBe('perguntar');
    const i = trocarOQueFaz(p, 'ir_para', () => 'n');
    expect(i).toMatchObject({ guardar: null, irPara: '' });
    expect(oQueFazDaOpcao(i)).toBe('ir_para');
    expect(trocarOQueFaz({ ...i, anexo: ANEXO }, 'ver_precos', () => 'n')).toMatchObject({
      acao: 'ver_precos',
      irPara: null,
      anexo: ANEXO,
    });
  });

  it('lista os menus para onde dá para ir, com o caminho', () => {
    expect(menusParaIr(menu)).toEqual([
      { id: 'encomendas', nome: 'Encomendas' },
      { id: 'bolos', nome: 'Encomendas › Bolos' },
    ]);
    expect(menusParaIr(menu, 'bolos').map((m) => m.id)).toEqual(['encomendas']);
  });

  it('o esquema aceita o menu de antes e o novo', () => {
    expect(menuBotSchema.safeParse(menu).success).toBe(true);
    const antigo = structuredClone(menu);
    for (const o of antigo.menu.opcoes) {
      delete o.anexo;
      delete o.guardar;
      delete o.irPara;
    }
    expect(menuBotSchema.safeParse(antigo).success).toBe(true);
  });
});
