// Menu montado pelo papel (docs/documentacao-do-produto.md, "Navegação por papel").
// Nada aparece bloqueado: o que o papel não usa simplesmente não está no menu.
import type { Papel } from './papeis.js';
import { temRecurso, type PlanoConta, type Recurso } from './planos.js';
import type { Funcao } from './vocabulario.js';
import type { LugarDirect } from './instagram.js';

export type IdMenu =
  | 'inicio'
  | 'dia'
  | 'hoje'
  | 'agenda'
  | 'comandas'
  | 'lancamento'
  | 'checkin'
  | 'turmas'
  | 'caixa'
  | 'financeiro'
  | 'mentoria'
  | 'resultados'
  | 'equipe'
  | 'clube'
  | 'pacotes'
  | 'fichas'
  | 'pagina'
  | 'agendamento'
  | 'servicos'
  | 'produtos'
  | 'clientes'
  | 'desempenho'
  | 'comissoes'
  | 'bot'
  | 'conversas'
  | 'instagram'
  | 'configuracoes'
  | 'perfil'
  | 'ajuda';

export interface ItemMenu {
  id: IdMenu;
  rotulo: string;
  rota: `/${string}`;
  papeis: readonly Papel[];
}

const GESTAO: readonly Papel[] = ['dono', 'gestor'];
/** A recepção atende o balcão; dono e gestor também podem, então veem o mesmo que ela. */
const BALCAO: readonly Papel[] = ['dono', 'gestor', 'recepcao'];
const TODOS: readonly Papel[] = ['dono', 'gestor', 'recepcao', 'profissional'];

/**
 * Ordem única, agrupada por função. Regra: o que a recepção vê, dono e gestor também veem
 * (testado em menu.test.ts); o barbeiro tem as telas dele.
 */
export const ITENS_MENU: readonly ItemMenu[] = [
  { id: 'inicio', rotulo: 'Início', rota: '/inicio', papeis: GESTAO },
  { id: 'dia', rotulo: 'Resumo do dia', rota: '/dia', papeis: GESTAO },
  { id: 'hoje', rotulo: 'Hoje', rota: '/hoje', papeis: ['profissional'] },
  { id: 'agenda', rotulo: 'Agenda', rota: '/agenda', papeis: BALCAO },
  { id: 'comandas', rotulo: 'Comandas', rota: '/comandas', papeis: TODOS },
  {
    id: 'lancamento',
    rotulo: 'Lançamento rápido',
    rota: '/lancamento',
    papeis: BALCAO,
  },
  { id: 'checkin', rotulo: 'Check-in', rota: '/checkin', papeis: BALCAO },
  { id: 'turmas', rotulo: 'Turmas', rota: '/turmas', papeis: BALCAO },
  { id: 'caixa', rotulo: 'Caixa do dia', rota: '/caixa', papeis: BALCAO },
  { id: 'clientes', rotulo: 'Clientes', rota: '/clientes', papeis: TODOS },
  {
    id: 'resultados',
    rotulo: 'Resultados do mês',
    rota: '/resultados',
    papeis: GESTAO,
  },
  { id: 'financeiro', rotulo: 'Financeiro', rota: '/financeiro', papeis: GESTAO },
  { id: 'mentoria', rotulo: 'Mentoria', rota: '/mentoria', papeis: GESTAO },
  { id: 'equipe', rotulo: 'Equipe', rota: '/equipe', papeis: GESTAO },
  {
    id: 'desempenho',
    rotulo: 'Desempenho',
    rota: '/desempenho',
    papeis: ['profissional'],
  },
  {
    id: 'comissoes',
    rotulo: 'Comissões',
    rota: '/comissoes',
    papeis: ['profissional'],
  },
  { id: 'servicos', rotulo: 'Serviços', rota: '/servicos', papeis: GESTAO },
  { id: 'produtos', rotulo: 'Produtos', rota: '/produtos', papeis: GESTAO },
  { id: 'clube', rotulo: 'Clube', rota: '/clube', papeis: GESTAO },
  { id: 'pacotes', rotulo: 'Pacotes', rota: '/pacotes', papeis: GESTAO },
  { id: 'fichas', rotulo: 'Fichas', rota: '/fichas', papeis: GESTAO },
  { id: 'pagina', rotulo: 'Minha página', rota: '/pagina', papeis: GESTAO },
  { id: 'bot', rotulo: 'Bot', rota: '/bot', papeis: GESTAO },
  // Link, tela no WhatsApp, página e regras: tudo de marcar sozinho num lugar (pedido do dono em
  // 15/12/2026; antes ficava em Configurações e a tela no WhatsApp, em Bot → Conexão).
  {
    id: 'agendamento',
    rotulo: 'Agendamento online',
    rota: '/agendamento',
    papeis: GESTAO,
  },
  {
    id: 'conversas',
    rotulo: 'Conversas do bot',
    rota: '/conversas',
    papeis: BALCAO,
  },
  // ADR 0026: tudo do Instagram (conta, bot no Direct, o Direct e depois as postagens).
  { id: 'instagram', rotulo: 'Instagram', rota: '/instagram', papeis: BALCAO },
  {
    id: 'configuracoes',
    rotulo: 'Configurações',
    rota: '/configuracoes',
    papeis: GESTAO,
  },
  { id: 'perfil', rotulo: 'Perfil', rota: '/perfil', papeis: ['profissional'] },
  { id: 'ajuda', rotulo: 'Ajuda', rota: '/ajuda', papeis: TODOS },
];

/** Itens do menu para os papéis que valem na unidade ativa (união, na ordem canônica). */
export function menuPara(
  papeis: readonly Papel[],
  extra: { atendeConversas?: boolean } = {},
): ItemMenu[] {
  // Carteira de clientes (ADR 0040): quem atende conversas vê Conversas (só as suas).
  return ITENS_MENU.filter(
    (item) =>
      item.papeis.some((p) => papeis.includes(p)) ||
      (item.id === 'conversas' && !!extra.atendeConversas && papeis.length > 0),
  );
}

/**
 * Telas que dependem de um recurso do plano (Plano Agenda): sem ele, saem do menu. O que já foi
 * lançado continua guardado e volta ao subir de plano.
 */
export const RECURSO_DA_TELA: Partial<Record<IdMenu, Recurso>> = {
  dia: 'operacao',
  comandas: 'operacao',
  lancamento: 'operacao',
  caixa: 'operacao',
  resultados: 'operacao',
  financeiro: 'operacao',
  mentoria: 'operacao',
  comissoes: 'comissoes',
  // As sessões saem na comanda.
  pacotes: 'operacao',
  // Relatório de testes em produção (30/11/2026): Bot, Conversas e Clube abriam em qualquer plano.
  bot: 'bot',
  conversas: 'bot',
  clube: 'clube',
};

/** Telas de uma função da conta (ADR 0014): só aparecem com a função ligada. */
export const FUNCAO_DA_TELA: Partial<Record<IdMenu, Funcao>> = {
  pacotes: 'pacotes',
  fichas: 'anamnese',
  checkin: 'checkin',
  turmas: 'turmas',
};

/** O menu sem as telas das funções desligadas. */
export function menuDasFuncoes<T extends { id: string }>(
  menu: readonly T[],
  funcoes: readonly Funcao[],
): T[] {
  return menu.filter((i) => {
    const f = FUNCAO_DA_TELA[i.id as IdMenu];
    return !f || funcoes.includes(f);
  });
}

/**
 * O menu sem as telas que o plano (com as Automações à parte) não traz. Instagram (ADR 0026): a
 * aba Instagram aparece para dono e gestor sempre (é onde se conecta e onde se vê o preço) e para
 * a recepção só com uma conta conectada; Conversas abre para o Direct mesmo sem o bot no plano,
 * salvo se o dono escolheu ver o Direct só na aba Instagram.
 */
export function menuDoPlano(
  menu: readonly ItemMenu[],
  plano: PlanoConta,
  automacoes = false,
  instagram: { conectado?: boolean; directEm?: LugarDirect; gestao?: boolean } = {},
): ItemMenu[] {
  return menu.filter((i) => {
    if (i.id === 'instagram') return !!instagram.conectado || !!instagram.gestao;
    const r = RECURSO_DA_TELA[i.id];
    if (i.id === 'conversas' && instagram.conectado && instagram.directEm !== 'instagram')
      return true;
    return !r || temRecurso(plano, r, automacoes);
  });
}

/** Item do menu dono de uma rota (inclusive subrotas: /comandas/123 → comandas). */
export function itemDaRota(rota: string): ItemMenu | undefined {
  return ITENS_MENU.find((item) => rota === item.rota || rota.startsWith(`${item.rota}/`));
}

// ─── Bolinhas (Fase 2, I1; decisão do dono em 29/11/2026) ─────────────────────
// No lugar do menu comprido, poucas "bolinhas" por papel, com no máximo 2 toques até qualquer
// tela. Os endereços não mudam: a bolinha só agrupa as telas que já existem.

export type IdBolinha =
  | 'lancar'
  | 'atendimento'
  | 'financeiro'
  | 'relatorios'
  | 'configuracoes'
  | 'meu_dia'
  | 'minha_comissao'
  | 'minha_meta';

export interface Bolinha {
  id: IdBolinha;
  rotulo: string;
  itens: ItemMenu[];
}

/** Gestão e balcão (dono, gestor, recepção): a ordem é a do dia de trabalho. */
const BOLINHAS_GESTAO: readonly { id: IdBolinha; rotulo: string; itens: readonly IdMenu[] }[] = [
  {
    id: 'lancar',
    rotulo: 'Lançar o dia',
    itens: ['inicio', 'dia', 'agenda', 'checkin', 'turmas', 'comandas', 'lancamento', 'caixa'],
  },
  {
    id: 'atendimento',
    rotulo: 'Atendimento',
    itens: ['clientes', 'conversas', 'instagram', 'bot', 'agendamento', 'pagina'],
  },
  { id: 'financeiro', rotulo: 'Financeiro', itens: ['financeiro', 'mentoria'] },
  { id: 'relatorios', rotulo: 'Relatórios', itens: ['resultados'] },
  {
    id: 'configuracoes',
    rotulo: 'Configurações',
    itens: ['servicos', 'produtos', 'clube', 'pacotes', 'fichas', 'equipe', 'configuracoes'],
  },
];

/** O profissional: o dia dele, a comissão e a meta. */
const BOLINHAS_PROFISSIONAL: readonly {
  id: IdBolinha;
  rotulo: string;
  itens: readonly IdMenu[];
}[] = [
  { id: 'meu_dia', rotulo: 'Meu dia', itens: ['hoje', 'comandas', 'clientes', 'conversas'] },
  { id: 'minha_comissao', rotulo: 'Minha comissão', itens: ['comissoes'] },
  { id: 'minha_meta', rotulo: 'Minha meta', itens: ['desempenho'] },
];

/**
 * As bolinhas de quem está usando, só com as telas que o menu dele tem (papel, plano, licença e
 * funções já aplicados); bolinha vazia some. O que não cabe em nenhuma (Perfil, Ajuda) vai para
 * `fixos`, que ficam na área da conta.
 */
export function bolinhasDoMenu(
  menu: readonly ItemMenu[],
  papeis: readonly Papel[],
): { bolinhas: Bolinha[]; fixos: ItemMenu[] } {
  const soProfissional = papeis.length > 0 && papeis.every((p) => p === 'profissional');
  const modelo = soProfissional ? BOLINHAS_PROFISSIONAL : BOLINHAS_GESTAO;
  const porId = new Map(menu.map((i) => [i.id, i]));
  const usados = new Set<IdMenu>();
  const bolinhas = modelo
    .map((b) => {
      const itens = b.itens
        .filter((id) => porId.has(id) && !usados.has(id))
        .map((id) => {
          usados.add(id);
          return porId.get(id)!;
        });
      return { id: b.id, rotulo: b.rotulo, itens };
    })
    .filter((b) => b.itens.length > 0);
  return { bolinhas, fixos: menu.filter((i) => !usados.has(i.id)) };
}

/** A bolinha da tela aberta (para marcar a bolinha certa na barra do celular). */
export const bolinhaDaRota = (bolinhas: readonly Bolinha[], rota: string) =>
  bolinhas.find((b) => b.itens.some((i) => rota === i.rota || rota.startsWith(`${i.rota}/`)));
