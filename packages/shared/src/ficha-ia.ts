// Ficha do negócio para o assistente com IA (pedido do dono em 06/12/2026): "a IA não sabe certo a
// identidade do negócio que está atendendo". O que o dono conta na ficha e as respostas que ele já
// escreveu no menu do bot viram o conhecimento do prompt, abaixo das regras fixas.
import { preencher, type MenuBot, type MenuNo, type ValoresBot } from './bot.js';
import type { FichaIa, TomIa } from './ia.js';
import { vocabulario } from './vocabulario.js';

/** Teto do que vai do menu para o prompt (o resto do menu o cliente acha pelo próprio menu). */
const MENU_NO_PROMPT_MAXIMO = 3_000;

const TOM_NO_PROMPT: Record<TomIa, string> = {
  descontraido: 'Tom: simpático e descontraído, como uma conversa de WhatsApp.',
  formal: 'Tom: educado e formal (trate o cliente por "você", sem gírias nem emojis).',
  objetivo: 'Tom: direto e curto. Responda em uma ou duas frases, sem rodeios nem emojis.',
  acolhedor:
    'Tom: caloroso e paciente. Mostre que entendeu o que o cliente quer antes de responder.',
};

/** As partes da ficha em texto para o prompt (vazias ficam de fora). */
export function textoDaFichaIa(f: FichaIa, segmento: string | null | undefined): string[] {
  const linhas = [`Tipo de negócio: ${vocabulario(segmento).nomeSegmento}.`, TOM_NO_PROMPT[f.tom]];
  const nome = f.nome?.trim();
  if (nome)
    linhas.push(
      `Seu nome é ${nome}. Se perguntarem, diga que é o atendimento automático (IA) do negócio; nunca finja ser uma pessoa.`,
    );
  if (f.sobre.trim()) linhas.push(`O que o negócio faz: ${f.sobre.trim()}`);
  if (f.perguntas.length)
    linhas.push(
      'Perguntas frequentes (responda com estas informações; não invente além delas):\n' +
        f.perguntas.map((p) => `- ${p.pergunta.trim()} → ${p.resposta.trim()}`).join('\n'),
    );
  if (f.regras.trim()) linhas.push(`Regras da casa: ${f.regras.trim()}`);
  if (f.naoFazer.trim()) linhas.push(`Nunca prometa nem faça: ${f.naoFazer.trim()}`);
  return linhas;
}

/**
 * As respostas que o dono já escreveu no menu do bot ("Produtos e preços: ..."), com as variáveis
 * preenchidas, para o assistente responder o mesmo que o menu responderia.
 */
export function conhecimentoDoMenuIa(m: MenuBot, valores: ValoresBot): string | null {
  const linhas: string[] = [];
  const percorrer = (no: MenuNo, caminho: string) => {
    for (const o of no.opcoes) {
      const rotulo = caminho ? `${caminho} → ${o.rotulo}` : o.rotulo;
      const resposta = preencher(o.resposta ?? '', valores)
        .replace(/\s*\n\s*/g, ' ')
        .trim();
      if (resposta) linhas.push(`- ${rotulo}: ${resposta}`);
      if (o.submenu) percorrer(o.submenu, rotulo);
    }
  };
  percorrer(m.menu, '');
  if (linhas.length === 0) return null;
  let texto = 'O que o menu do bot responde (use as mesmas informações):\n';
  for (const l of linhas) {
    if (texto.length + l.length > MENU_NO_PROMPT_MAXIMO) break;
    texto += `${l}\n`;
  }
  return texto.trimEnd();
}

/** Três perguntas para testar o assistente como cliente antes de ligar. */
export function perguntasDeTesteIa(f: FichaIa, temAgenda: boolean): string[] {
  const daFicha = f.perguntas.map((p) => p.pergunta.trim()).filter(Boolean);
  const extras = [
    temAgenda ? 'Tem horário amanhã à tarde?' : 'Quanto custa?',
    'Onde fica e até que horas abre?',
    'Quais formas de pagamento vocês aceitam?',
  ];
  return [...daFicha, ...extras].filter((p, i, t) => t.indexOf(p) === i).slice(0, 3);
}
