// Textos do site com preço (14/12/2026): a frase guarda o marcador, nunca o valor, e o site troca
// pelo que vale hoje em Administração → Planos e preços. Mudou lá, mudam a página, o resumo do
// Google e as dúvidas, sem mexer no código.
import { formatarMoeda } from './formatacao.js';
import { type TabelaPrecosPlanos, textoEconomiaAnual } from './planos.js';

const PRODUTOS_COM_PRECO = {
  agenda: (t) => t.planos.agenda,
  basico: (t) => t.planos.basico,
  pro: (t) => t.planos.pro,
  premium: (t) => t.planos.premium,
  unidadeExtra: (t) => t.unidadeExtra,
  automacoes: (t) => t.automacoes,
  bot: (t) => t.bot.numero,
  botNumeroExtra: (t) => t.bot.numeroExtra,
  botAgenda: (t) => t.bot.agenda,
  instagram: (t) => t.instagram,
} satisfies Record<string, (t: TabelaPrecosPlanos) => { mensal: number; anualPorMes: number }>;

/** "R$ 10" quando é inteiro e "R$ 79,90" quando não é: dentro de frase, o ",00" só atrapalha. */
export const precoNaFrase = (centavos: number) => formatarMoeda(centavos).replace(/,00$/, '');

/** O valor de cada marcador: `{{bot.mensal}}`, `{{bot.anual}}` (por mês), `{{bot.ano}}`, `{{economia}}`. */
function valorDoMarcador(marcador: string, tabela: TabelaPrecosPlanos): string {
  if (marcador === 'economia') return textoEconomiaAnual(tabela);
  const [produto, tipo] = marcador.split('.');
  const ler = Object.hasOwn(PRODUTOS_COM_PRECO, produto!)
    ? PRODUTOS_COM_PRECO[produto as keyof typeof PRODUTOS_COM_PRECO]
    : null;
  const preco = ler?.(tabela);
  if (preco && tipo === 'mensal') return precoNaFrase(preco.mensal);
  if (preco && tipo === 'anual') return precoNaFrase(preco.anualPorMes);
  if (preco && tipo === 'ano') return precoNaFrase(preco.anualPorMes * 12);
  throw new Error(`Marcador de preço desconhecido: {{${marcador}}}`);
}

/**
 * Troca os marcadores de preço de um texto, uma lista ou um objeto inteiro (página de busca,
 * perguntas...). Só copia lista e objeto simples: ícone e componente passam como estão.
 */
export function comPrecos<T>(conteudo: T, tabela: TabelaPrecosPlanos): T {
  if (typeof conteudo === 'string')
    return conteudo.replace(/\{\{([^}]*)\}\}/g, (_, m: string) =>
      valorDoMarcador(m.trim(), tabela),
    ) as T;
  if (Array.isArray(conteudo)) return conteudo.map((c: unknown) => comPrecos(c, tabela)) as T;
  if (conteudo && typeof conteudo === 'object' && !('$$typeof' in conteudo))
    return Object.fromEntries(
      Object.entries(conteudo).map(([k, v]) => [k, comPrecos(v as unknown, tabela)]),
    ) as T;
  return conteudo;
}
