// Carteira de clientes (ADR 0040, pedido do dono em 16/12/2026): várias pessoas atendendo pelo
// mesmo WhatsApp, cada uma com os seus clientes. Regras puras: quem vê qual conversa, a escolha
// do cliente novo e o rodízio.
import { z } from 'zod';
import type { Papel } from './papeis.js';

/** Cliente sem responsável que pede atendente. */
export const MODOS_NOVOS_CARTEIRA = ['cliente_escolhe', 'distribuir', 'rodizio'] as const;
export type ModoNovosCarteira = (typeof MODOS_NOVOS_CARTEIRA)[number];

export const NOME_MODO_NOVOS: Record<ModoNovosCarteira, { nome: string; sobre: string }> = {
  cliente_escolhe: {
    nome: 'O cliente escolhe com quem falar',
    sobre: 'O bot mostra os nomes de quem atende, numerados, e o cliente responde com o número.',
  },
  distribuir: {
    nome: 'O dono ou o gestor passa para alguém',
    sobre: 'A conversa fica em "Sem responsável" até alguém da gestão escolher quem atende.',
  },
  rodizio: {
    nome: 'Rodízio automático',
    sobre: 'O sistema passa para quem atende, na vez de cada um.',
  },
};

export interface CarteiraConta {
  /** Divisão ligada: cada um vê as suas conversas; desligada, a fila é de todos. */
  ligada: boolean;
  novos: ModoNovosCarteira;
}

export const CARTEIRA_PADRAO: Readonly<CarteiraConta> = { ligada: false, novos: 'distribuir' };

export const carteiraSchema = z.object({
  ligada: z.boolean(),
  novos: z.enum(MODOS_NOVOS_CARTEIRA, { error: 'Escolha o que fazer com o cliente novo.' }),
});
export type CarteiraEntrada = z.infer<typeof carteiraSchema>;

/** O que está gravado na conta, com o padrão no que faltar ou estiver estragado. */
export function lerCarteira(valor: unknown): CarteiraConta {
  const r = carteiraSchema.partial().safeParse(valor ?? {});
  return { ...CARTEIRA_PADRAO, ...(r.success ? r.data : {}) };
}

/** Dono e gestor veem todas as conversas e passam para alguém. */
export const papeisQueDistribuem = (papeis: readonly Papel[]) =>
  papeis.includes('dono') || papeis.includes('gestor');

/**
 * Quem vê a conversa. Sem a divisão, vale a regra de sempre (quem conversa vê a fila da
 * unidade). Com ela, dono e gestor veem todas; quem atende vê só as suas.
 */
export function podeVerConversa(d: {
  carteira: CarteiraConta;
  papeis: readonly Papel[];
  usuarioId: string;
  responsavelId: string | null;
}): boolean {
  if (!d.carteira.ligada || papeisQueDistribuem(d.papeis)) return true;
  return d.responsavelId === d.usuarioId;
}

/** Quem atende, como aparece para o cliente e na tela. */
export interface PessoaQueAtende {
  id: string;
  nome: string;
}

/** Primeiro nome, para o cliente e para a lista. */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

export const TEXTO_ESCOLHER_RESPONSAVEL = 'Com quem você quer falar? Responda com o número:';

/** A pergunta do bot com os nomes numerados (na ordem do nome). */
export function textoEscolhaResponsavel(pessoas: readonly PessoaQueAtende[]): string {
  const linhas = pessoas.map((p, i) => `${i + 1}. ${primeiroNome(p.nome)}`);
  return `${TEXTO_ESCOLHER_RESPONSAVEL}\n\n${linhas.join('\n')}`;
}

/**
 * A resposta do cliente à pergunta: o número ou o nome de alguém da lista. null = não deu para
 * saber (o bot pergunta de novo uma vez; na segunda, fica sem responsável).
 */
export function lerEscolhaResponsavel(
  entrada: string,
  pessoas: readonly PessoaQueAtende[],
): PessoaQueAtende | null {
  const t = entrada.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const n = /^\d+$/.test(t) ? Number(t) : NaN;
  if (Number.isInteger(n) && n >= 1 && n <= pessoas.length) return pessoas[n - 1]!;
  const porNome = pessoas.filter((p) =>
    t.includes(primeiroNome(p.nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()),
  );
  return porNome.length === 1 ? porNome[0]! : null;
}

/**
 * Rodízio: a vez de quem recebeu conversa há mais tempo (quem nunca recebeu vem primeiro; empate
 * pela ordem da lista). Sem ninguém, null.
 */
export function proximoDoRodizio(
  pessoas: readonly PessoaQueAtende[],
  ultimaVez: ReadonlyMap<string, Date>,
): PessoaQueAtende | null {
  let escolhido: PessoaQueAtende | null = null;
  let menor = Infinity;
  for (const p of pessoas) {
    const t = ultimaVez.get(p.id)?.getTime() ?? -Infinity;
    if (t < menor) {
      menor = t;
      escolhido = p;
    }
  }
  return escolhido;
}

/** Como o responsável mudou (histórico da conversa). */
export const ORIGENS_RESPONSAVEL = {
  cliente_escolheu: 'O cliente escolheu',
  rodizio: 'Rodízio automático',
  painel: 'Passou pelo painel',
  carteira: 'Cliente da carteira',
} as const;
export type OrigemResponsavel = keyof typeof ORIGENS_RESPONSAVEL;

/** Responsável escolhido: a transferência diz com quem o cliente vai falar. */
export const textoComQuemFala = (nome: string) =>
  `Vou te passar para ${primeiroNome(nome)}, que responde por aqui.`;
