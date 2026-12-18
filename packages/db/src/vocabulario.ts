// Vocabulário do segmento da conta atual (dentro de naConta, Fase 1a de 27/11/2026): o que o bot,
// os e-mails e as mensagens da API dizem no lugar de "barbeiro" e "barbearia".
import {
  lerCarteira,
  mensagensBotPadrao,
  menuBotPadrao,
  padroesDoNicho,
  temAgenda,
  vocabulario,
  type Vocabulario,
} from '@pente-fino/shared';
import type { Prisma } from './generated/prisma/client.js';
import { TEXTOS_ANTIGOS_DOS_AVISOS } from './modelos.js';

export async function vocabularioDaConta(tx: Prisma.TransactionClient): Promise<Vocabulario> {
  const conta = await tx.conta.findFirst({ select: { segmento: true } });
  return vocabulario(conta?.segmento);
}

/** A conta marca horário? (licenças completas sempre; Atendimento só com a Agenda adicional, ADR 0021) */
export async function agendaDaConta(tx: Prisma.TransactionClient): Promise<boolean> {
  const conta = await tx.conta.findFirst({ select: { licenca: true, agendaContratada: true } });
  return !conta || temAgenda(conta.licenca, conta.agendaContratada);
}

/** JSON com as chaves em ordem: dois objetos iguais dão o mesmo texto, venha de onde vier. */
export function jsonOrdenado(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );
}

/**
 * Os textos prontos que ninguém editou passam para o vocabulário e a agenda de agora: o menu do
 * bot (o padrão da conta) e as mensagens prontas. Chamado quando o segmento muda (primeiro acesso
 * ou troca de produto pela administração) e quando a Agenda do bot é contratada ou cancelada
 * (relato do dono em 04/12/2026: "alguns módulos têm escrito barbeiro, mas não é barbearia").
 * O que o dono personalizou fica como está.
 */
export async function textosProntosNoVocabulario(
  tx: Prisma.TransactionClient,
  antes: { segmento: string | null | undefined; agenda: boolean },
  depois: { segmento: string | null | undefined; agenda: boolean },
): Promise<void> {
  const vA = vocabulario(antes.segmento);
  const vD = vocabulario(depois.segmento);
  // O menu pronto de antes pode ser o da agenda ou o geral (conta que já mudou de agenda).
  const prontos = new Set([
    jsonOrdenado(menuBotPadrao(vA, antes.agenda)),
    jsonOrdenado(menuBotPadrao(vA, !antes.agenda)),
  ]);
  const novo = menuBotPadrao(vD, depois.agenda) as unknown as Prisma.InputJsonValue;
  for (const m of await tx.botMenu.findMany({ where: { unidadeId: null } }))
    if (prontos.has(jsonOrdenado(m.menu)))
      await tx.botMenu.update({ where: { id: m.id }, data: { menu: novo } });
  const msgAntigas = mensagensBotPadrao(vA);
  const msgNovas = mensagensBotPadrao(vD);
  for (const [tipo, texto] of Object.entries(msgAntigas))
    await tx.modeloMensagem.updateMany({
      where: { unidadeId: null, tipo: tipo as never, texto },
      data: { texto: msgNovas[tipo as keyof typeof msgNovas] },
    });
  // Avisos prontos que falavam como barbearia ("último corte", "ficar no grau").
  for (const { tipo, antigo, novo: texto } of TEXTOS_ANTIGOS_DOS_AVISOS)
    await tx.modeloMensagem.updateMany({
      where: { unidadeId: null, tipo, texto: antigo },
      data: { texto },
    });
}

/**
 * A conta entrou num nicho do Bot de WhatsApp (conta nova, primeiro acesso ou troca de produto):
 * a recepção ganha a Agenda (sem cobrança, `agendaCobrada`) e o de vendas, a divisão das conversas
 * em rodízio, se o dono ainda não tinha escolhido. Nada é desligado ao sair do nicho. Devolve se a
 * conta marca horário agora (para os textos prontos do bot seguirem).
 */
export async function aplicarPadroesDoNicho(tx: Prisma.TransactionClient): Promise<boolean> {
  const conta = await tx.conta.findFirstOrThrow({
    select: { id: true, licenca: true, segmento: true, agendaContratada: true, carteira: true },
  });
  const p = padroesDoNicho(conta.licenca, conta.segmento);
  const data: Prisma.ContaUpdateInput = {};
  if (p.agenda && !conta.agendaContratada) data.agendaContratada = true;
  const semEscolha =
    !conta.carteira ||
    (typeof conta.carteira === 'object' && Object.keys(conta.carteira).length === 0);
  if (p.carteira && semEscolha && !lerCarteira(conta.carteira).ligada)
    data.carteira = { ...p.carteira };
  if (Object.keys(data).length) await tx.conta.update({ where: { id: conta.id }, data });
  return temAgenda(conta.licenca, data.agendaContratada === true || conta.agendaContratada);
}
