// Carteira de clientes (ADR 0040): quem atende cada conversa. Regras puras em
// packages/shared/src/carteira.ts; aqui, o que precisa do banco.
import {
  lerCarteira,
  preencher,
  textoEscolhaResponsavel,
  type MensagensBot,
  type ResultadoConversa,
  type SessaoBot,
  proximoDoRodizio,
  type CarteiraConta,
  type OrigemResponsavel,
  type PessoaQueAtende,
} from '@pente-fino/shared';
import type { Prisma } from './generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

/** Como a conta divide as conversas (desligada por padrão). */
export async function carteiraDaConta(tx: Tx): Promise<CarteiraConta> {
  const c = await tx.conta.findFirst({ select: { carteira: true } });
  return lerCarteira(c?.carteira);
}

/**
 * Quem atende conversas na unidade: ativo, marcado em Equipe e com papel nela (ou em todas). Na
 * ordem do nome, que é a ordem da lista que o cliente vê.
 */
export async function pessoasQueAtendem(tx: Tx, unidadeId: string): Promise<PessoaQueAtende[]> {
  const usuarios = await tx.usuario.findMany({
    where: {
      ativo: true,
      atendeConversas: true,
      papeis: { some: { OR: [{ unidadeId }, { unidadeId: null }] } },
    },
    select: { id: true, nome: true },
    orderBy: { nome: 'asc' },
  });
  return usuarios;
}

/** A vez do rodízio: quem recebeu conversa há mais tempo (quem nunca recebeu, primeiro). */
export async function proximoNaVez(
  tx: Tx,
  pessoas: readonly PessoaQueAtende[],
): Promise<PessoaQueAtende | null> {
  if (pessoas.length === 0) return null;
  const ultimas = await tx.botSessaoResponsavel.groupBy({
    by: ['paraId'],
    where: { paraId: { in: pessoas.map((p) => p.id) } },
    _max: { criadoEm: true },
  });
  return proximoDoRodizio(
    pessoas,
    new Map(
      ultimas.flatMap((u) => (u.paraId && u._max.criadoEm ? [[u.paraId, u._max.criadoEm]] : [])),
    ),
  );
}

/**
 * Troca o responsável da conversa e do cliente (quando há cadastro) e guarda no histórico. Não
 * faz nada se já é a mesma pessoa.
 */
export async function trocarResponsavel(
  tx: Tx,
  d: {
    sessaoId: string;
    clienteId: string | null;
    de: string | null;
    para: string | null;
    autorId: string | null;
    origem: OrigemResponsavel;
  },
): Promise<boolean> {
  if (d.de === d.para) return false;
  await tx.botSessao.update({ where: { id: d.sessaoId }, data: { responsavelId: d.para } });
  if (d.clienteId)
    await tx.cliente.update({ where: { id: d.clienteId }, data: { responsavelId: d.para } });
  await tx.botSessaoResponsavel.create({
    data: {
      sessaoId: d.sessaoId,
      deId: d.de,
      paraId: d.para,
      autorId: d.autorId,
      origem: d.origem,
    },
  });
  return true;
}

/** A sessão sem a pergunta "com quem quer falar" (desistiu, venceu ou a divisão desligou). */
export function semEscolha(sessao: SessaoBot | null): SessaoBot | null {
  if (!sessao?.escolhendoResponsavel) return sessao;
  const resto = { ...sessao };
  delete resto.escolhendoResponsavel;
  return resto;
}

/**
 * Resposta à pergunta "com quem quer falar": escolheu (ou errou duas vezes), passa para a equipe;
 * errou a primeira, pergunta de novo.
 */
export function respostaDaEscolha(
  sessao: SessaoBot,
  escolhendo: { erros: number },
  escolhido: PessoaQueAtende | null,
  pessoas: readonly PessoaQueAtende[],
  mensagens: MensagensBot,
  agora: Date,
): ResultadoConversa {
  const ultimaEm = agora.toISOString();
  const base = { ...semEscolha(sessao)!, ultimaEm, erros: 0 };
  const vazio = { consentimento: null, avaliacao: null };
  if (escolhido || escolhendo.erros >= 1)
    return {
      ...vazio,
      respostas: [mensagens.transferencia, mensagens.bot_pausado]
        .map((t) => preencher(t, {}))
        .filter((t) => t.trim()),
      sessao: { ...base, caminho: [], comAtendente: true },
      acao: 'falar_com_atendente',
    };
  return {
    ...vazio,
    respostas: [`Não entendi. ${textoEscolhaResponsavel(pessoas)}`],
    sessao: { ...sessao, ultimaEm, escolhendoResponsavel: { erros: escolhendo.erros + 1 } },
    acao: null,
  };
}
