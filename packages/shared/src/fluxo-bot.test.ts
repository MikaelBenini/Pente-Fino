import { describe, expect, it } from 'vitest';
import { MENU_BOT_PADRAO, validarMenu, type MenuBot } from './bot.js';
import {
  ACOES_SEM_ESCOLHA,
  adicionarOpcao,
  alterarMenuNo,
  alterarOpcao,
  chaveDoLugar,
  digitosDoCaminho,
  menuNoCaminho,
  moverOpcao,
  oQueFazDaOpcao,
  opcaoNoCaminho,
  podeTerSubmenu,
  problemasPorLugar,
  removerOpcao,
  trocarOQueFaz,
} from './fluxo-bot.js';

// Respostas do bot como fluxo (ADR 0025): o mesmo menu, endereçado por caminho.
const menu: MenuBot = {
  menu: {
    texto: 'Como posso ajudar?',
    opcoes: [
      { id: 'a', rotulo: 'Agendar', resposta: '', acao: 'agendar', submenu: null },
      {
        id: 'b',
        rotulo: 'Serviços',
        resposta: '',
        acao: null,
        submenu: {
          texto: 'Qual serviço?',
          opcoes: [
            { id: 'b1', rotulo: 'Corte', resposta: 'R$ 45', acao: null, submenu: null },
            { id: 'b2', rotulo: 'Barba', resposta: 'R$ 35', acao: null, submenu: null },
          ],
        },
      },
    ],
  },
  palavrasChave: [],
};
let n = 0;
const novoId = () => `n${++n}`;

describe('fluxo do bot: caminhos', () => {
  it('acha o menu e a opção pelo caminho; caminho que não existe dá null', () => {
    expect(menuNoCaminho(menu, [])?.texto).toBe('Como posso ajudar?');
    expect(menuNoCaminho(menu, [1])?.texto).toBe('Qual serviço?');
    expect(menuNoCaminho(menu, [0])).toBeNull(); // "Agendar" não abre menu
    expect(opcaoNoCaminho(menu, [1, 1])?.rotulo).toBe('Barba');
    expect(opcaoNoCaminho(menu, [])).toBeNull();
    expect(opcaoNoCaminho(menu, [5])).toBeNull();
    expect(digitosDoCaminho([1, 1])).toEqual(['2', '2']);
  });

  it('alterar muda só o lugar do caminho e nunca o menu de entrada', () => {
    const antes = structuredClone(menu);
    const m = alterarOpcao(menu, [1, 0], (o) => ({ ...o, resposta: 'R$ 50' }));
    expect(opcaoNoCaminho(m, [1, 0])?.resposta).toBe('R$ 50');
    expect(opcaoNoCaminho(m, [1, 1])).toBe(opcaoNoCaminho(menu, [1, 1]));
    expect(menu).toEqual(antes);
    const t = alterarMenuNo(menu, [1], (no) => ({ ...no, texto: 'Escolha:' }));
    expect(menuNoCaminho(t, [1])?.texto).toBe('Escolha:');
    expect(alterarOpcao(menu, [9], (o) => o)).toBe(menu);
  });

  it('adicionar põe no fim e devolve o caminho; no máximo 9 opções', () => {
    const r = adicionarOpcao(menu, [1], novoId())!;
    expect(r.caminho).toEqual([1, 2]);
    expect(opcaoNoCaminho(r.menu, r.caminho)).toMatchObject({ rotulo: '', acao: null });
    let cheio = menu;
    for (let i = 0; i < 7; i++) cheio = adicionarOpcao(cheio, [], novoId())!.menu;
    expect(menuNoCaminho(cheio, [])?.opcoes).toHaveLength(9);
    expect(adicionarOpcao(cheio, [], novoId())).toBeNull();
  });

  it('mover troca de lugar e acompanha o caminho; nas pontas não mexe', () => {
    const r = moverOpcao(menu, [1, 1], -1);
    expect(r.caminho).toEqual([1, 0]);
    expect(menuNoCaminho(r.menu, [1])?.opcoes.map((o) => o.id)).toEqual(['b2', 'b1']);
    expect(moverOpcao(menu, [0], -1)).toEqual({ menu, caminho: [0] });
    expect(moverOpcao(menu, [1], 1)).toEqual({ menu, caminho: [1] });
  });

  it('remover tira a opção com o submenu dela', () => {
    const m = removerOpcao(menu, [1]);
    expect(m.menu.opcoes.map((o) => o.id)).toEqual(['a']);
    expect(removerOpcao(menu, [])).toBe(menu);
  });
});

describe('fluxo do bot: o que a opção faz', () => {
  it('abrir outro menu cria um submenu com uma opção; outra escolha tira o submenu', () => {
    const o = menu.menu.opcoes[0]!;
    const sub = trocarOQueFaz(o, 'submenu', novoId);
    expect(oQueFazDaOpcao(sub)).toBe('submenu');
    expect(sub.acao).toBeNull();
    expect(sub.submenu?.opcoes).toHaveLength(1);
    const precos = trocarOQueFaz(sub, 'ver_precos', novoId);
    expect(precos).toMatchObject({ acao: 'ver_precos', submenu: null });
    expect(oQueFazDaOpcao(trocarOQueFaz(precos, 'texto', novoId))).toBe('texto');
    // O submenu que já existe fica ao escolher de novo "abrir outro menu".
    const b = menu.menu.opcoes[1]!;
    expect(trocarOQueFaz(b, 'submenu', novoId).submenu).toBe(b.submenu);
  });

  it('toda ação do bot tem a sua escolha; submenu só até o 3º nível', () => {
    expect(ACOES_SEM_ESCOLHA).toEqual([]);
    expect(podeTerSubmenu([0])).toBe(true);
    expect(podeTerSubmenu([0, 0])).toBe(true);
    expect(podeTerSubmenu([0, 0, 0])).toBe(false);
  });
});

describe('fluxo do bot: problemas no bloco', () => {
  it('cada problema vai para o bloco do menu ou da opção; o menu de fábrica não tem nenhum', () => {
    const ruim = alterarOpcao(
      alterarMenuNo(menu, [1], (no) => ({ ...no, texto: '' })),
      [1, 0],
      (o) => ({ ...o, rotulo: '', resposta: 'Oi {apelido}' }),
    );
    const mapa = problemasPorLugar(validarMenu(ruim));
    expect(mapa.get(chaveDoLugar('menu', [1]))).toEqual(['Escreva o texto do menu.']);
    expect(mapa.get(chaveDoLugar('opcao', [1, 0]))).toEqual([
      'Dê um nome para a opção.',
      'A variável {apelido} não existe.',
    ]);
    expect(problemasPorLugar(validarMenu(MENU_BOT_PADRAO)).size).toBe(0);
  });
});
