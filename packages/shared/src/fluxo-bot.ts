// Respostas do bot vistas como fluxo (ADR 0025): o mesmo MenuBot da lista, endereçado por caminho.
// Um caminho é a sequência de opções desde o menu principal: [] é o principal, [1] é a opção 2
// dele, [1, 0] é a opção 1 do submenu da opção 2. A lista e o fluxo editam pelas mesmas funções,
// para gravar sempre o mesmo menu.
import {
  ACOES_BOT,
  MAXIMO_OPCOES,
  PROFUNDIDADE_MAXIMA,
  type AcaoBot,
  type MenuBot,
  type MenuNo,
  type OpcaoMenu,
  type ProblemaMenu,
} from './bot.js';

export type CaminhoMenu = readonly number[];

/**
 * O que a opção faz, como a pessoa escolhe: responder com texto, abrir submenu, uma ação ou (etapa
 * 3) perguntar e guardar e ir para outro menu.
 */
export type OQueFazOpcao = 'texto' | 'submenu' | 'perguntar' | 'ir_para' | AcaoBot;

/** Cada escolha com o nome curto e o que o bloco do fluxo diz (o dono lê o caminho sem abrir). */
export const ESCOLHAS_DA_OPCAO: readonly {
  valor: OQueFazOpcao;
  nome: string;
  resumo: string;
}[] = [
  { valor: 'texto', nome: 'Responder com um texto', resumo: 'responde com o texto' },
  { valor: 'submenu', nome: 'Abrir outro menu', resumo: 'abre outro menu' },
  {
    valor: 'perguntar',
    nome: 'Perguntar e guardar',
    resumo: 'pergunta e guarda na ficha do cliente',
  },
  { valor: 'ir_para', nome: 'Ir para um menu que já existe', resumo: 'leva a outro menu' },
  { valor: 'agendar', nome: 'Marcar horário', resumo: 'marca o horário pela conversa' },
  {
    valor: 'meus_horarios',
    nome: 'Ver os horários marcados',
    resumo: 'mostra, remarca ou cancela os horários do cliente',
  },
  { valor: 'ver_precos', nome: 'Mostrar os preços', resumo: 'manda a tabela de preços' },
  { valor: 'endereco', nome: 'Mandar o endereço', resumo: 'manda o endereço e o horário' },
  {
    valor: 'falar_com_atendente',
    nome: 'Chamar a equipe',
    resumo: 'passa a conversa para a equipe',
  },
  { valor: 'ver_clube', nome: 'Ver o clube', resumo: 'mostra os planos do clube' },
  {
    valor: 'ver_aulas',
    nome: 'Reservar vaga na turma',
    resumo: 'mostra as aulas da semana e reserva a vaga',
  },
  { valor: 'voltar_menu', nome: 'Voltar ao menu principal', resumo: 'volta ao menu principal' },
];

// Toda ação do bot tem a sua escolha (falha o teste se uma ação nova ficar de fora).
export const ACOES_SEM_ESCOLHA = ACOES_BOT.filter(
  (a) => !ESCOLHAS_DA_OPCAO.some((e) => e.valor === a),
);

export function oQueFazDaOpcao(
  o: Pick<OpcaoMenu, 'acao' | 'submenu' | 'guardar' | 'irPara'>,
): OQueFazOpcao {
  if (o.irPara !== undefined && o.irPara !== null) return 'ir_para';
  if (o.submenu) return 'submenu';
  if (o.guardar) return 'perguntar';
  return o.acao ?? 'texto';
}

/** Opção nova, vazia (o dono escreve o nome e escolhe o que faz). */
export function opcaoVazia(id: string): OpcaoMenu {
  return { id, rotulo: '', resposta: '', acao: null, submenu: null };
}

/**
 * Troca o que a opção faz. Abrir outro menu cria um submenu com uma opção vazia (o de antes fica,
 * se já existia); qualquer outra escolha tira o submenu.
 */
export function trocarOQueFaz(o: OpcaoMenu, v: OQueFazOpcao, novoId: () => string): OpcaoMenu {
  const semAcao = v === 'texto' || v === 'submenu' || v === 'perguntar' || v === 'ir_para';
  return {
    ...o,
    acao: semAcao ? null : v,
    guardar: v === 'perguntar' ? (o.guardar ?? 'nome') : null,
    // Ir para outro menu começa sem destino: o dono escolhe na lista (validarMenu cobra).
    irPara: v === 'ir_para' ? (o.irPara ?? '') : null,
    submenu:
      v === 'submenu'
        ? (o.submenu ?? { texto: 'Escolha uma opção:', opcoes: [opcaoVazia(novoId())] })
        : null,
  };
}

/** O menu no fim do caminho ([] = principal; [i] = submenu da opção i). null se não existe. */
export function menuNoCaminho(m: MenuBot, caminho: CaminhoMenu): MenuNo | null {
  let no: MenuNo | null = m.menu;
  for (const i of caminho) no = no?.opcoes[i]?.submenu ?? null;
  return no;
}

/** A opção no fim do caminho. null para o caminho vazio ou que não existe. */
export function opcaoNoCaminho(m: MenuBot, caminho: CaminhoMenu): OpcaoMenu | null {
  if (caminho.length === 0) return null;
  return menuNoCaminho(m, caminho.slice(0, -1))?.opcoes[caminho.at(-1)!] ?? null;
}

/** Nível do menu no fim do caminho (1 = principal). */
export const nivelDoMenu = (caminho: CaminhoMenu) => caminho.length + 1;

/** A opção pode abrir outro menu? Só até o último nível permitido. */
export const podeTerSubmenu = (caminhoDaOpcao: CaminhoMenu) =>
  caminhoDaOpcao.length < PROFUNDIDADE_MAXIMA;

/** Muda o menu no fim do caminho, sem tocar no resto (devolve um MenuBot novo). */
export function alterarMenuNo(
  m: MenuBot,
  caminho: CaminhoMenu,
  fn: (no: MenuNo) => MenuNo,
): MenuBot {
  const descer = (no: MenuNo, resto: CaminhoMenu): MenuNo => {
    if (resto.length === 0) return fn(no);
    const [i, ...depois] = resto;
    return {
      ...no,
      opcoes: no.opcoes.map((o, j) =>
        j === i && o.submenu ? { ...o, submenu: descer(o.submenu, depois) } : o,
      ),
    };
  };
  if (!menuNoCaminho(m, caminho)) return m;
  return { ...m, menu: descer(m.menu, caminho) };
}

/** Muda a opção no fim do caminho. */
export function alterarOpcao(
  m: MenuBot,
  caminho: CaminhoMenu,
  fn: (o: OpcaoMenu) => OpcaoMenu,
): MenuBot {
  if (!opcaoNoCaminho(m, caminho)) return m;
  const i = caminho.at(-1)!;
  return alterarMenuNo(m, caminho.slice(0, -1), (no) => ({
    ...no,
    opcoes: no.opcoes.map((o, j) => (j === i ? fn(o) : o)),
  }));
}

/**
 * Põe uma opção vazia no fim do menu. Devolve o menu e o caminho da opção nova (para abrir a
 * edição dela), ou null quando o menu já tem o máximo de opções.
 */
export function adicionarOpcao(
  m: MenuBot,
  caminhoDoMenu: CaminhoMenu,
  id: string,
): { menu: MenuBot; caminho: number[] } | null {
  const no = menuNoCaminho(m, caminhoDoMenu);
  if (!no || no.opcoes.length >= MAXIMO_OPCOES) return null;
  return {
    menu: alterarMenuNo(m, caminhoDoMenu, (x) => ({ ...x, opcoes: [...x.opcoes, opcaoVazia(id)] })),
    caminho: [...caminhoDoMenu, no.opcoes.length],
  };
}

/** Sobe (-1) ou desce (1) a opção na lista. Devolve o menu e o caminho novo dela. */
export function moverOpcao(
  m: MenuBot,
  caminho: CaminhoMenu,
  direcao: -1 | 1,
): { menu: MenuBot; caminho: number[] } {
  const i = caminho.at(-1);
  const pai = caminho.slice(0, -1);
  const no = menuNoCaminho(m, pai);
  if (i === undefined || !no || i + direcao < 0 || i + direcao >= no.opcoes.length)
    return { menu: m, caminho: [...caminho] };
  return {
    menu: alterarMenuNo(m, pai, (x) => {
      const opcoes = [...x.opcoes];
      const [o] = opcoes.splice(i, 1);
      opcoes.splice(i + direcao, 0, o!);
      return { ...x, opcoes };
    }),
    caminho: [...pai, i + direcao],
  };
}

/** Tira a opção (e o submenu dela). */
export function removerOpcao(m: MenuBot, caminho: CaminhoMenu): MenuBot {
  const i = caminho.at(-1);
  if (i === undefined || !opcaoNoCaminho(m, caminho)) return m;
  return alterarMenuNo(m, caminho.slice(0, -1), (x) => ({
    ...x,
    opcoes: x.opcoes.filter((_, j) => j !== i),
  }));
}

/** Chave de um lugar do desenho: "menu:1.0" (o submenu) ou "opcao:1.0" (a opção). */
export const chaveDoLugar = (alvo: 'menu' | 'opcao', caminho: CaminhoMenu) =>
  `${alvo}:${caminho.join('.')}`;

/** Os problemas de validarMenu agrupados por lugar do desenho (as palavras-chave ficam de fora). */
export function problemasPorLugar(problemas: readonly ProblemaMenu[]): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  for (const p of problemas) {
    if (!p.caminho || !p.alvo) continue;
    const chave = chaveDoLugar(p.alvo, p.caminho);
    mapa.set(chave, [...(mapa.get(chave) ?? []), p.mensagem]);
  }
  return mapa;
}

/** O que o cliente digita para chegar à opção: os números, um por menu ("2", depois "1"). */
export const digitosDoCaminho = (caminho: CaminhoMenu) => caminho.map((i) => String(i + 1));

/**
 * Os menus para onde uma opção pode levar ("Ir para um menu que já existe"): cada opção que abre
 * um submenu, com o caminho em palavras ("Preços › Cortes"). A própria opção não entra.
 */
export function menusParaIr(m: MenuBot, excetoId?: string): { id: string; nome: string }[] {
  const lista: { id: string; nome: string }[] = [];
  const visitar = (no: MenuNo, antes: string[]) => {
    no.opcoes.forEach((o, i) => {
      if (!o.submenu) return;
      const nome = [...antes, o.rotulo.trim() || `Opção ${i + 1}`];
      if (o.id !== excetoId) lista.push({ id: o.id, nome: nome.join(' › ') });
      visitar(o.submenu, nome);
    });
  };
  visitar(m.menu, []);
  return lista;
}
