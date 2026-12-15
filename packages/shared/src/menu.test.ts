import { describe, expect, it } from 'vitest';
import {
  bolinhaDaRota,
  bolinhasDoMenu,
  itemDaRota,
  menuDasFuncoes,
  menuDoPlano,
  menuPara,
} from './menu.js';
import type { Funcao } from './vocabulario.js';

const rotulos = (papeis: Parameters<typeof menuPara>[0]) => menuPara(papeis).map((i) => i.rotulo);

describe('menu por papel', () => {
  it('dono', () => {
    expect(rotulos(['dono'])).toEqual([
      'Início',
      'Resumo do dia',
      'Agenda',
      'Comandas',
      'Lançamento rápido',
      'Check-in',
      'Turmas',
      'Caixa do dia',
      'Clientes',
      'Resultados do mês',
      'Financeiro',
      'Mentoria',
      'Equipe',
      'Serviços',
      'Produtos',
      'Clube',
      'Pacotes',
      'Fichas',
      'Minha página',
      'Bot',
      'Agendamento online',
      'Conversas do bot',
      'Instagram',
      'Configurações',
      'Ajuda',
    ]);
  });

  it('gestor vê o mesmo menu do dono (os dados é que ficam na unidade dele)', () => {
    expect(rotulos(['gestor'])).toEqual(rotulos(['dono']));
  });

  it('o que a recepção vê, dono e gestor também veem', () => {
    for (const papel of ['dono', 'gestor'] as const)
      for (const item of rotulos(['recepcao'])) expect(rotulos([papel])).toContain(item);
  });

  it('recepção', () => {
    expect(rotulos(['recepcao'])).toEqual([
      'Agenda',
      'Comandas',
      'Lançamento rápido',
      'Check-in',
      'Turmas',
      'Caixa do dia',
      'Clientes',
      'Conversas do bot',
      'Instagram',
      'Ajuda',
    ]);
  });

  it('barbeiro', () => {
    expect(rotulos(['profissional'])).toEqual([
      'Hoje',
      'Comandas',
      'Clientes',
      'Desempenho',
      'Comissões',
      'Perfil',
      'Ajuda',
    ]);
  });

  it('dois papéis na mesma unidade somam os menus sem repetir', () => {
    const menu = rotulos(['recepcao', 'profissional']);
    expect(menu.filter((r) => r === 'Comandas')).toHaveLength(1);
    expect(menu).toContain('Caixa do dia');
    expect(menu).toContain('Hoje');
  });

  it('cada número do mês num lugar só: sem as páginas que repetiam os resultados', () => {
    const rotas = menuPara(['dono', 'profissional']).map((i) => i.rota);
    for (const antiga of ['/metricas', '/relatorio', '/rede', '/metas'])
      expect(rotas).not.toContain(antiga);
    expect(rotas.filter((r) => r === '/resultados')).toHaveLength(1);
  });

  it('acha o item pela rota, inclusive subrotas', () => {
    expect(itemDaRota('/comandas/019a')?.id).toBe('comandas');
    expect(itemDaRota('/comandasx')).toBeUndefined();
  });
});

describe('menuDoPlano (Plano Agenda)', () => {
  it('o Agenda fica sem comanda, caixa, resultados, financeiro e comissões', () => {
    const ids = menuDoPlano(menuPara(['dono']), 'agenda', true).map((i) => i.id);
    for (const fora of ['dia', 'comandas', 'caixa', 'resultados', 'financeiro', 'comissoes'])
      expect(ids).not.toContain(fora);
    expect(ids).toEqual(
      expect.arrayContaining(['inicio', 'agenda', 'clientes', 'equipe', 'bot', 'pagina']),
    );
    expect(ids).not.toContain('clube');
  });

  it('do Pro em diante o menu é o inteiro', () => {
    const dono = menuPara(['dono']);
    expect(menuDoPlano(dono, 'pro', false, { gestao: true })).toEqual(dono);
    expect(menuDoPlano(dono, 'premium', false, { gestao: true })).toEqual(dono);
  });

  // Relatório de testes em produção (30/11/2026): Bot, Conversas e Clube abriam em qualquer plano.
  it('Básico: sem Bot, Conversas e Clube; com as Automações, Bot e Conversas voltam', () => {
    const ids = (automacoes: boolean) =>
      menuDoPlano(menuPara(['dono']), 'basico', automacoes).map((i) => i.id);
    for (const fora of ['bot', 'conversas', 'clube']) expect(ids(false)).not.toContain(fora);
    expect(ids(false)).toEqual(expect.arrayContaining(['comandas', 'caixa', 'financeiro']));
    expect(ids(true)).toEqual(expect.arrayContaining(['bot', 'conversas']));
    expect(ids(true)).not.toContain('clube');
    // Agenda sem as Automações: nem bot nem clube.
    const agenda = menuDoPlano(menuPara(['dono']), 'agenda').map((i) => i.id);
    for (const fora of ['bot', 'conversas', 'clube']) expect(agenda).not.toContain(fora);
  });

  it('Instagram conectado (ADR 0026): Conversas abre para o Direct, o Bot continua fora', () => {
    const ids = menuDoPlano(menuPara(['dono']), 'basico', false, { conectado: true }).map(
      (i) => i.id,
    );
    expect(ids).toContain('conversas');
    expect(ids).toContain('instagram');
    expect(ids).not.toContain('bot');
  });

  it('Direct só na aba Instagram: sem o bot, Conversas sai do menu', () => {
    const ids = menuDoPlano(menuPara(['recepcao']), 'basico', false, {
      conectado: true,
      directEm: 'instagram',
    }).map((i) => i.id);
    expect(ids).toContain('instagram');
    expect(ids).not.toContain('conversas');
  });

  it('aba Instagram: dono e gestor sempre (para conectar); recepção só com conta conectada', () => {
    const ids = (papel: 'dono' | 'recepcao', gestao: boolean, conectado: boolean) =>
      menuDoPlano(menuPara([papel]), 'pro', false, { gestao, conectado }).map((i) => i.id);
    expect(ids('dono', true, false)).toContain('instagram');
    expect(ids('recepcao', false, false)).not.toContain('instagram');
    expect(ids('recepcao', false, true)).toContain('instagram');
  });
});

describe('funções da conta no menu (Fase 1d)', () => {
  it('Pacotes só aparece com a função ligada', () => {
    const ids = (f: readonly Funcao[]) => menuDasFuncoes(menuPara(['dono']), f).map((i) => i.id);
    expect(ids([])).not.toContain('pacotes');
    expect(ids(['pacotes'])).toContain('pacotes');
    expect(ids([])).toContain('clube');
  });
});

describe('bolinhas por papel (Fase 2, I1)', () => {
  const nomes = (papeis: Parameters<typeof menuPara>[0]) =>
    bolinhasDoMenu(menuPara(papeis), papeis).bolinhas.map((b) => b.rotulo);

  it('dono: 5 bolinhas; recepção: 2; profissional: 3', () => {
    expect(nomes(['dono'])).toEqual([
      'Lançar o dia',
      'Atendimento',
      'Financeiro',
      'Relatórios',
      'Configurações',
    ]);
    expect(nomes(['recepcao'])).toEqual(['Lançar o dia', 'Atendimento']);
    expect(nomes(['profissional'])).toEqual(['Meu dia', 'Minha comissão', 'Minha meta']);
  });

  it('toda tela do menu fica numa bolinha ou nos fixos, uma vez só', () => {
    for (const papeis of [['dono'], ['gestor'], ['recepcao'], ['profissional']] as const) {
      const menu = menuPara(papeis);
      const { bolinhas, fixos } = bolinhasDoMenu(menu, papeis);
      const todos = [...bolinhas.flatMap((b) => b.itens), ...fixos].map((i) => i.id);
      expect(todos.sort()).toEqual(menu.map((i) => i.id).sort());
    }
    expect(bolinhasDoMenu(menuPara(['dono']), ['dono']).fixos.map((i) => i.id)).toEqual(['ajuda']);
  });

  it('bolinha sem tela some (ex.: plano sem o financeiro)', () => {
    const menu = menuPara(['dono']).filter((i) => !['financeiro', 'mentoria'].includes(i.id));
    expect(bolinhasDoMenu(menu, ['dono']).bolinhas.map((b) => b.id)).not.toContain('financeiro');
  });

  it('acha a bolinha da tela aberta, inclusive subtela', () => {
    const { bolinhas } = bolinhasDoMenu(menuPara(['dono']), ['dono']);
    expect(bolinhaDaRota(bolinhas, '/comandas/123')?.id).toBe('lancar');
    expect(bolinhaDaRota(bolinhas, '/mentoria')?.id).toBe('financeiro');
  });
});

describe('check-in (Fase 1c)', () => {
  it('a tela só aparece com a função ligada e fica em "Lançar o dia"', () => {
    const menu = menuPara(['recepcao']);
    expect(menuDasFuncoes(menu, []).some((i) => i.id === 'checkin')).toBe(false);
    expect(menuDasFuncoes(menu, ['checkin']).some((i) => i.id === 'checkin')).toBe(true);
    const { bolinhas } = bolinhasDoMenu(menuDasFuncoes(menu, ['checkin']), ['recepcao']);
    expect(bolinhas.find((b) => b.id === 'lancar')?.itens.map((i) => i.id)).toContain('checkin');
  });
});
