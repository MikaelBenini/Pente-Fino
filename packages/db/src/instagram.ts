import {
  contatoInstagram,
  igsidDoContato,
  partirTextoInstagram,
  podeEnviarNoInstagram,
  TEXTO_SEM_ENVIO_INSTAGRAM,
  type AutorizacaoInstagram,
  lerModoBotInstagram,
  type MotivoSemEnvioInstagram,
  type TrabalhoInstagramEntrada,
  LINHA_PRINCIPAL,
} from '@pente-fino/shared';
import { JANELA_ECO_MS, origemDaConversa, responderNoDirectPeloBot, textoDoEco } from './bot.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';

/**
 * Webhook do Instagram (ADR 0026): chega com o id da conta do Instagram. A transação declara o
 * id (app.instagram_conta) e enxerga só aquela conexão, para descobrir a conta; o resto do
 * trabalho é dentro da conta (naConta), como no WhatsApp.
 */
export function conexaoDoInstagram(prisma: PrismaClient, igUsuarioId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.instagram_conta', ${igUsuarioId}, true)`;
    return tx.instagramConexao.findUnique({
      where: { igUsuarioId },
      select: { id: true, contaId: true, unidadeId: true },
    });
  });
}

/** O que o worker faz com cada mensagem do Direct: gravar e pôr a conversa para a equipe. */
export interface DirectGravado {
  /** Conversas que ainda não têm o @usuario do contato (o worker pergunta à Meta). */
  semNome: { sessaoId: string; contato: string }[];
  novas: number;
  /** Descartadas por já estarem gravadas (a Meta repete o aviso quando a resposta demora). */
  repetidas: number;
  /** Respostas do bot gravadas como pendentes, na ordem (I3): vão para a fila instagram-saida. */
  saidas: string[];
  /** Mensagens que a IA responde (fila da IA). */
  paraIa: { mensagemId: string; telefone: string }[];
}

const TEXTO_MIDIA_INSTAGRAM = '📎 Foto, áudio ou figurinha (veja no Instagram)';

/**
 * Grava o Direct que chegou (ADR 0026, I2). Com o bot ligado no Instagram (I3, "Responder também
 * no Instagram"), o bot responde (responderNoDirectPeloBot); sem ele, quem escreve espera a
 * equipe: a conversa vai para "aguardando" (salvo se alguém já está atendendo). O eco (a própria
 * conta mandou, pelo aplicativo do Instagram) entra como resposta da equipe "pelo celular"; o eco
 * do que o painel mandou só confirma o id. A mesma mensagem duas vezes é descartada pelo id.
 */
export async function gravarDirectRecebido(
  prisma: PrismaClient,
  job: TrabalhoInstagramEntrada,
  opcoes: { appUrl: string; agora?: Date },
): Promise<DirectGravado> {
  const agora = opcoes.agora ?? new Date();
  return naConta(prisma, job.contaId, async (tx) => {
    const r: DirectGravado = { semNome: [], novas: 0, repetidas: 0, saidas: [], paraIa: [] };
    const conexao = await tx.instagramConexao.findUnique({
      where: { unidadeId: job.unidadeId },
      select: { botModo: true, status: true },
    });
    const modo =
      conexao?.status === 'conectado' ? lerModoBotInstagram(conexao.botModo) : 'desligado';
    for (const m of job.mensagens) {
      const telefone = contatoInstagram(m.contato);
      const ja = await tx.mensagem.findFirst({
        where: { unidadeId: job.unidadeId, idExterno: m.idExterno },
        select: { id: true },
      });
      if (ja) {
        r.repetidas++;
        continue;
      }
      const texto = m.texto.trim() || TEXTO_MIDIA_INSTAGRAM;
      const quando = new Date(m.recebidaEm);
      const antes = await tx.botSessao.findUnique({
        where: {
          unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId: job.unidadeId, telefone },
        },
      });
      if (m.eco) {
        // O que o bot ou o painel mandou volta como eco. O id do eco não é o que a Meta devolveu
        // no envio, então o que vale é o texto (cada parte, quando a mensagem saiu dividida).
        // Sem isto, a resposta do bot viraria "a equipe respondeu" e calaria o bot.
        const desde = new Date(quando.getTime() - JANELA_ECO_MS);
        const doSistema = await tx.mensagem.findMany({
          where: {
            unidadeId: job.unidadeId,
            telefone,
            canal: 'instagram',
            direcao: 'saida',
            peloCelular: false,
            OR: [
              { criadoEm: { gte: desde } },
              { enviadaEm: { gte: desde } },
              { status: 'pendente' },
            ],
          },
          orderBy: { criadoEm: 'desc' },
          take: 50,
          select: { texto: true },
        });
        const alvo = textoDoEco(m.texto);
        const nosso =
          !!alvo &&
          doSistema.some((s) => partirTextoInstagram(s.texto).some((p) => textoDoEco(p) === alvo));
        if (nosso) continue;
        await tx.mensagem.create({
          data: {
            unidadeId: job.unidadeId,
            clienteId: antes?.clienteId ?? null,
            telefone,
            canal: 'instagram',
            direcao: 'saida',
            texto,
            status: 'enviada',
            idExterno: m.idExterno,
            enviadaEm: quando,
            peloCelular: true,
          },
        });
        // A conta também pode ter começado a conversa pelo aplicativo (13/12/2026): como no
        // WhatsApp, ela entra em Conversas com a equipe, e o bot não se mete na resposta.
        const sessao = {
          caminho: [],
          erros: 0,
          ...((antes?.sessao ?? {}) as Record<string, unknown>),
          comAtendente: true,
          ultimaEm: agora.toISOString(),
        };
        await origemDaConversa(tx, 'instagram_respondeu');
        // O @usuario a Meta só informa depois que a pessoa escreve: fica para a primeira resposta.
        await tx.botSessao.upsert({
          where: {
            unidadeId_linha_telefone: {
              linha: LINHA_PRINCIPAL,
              unidadeId: job.unidadeId,
              telefone,
            },
          },
          create: { unidadeId: job.unidadeId, telefone, canal: 'instagram', sessao },
          update: { atendenteDesde: null, sessao },
        });
        continue;
      }
      const recebida = await tx.mensagem.create({
        data: {
          unidadeId: job.unidadeId,
          clienteId: antes?.clienteId ?? null,
          telefone,
          canal: 'instagram',
          direcao: 'entrada',
          texto,
          status: 'recebida',
          idExterno: m.idExterno,
          enviadaEm: quando,
        },
        select: { id: true },
      });
      r.novas++;
      const doBot = await responderNoDirectPeloBot(tx, {
        unidadeId: job.unidadeId,
        telefone,
        texto: m.texto,
        conteudo: m.texto.trim() ? m.conteudo : 'midia',
        mensagemId: recebida.id,
        modo,
        agora,
        appUrl: opcoes.appUrl,
      });
      if (doBot) {
        r.saidas.push(...doBot.saidas);
        if (doBot.paraIa) r.paraIa.push({ ...doBot.paraIa, telefone });
        const s = await tx.botSessao.findUnique({
          where: {
            unidadeId_linha_telefone: {
              linha: LINHA_PRINCIPAL,
              unidadeId: job.unidadeId,
              telefone,
            },
          },
          select: { id: true, contatoNome: true },
        });
        if (s && !s.contatoNome && !r.semNome.some((x) => x.sessaoId === s.id))
          r.semNome.push({ sessaoId: s.id, contato: m.contato });
        continue;
      }
      const sessao = (antes?.sessao ?? {}) as Record<string, unknown>;
      const atendendo = sessao.comAtendente === true;
      await origemDaConversa(tx, 'instagram_cliente');
      const s = await tx.botSessao.upsert({
        where: {
          unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId: job.unidadeId, telefone },
        },
        create: {
          unidadeId: job.unidadeId,
          telefone,
          canal: 'instagram',
          sessao: { caminho: [], erros: 0, comAtendente: false, ultimaEm: agora.toISOString() },
          atendenteDesde: agora,
        },
        update: {
          sessao: { ...sessao, ultimaEm: agora.toISOString() },
          // Em atendimento, a equipe segue com a conversa; senão, espera desde a primeira.
          ...(atendendo ? {} : { atendenteDesde: antes?.atendenteDesde ?? agora }),
        },
        select: { id: true, contatoNome: true },
      });
      if (!s.contatoNome && !r.semNome.some((x) => x.sessaoId === s.id))
        r.semNome.push({ sessaoId: s.id, contato: m.contato });
    }
    return r;
  });
}

/** O que sai da conferência antes de mandar a resposta no Direct. */
export type PreparoDirect =
  | { tipo: 'ignorar' }
  | { tipo: 'sem_envio'; motivo: MotivoSemEnvioInstagram }
  | {
      tipo: 'enviar';
      contaIg: string;
      contato: string;
      partes: string[];
      tokenCifrado: string;
      autorizacao: AutorizacaoInstagram;
    };

/**
 * Antes de mandar (worker, fila instagram-saida): a regra da Meta vale na hora do envio, não na
 * hora em que a equipe escreveu (a janela pode ter fechado). Sem envio, a mensagem fica
 * "descartada" com o motivo em palavras de quem usa.
 */
export async function prepararEnvioDirect(
  prisma: PrismaClient,
  contaId: string,
  mensagemId: string,
  agora: Date = new Date(),
): Promise<PreparoDirect> {
  return naConta(prisma, contaId, async (tx) => {
    const m = await tx.mensagem.findUnique({ where: { id: mensagemId } });
    if (!m || m.canal !== 'instagram' || m.status !== 'pendente') return { tipo: 'ignorar' };
    const contato = igsidDoContato(m.telefone);
    const conexao = await tx.instagramConexao.findUnique({ where: { unidadeId: m.unidadeId } });
    const descartar = async (erro: string) =>
      tx.mensagem.update({ where: { id: m.id }, data: { status: 'descartada', erro } });
    if (!contato || !conexao || conexao.status !== 'conectado') {
      await descartar('instagram: O Instagram desta unidade está desconectado.');
      return { tipo: 'ignorar' };
    }
    const ultima = await tx.mensagem.findFirst({
      where: { unidadeId: m.unidadeId, telefone: m.telefone, direcao: 'entrada' },
      orderBy: { criadoEm: 'desc' },
      select: { enviadaEm: true, criadoEm: true },
    });
    const regra = podeEnviarNoInstagram({
      ultimaDoCliente: ultima ? (ultima.enviadaEm ?? ultima.criadoEm) : null,
      agora,
      quem: m.autorId ? 'equipe' : 'bot',
    });
    if (!regra.pode) {
      await descartar(`instagram: ${TEXTO_SEM_ENVIO_INSTAGRAM[regra.motivo]}`);
      return { tipo: 'sem_envio', motivo: regra.motivo };
    }
    return {
      tipo: 'enviar',
      contaIg: conexao.igUsuarioId,
      contato,
      partes: partirTextoInstagram(m.texto),
      tokenCifrado: conexao.tokenCifrado,
      autorizacao: regra.autorizacao,
    };
  });
}

/** Depois de mandar: enviada (com o id da Meta) ou falhou (com o motivo). */
export async function registrarEnvioDirect(
  prisma: PrismaClient,
  contaId: string,
  mensagemId: string,
  r: { idExterno: string } | { erro: string },
  agora: Date = new Date(),
): Promise<void> {
  await naConta(prisma, contaId, (tx) =>
    tx.mensagem.update({
      where: { id: mensagemId },
      data:
        'idExterno' in r
          ? { status: 'enviada', idExterno: r.idExterno, enviadaEm: agora, erro: null }
          : { status: 'falhou', erro: `instagram: ${r.erro}` },
    }),
  );
}

/** Guarda o @usuario do contato (o worker pergunta à Meta uma vez por conversa). */
export async function guardarNomeDoContato(
  prisma: PrismaClient,
  contaId: string,
  sessaoId: string,
  nome: string,
): Promise<void> {
  await naConta(prisma, contaId, (tx) =>
    tx.botSessao.update({ where: { id: sessaoId }, data: { contatoNome: nome } }),
  );
}

/** Token cifrado da conexão da unidade (o worker decifra com a chave da conta). */
export async function tokenDoInstagram(
  prisma: PrismaClient,
  contaId: string,
  unidadeId: string,
): Promise<string | null> {
  const c = await naConta(prisma, contaId, (tx) =>
    tx.instagramConexao.findUnique({ where: { unidadeId }, select: { tokenCifrado: true } }),
  );
  return c?.tokenCifrado ?? null;
}
