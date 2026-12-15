// WhatsApp pela API oficial da Meta (ADR 0038): por onde a mensagem sai, o toque nas listas e os
// avisos que a Meta manda sobre a conta do cliente. Quem fala com a Meta é @pente-fino/whatsapp.
import {
  cabeTextoLivre,
  dataLocal,
  estimarCustoMeta,
  lerModelosNaMeta,
  lerUsoDeModelo,
  modeloWhatsapp,
  NOME_SITUACAO_MODELO,
  paraToque,
  variantesTelefone,
  type EventoWhatsapp,
  type MensagemDeToque,
  type ModelosNaMeta,
  type TarifaMeta,
  type UsoDeModelo,
} from '@pente-fino/shared';
import type { Mensagem, Prisma, PrismaClient, WhatsappOficial } from './generated/prisma/client.js';
import { naConta } from './index.js';

type Tx = Prisma.TransactionClient;

export interface EnvioOficial {
  contaId: string;
  telefoneId: string;
  wabaId: string;
  tokenCifrado: string;
  /** Conversa fechada: sai este modelo, e não o texto. */
  modelo: UsoDeModelo | null;
  /** Menu do bot: botões ou listas para tocar. Null = texto. */
  toque: MensagemDeToque[] | null;
  /** Botão que abre a tela de agendamento (ADR 0039). */
  tela?: { flowId: string; codigo: string } | null;
  tarifa: TarifaMeta;
}

export const TEXTO_FORA_DAS_24H =
  'Passaram 24 horas da última mensagem deste cliente. Responda pelo WhatsApp do celular.';

/** A última mensagem do cliente que abriu a janela: a de antes de conectar à API não conta. */
export async function janelaOficialAberta(
  tx: Tx,
  d: { unidadeId: string; telefone: string; desde: Date },
  agora: Date,
): Promise<boolean> {
  const ultima = await tx.mensagem.findFirst({
    where: {
      unidadeId: d.unidadeId,
      telefone: { in: variantesTelefone(d.telefone) },
      direcao: 'entrada',
      criadoEm: { gte: d.desde },
    },
    orderBy: { criadoEm: 'desc' },
    select: { criadoEm: true },
  });
  return cabeTextoLivre(ultima?.criadoEm ?? null, agora);
}

export async function formatoOficial(
  tx: Tx,
  d: { m: Mensagem; oficial: WhatsappOficial; agora: Date },
): Promise<EnvioOficial | { motivo: string }> {
  const { m, oficial } = d;
  const base = {
    contaId: m.contaId,
    telefoneId: oficial.telefoneId,
    wabaId: oficial.wabaId,
    tokenCifrado: oficial.tokenCifrado,
  };
  if (
    await janelaOficialAberta(
      tx,
      { unidadeId: m.unidadeId, telefone: m.telefone, desde: oficial.criadoEm },
      d.agora,
    )
  ) {
    const tela = m.autorId
      ? null
      : await tx.telaAgendamento.findUnique({
          where: { mensagemId: m.id },
          select: { codigo: true },
        });
    return {
      ...base,
      modelo: null,
      tela: tela && oficial.telaFlowId ? { flowId: oficial.telaFlowId, ...tela } : null,
      // Só o texto montado pelo bot: a lista que a equipe ou a IA escreveu não é um menu.
      toque: m.autorId || m.deIa || m.fotoId ? null : paraToque(m.texto),
      tarifa: 'resposta',
    };
  }
  if (m.autorId) return { motivo: TEXTO_FORA_DAS_24H };
  const modelo = lerUsoDeModelo(m.modelo);
  if (!modelo)
    return {
      motivo: 'Passaram 24 horas da última mensagem do cliente, e a Meta só aceita modelo.',
    };
  const naMeta = lerModelosNaMeta(oficial.modelos)[modelo.tipo];
  if (naMeta?.situacao !== 'aprovado')
    return {
      motivo: `Modelo "${modeloWhatsapp(modelo.tipo).nome}": ${
        naMeta ? NOME_SITUACAO_MODELO[naMeta.situacao].toLowerCase() : 'ainda não enviado à Meta'
      }.`,
    };
  return {
    ...base,
    modelo,
    toque: null,
    tarifa: naMeta.categoria === 'MARKETING' ? 'marketing' : 'aviso',
  };
}

type Recebida = Extract<EventoWhatsapp, { tipo: 'mensagem' }>;

/** O que aparece em Conversas: o nome da opção tocada. SAIR fica como SAIR (conta na proteção). */
export const textoDaEntrada = (e: Recebida): string =>
  e.toque && e.texto.toUpperCase() !== 'SAIR' ? e.toque.rotulo : e.texto;

/**
 * Tocou numa mensagem que já ficou para trás: depois dela o bot mandou outra com opções. Sem saber
 * qual era (o id não está aqui), vale como a atual. Palavra (AGENDAR, SAIR) vale sempre.
 */
export async function toqueAntigo(tx: Tx, unidadeId: string, e: Recebida): Promise<boolean> {
  if (!e.toque?.mensagemId || !/^\d+$/.test(e.texto)) return false;
  const tocada = await tx.mensagem.findUnique({
    where: { unidadeId_idExterno: { unidadeId, idExterno: e.toque.mensagemId } },
    select: { criadoEm: true },
  });
  if (!tocada) return false;
  const depois = await tx.mensagem.findMany({
    where: {
      unidadeId,
      telefone: { in: variantesTelefone(e.telefone) },
      direcao: 'saida',
      status: 'enviada',
      autorId: null,
      deIa: false,
      criadoEm: { gt: tocada.criadoEm },
    },
    select: { texto: true, tarifa: true, modelo: true },
    orderBy: { criadoEm: 'desc' },
    take: 20,
  });
  return depois.some(
    (m) =>
      paraToque(m.texto) !== null ||
      (m.tarifa !== 'resposta' && (botoesDe(m.modelo)?.length ?? 0) > 0),
  );
}
const botoesDe = (v: unknown) => {
  const u = lerUsoDeModelo(v);
  return u && modeloWhatsapp(u.tipo).botoes;
};

// ─── Avisos da Meta ───────────────────────────────────────────────────────

/** As unidades ligadas a uma conta do WhatsApp (WABA): a Meta só manda o id dela. */
export function conexoesDaWaba(prisma: PrismaClient, wabaId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.whatsapp_waba', ${wabaId}, true)`;
    return tx.whatsappOficial.findMany({
      where: { wabaId },
      select: { contaId: true, unidadeId: true, wabaId: true, tokenCifrado: true },
    });
  });
}

export async function gravarModelos(
  prisma: PrismaClient,
  d: { contaId: string; unidadeId: string },
  modelos: ModelosNaMeta,
  agora = new Date(),
): Promise<void> {
  await naConta(prisma, d.contaId, (tx) =>
    tx.whatsappOficial.updateMany({
      where: { unidadeId: d.unidadeId },
      data: { modelos: modelos as Prisma.InputJsonObject, modelosEm: agora },
    }),
  );
}

/** A Meta aceitou e depois não entregou: a conversa mostra, e o que o dono resolve vai para a tela. */
export async function registrarFalhaDeEntrega(
  prisma: PrismaClient,
  d: { contaId: string; unidadeId: string; idExterno: string; erro: string; problema?: string },
): Promise<void> {
  await naConta(prisma, d.contaId, async (tx) => {
    await tx.mensagem.updateMany({
      where: { unidadeId: d.unidadeId, idExterno: d.idExterno, direcao: 'saida' },
      // Não entregue não é cobrada.
      data: { status: 'falhou', erro: d.erro.slice(0, 500), tarifa: null },
    });
    if (d.problema)
      await tx.whatsappOficial.updateMany({
        where: { unidadeId: d.unidadeId },
        data: { problema: d.problema },
      });
  });
}

// ─── Tela do Bot ──────────────────────────────────────────────────────────

/** Quanto deve sair na conta da Meta neste mês, contado do que foi enviado por aqui. */
export async function gastoNaMeta(tx: Tx, unidadeId: string, agora = new Date()) {
  const inicio = new Date(`${dataLocal(agora).slice(0, 7)}-01T00:00:00-03:00`);
  const linhas = await tx.mensagem.groupBy({
    by: ['tarifa'],
    where: { unidadeId, tarifa: { not: null }, enviadaEm: { gte: inicio } },
    _count: { _all: true },
  });
  const n = (t: TarifaMeta) => linhas.find((l) => l.tarifa === t)?._count._all ?? 0;
  const d = { respostas: n('resposta'), avisos: n('aviso'), marketing: n('marketing') };
  return { ...d, centavos: estimarCustoMeta(d) };
}
