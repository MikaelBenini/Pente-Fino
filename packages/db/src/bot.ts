// O bot do WhatsApp no banco: o que o motor precisa saber da unidade, o atendimento de uma
// mensagem recebida e o envio das respostas. Usado pela API (simulador, webhook) e pelo worker.
import { contaParada, temNaConta } from './assinatura.js';
import {
  atendeSemEtiqueta,
  automaticasDesligadas,
  DIAS_GUARDA,
  lerModoEtiqueta,
  type CampoGuardado,
  dataLocal,
  PALAVRAS_ASSISTENTE_IA,
  iaNoMomento,
  lerAvisoDeAtraso,
  lerDia,
  profissionalCitado,
  textoAtrasoAvisado,
  dataParaBanco,
  dentroDoHorario,
  proximaAbertura,
  descreverHorario,
  EXPIRACAO_SESSAO_MIN,
  grupoDaPalavraChave,
  lerNumeros,
  lerRegrasAgendamento,
  MENU_BOT_PADRAO,
  mensagensBotPadrao,
  menuBotPadrao,
  menuSemAgenda,
  menuBotSchema,
  normalizar,
  responder,
  TIPOS_MENSAGEM_BOT,
  variantesTelefone,
  type ContextoConversa,
  type EventoWhatsapp,
  type MensagensBot,
  type MenuBot,
  type ResultadoConversa,
  type SessaoBot,
  type StatusConexaoWhatsapp,
  type TurnoBot,
  NOTA_BAIXA_ATE,
  type FimDaEsperaDoAtendente,
  TEXTO_AGENDAR_POR_AQUI,
  TEXTO_TELA_AGENDAMENTO,
  type AgendaNaConversa,
  type CanalAgendamento,
  type TrabalhoNotificacao,
  preencher,
  mereceConviteGoogle,
  type ClubeNoBot,
  type DataISO,
  type VagaLiberada,
  caminhoAssinarClube,
  avisoContatoAnuncio,
  formatarTelefone,
  avisoConversaSua,
  lerEscolhaResponsavel,
  textoComQuemFala,
  textoEscolhaResponsavel,
  type OrigemResponsavel,
  emHorarioDeSilencio,
  enderecoCompleto,
  linkMapaDaUnidade,
  numeroWhatsappDaUnidade,
  voltaAoBotPeloCliente,
  conversaParada,
  DEVOLVER_AO_BOT_PADRAO_MIN,
  proximoHorarioDeEnvio,
  RESPOSTA_ATE_MIN,
  VALIDADE_SEGURADA_H,
  avisoNumeroProtegido,
  ehProativa,
  JANELA_FALHAS_MIN,
  JANELA_REPETIDA_MIN,
  limiteDaMensagem,
  limiteProativasDoDia,
  LIMITE_PROATIVAS_DIA,
  textoDoModelo,
  usarModelo,
  lerModelosNaMeta,
  modeloWhatsapp,
  type TarifaMeta,
  fimDoAquecimento,
  type ProtecaoDoNumero,
  pausaPorRisco,
  tempoDigitandoMs,
  variarAbertura,
  inicioDaJanelaDoLoop,
  pareceLoop,
  situacaoDaConversa,
  type OrigemConversa,
  lerFluxoAnuncio,
  ORIGEM_ANUNCIO,
  lerFuncionamento,
  lerPedidoNatural,
  respostaSimNao,
  responderAnuncio,
  largarAnuncio,
  fimDaEsperaNoHorario,
  type ChegadaDoAnuncio,
  type FluxoAnuncio,
  DIAS_SEM_REPETIR_ANUNCIO,
  linkDeAgendamento,
  falhaDeConexao,
  botRespondeNoInstagram,
  lerFluxoInstagram,
  textosDoDirect,
  type ModoBotInstagram,
  lerCicloClube,
  LINHA_PRINCIPAL,
  linhaDaConexao,
} from '@pente-fino/shared';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';
import {
  formatoOficial,
  soltarAguardando,
  textoDaEntrada,
  toqueAntigo,
  type EnvioOficial,
} from './whatsapp-oficial.js';
import { criarTela, escolhaDaTela, telaDaUnidade } from './tela-agendamento.js';
import { iaDisponivel } from './ia-conta.js';
import {
  agendarPeloPedido,
  mudarHorarioDoLembrete,
  passoDaAgenda,
  podeAgendarPelaConversa,
  profissionaisDaUnidade,
  servicosParaAgendar,
  type DadosDaConversa,
  type PassoDaAgenda,
} from './agendar-bot.js';
import { gravarAviso, gravarAvisoPara } from './central-avisos.js';
import {
  carteiraDaConta,
  pessoasQueAtendem,
  proximoNaVez,
  respostaDaEscolha,
  semEscolha,
  trocarResponsavel,
} from './carteira.js';
import { passoDasAulas } from './turmas.js';
import { agendaDaConta, vocabularioDaConta } from './vocabulario.js';
import { atenderEquipe, avisarEquipeSobreHorario } from './equipe-whatsapp.js';
import { notificacaoDoHorario } from './push.js';
import { responderOferta } from './espera.js';
import { adesaoDoCliente, detalharAdesao } from './clube.js';
import { confirmarPeloCliente } from './lembretes.js';
import { gravarRespostaPesquisa, pesquisaValida } from './avaliacao.js';
import { precoServicoVigente } from './vigencia.js';

type Tx = Prisma.TransactionClient;

export const json = (v: unknown) => structuredClone(v) as Prisma.InputJsonValue;

/** O WhatsApp da unidade nos botões do cliente: o do bot conectado, senão o telefone. */
export async function whatsappDaUnidade(
  tx: Tx,
  unidade: { id: string; telefone: string | null },
): Promise<string | null> {
  const conexao = await tx.botConexao.findUnique({
    where: { unidadePrincipalId: unidade.id },
    select: { status: true, numero: true },
  });
  return numeroWhatsappDaUnidade({ conexao, telefone: unidade.telefone });
}

/**
 * De onde vem a próxima mudança de estado da conversa (testes de 19/11/2026): o gatilho
 * bot_sessao_estado grava no histórico com esta origem e, quando houver, quem fez.
 */
export async function origemDaConversa(
  tx: Tx,
  origem: OrigemConversa,
  autorId: string | null = null,
): Promise<void> {
  await tx.$queryRaw`SELECT set_config('app.origem_conversa', ${origem}, true), set_config('app.autor_conversa', ${autorId ?? ''}, true)`;
}

const lerCanal = (c: string | null): CanalAgendamento | null =>
  c === 'conversa' || c === 'site' ? c : null;

/** O que está gravado passa de novo pelo esquema: menu estragado não chega ao motor. */
export function lerMenu(valor: unknown): MenuBot {
  const r = menuBotSchema.safeParse(valor);
  return r.success ? r.data : structuredClone(MENU_BOT_PADRAO);
}

/**
 * Menu publicado. Com a unidade (decisão do dono em 16/11/2026): o dela, se ela personalizou;
 * senão, o padrão da barbearia. Conta antiga sem menu recebe o padrão publicado na hora.
 * No Direct (`canal` instagram): o fluxo próprio do Instagram, se o dono escolheu criar um e já
 * publicou (`canalDoMenuNoDirect`); senão, o mesmo menu do WhatsApp.
 */
export async function menuPublicado(
  tx: Tx,
  unidadeId: string | null = null,
  canal: 'whatsapp' | 'instagram' = 'whatsapp',
  /** Quem está na conversa: com etiqueta que tem fluxo próprio, vale o dela (ADR 0028). */
  clienteId: string | null = null,
) {
  if (canal === 'whatsapp' && clienteId) {
    const daEtiqueta = await tx.botMenu.findFirst({
      where: {
        status: 'publicado',
        canal: 'whatsapp',
        etiqueta: { clientes: { some: { clienteId } } },
      },
      // Mais de uma etiqueta com fluxo: vale a primeira em ordem alfabética (a tela avisa).
      orderBy: { etiqueta: { nome: 'asc' } },
    });
    if (daEtiqueta) return daEtiqueta;
  }
  if (canal === 'instagram') {
    const conta = await tx.conta.findFirst({ select: { instagramFluxo: true } });
    if (lerFluxoInstagram(conta?.instagramFluxo) === 'proprio') {
      const proprio = await tx.botMenu.findFirst({
        where: { status: 'publicado', canal: 'instagram' },
      });
      if (proprio) return proprio;
    }
  }
  if (unidadeId) {
    const daUnidade = await tx.botMenu.findFirst({
      where: { status: 'publicado', canal: 'whatsapp', unidadeId },
    });
    if (daUnidade) return daUnidade;
  }
  const atual = await tx.botMenu.findFirst({
    where: { status: 'publicado', canal: 'whatsapp', unidadeId: null, etiquetaId: null },
  });
  if (atual) return atual;
  return tx.botMenu.create({
    data: {
      status: 'publicado',
      menu: json(menuBotPadrao(await vocabularioDaConta(tx), await agendaDaConta(tx))),
      publicadoEm: new Date(),
    },
  });
}

/**
 * Mensagens prontas: o padrão do sistema, por cima as da barbearia e, com a unidade, as que ela
 * personalizou (decisão do dono em 16/11/2026).
 */
export async function mensagensDoBot(
  tx: Tx,
  unidadeId: string | null = null,
): Promise<MensagensBot> {
  const salvas = await tx.modeloMensagem.findMany({
    where: {
      unidadeId: unidadeId ? { in: [unidadeId] } : null,
      ativo: true,
      tipo: { in: [...TIPOS_MENSAGEM_BOT] },
    },
  });
  const daConta = unidadeId
    ? await tx.modeloMensagem.findMany({
        where: { unidadeId: null, ativo: true, tipo: { in: [...TIPOS_MENSAGEM_BOT] } },
      })
    : [];
  const m: MensagensBot = mensagensBotPadrao(await vocabularioDaConta(tx));
  // A da unidade vem por último: vence a da barbearia.
  for (const s of [...daConta, ...salvas]) m[s.tipo as keyof MensagensBot] = s.texto;
  return m;
}

export type UnidadeDoBotNoBanco = Prisma.UnidadeGetPayload<{
  include: { profissionais: { include: { horarios: true } }; botConexao: true };
}>;

export function unidadeDoBot(tx: Tx, unidadeId: string) {
  return tx.unidade.findUnique({
    where: { id: unidadeId },
    include: { profissionais: { include: { horarios: true } }, botConexao: true },
  });
}

/** Expediente da equipe: nos dias da unidade, do primeiro turno que abre ao último que fecha. */
export function expedienteDaUnidade(u: UnidadeDoBotNoBanco): TurnoBot[] {
  const turnos: TurnoBot[] = [];
  for (const dia of u.diasTrabalho) {
    const doDia = u.profissionais
      .filter((p) => p.ativo)
      .flatMap((p) => p.horarios.filter((h) => h.diaSemana === dia));
    if (doDia.length === 0) continue;
    turnos.push({
      diaSemana: dia,
      inicioMin: Math.min(...doDia.map((h) => h.inicioMin)),
      fimMin: Math.max(...doDia.map((h) => h.fimMin)),
    });
  }
  return turnos;
}

/** Horário que vale, se está aberto agora (calendário incluído) e o link de agendamento. */
export async function situacaoDaUnidade(
  tx: Tx,
  u: UnidadeDoBotNoBanco,
  agora: Date,
  appUrl: string,
) {
  const expediente = expedienteDaUnidade(u);
  const horario = (u.botHorario as TurnoBot[] | null) ?? null;
  // O horário de funcionamento da unidade vem antes do expediente dos barbeiros (pedido do dono
  // em 16/11/2026: sem barbeiro cadastrado, aparecia "a combinar").
  const funcionamento = lerFuncionamento(u.horarioFuncionamento);
  const vale = horario ?? (funcionamento.length ? funcionamento : expediente);
  const fechadoHoje = await tx.calendarioUnidade.findFirst({
    where: { unidadeId: u.id, data: dataParaBanco(dataLocal(agora)), trabalha: false },
  });
  return {
    expediente,
    horario,
    /** O horário que vale para o bot (o dele, o da unidade ou o da equipe). */
    vale,
    descricao: descreverHorario(vale),
    // Sem horário conhecido (equipe sem expediente cadastrado), não diz que está fechado.
    aberto: !fechadoHoje && (vale.length === 0 || dentroDoHorario(vale, agora)),
    link: u.agendamentoPublico && u.slug ? linkDeAgendamento(appUrl, u.slug) : null,
  };
}

/** Mensagens de anúncio: as da unidade, se ela personalizou; senão, as da conta. */
export async function fluxoAnuncioDaUnidade(tx: Tx, u: { fluxoAnuncio: Prisma.JsonValue | null }) {
  if (u.fluxoAnuncio !== null) return lerFluxoAnuncio(u.fluxoAnuncio);
  return lerFluxoAnuncio(
    (await tx.conta.findFirst({ select: { fluxoAnuncio: true } }))?.fluxoAnuncio,
  );
}

/** O que o motor precisa saber da unidade para responder. */
export async function contextoDaConversa(
  tx: Tx,
  u: UnidadeDoBotNoBanco,
  agora: Date,
  appUrl: string,
  extra: Pick<ContextoConversa, 'cliente'> & Partial<ContextoConversa> & { clienteId?: string } = {
    cliente: null,
  },
): Promise<ContextoConversa> {
  const { clienteId, ...resto } = extra;
  const s = await situacaoDaUnidade(tx, u, agora, appUrl);
  const servicos = await tx.servico.findMany({
    where: { ativo: true, unidadeIds: { has: u.id } },
    orderBy: [{ ehExtra: 'asc' }, { nome: 'asc' }],
  });
  const conta = await tx.conta.findFirst({
    select: { nome: true, botFotos: true, botDevolverMin: true },
  });
  const hoje = dataLocal(agora);
  const precos: { nome: string; valor: number; duracaoMin: number; fotoId: string | null }[] = [];
  for (const sv of servicos) {
    const valor = await precoServicoVigente(tx, sv.id, u.id, hoje);
    // Foto do item só com o envio de fotos ligado na tela do Bot (07/12/2026).
    if (valor !== undefined)
      precos.push({
        nome: sv.nome,
        valor,
        duracaoMin: sv.duracaoMin,
        fotoId: conta?.botFotos ? sv.fotoId : null,
      });
  }
  return {
    agora,
    barbearia: conta?.nome ?? u.nome,
    unidade: u.nome,
    // Com cidade e UF: o mapa não pode cair numa rua igual de outra cidade (testes de 19/11).
    endereco: enderecoCompleto(u),
    mapa: linkMapaDaUnidade(u),
    horario: s.descricao,
    dentroDoHorario: s.aberto,
    link: s.link,
    precos,
    // Quando a recepção volta, para o "falar com atendente" fora do horário.
    proximaAbertura: s.aberto ? null : proximaAbertura(s.vale, agora),
    clube: await clubeNoBot(tx, u, clienteId, hoje as DataISO, appUrl),
    devolverMin: conta?.botDevolverMin ?? DEVOLVER_AO_BOT_PADRAO_MIN,
    ...resto,
  };
}

/** Opção "Clube" do bot: planos ativos da unidade e o plano de quem conversa. */
async function clubeNoBot(
  tx: Tx,
  u: { id: string; slug: string | null },
  clienteId: string | undefined,
  hoje: DataISO,
  appUrl: string,
): Promise<ClubeNoBot> {
  const unidadeId = u.id;
  // Clube online ligado: o bot manda o link para o cliente assinar sozinho.
  const online =
    u.slug && appUrl ? await tx.recebimentoOnline.findFirst({ select: { id: true } }) : null;
  const planos = await tx.itemClube.findMany({
    where: { unidadeId, ativo: true },
    orderBy: { valor: 'asc' },
    include: { servicos: { include: { servico: { select: { nome: true } } } } },
  });
  const a = clienteId ? await adesaoDoCliente(tx, clienteId) : null;
  const d = a && a.itemClube.unidadeId === unidadeId ? await detalharAdesao(tx, a, hoje) : null;
  return {
    planos: planos.map((p) => ({
      nome: p.nome,
      valor: p.valor,
      ciclo: lerCicloClube(p.ciclo),
      inclusos: p.servicos
        .map((s) =>
          s.quantidade === null
            ? `${s.servico.nome} à vontade`
            : `${s.quantidade} ${s.servico.nome.toLowerCase()}`,
        )
        .join(', '),
    })),
    assinatura: d
      ? {
          plano: d.plano.nome,
          vencimento: d.vencimento,
          emDia: d.situacao === 'ativa',
          ciclo: d.plano.ciclo,
          restantes: d.restantes.map((r) => ({ servico: r.servico, restam: r.restam })),
        }
      : null,
    linkAssinar: online && u.slug ? `${appUrl}${caminhoAssinarClube(u.slug)}` : null,
  };
}

// ─── Conexão ──────────────────────────────────────────────────────────────

/** Nome da instância no provedor: um por unidade, sem dado pessoal. */
export const instanciaDaUnidade = (unidadeId: string) => `pf-${unidadeId}`;

/**
 * Webhook chega só com a instância: descobre a conta e a unidade. A política
 * webhook_por_instancia libera só aquela linha de bot_conexao.
 */
export function conexaoDaInstancia(prisma: PrismaClient, instancia: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.instancia_bot', ${instancia}, true)`;
    const c = await tx.botConexao.findUnique({
      where: { instancia },
      select: {
        id: true,
        contaId: true,
        unidadeId: true,
        instancia: true,
        unidadePrincipalId: true,
      },
    });
    return c ? { ...c, linha: linhaDaConexao(c) } : null;
  });
}

/**
 * Marca a linha da conversa nesta transação (ADR 0042): a conversa e as mensagens que o bot gravar
 * aqui levam a linha do número em que o cliente escreveu (o banco preenche, `linha_atual()`).
 */
export async function marcarLinha(tx: Tx, linha: string): Promise<void> {
  await tx.$queryRaw`SELECT set_config('app.linha', ${linha}, true)`;
}

/** A linha marcada nesta transação ('' = número principal). */
export async function linhaDaTransacao(tx: Tx): Promise<string> {
  const [r] = await tx.$queryRaw<{ linha: string }[]>`SELECT linha_atual() AS linha`;
  return r?.linha ?? LINHA_PRINCIPAL;
}

/**
 * Estado novo da conexão (do webhook ou da consulta ao provedor). Caiu sozinha = estava
 * conectada e ficou desconectada sem o dono pedir (quem desconecta pelo painel grava antes).
 * "Conectando" logo depois de conectado é o provedor se reconectando: não muda nada.
 */
export async function registrarEstadoConexao(
  tx: Tx,
  /** A unidade (o número principal dela) ou a instância de qualquer número (ADR 0042). */
  alvo: string | { instancia: string },
  novo: { status: StatusConexaoWhatsapp; numero: string | null },
  agora = new Date(),
) {
  const atual = await tx.botConexao.findUnique({
    where: typeof alvo === 'string' ? { unidadePrincipalId: alvo } : { instancia: alvo.instancia },
  });
  if (!atual) return null;
  const onde = { id: atual.id };
  if (atual.status === 'conectado' && novo.status === 'aguardando_qr')
    return { ...atual, numeroEmUso: false as const };
  // Número exclusivo (relatório de produção, 30/11/2026): já conectado em outra unidade, desta
  // ou de outra conta, não conecta aqui; quem chamou desfaz a sessão no provedor e avisa.
  if (novo.status === 'conectado' && novo.numero) {
    const [r] = await tx.$queryRaw<{ emUso: boolean }[]>`
      SELECT numero_conectado_em_outra_conexao(${variantesTelefone(novo.numero)}::text[], ${atual.id}::uuid) AS "emUso"`;
    if (r?.emUso) {
      const linha = await tx.botConexao.update({
        where: onde,
        data: {
          status: 'desconectado',
          numero: atual.status === 'conectado' ? null : atual.numero,
          numeroEmUsoEm: agora,
        },
      });
      return { ...linha, numeroEmUso: true as const };
    }
  }
  const caiu = atual.status === 'conectado' && novo.status === 'desconectado';
  // Aquecimento (protecao-whatsapp.ts): conta de quando este número foi conectado. Reconectar
  // o mesmo número mantém a contagem; número novo começa de novo, sem a pausa do anterior.
  const numeroNovo =
    novo.status === 'conectado' &&
    (atual.conectadoEm === null || (!!novo.numero && novo.numero !== atual.numero));
  const linha = await tx.botConexao.update({
    where: onde,
    data: {
      status: novo.status,
      numero: novo.numero ?? atual.numero,
      // Nova tentativa (QR novo) ou conectou: some o aviso de número em uso.
      ...(novo.status !== 'desconectado' ? { numeroEmUsoEm: null } : {}),
      caiuEm: novo.status === 'conectado' ? null : caiu ? agora : atual.caiuEm,
      ...(numeroNovo ? { conectadoEm: agora, pausadoAte: null, pausaMotivo: null } : {}),
    },
  });
  return { ...linha, numeroEmUso: false as const };
}

export const TEXTO_NUMERO_EM_USO =
  'Este número já está conectado em outro lugar do Pente Fino. Desconecte lá primeiro ou use outro número.';

// ─── Agendamento pela conversa ────────────────────────────────────────────

/** Pedido de atendente escrito sozinho, no meio das perguntas de antes de marcar. */
const PEDIU_ATENDENTE =
  /^(?:quero )?(?:falar com )?(?:um |uma |o |a )?(?:atendente|pessoa|humano|recepcao|equipe)$/;

const venceu = (s: SessaoBot, agora: Date) =>
  agora.getTime() - Date.parse(s.ultimaEm) > EXPIRACAO_SESSAO_MIN * 60_000;

/**
 * O menu (motor puro) mais o agendamento passo a passo. Com um agendamento em andamento, a
 * resposta vai para ele, salvo SAIR/RECEBER e palavras-chave ("atendente", "menu"), que
 * largam o agendamento. "Agendar" no menu começa o passo a passo.
 */
export const TEXTO_SAIU_DO_AGENDAMENTO =
  'Tudo bem, parei o agendamento. Quando quiser, é só mandar AGENDAR. Para não receber mais lembretes, responda SAIR de novo.';

export async function responderComAgenda(
  tx: Tx,
  d: {
    /** Terminou de escolher na tela do WhatsApp (ADR 0039): só falta marcar. */
    daTela?: AgendaNaConversa | null;
    menu: MenuBot;
    mensagens: MensagensBot;
    sessao: SessaoBot | null;
    entrada: string;
    ctx: ContextoConversa;
    dados: DadosDaConversa;
    /** Fluxo de quem vem de anúncio e se esta mensagem veio de um (pedido do dono em 16/11). */
    anuncio?: { fluxo: FluxoAnuncio; chegada: ChegadaDoAnuncio | boolean };
    /** IA da conta liberada agora (Fase 4): quando ela entra. null/ausente = sem IA. */
    ia?: { naoEntender: boolean; pedido: boolean; sempre?: boolean } | null;
  },
): Promise<
  ResultadoConversa & {
    /** Começou agora a conversa automática do anúncio (marca a conversa). */
    anuncioComecou?: boolean;
    /** Fase 4: a resposta fica com a IA (o worker chama o provedor fora da transação). */
    paraIa?: boolean;
    /** A primeira resposta da agenda leva o botão da tela do WhatsApp (ADR 0039). */
    tela?: boolean;
    agendamento?: { id: string; inicio: string };
    mudanca?: PassoDaAgenda['mudanca'];
    /** Lista de espera: "já foi preenchido" para os outros que receberam a vaga. */
    outrasSaidas?: string[];
    /** Antecipou pela lista: o horário antigo vagou. */
    vaga?: VagaLiberada;
  }
> {
  d = { ...d, dados: { ...d.dados, porNada: d.mensagens.por_nada } };
  if (d.daTela) {
    const p = await passoDaAgenda(tx, d.daTela, '1', d.dados);
    const resto = { ...(d.sessao ?? ({} as SessaoBot)) };
    delete resto.agenda;
    // Com a equipe na conversa, o bot só confirma: sem perguntas que ele não vai poder ouvir.
    const comEquipe = resto.comAtendente === true;
    return {
      respostas: comEquipe ? p.respostas.slice(0, 1) : p.respostas,
      sessao: {
        ...resto,
        caminho: [],
        comAtendente: comEquipe,
        ultimaEm: d.dados.agora.toISOString(),
        erros: 0,
        ...(p.agenda && !comEquipe ? { agenda: p.agenda } : {}),
      },
      acao: p.comandaId ? 'agendar' : null,
      consentimento: null,
      avaliacao: null,
      ...(p.agendamento ? { agendamento: p.agendamento } : {}),
      ...(p.mudanca ? { mudanca: p.mudanca } : {}),
    };
  }
  // Palavra-chave vence a sequência do anúncio em andamento (relatório de 16/12/2026).
  if (
    d.sessao?.anuncio &&
    !d.sessao.comAtendente &&
    lerNumeros(d.entrada).length === 0 &&
    grupoDaPalavraChave(d.menu, d.entrada)
  )
    d = { ...d, sessao: largarAnuncio(d.sessao) };
  // Quem vem de anúncio tem conversa própria, antes do menu (pedido do dono em 16/11).
  if (d.anuncio && !d.sessao?.pesquisa) {
    const a = responderAnuncio(
      d.anuncio.fluxo,
      d.sessao,
      d.entrada,
      d.dados.agora,
      d.anuncio.chegada,
      d.ctx.cliente,
    );
    if (a)
      return {
        respostas: a.respostas,
        sessao: a.sessao,
        acao: a.paraEquipe ? 'falar_com_atendente' : null,
        consentimento: null,
        avaliacao: null,
        anuncioComecou: a.comecou,
      };
  }

  const { agenda, aulas, lembrete, oferta, ...resto } = d.sessao ?? ({} as SessaoBot);
  const base: SessaoBot | null = d.sessao ? resto : null;
  const texto = normalizar(d.entrada);
  const agoraIso = d.dados.agora.toISOString();

  // Resposta à oferta da lista de espera: 1 leva o horário, 2 recusa (continua na lista).
  if (oferta && base && !base.comAtendente && !d.dados.simulacao) {
    const numeros = lerNumeros(d.entrada);
    const r = await responderOferta(tx, {
      esperaId: oferta.esperaId,
      entrada: numeros.length === 1 ? numeros[0]! : null,
      agora: d.dados.agora,
    });
    if (r)
      return {
        respostas: r.respostas,
        sessao: { ...base, ultimaEm: agoraIso, erros: 0 },
        acao: null,
        consentimento: null,
        avaliacao: null,
        outrasSaidas: r.outrasSaidas,
        ...(r.agendamento ? { agendamento: r.agendamento } : {}),
        ...(r.mudanca ? { mudanca: r.mudanca } : {}),
        ...(r.vaga ? { vaga: r.vaga } : {}),
      };
  }

  // Resposta ao lembrete: 1 confirma; no de 24 h, 2 remarca e 3 cancela. Outra coisa segue
  // a conversa normal (e o lembrete sai da sessão).
  if (lembrete && base && !base.comAtendente) {
    const numeros = lerNumeros(d.entrada);
    // "sim" ou "confirmo" também confirmam o lembrete (cenários de 19/11/2026).
    const um = numeros.length === 1 ? numeros[0]! : respostaSimNao(texto) === 1 ? 1 : null;
    const sessao: SessaoBot = { ...base, ultimaEm: agoraIso, erros: 0 };
    if (um === 1) {
      const ok = await confirmarPeloCliente(tx, lembrete.agendamentoId, d.dados.agora);
      return {
        respostas: [
          ok
            ? 'Confirmado! ✅ Te esperamos.'
            : 'Esse horário não está mais marcado. Para marcar, responda AGENDAR.',
        ],
        sessao,
        acao: null,
        consentimento: null,
        avaliacao: null,
      };
    }
    if ((um === 2 || um === 3) && lembrete.tipo === '24h') {
      const p = await mudarHorarioDoLembrete(
        tx,
        lembrete.agendamentoId,
        um === 2 ? 'remarcar' : 'cancelar',
        d.dados,
      );
      return {
        respostas: p.respostas,
        sessao: { ...sessao, ...(p.agenda ? { agenda: p.agenda } : {}) },
        acao: null,
        consentimento: null,
        avaliacao: null,
      };
    }
  }

  // ─── IA (Fase 4, ADR 0020) ───────────────────────────────────────────────
  // Conversando com o assistente: tudo vai para a IA, menos MENU (volta ao menu) e ATENDENTE.
  if (base?.comIa && !base.comAtendente && !base.pesquisa && !venceu(base, d.dados.agora)) {
    // Foto, figurinha ou áudio sem texto não vão para a IA (07/12/2026: ela respondia de novo
    // à pergunta anterior ou o pedido saía vazio); o motor decide como sempre.
    if (d.ia && texto && !['menu', 'inicio', '0', 'atendente', 'sair'].includes(texto))
      return {
        respostas: [],
        sessao: { ...base, ultimaEm: agoraIso, erros: 0 },
        acao: null,
        consentimento: null,
        avaliacao: null,
        paraIa: true,
      };
  }
  // Pediu o assistente ("ASSISTENTE") com a IA liberada para isso.
  if (
    d.ia?.pedido &&
    !base?.comAtendente &&
    !base?.pesquisa &&
    !agenda &&
    (PALAVRAS_ASSISTENTE_IA as readonly string[]).includes(texto)
  )
    return {
      respostas: [],
      sessao: {
        ...(base ?? {}),
        caminho: [],
        comAtendente: false,
        comIa: true,
        ultimaEm: agoraIso,
        erros: 0,
      },
      acao: null,
      consentimento: null,
      avaliacao: null,
      paraIa: true,
    };
  // Escolhendo a aula da turma (Fase 1c, A4b): mesma saída do agendamento por palavra-chave.
  if (
    aulas &&
    base &&
    !base.comAtendente &&
    !base.pesquisa &&
    !venceu(base, d.dados.agora) &&
    !['sair', 'receber'].includes(texto) &&
    (['voltar', 'menu', 'inicio'].includes(texto) ||
      !(lerNumeros(d.entrada).length === 0 && grupoDaPalavraChave(d.menu, d.entrada)))
  ) {
    const p = await passoDasAulas(tx, aulas, d.entrada, d.dados);
    const sessao: SessaoBot = {
      ...base,
      ultimaEm: agoraIso,
      erros: 0,
      ...(p.aulas ? { aulas: p.aulas } : {}),
    };
    if (p.voltarAoMenu) {
      const menu = responder(d.menu, d.mensagens, sessao, '0', d.ctx);
      return { ...menu, respostas: [...p.respostas, ...menu.respostas] };
    }
    return { respostas: p.respostas, sessao, acao: null, consentimento: null, avaliacao: null };
  }
  const emAndamento =
    !!agenda &&
    !!d.sessao &&
    !d.sessao.pesquisa &&
    !d.sessao.comAtendente &&
    !venceu(d.sessao, d.dados.agora) &&
    texto !== 'sair' &&
    texto !== 'receber' &&
    // VOLTAR e MENU são do passo a passo (lista do dono em 16/11), mesmo sendo palavras-chave.
    (['voltar', 'menu', 'inicio'].includes(texto) ||
      // Pergunta do dono (ADR 0031): a resposta é livre e pode ter uma palavra-chave do menu
      // ("quero o endereço na etiqueta"); só o pedido de atendente sai dela.
      (agenda.passo === 'pergunta' && !PEDIU_ATENDENTE.test(texto)) ||
      !(lerNumeros(d.entrada).length === 0 && grupoDaPalavraChave(d.menu, d.entrada)));

  // "Vou atrasar uns 10 minutos", "tô chegando": com horário perto, avisa a equipe pelo próprio
  // agendamento (a agenda mostra) e responde com a tolerância (testes do bot de 01/12/2026).
  // Vale também logo depois de marcar (a pergunta do aniversário ou da lista de espera ainda
  // aberta), não no meio de escolher serviço, dia ou horário.
  const atraso =
    d.dados.clienteId &&
    !base?.comAtendente &&
    !base?.pesquisa &&
    (!agenda || agenda.passo === 'aniversario' || agenda.passo === 'antecipar')
      ? lerAvisoDeAtraso(texto)
      : null;
  if (atraso) {
    const agoraMs = d.dados.agora.getTime();
    const ag = await tx.agendamento.findFirst({
      where: {
        clienteId: d.dados.clienteId,
        unidadeId: d.dados.unidadeId,
        status: { in: ['agendado', 'confirmado'] },
        inicio: { gte: new Date(agoraMs - 60 * 60_000), lte: new Date(agoraMs + 3 * 3_600_000) },
      },
      orderBy: { inicio: 'asc' },
    });
    if (ag) {
      if (!d.dados.simulacao)
        await tx.agendamento.update({
          where: { id: ag.id },
          data: { atrasoAvisadoEm: d.dados.agora, atrasoAvisadoMin: atraso.minutos },
        });
      return {
        respostas: [
          textoAtrasoAvisado({
            cliente: d.ctx.cliente,
            hora: ag.inicio.toISOString(),
            minutos: atraso.minutos,
            toleranciaMin: d.dados.regras.toleranciaAtrasoMin,
          }),
        ],
        sessao: { ...(base ?? {}), caminho: [], comAtendente: false, ultimaEm: agoraIso, erros: 0 },
        acao: null,
        consentimento: null,
        avaliacao: null,
      };
    }
  }

  // IA "sempre" (escolha do dono no painel): o assistente conversa no lugar do menu. MENU,
  // ATENDENTE, SAIR, RECEBER e o passo a passo em andamento continuam com o bot.
  if (
    d.ia?.sempre &&
    texto &&
    !base?.comAtendente &&
    !base?.pesquisa &&
    !agenda &&
    !['menu', 'inicio', '0', 'atendente', 'sair', 'receber'].includes(texto)
  )
    return {
      respostas: [],
      sessao: {
        ...(base ?? {}),
        caminho: [],
        comAtendente: false,
        comIa: true,
        ultimaEm: agoraIso,
        erros: 0,
      },
      acao: null,
      consentimento: null,
      avaliacao: null,
      paraIa: true,
    };

  // "sair" no meio do agendamento é sair da conversa, não dos lembretes (testes de 01/12/2026: o
  // cliente perdia os lembretes sem querer). Um segundo SAIR, já fora do passo a passo, para.
  if (
    texto === 'sair' &&
    agenda &&
    !!d.sessao &&
    !d.sessao.comAtendente &&
    !d.sessao.pesquisa &&
    !venceu(d.sessao, d.dados.agora)
  )
    return {
      respostas: [TEXTO_SAIU_DO_AGENDAMENTO],
      sessao: { ...base!, caminho: [], ultimaEm: agoraIso, erros: 0 },
      acao: null,
      consentimento: null,
      avaliacao: null,
    };

  if (emAndamento) {
    const p = await passoDaAgenda(tx, agenda, d.entrada, d.dados);
    const sessao: SessaoBot = {
      ...base!,
      ultimaEm: d.dados.agora.toISOString(),
      erros: 0,
      ...(p.agenda ? { agenda: p.agenda } : {}),
    };
    if (p.voltarAoMenu) {
      // Desistiu ou não deu: o menu de novo ("0" no menu principal mostra as opções).
      const menu = responder(d.menu, d.mensagens, sessao, '0', d.ctx);
      return { ...menu, respostas: [...p.respostas, ...menu.respostas] };
    }
    return {
      respostas: p.respostas,
      sessao,
      acao: p.comandaId ? 'agendar' : null,
      consentimento: null,
      avaliacao: null,
      ...(p.agendamento ? { agendamento: p.agendamento } : {}),
      ...(p.mudanca ? { mudanca: p.mudanca } : {}),
      ...(p.vaga ? { vaga: p.vaga } : {}),
    };
  }

  // "Quero cortar amanhã às 15h": serviço, dia e hora na frase (lista do dono em 16/11).
  if (d.ctx.agendarPelaConversa && !base?.comAtendente && !base?.pesquisa) {
    const hoje = dataLocal(d.dados.agora);
    const local = new Date(d.dados.agora.getTime() - 3 * 3_600_000);
    const pedido = lerPedidoNatural(
      d.entrada,
      await servicosParaAgendar(tx, d.dados.unidadeId, hoje),
      hoje,
      local.getUTCHours() * 60 + local.getUTCMinutes(),
    );
    if (pedido) {
      const p = await agendarPeloPedido(tx, pedido, d.dados);
      const sessao: SessaoBot = {
        ...(base ?? {}),
        caminho: [],
        comAtendente: false,
        ultimaEm: agoraIso,
        erros: 0,
        ...(p.agenda ? { agenda: p.agenda } : {}),
      };
      if (p.voltarAoMenu) {
        const menu = responder(d.menu, d.mensagens, sessao, '0', d.ctx);
        return { ...menu, respostas: [...p.respostas, ...menu.respostas] };
      }
      return {
        respostas: p.respostas,
        sessao,
        acao: 'agendar',
        consentimento: null,
        avaliacao: null,
      };
    }
  }

  // "Prefere pelo WhatsApp?" do site: começa o agendamento já pela conversa.
  const porAqui = texto === normalizar(TEXTO_AGENDAR_POR_AQUI);
  const r = responder(
    d.menu,
    d.mensagens,
    base ? { ...base, comIa: false } : base,
    porAqui ? 'agendar' : d.entrada,
    d.ctx,
  );
  // Fase 4: no lugar do "não entendi", a IA responde (com o menu de volta se ela não puder).
  if (
    d.ia?.naoEntender &&
    (r.sessao.erros ?? 0) > (base?.erros ?? 0) &&
    !r.sessao.comAtendente &&
    !agenda
  )
    return { ...r, respostas: [], sessao: { ...r.sessao, erros: 0 }, paraIa: true };
  // Pediu atendente no meio do agendamento: o que já escolheu fica para a equipe ver.
  if (r.acao === 'falar_com_atendente' && agenda) r.sessao.pedido = agenda;
  if (r.acao === 'ver_aulas') {
    const p = await passoDasAulas(tx, null, d.entrada, d.dados);
    const convite = r.conviteNoFim ? r.respostas.slice(-1) : [];
    const antes = r.conviteNoFim ? r.respostas.slice(0, -1) : r.respostas;
    return {
      ...r,
      respostas: [
        ...antes,
        ...p.respostas,
        ...(p.aulas || !d.mensagens.digite_zero ? [] : [d.mensagens.digite_zero]),
        ...convite,
      ],
      sessao: { ...r.sessao, ...(p.aulas ? { aulas: p.aulas } : {}) },
    };
  }
  if ((r.acao !== 'agendar' && r.acao !== 'meus_horarios') || !d.ctx.agendarPelaConversa) return r;
  if (porAqui && d.dados.clienteId && !d.dados.simulacao)
    await tx.cliente.update({
      where: { id: d.dados.clienteId },
      data: { canalPreferido: 'conversa' },
    });
  const p = await passoDaAgenda(
    tx,
    null,
    null,
    porAqui ? { ...d.dados, canalPreferido: 'conversa', tela: false } : d.dados,
    r.acao,
  );
  // "Quero marcar com o Bruno sábado", "tem vaga hoje?": guarda o dia e o profissional da frase
  // para depois do serviço (testes do bot de 01/12/2026).
  if (p.agenda && r.acao === 'agendar') {
    const diaDito = lerDia(texto, d.entrada, dataLocal(d.dados.agora));
    const prof = profissionalCitado(d.entrada, await profissionaisDaUnidade(tx, d.dados.unidadeId));
    if (diaDito || prof) p.agenda.pedido = { dia: diaDito, profissionalId: prof?.id ?? null };
  }
  // O convite dos lembretes fecha a resposta: depois do passo da agenda, não no meio.
  const convite = r.conviteNoFim ? r.respostas.slice(-1) : [];
  const antes = r.conviteNoFim ? r.respostas.slice(0, -1) : r.respostas;
  return {
    ...r,
    ...(p.tela ? { tela: true } : {}),
    respostas: [...antes, ...p.respostas, ...convite],
    sessao: { ...r.sessao, ...(p.agenda ? { agenda: p.agenda } : {}) },
  };
}

/**
 * Resposta de "Perguntar e guardar" (ADR 0025, etapa 3): o nome e o e-mail atualizam a ficha;
 * toda resposta vira uma anotação ("E-mail: ana@gmail.com"), que a equipe vê na ficha.
 */
export async function guardarRespostaNaFicha(
  tx: Tx,
  clienteId: string,
  dado: { campo: CampoGuardado; valor: string; rotulo: string },
): Promise<void> {
  if (dado.campo === 'nome' || dado.campo === 'email')
    await tx.cliente.update({ where: { id: clienteId }, data: { [dado.campo]: dado.valor } });
  await tx.notaCliente.create({
    data: { clienteId, texto: `${dado.rotulo}: ${dado.valor} (respondeu no WhatsApp)` },
  });
}

// ─── Mensagem recebida ────────────────────────────────────────────────────

export type ResultadoAtendimento =
  | { tipo: 'sem_conexao' }
  | { tipo: 'repetida' }
  | { tipo: 'sem_bot' }
  /** O bot da unidade só responde a quem tem a etiqueta escolhida, e este número não tem. */
  | { tipo: 'sem_etiqueta' }
  // Outro número conectado ao sistema (unidade sua ou de outra barbearia): o bot não responde.
  | { tipo: 'numero_do_sistema' }
  // Muitas respostas seguidas para o mesmo número: parou e passou para a equipe.
  | { tipo: 'loop' }
  | {
      tipo: 'respondida';
      contaId: string;
      unidadeId: string;
      instancia: string;
      /** O número da conversa (ADR 0042): a IA e o fim da espera respondem por ela. */
      linha: string;
      clienteId: string;
      clienteNovo: boolean;
      /** Respostas gravadas como pendentes, na ordem de envio. */
      saidas: string[];
      acao: string | null;
      consentimento: boolean | null;
      /** Marcou ou remarcou pela conversa: o worker agenda os lembretes. */
      agendamento?: { id: string; inicio: string };
      /** Alguém da equipe ligou o assistente agora: o worker agenda a agenda e o resumo do dia. */
      assistenteAtivado?: string;
      /** Nota 1 ou 2 na pesquisa: o worker agenda o aviso para dono e gestor. */
      notaBaixa?: { avaliacaoId: string; concluida: boolean };
      /** Começou a esperar atendente (ISO): o worker agenda o fim da espera. */
      esperaAtendente?: string;
      /** Minutos da conta para conferir a espera (o worker agenda o fim da espera). */
      devolverMin?: number;
      /** Push do PWA para o profissional cuja agenda mudou pela conversa. */
      notificacao?: TrabalhoNotificacao;
      /** Horário que vagou (cancelou ou antecipou pela conversa): o worker oferece para a lista. */
      vaga?: VagaLiberada;
      /** Avisos da central (contato novo de anúncio): o worker põe as notificações na fila. */
      notificacoes?: TrabalhoNotificacao[];
      /** Fase 4: a IA responde esta mensagem (o worker põe na fila da IA). */
      paraIa?: { mensagemId: string };
    };

export const NOME_PADRAO_CLIENTE = 'Cliente do WhatsApp';

const repetida = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/**
 * Uma mensagem do cliente: acha (ou cadastra) o cliente pelo telefone, roda o menu
 * publicado, guarda a sessão e a escolha de avisos e grava as respostas para enviar.
 * A mesma mensagem entregue duas vezes (mesmo id) é descartada.
 */
/** As escolhas da unidade: a quem o bot responde (ADR 0028) e o que fica guardado (ADR 0029). */
async function escolhasDaUnidade(tx: Tx, unidadeId: string) {
  const u = await tx.unidade.findUnique({
    where: { id: unidadeId },
    select: {
      botEtiquetaId: true,
      botEtiquetaModo: true,
      botSalvarContatos: true,
      conversasDias: true,
    },
  });
  const exceto = lerModoEtiqueta(u?.botEtiquetaModo) === 'exceto';
  return {
    /** O bot só responde a quem tem esta etiqueta. */
    soEtiqueta: exceto ? null : (u?.botEtiquetaId ?? null),
    /** Quem tem esta etiqueta é contato pessoal: o bot não responde e nada é guardado. */
    etiquetaPessoal: exceto ? (u?.botEtiquetaId ?? null) : null,
    salvarContatos: u?.botSalvarContatos ?? true,
    semAutomaticas: automaticasDesligadas(u?.conversasDias ?? DIAS_GUARDA),
  };
}

/**
 * Unidade que não cadastra quem escreve (ADR 0029): o cliente criado para responder esta mensagem
 * só fica se ela gravou algo que precisa do cadastro (horário, lista de espera, vaga, resposta
 * guardada na ficha, escolha de avisos). Senão sai, e a conversa fica só com o nome e o número.
 */
async function soltarContato(
  tx: Tx,
  d: { clienteId: string; unidadeId: string; telefone: string; nome: string | null },
): Promise<boolean> {
  const c = await tx.cliente.findUniqueOrThrow({
    where: { id: d.clienteId },
    select: {
      consentimentoEm: true,
      _count: {
        select: { agendamentos: true, listaEspera: true, reservasTurma: true, notas: true },
      },
    },
  });
  if (c.consentimentoEm || Object.values(c._count).some((n) => n > 0)) return false;
  await tx.cliente.delete({ where: { id: d.clienteId } });
  if (d.nome)
    await tx.botSessao.updateMany({
      where: { unidadeId: d.unidadeId, telefone: d.telefone },
      data: { contatoNome: d.nome },
    });
  return true;
}

const temEtiqueta = async (tx: Tx, clienteId: string, etiquetaId: string) =>
  (await tx.clienteEtiqueta.count({ where: { clienteId, etiquetaId } })) > 0;

/** Deixa o contato na lista de Conversas sem pôr ninguém para atender. */
async function marcarSemEtiqueta(
  tx: Tx,
  d: {
    unidadeId: string;
    evento: Extract<EventoWhatsapp, { tipo: 'mensagem' }>;
    agora: Date;
    clienteId?: string;
  },
): Promise<void> {
  const chave = {
    unidadeId: d.unidadeId,
    linha: await linhaDaTransacao(tx),
    telefone: d.evento.telefone,
  };
  const salva = await tx.botSessao.findUnique({ where: { unidadeId_linha_telefone: chave } });
  const sessao = {
    caminho: [],
    erros: 0,
    comAtendente: false,
    ...((salva?.sessao ?? {}) as object),
    ultimaEm: d.agora.toISOString(),
  };
  const contatoNome = d.evento.nome ?? salva?.contatoNome ?? null;
  await tx.botSessao.upsert({
    where: { unidadeId_linha_telefone: chave },
    create: { ...chave, clienteId: d.clienteId ?? null, contatoNome, sessao: json(sessao) },
    update: {
      ...(d.clienteId ? { clienteId: d.clienteId } : {}),
      contatoNome,
      sessao: json(sessao),
    },
  });
}

export async function atenderMensagem(
  prisma: PrismaClient,
  evento: Extract<EventoWhatsapp, { tipo: 'mensagem' }>,
  opcoes: { appUrl: string; agora?: Date; chaveFicha?: Buffer },
): Promise<ResultadoAtendimento> {
  const conexao = await conexaoDaInstancia(prisma, evento.instancia);
  if (!conexao) return { tipo: 'sem_conexao' };
  const agora = opcoes.agora ?? new Date();
  const { contaId, unidadeId } = conexao;

  // O cliente criado agora numa unidade que não cadastra quem escreve: conferido no fim.
  const provisorio: { id: string | null } = { id: null };
  const atender = async (tx: Tx): Promise<ResultadoAtendimento> => {
    const ja = await tx.mensagem.findUnique({
      where: { unidadeId_idExterno: { unidadeId, idExterno: evento.idExterno } },
      select: { id: true },
    });
    if (ja) return { tipo: 'repetida' } as const;
    // Tocou numa lista antiga (API oficial): o número dela não vale para a pergunta de agora.
    if (await toqueAntigo(tx, unidadeId, evento))
      evento = { ...evento, texto: evento.toque!.rotulo, toque: null };

    // Alguém da equipe (assistente): responde e nunca vira cliente.
    const equipe = await atenderEquipe(tx, {
      unidadeId,
      telefone: evento.telefone,
      texto: evento.texto,
      agora,
    });
    if (equipe) {
      await tx.mensagem.create({
        data: {
          unidadeId,
          telefone: evento.telefone,
          direcao: 'entrada',
          texto: evento.texto,
          status: 'recebida',
          idExterno: evento.idExterno,
          criadoEm: new Date(evento.recebidaEm),
        },
      });
      // O que esperava a resposta (API oficial depois das 24 horas) sai primeiro.
      const saidas = await soltarAguardando(tx, unidadeId, conexao.linha, evento.telefone);
      for (const texto of equipe.respostas) {
        const m = await tx.mensagem.create({
          data: {
            unidadeId,
            telefone: evento.telefone,
            direcao: 'saida',
            texto,
            status: 'pendente',
          },
          select: { id: true },
        });
        saidas.push(m.id);
      }
      return {
        tipo: 'respondida',
        contaId,
        unidadeId,
        instancia: conexao.instancia,
        linha: conexao.linha,
        clienteId: '',
        clienteNovo: false,
        saidas,
        acao: null,
        consentimento: null,
        ...(equipe.ativado ? { assistenteAtivado: equipe.ativado } : {}),
      } as const;
    }

    const variantes = variantesTelefone(evento.telefone);
    const telefone = variantes[0]!;
    let cliente = await tx.cliente.findFirst({
      where: { telefone: { in: variantes } },
      orderBy: { criadoEm: 'asc' },
    });
    // Bot só para uma etiqueta (ADR 0028): número pessoal usado no negócio. Quem não está em
    // Clientes não vira cliente e a mensagem não é guardada; só o nome e o número aparecem em
    // Conversas, para a equipe pôr a etiqueta.
    const { soEtiqueta, etiquetaPessoal, salvarContatos, semAutomaticas } = await escolhasDaUnidade(
      tx,
      unidadeId,
    );
    // Contato pessoal (ADR 0029): nada é guardado e ele não aparece em Conversas, salvo a
    // resposta a algo que o sistema mandou e SAIR.
    if (
      etiquetaPessoal &&
      cliente &&
      (await temEtiqueta(tx, cliente.id, etiquetaPessoal)) &&
      !atendeSemEtiqueta(
        ((
          await tx.botSessao.findUnique({
            where: {
              unidadeId_linha_telefone: {
                linha: conexao.linha,
                unidadeId,
                telefone: evento.telefone,
              },
            },
          })
        )?.sessao as unknown as SessaoBot | undefined) ?? null,
        evento.texto,
        agora,
      )
    )
      return { tipo: 'sem_etiqueta' } as const;
    if (soEtiqueta && !cliente) {
      await marcarSemEtiqueta(tx, { unidadeId, evento, agora });
      return { tipo: 'sem_etiqueta' } as const;
    }
    const clienteNovo = !cliente;
    cliente ??= await tx.cliente.create({
      data: {
        nome: evento.nome ?? NOME_PADRAO_CLIENTE,
        telefone,
        unidadeOrigemId: unidadeId,
        // Veio pelo anúncio: a origem fica "anuncio" (relatório de clientes de anúncio).
        origemLead: evento.anuncio ? ORIGEM_ANUNCIO : 'bot',
      },
    });
    if (clienteNovo && !salvarContatos) provisorio.id = cliente.id;

    const conversouAntes = await tx.mensagem.findFirst({
      where: { telefone: { in: variantes }, direcao: 'entrada' },
      select: { id: true },
    });
    const recebida = await tx.mensagem.create({
      data: {
        unidadeId,
        clienteId: cliente.id,
        telefone: evento.telefone,
        direcao: 'entrada',
        texto: textoDaEntrada(evento),
        status: 'recebida',
        idExterno: evento.idExterno,
        criadoEm: new Date(evento.recebidaEm),
      },
      select: { id: true },
    });

    const u = await unidadeDoBot(tx, unidadeId);
    if (!u) return { tipo: 'sem_conexao' } as const;
    // Sem as Automações (Agenda ou Básico sem contratar), o WhatsApp só manda os avisos do
    // agendamento: a mensagem fica em Conversas e o bot não responde sozinho.
    if (!(await temNaConta(tx, 'bot'))) return { tipo: 'sem_bot' } as const;
    // Conta só para consulta (teste acabado sem pagamento, bloqueada, suspensa, cancelada):
    // a mensagem fica em Conversas e o bot não responde (pedido do dono em 06/12/2026).
    if (await contaParada(tx)) return { tipo: 'sem_bot' } as const;
    // Número de outra unidade (ou de outra barbearia do sistema): a mensagem fica em
    // Conversas, mas o bot não responde; dois bots se respondendo viram um loop.
    const [doSistema] = await tx.$queryRaw<{ sim: boolean }[]>`
          SELECT numero_conectado_ao_sistema(${variantes}::text[]) AS sim`;
    if (doSistema?.sim) return { tipo: 'numero_do_sistema' } as const;
    const salva = await tx.botSessao.findUnique({
      where: {
        unidadeId_linha_telefone: { linha: conexao.linha, unidadeId, telefone: evento.telefone },
      },
    });
    // Cliente sem a etiqueta: a mensagem fica em Conversas e o bot não responde, salvo a
    // resposta a algo que o sistema mandou (lembrete, oferta, pesquisa) e SAIR.
    if (
      soEtiqueta &&
      !(await temEtiqueta(tx, cliente.id, soEtiqueta)) &&
      !atendeSemEtiqueta(
        (salva?.sessao as unknown as SessaoBot | undefined) ?? null,
        evento.texto,
        agora,
      )
    ) {
      await marcarSemEtiqueta(tx, { unidadeId, evento, agora, clienteId: cliente.id });
      return { tipo: 'sem_etiqueta' } as const;
    }
    // Trava contra loop: muitas respostas do bot E muitas mensagens do número em poucos
    // minutos, contando só depois que o bot voltou (testes de 19/11/2026: a contagem antiga
    // pegava o teste de uma pessoa logo depois de "Devolver ao bot"). Para, e a conversa vai
    // para a equipe (fila de Conversas), com o motivo no histórico.
    const salvaSessao = (salva?.sessao as unknown as SessaoBot | undefined) ?? null;
    const desde = inicioDaJanelaDoLoop(agora, salvaSessao?.botDesde);
    const [respostasDoBot, entradasRecentes] = await Promise.all([
      tx.mensagem.count({
        where: {
          unidadeId,
          telefone: { in: variantes },
          direcao: 'saida',
          autorId: null,
          peloCelular: false,
          // Até agora: o que veio depois (relógio de teste ou fila atrasada) não conta.
          criadoEm: { gte: desde, lte: agora },
        },
      }),
      tx.mensagem.count({
        where: {
          unidadeId,
          telefone: { in: variantes },
          direcao: 'entrada',
          // Até agora: o que veio depois (relógio de teste ou fila atrasada) não conta.
          criadoEm: { gte: desde, lte: agora },
        },
      }),
    ]);
    if (pareceLoop(respostasDoBot, entradasRecentes)) {
      const antes = salvaSessao;
      await origemDaConversa(tx, 'trava_loop');
      const sessao: SessaoBot = {
        caminho: [],
        erros: 0,
        ultimaEm: agora.toISOString(),
        ...(antes ?? {}),
        comAtendente: true,
      };
      await tx.botSessao.upsert({
        where: {
          unidadeId_linha_telefone: {
            linha: conexao.linha,
            unidadeId,
            telefone: evento.telefone,
          },
        },
        create: {
          unidadeId,
          telefone: evento.telefone,
          clienteId: cliente.id,
          sessao: json(sessao),
          atendenteDesde: agora,
        },
        update: { sessao: json(sessao), atendenteDesde: salva?.atendenteDesde ?? agora },
      });
      return { tipo: 'loop' } as const;
    }
    const agenda = await agendaDaConta(tx);
    const ctx = await contextoDaConversa(tx, u, agora, opcoes.appUrl, {
      // Só cumprimenta pelo nome quem a barbearia já conhecia.
      cliente: clienteNovo ? null : cliente.nome,
      clienteId: cliente.id,
      // Sem cadastro ou sem automáticas, não há lembrete para oferecer.
      pedirConsentimento:
        cliente.consentimentoEm === null && !conversouAntes && !provisorio.id && !semAutomaticas,
      // Áudio, figurinha ou foto sem texto: o motor não responde "não entendi".
      conteudo: evento.conteudo ?? (evento.texto.trim() ? 'texto' : 'midia'),
      // Bot sem a Agenda (ADR 0021): nem link nem passo a passo de marcar horário.
      agendarPelaConversa:
        agenda && (await podeAgendarPelaConversa(tx, unidadeId, dataLocal(agora))),
      ...(agenda ? {} : { link: null }),
    });
    const mensagens = await mensagensDoBot(tx, unidadeId);
    // Fase 4: a IA da conta, se o dono ligou e ela pode responder agora (chave, saldo, limite).
    const disp = await iaDisponivel(tx, agora);
    // Quando e em que horário (painel simples): fora da escolha do dono, o bot de sempre.
    const ia = disp.pode ? iaNoMomento(disp.config, ctx.dentroDoHorario) : null;
    if (ia?.pedido) ctx.ofertaAssistente = mensagens.oferta_assistente;
    const publicado = lerMenu((await menuPublicado(tx, unidadeId, 'whatsapp', cliente.id)).menu);
    const menu = agenda ? publicado : menuSemAgenda(publicado);
    // Pesquisa vencida ou já cancelada sai da sessão antes de responder.
    const sessaoSalva = await pesquisaValida(
      tx,
      (salva?.sessao as unknown as SessaoBot | undefined) ?? null,
      agora,
    );
    // Esperando atendente e ninguém assumiu: MENU volta ao bot (a transferência avisa).
    const voltouPeloCliente = voltaAoBotPeloCliente(
      sessaoSalva,
      normalizar(evento.texto),
      !!salva?.atendenteDesde,
    );
    const daTela = evento.tela
      ? await escolhaDaTela(tx, { unidadeId, telefone: evento.telefone, codigo: evento.tela })
      : null;
    // Carteira de clientes (ADR 0040): quem atende esta conversa.
    const carteira = await carteiraDaConta(tx);
    const pessoas = carteira.ligada ? await pessoasQueAtendem(tx, unidadeId) : [];
    const atendeAinda = (id: string | null | undefined) =>
      id && pessoas.some((p) => p.id === id) ? id : null;
    let responsavel = carteira.ligada
      ? (atendeAinda(salva?.responsavelId) ?? atendeAinda(cliente.responsavelId))
      : null;
    let origemResponsavel: OrigemResponsavel = 'carteira';
    // A pergunta "com quem quer falar" vale até a conversa vencer; 0 ou MENU desiste dela.
    const desistiu = ['0', 'menu', 'voltar ao menu', 'inicio'].includes(normalizar(evento.texto));
    const escolhendo =
      carteira.ligada &&
      !voltouPeloCliente &&
      !desistiu &&
      sessaoSalva &&
      agora.getTime() - Date.parse(sessaoSalva.ultimaEm) <= EXPIRACAO_SESSAO_MIN * 60_000
        ? sessaoSalva.escolhendoResponsavel
        : undefined;
    const escolhido = escolhendo ? lerEscolhaResponsavel(evento.texto, pessoas) : null;
    if (escolhido) {
      responsavel = escolhido.id;
      origemResponsavel = 'cliente_escolheu';
    }
    const r: Awaited<ReturnType<typeof responderComAgenda>> = escolhendo
      ? respostaDaEscolha(sessaoSalva!, escolhendo, escolhido, pessoas, mensagens, agora)
      : await responderComAgenda(tx, {
          daTela,
          menu,
          mensagens,
          sessao: semEscolha(
            voltouPeloCliente
              ? { ...sessaoSalva!, comAtendente: false, caminho: [], erros: 0 }
              : sessaoSalva,
          ),
          // A tela já não vale (usada ou vencida): começa o agendamento de novo.
          entrada: evento.tela && !daTela ? 'agendar' : evento.texto,
          ctx,
          dados: {
            unidadeId,
            clienteId: cliente.id,
            barbearia: ctx.barbearia,
            link: ctx.link,
            tela: await telaDaUnidade(tx, unidadeId, conexao.linha),
            canalPreferido: lerCanal(cliente.canalPreferido),
            appUrl: opcoes.appUrl,
            chaveFicha: opcoes.chaveFicha,
            agora,
            regras: lerRegrasAgendamento(u.regrasAgendamento),
          },
          ia,
          anuncio: {
            fluxo: await fluxoAnuncioDaUnidade(tx, u),
            chegada: {
              doAnuncio: !!evento.anuncio,
              primeiroContato: !conversouAntes,
              anuncioRecente:
                !!salva?.anuncioEm &&
                agora.getTime() - salva.anuncioEm.getTime() < DIAS_SEM_REPETIR_ANUNCIO * 86_400_000,
            },
          },
        });
    // Passou agora para a equipe: com a divisão ligada, decide quem atende.
    if (
      carteira.ligada &&
      !escolhendo &&
      r.sessao.comAtendente &&
      sessaoSalva?.comAtendente !== true &&
      !responsavel
    ) {
      if (carteira.novos === 'rodizio' || pessoas.length === 1) {
        const p = pessoas.length === 1 ? pessoas[0]! : await proximoNaVez(tx, pessoas);
        if (p) {
          responsavel = p.id;
          origemResponsavel = 'rodizio';
        }
      } else if (
        carteira.novos === 'cliente_escolhe' &&
        pessoas.length > 1 &&
        r.acao === 'falar_com_atendente'
      ) {
        // Pergunta com quem falar antes de passar (a transferência sai depois da escolha).
        r.sessao = { ...r.sessao, comAtendente: false, escolhendoResponsavel: { erros: 0 } };
        r.respostas = [textoEscolhaResponsavel(pessoas)];
      }
    }
    // Quem vai atender, na mensagem de transferência.
    if (
      carteira.ligada &&
      responsavel &&
      r.sessao.comAtendente &&
      sessaoSalva?.comAtendente !== true
    ) {
      const nome = pessoas.find((p) => p.id === responsavel)?.nome;
      // Antes do "respostas automáticas pausadas", que fecha a transferência.
      if (nome)
        r.respostas.splice(
          r.respostas.length >= 2 ? r.respostas.length - 1 : r.respostas.length,
          0,
          textoComQuemFala(nome),
        );
    }
    if (r.avaliacao) await gravarRespostaPesquisa(tx, r.avaliacao, agora);
    // Fim da pesquisa com nota 5 e link do Google na unidade: convite para avaliar lá.
    if (r.avaliacao?.concluida && u.linkAvaliacaoGoogle) {
      const av = await tx.avaliacao.findUnique({
        where: { id: r.avaliacao.avaliacaoId },
        select: { notaAtendimento: true, notaBarbearia: true },
      });
      if (
        av &&
        mensagens.convite_google &&
        mereceConviteGoogle(av.notaAtendimento, av.notaBarbearia)
      ) {
        r.respostas.push(
          preencher(mensagens.convite_google, {
            barbearia: ctx.barbearia,
            unidade: u.nome,
            google: u.linkAvaliacaoGoogle,
          }),
        );
      }
    }
    // Nota 1 ou 2 ainda sem aviso: o worker avisa dono e gestor (no fim ou depois da espera).
    const notaBaixa = r.avaliacao
      ? await tx.avaliacao.findFirst({
          where: {
            id: r.avaliacao.avaliacaoId,
            gestaoAvisadaEm: null,
            OR: [
              { notaAtendimento: { lte: NOTA_BAIXA_ATE } },
              { notaBarbearia: { lte: NOTA_BAIXA_ATE } },
            ],
          },
          select: { id: true },
        })
      : null;

    // Pediu atendente agora: entra na fila da tela Conversas; o bot voltou: sai dela.
    const atendenteDesde = r.sessao.comAtendente ? (salva?.atendenteDesde ?? agora) : null;
    // Histórico do estado (testes de 19/11/2026): de onde veio a mudança, se houver.
    const antes = situacaoDaConversa(
      salva?.atendenteDesde ?? null,
      sessaoSalva?.comAtendente === true,
    );
    const depois = situacaoDaConversa(atendenteDesde, r.sessao.comAtendente);
    if (antes !== depois) {
      if (depois === 'bot') r.sessao.botDesde = agora.toISOString();
      await origemDaConversa(
        tx,
        depois === 'bot'
          ? voltouPeloCliente
            ? 'cliente_voltou'
            : 'atendimento_venceu'
          : r.sessao.respostasAnuncio && !sessaoSalva?.respostasAnuncio
            ? 'anuncio'
            : 'cliente_pediu',
      );
    }
    // Veio de anúncio (o WhatsApp avisou, ou entrou no fluxo pela frase): a conversa fica marcada.
    const deAnuncio = !!evento.anuncio || !!r.anuncioComecou;
    // Cliente novo que entrou pela frase do anúncio: a origem também é o anúncio.
    if (clienteNovo && r.anuncioComecou && !evento.anuncio)
      await tx.cliente.update({
        where: { id: cliente.id },
        data: { origemLead: ORIGEM_ANUNCIO },
      });
    const anuncio = {
      anuncioEm: deAnuncio ? (salva?.anuncioEm ?? agora) : (salva?.anuncioEm ?? null),
      anuncioTitulo: evento.anuncio?.titulo ?? salva?.anuncioTitulo ?? null,
    };
    const gravada = await tx.botSessao.upsert({
      where: {
        unidadeId_linha_telefone: { linha: conexao.linha, unidadeId, telefone: evento.telefone },
      },
      create: {
        unidadeId,
        telefone: evento.telefone,
        clienteId: cliente.id,
        sessao: json(r.sessao),
        atendenteDesde,
        ...anuncio,
      },
      update: { clienteId: cliente.id, sessao: json(r.sessao), atendenteDesde, ...anuncio },
    });
    // Carteira (ADR 0040): grava quem atende e avisa só essa pessoa.
    const avisosDaCarteira: TrabalhoNotificacao[] = [];
    if (carteira.ligada) {
      await trocarResponsavel(tx, {
        sessaoId: gravada.id,
        clienteId: provisorio.id ? null : cliente.id,
        de: gravada.responsavelId,
        para: responsavel ?? gravada.responsavelId,
        autorId: null,
        origem: origemResponsavel,
      });
      const para = responsavel ?? gravada.responsavelId;
      const pediuAgora = atendenteDesde && !salva?.atendenteDesde;
      const escreveuNaEquipe = r.sessao.comAtendente && sessaoSalva?.comAtendente === true;
      if (para && (pediuAgora || escreveuNaEquipe))
        avisosDaCarteira.push(
          ...(await gravarAvisoPara(
            tx,
            contaId,
            unidadeId,
            [para],
            avisoConversaSua({
              sessaoId: gravada.id,
              cliente: clienteNovo
                ? (evento.nome ?? formatarTelefone(evento.telefone))
                : cliente.nome,
              pediuEm: pediuAgora ? atendenteDesde.toISOString() : null,
              agora,
            }),
          )),
        );
    }
    // Primeira vez que este número chega por anúncio: aviso na central (pedido de 16/11/2026).
    const notificacoes =
      deAnuncio && !salva?.anuncioEm && anuncio.anuncioEm
        ? await gravarAviso(
            tx,
            contaId,
            unidadeId,
            avisoContatoAnuncio({
              sessaoId: gravada.id,
              desde: anuncio.anuncioEm.toISOString(),
              cliente: clienteNovo
                ? (evento.nome ?? formatarTelefone(evento.telefone))
                : cliente.nome,
              titulo: anuncio.anuncioTitulo,
            }),
          )
        : [];
    if (r.consentimento !== null) {
      await tx.cliente.update({
        where: { id: cliente.id },
        data: { consentimentoMsg: r.consentimento, consentimentoEm: agora },
      });
    }
    // O que esperava a resposta (API oficial depois das 24 horas) sai primeiro.
    const saidas = await soltarAguardando(tx, unidadeId, conexao.linha, evento.telefone);
    for (const texto of r.respostas) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId,
          clienteId: cliente.id,
          telefone: evento.telefone,
          direcao: 'saida',
          texto,
          status: 'pendente',
        },
        select: { id: true },
      });
      if (r.tela && texto === TEXTO_TELA_AGENDAMENTO)
        await criarTela(tx, { unidadeId, telefone: evento.telefone, mensagemId: m.id, agora });
      saidas.push(m.id);
    }
    // Foto do item que o cliente perguntou: sai depois do texto, com a legenda.
    for (const f of r.fotos ?? []) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId,
          clienteId: cliente.id,
          telefone: evento.telefone,
          direcao: 'saida',
          texto: f.legenda,
          fotoId: f.fotoId,
          status: 'pendente',
        },
        select: { id: true },
      });
      saidas.push(m.id);
    }
    // Foto ou PDF da opção do menu (ADR 0025, etapa 3), depois o "Digite 0".
    for (const a of r.anexos ?? []) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId,
          clienteId: cliente.id,
          telefone: evento.telefone,
          direcao: 'saida',
          texto: a.tipo === 'pdf' ? `📄 ${a.nome}` : a.nome,
          fotoId: a.id,
          arquivoNome: a.tipo === 'pdf' ? a.nome : null,
          status: 'pendente',
        },
        select: { id: true },
      });
      saidas.push(m.id);
    }
    for (const texto of r.respostasDepois ?? []) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId,
          clienteId: cliente.id,
          telefone: evento.telefone,
          direcao: 'saida',
          texto,
          status: 'pendente',
        },
        select: { id: true },
      });
      saidas.push(m.id);
    }
    // "Perguntar e guardar": nome e e-mail vão para a ficha; tudo fica nas anotações.
    if (r.dado) await guardarRespostaNaFicha(tx, cliente.id, r.dado);
    // Lista de espera: "já foi preenchido" para os outros (cada mensagem tem o seu número).
    saidas.push(...(r.outrasSaidas ?? []));
    // Mudou a agenda pela conversa: avisa o profissional (se ele ligou o assistente).
    if (r.mudanca) {
      const aviso = await avisarEquipeSobreHorario(
        tx,
        r.mudanca.agendamentoId,
        r.mudanca.tipo,
        agora,
      );
      if (aviso) saidas.push(...aviso.mensagemIds);
    }
    // E no celular (push), para os aparelhos que ele ligou no Perfil.
    const notificacao = r.mudanca
      ? await notificacaoDoHorario(tx, r.mudanca.agendamentoId, r.mudanca.tipo, agora)
      : null;
    return {
      tipo: 'respondida',
      contaId,
      unidadeId,
      instancia: conexao.instancia,
      linha: conexao.linha,
      clienteId: cliente.id,
      clienteNovo,
      saidas,
      acao: r.acao,
      consentimento: r.consentimento,
      ...(r.agendamento ? { agendamento: r.agendamento } : {}),
      ...(notificacao ? { notificacao } : {}),
      ...(r.vaga ? { vaga: r.vaga } : {}),
      ...(notificacoes.length || avisosDaCarteira.length
        ? { notificacoes: [...notificacoes, ...avisosDaCarteira] }
        : {}),
      // Fase 4: a resposta fica com a IA, fora desta transação (o worker chama o provedor).
      ...(r.paraIa ? { paraIa: { mensagemId: recebida.id } } : {}),
      ...(notaBaixa
        ? { notaBaixa: { avaliacaoId: notaBaixa.id, concluida: r.avaliacao!.concluida } }
        : {}),
      // Passou a esperar atendente agora: o worker confere no tempo da conta se alguém respondeu.
      ...(atendenteDesde && !salva?.atendenteDesde
        ? {
            esperaAtendente: atendenteDesde.toISOString(),
            devolverMin: ctx.devolverMin ?? DEVOLVER_AO_BOT_PADRAO_MIN,
          }
        : {}),
    } as const;
  };

  try {
    return await naConta(
      prisma,
      contaId,
      async (tx) => {
        await marcarLinha(tx, conexao.linha);
        const r = await atender(tx);
        if (!provisorio.id) return r;
        const saiu = await soltarContato(tx, {
          clienteId: provisorio.id,
          unidadeId,
          telefone: evento.telefone,
          nome: evento.nome ?? null,
        });
        return saiu && r.tipo === 'respondida' ? { ...r, clienteId: '', clienteNovo: false } : r;
      },
      // O agendamento pela conversa consulta a agenda de vários dias numa mensagem só.
      { timeout: 15_000 },
    );
  } catch (e) {
    // Duas entregas da mesma mensagem ao mesmo tempo: a segunda bate no índice único.
    if (repetida(e)) return { tipo: 'repetida' };
    throw e;
  }
}

// ─── Bot no Instagram (ADR 0026, I3) ──────────────────────────────────────

/** O que o bot gravou para mandar no Direct (fila instagram-saida) e se a IA responde. */
export interface RespostaDoDirect {
  saidas: string[];
  /** A IA responde esta mensagem (o worker põe na fila da IA, como no WhatsApp). */
  paraIa?: { mensagemId: string };
}

/**
 * O bot no Direct: o mesmo motor do WhatsApp, só respondendo a quem acabou de escrever (a regra
 * das 24 horas vale no envio, em prepararEnvioDirect). Devolve null quando o bot não responde
 * (desligado, fora da escolha do dono, sem as Automações ou conta parada): a conversa espera a
 * equipe, como na I2. Diferenças do WhatsApp: sem o convite de avisos (lá não há lembrete), sem
 * o fluxo de anúncio, sem marcar pela conversa (o bot manda o link de agendamento, que pede o
 * telefone para os lembretes), foto e PDF como link, e a espera do atendente não volta ao bot
 * com mensagem (seria uma mensagem que o cliente não pediu).
 */
export async function responderNoDirectPeloBot(
  tx: Tx,
  d: {
    unidadeId: string;
    /** "ig:" + IGSID. */
    telefone: string;
    texto: string;
    conteudo: 'texto' | 'midia';
    /** A mensagem do cliente já gravada (a IA responde a ela). */
    mensagemId: string;
    modo: ModoBotInstagram;
    agora: Date;
    appUrl: string;
  },
): Promise<RespostaDoDirect | null> {
  if (d.modo === 'desligado') return null;
  if (!(await temNaConta(tx, 'bot')) || (await contaParada(tx))) return null;
  const u = await unidadeDoBot(tx, d.unidadeId);
  if (!u) return null;
  const { agora, unidadeId, telefone } = d;
  const salva = await tx.botSessao.findUnique({
    where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone } },
  });
  const cliente = salva?.clienteId
    ? await tx.cliente.findUnique({
        where: { id: salva.clienteId },
        select: { id: true, nome: true, canalPreferido: true },
      })
    : null;
  const agenda = await agendaDaConta(tx);
  const ctx = await contextoDaConversa(tx, u, agora, d.appUrl, {
    cliente: cliente?.nome ?? null,
    clienteId: cliente?.id,
    pedirConsentimento: false,
    conteudo: d.conteudo,
    agendarPelaConversa: false,
    ...(agenda ? {} : { link: null }),
  });
  if (!botRespondeNoInstagram(d.modo, ctx.dentroDoHorario)) return null;

  const salvaSessao = (salva?.sessao as unknown as SessaoBot | undefined) ?? null;
  // Mesma trava contra loop do WhatsApp (outra conta automática respondendo o bot).
  const desde = inicioDaJanelaDoLoop(agora, salvaSessao?.botDesde);
  const [respostasDoBot, entradasRecentes] = await Promise.all([
    tx.mensagem.count({
      where: {
        unidadeId,
        telefone,
        direcao: 'saida',
        autorId: null,
        peloCelular: false,
        criadoEm: { gte: desde, lte: agora },
      },
    }),
    tx.mensagem.count({
      where: { unidadeId, telefone, direcao: 'entrada', criadoEm: { gte: desde, lte: agora } },
    }),
  ]);
  if (pareceLoop(respostasDoBot, entradasRecentes)) {
    await origemDaConversa(tx, 'trava_loop');
    const sessao: SessaoBot = {
      caminho: [],
      erros: 0,
      ultimaEm: agora.toISOString(),
      ...(salvaSessao ?? {}),
      comAtendente: true,
    };
    await tx.botSessao.upsert({
      where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone } },
      create: {
        unidadeId,
        telefone,
        canal: 'instagram',
        sessao: json(sessao),
        atendenteDesde: agora,
      },
      update: { sessao: json(sessao), atendenteDesde: salva?.atendenteDesde ?? agora },
    });
    return { saidas: [] };
  }

  const mensagens = await mensagensDoBot(tx, unidadeId);
  // IA (ADR 0020) só onde o bot já responde; no Direct, só preços, foto e chamar a equipe.
  const disp = await iaDisponivel(tx, agora);
  const ia = disp.pode ? iaNoMomento(disp.config, ctx.dentroDoHorario) : null;
  if (ia?.pedido) ctx.ofertaAssistente = mensagens.oferta_assistente;
  const publicado = lerMenu((await menuPublicado(tx, unidadeId, 'instagram')).menu);
  const menu = agenda ? publicado : menuSemAgenda(publicado);
  const voltouPeloCliente = voltaAoBotPeloCliente(
    salvaSessao,
    normalizar(d.texto),
    !!salva?.atendenteDesde,
  );
  const r = await responderComAgenda(tx, {
    menu,
    mensagens,
    sessao: voltouPeloCliente
      ? { ...salvaSessao!, comAtendente: false, caminho: [], erros: 0 }
      : salvaSessao,
    entrada: d.texto,
    ctx,
    dados: {
      unidadeId,
      clienteId: cliente?.id ?? '',
      barbearia: ctx.barbearia,
      link: ctx.link,
      canalPreferido: cliente ? lerCanal(cliente.canalPreferido) : null,
      appUrl: d.appUrl,
      agora,
      regras: lerRegrasAgendamento(u.regrasAgendamento),
    },
    ia,
  });

  // Pediu atendente: entra na fila de Conversas; o bot respondeu: sai de "aguardando".
  const atendenteDesde = r.sessao.comAtendente ? (salva?.atendenteDesde ?? agora) : null;
  const antes = situacaoDaConversa(
    salva?.atendenteDesde ?? null,
    salvaSessao?.comAtendente === true,
  );
  const depois = situacaoDaConversa(atendenteDesde, r.sessao.comAtendente);
  if (antes !== depois) {
    if (depois === 'bot') r.sessao.botDesde = agora.toISOString();
    await origemDaConversa(
      tx,
      depois === 'bot'
        ? voltouPeloCliente
          ? 'cliente_voltou'
          : salvaSessao?.comAtendente
            ? 'atendimento_venceu'
            : 'instagram_cliente'
        : 'cliente_pediu',
    );
  }
  await tx.botSessao.upsert({
    where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone } },
    create: { unidadeId, telefone, canal: 'instagram', sessao: json(r.sessao), atendenteDesde },
    update: { sessao: json(r.sessao), atendenteDesde },
  });
  if (cliente && r.consentimento !== null)
    await tx.cliente.update({
      where: { id: cliente.id },
      data: { consentimentoMsg: r.consentimento, consentimentoEm: agora },
    });
  if (cliente && r.dado) await guardarRespostaNaFicha(tx, cliente.id, r.dado);
  const saidas: string[] = [];
  for (const texto of textosDoDirect(r, d.appUrl)) {
    const m = await tx.mensagem.create({
      data: {
        unidadeId,
        clienteId: cliente?.id ?? null,
        telefone,
        canal: 'instagram',
        direcao: 'saida',
        texto,
        status: 'pendente',
      },
      select: { id: true },
    });
    saidas.push(m.id);
  }
  return { saidas, ...(r.paraIa ? { paraIa: { mensagemId: d.mensagemId } } : {}) };
}

// ─── Envio ────────────────────────────────────────────────────────────────

export type PreparoEnvio =
  | {
      tipo: 'enviar';
      instancia: string;
      telefone: string;
      texto: string;
      /** Foto do item: sai como imagem, com o texto na legenda. */
      fotoId: string | null;
      /** PDF do menu: sai como documento com este nome (o arquivo é FOTOS_DIR/<fotoId>.pdf). */
      arquivoNome: string | null;
      /** Automática para quem não escreveu em 24 h: sai no ritmo das proativas. */
      proativa: boolean;
      /** "Digitando..." antes de enviar (protecao-whatsapp.ts). */
      digitandoMs: number;
      /** Unidade na API oficial (ADR 0038): por onde e em que formato a mensagem sai. */
      oficial: EnvioOficial | null;
    }
  | { tipo: 'pular' }
  /**
   * API oficial depois das 24 horas: a mensagem ficou esperando a resposta e esta (o aviso aprovado
   * que chama a pessoa) sai no lugar dela.
   */
  | { tipo: 'chamar'; mensagemId: string }
  /** Automático de madrugada (não é resposta): segura até o horário de envio. */
  | { tipo: 'adiar'; ate: string };

/**
 * Antes de enviar: só mensagem pendente, só para quem já falou com esta unidade
 * (nunca para um número que não escreveu antes) e só com o número conectado.
 */
export async function prepararEnvio(
  prisma: PrismaClient,
  contaId: string,
  mensagemId: string,
  agora: Date = new Date(),
): Promise<PreparoEnvio> {
  return naConta(prisma, contaId, async (tx) => {
    const m = await tx.mensagem.findUnique({
      where: { id: mensagemId },
      include: { unidade: { include: { botConexao: { include: { oficial: true } } } } },
    });
    if (!m || m.direcao !== 'saida' || m.status !== 'pendente') return { tipo: 'pular' } as const;
    const descartar = async (erro: string) => {
      await tx.mensagem.update({ where: { id: m.id }, data: { status: 'descartada', erro } });
      return { tipo: 'pular' } as const;
    };
    // Por número (ADR 0042): só sai por um número para quem já escreveu para ele.
    const falou = await tx.mensagem.findFirst({
      where: {
        unidadeId: m.unidadeId,
        linha: m.linha,
        telefone: { in: variantesTelefone(m.telefone) },
        direcao: 'entrada',
      },
      select: { id: true },
    });
    if (!falou) return descartar('O número nunca falou com a unidade.');
    // Unidade que não guarda conversas (ADR 0029): lembrete, pesquisa e convites ficam desligados.
    if (m.automacao && automaticasDesligadas(m.unidade.conversasDias))
      return descartar('A unidade não guarda conversas: os avisos automáticos estão desligados.');
    // Conta só para consulta: nada automático sai (lembrete, retorno, aviso...). Pedido do dono
    // em 06/12/2026.
    if (m.autorId === null && (await contaParada(tx, agora)))
      return descartar('A conta está só para consulta: as mensagens automáticas estão paradas.');
    // Número conectado ao sistema (outra unidade, outra barbearia): nada automático vai para ele
    // (pedido do dono em 18/11/2026). A resposta escrita pela equipe no painel continua saindo.
    if (m.autorId === null) {
      const [doSistema] = await tx.$queryRaw<{ sim: boolean }[]>`
        SELECT numero_conectado_ao_sistema(${variantesTelefone(m.telefone)}::text[]) AS sim`;
      if (doSistema?.sim) return descartar('O número é de outra unidade conectada ao sistema.');
    }
    // Sai pelo número da conversa: o principal (linha vazia) ou o adicional (ADR 0042).
    const conexao =
      m.linha === LINHA_PRINCIPAL
        ? m.unidade.botConexao
<<<<<<< HEAD
        : await tx.botConexao.findFirst({
            where: { id: m.linha, unidadeId: m.unidadeId },
            include: { oficial: true },
          });
    if (!conexao || conexao.status !== 'conectado')
      return descartar('O WhatsApp da unidade não está conectado.');
    // API oficial em qualquer número da unidade (ADR 0042): o acesso é o da conexão.
    const oficial = conexao.oficial;
=======
        : await conexaoDaLinha(tx, m.unidadeId, m.linha);
    if (!conexao || conexao.status !== 'conectado')
      return descartar('O WhatsApp da unidade não está conectado.');
    // A API oficial é só do número principal por enquanto.
    const oficial = m.linha === LINHA_PRINCIPAL ? m.unidade.whatsappOficial : null;
>>>>>>> origin/main
    if (conexao.provedor === 'oficial' && !oficial)
      return descartar('O WhatsApp da unidade não está conectado.');
    // Madrugada (22h às 7h): mensagem automática que não responde a quem acabou de escrever
    // (lembrete, pesquisa, aviso, fim da espera) fica segurada até as 7h; se até lá perder o
    // sentido (mais de 12 h), é descartada (pedido do dono em 20/11/2026).
    if (m.autorId === null && emHorarioDeSilencio(agora)) {
      const acabouDeEscrever = await tx.mensagem.findFirst({
        where: {
          unidadeId: m.unidadeId,
          linha: m.linha,
          telefone: { in: variantesTelefone(m.telefone) },
          direcao: 'entrada',
          criadoEm: { gte: new Date(agora.getTime() - RESPOSTA_ATE_MIN * 60_000) },
        },
        select: { id: true },
      });
      if (!acabouDeEscrever) {
        const ate = proximoHorarioDeEnvio(agora);
        if (ate.getTime() - m.criadoEm.getTime() > VALIDADE_SEGURADA_H * 3_600_000)
          return descartar('Automática de madrugada: perdeu o sentido até o horário de envio.');
        return { tipo: 'adiar', ate: ate.toISOString() } as const;
      }
    }
    // Proteção do número (27/11/2026): só a automática passa por aqui; a resposta digitada pela
    // equipe sai como sempre.
    let proativa = false;
    if (m.autorId === null) {
      const telefones = variantesTelefone(m.telefone);
      const ultimaEntrada = await tx.mensagem.findFirst({
        where: {
          unidadeId: m.unidadeId,
          linha: m.linha,
          telefone: { in: telefones },
          direcao: 'entrada',
        },
        orderBy: { criadoEm: 'desc' },
        select: { criadoEm: true },
      });
      // Repetida = o mesmo texto já saiu depois da última mensagem do cliente (envio em dobro,
      // laço). Se o cliente escreveu de novo, a resposta igual sai: pedir o menu ou os preços
      // duas vezes é normal (07/12/2026: o aviso da IA repetido era descartado e o cliente
      // ficava sem resposta).
      const janela = agora.getTime() - JANELA_REPETIDA_MIN * 60_000;
      const desde = Math.max(janela, ultimaEntrada?.criadoEm.getTime() ?? 0);
      const repetida = await tx.mensagem.findFirst({
        where: {
          unidadeId: m.unidadeId,
          linha: m.linha,
          telefone: { in: telefones },
          direcao: 'saida',
          status: 'enviada',
          texto: m.texto,
          enviadaEm: { gte: new Date(desde) },
        },
        select: { id: true },
      });
      if (repetida)
        return descartar(
          `O mesmo texto já foi para este número há menos de ${JANELA_REPETIDA_MIN} minutos.`,
        );
      proativa = ehProativa(ultimaEntrada?.criadoEm.getTime() ?? null, agora.getTime());
    }
    if (proativa) {
      // Segura até a hora indicada; se até lá a mensagem perder o sentido, descarta.
      const segurar = (ate: Date, motivo: string) =>
        ate.getTime() - m.criadoEm.getTime() > VALIDADE_SEGURADA_H * 3_600_000
          ? descartar(motivo)
          : ({ tipo: 'adiar', ate: ate.toISOString() } as const);
      if (conexao.pausadoAte && conexao.pausadoAte > agora)
        return segurar(conexao.pausadoAte, 'Automáticas pausadas para proteger o número.');
      // Depois que o dono retomou, só contam os sinais novos (a pausa não volta na hora).
      const desde = (d: Date) =>
        conexao.retomadoEm && conexao.retomadoEm > d ? conexao.retomadoEm : d;
      const umDiaAtras = desde(new Date(agora.getTime() - 86_400_000));
      const [falhasRecentes, saidas24h, proativas24h] = await Promise.all([
        tx.mensagem.count({
          where: {
            unidadeId: m.unidadeId,
            linha: m.linha,
            direcao: 'saida',
            status: 'falhou',
            criadoEm: { gte: desde(new Date(agora.getTime() - JANELA_FALHAS_MIN * 60_000)) },
          },
        }),
        tx.mensagem.count({
          where: {
            unidadeId: m.unidadeId,
            linha: m.linha,
            direcao: 'entrada',
            texto: { equals: 'sair', mode: 'insensitive' },
            criadoEm: { gte: umDiaAtras },
          },
        }),
        tx.mensagem.count({
          where: {
            unidadeId: m.unidadeId,
            linha: m.linha,
            proativa: true,
            enviadaEm: { gte: umDiaAtras },
          },
        }),
      ]);
      const pausa = pausaPorRisco({ falhasRecentes, saidas24h, proativas24h }, agora);
      if (pausa) {
        await tx.botConexao.update({
          where: { id: conexao.id },
          data: { pausadoAte: pausa.ate, pausaMotivo: pausa.motivo },
        });
        await gravarAviso(
          tx,
          contaId,
          m.unidadeId,
          avisoNumeroProtegido({
            unidadeId: m.unidadeId,
            unidade: m.unidade.nome,
            motivo: pausa.motivo,
            ate: pausa.ate,
          }),
        );
        return segurar(pausa.ate, 'Automáticas pausadas para proteger o número.');
      }
      const hoje = dataLocal(agora);
      const enviadasHoje = await tx.mensagem.count({
        where: {
          unidadeId: m.unidadeId,
          linha: m.linha,
          proativa: true,
          enviadaEm: { gte: new Date(`${hoje}T00:00:00-03:00`) },
        },
      });
      if (
        enviadasHoje >=
        limiteDaMensagem(
          // O aquecimento é proteção do QR Code; na API oficial, o limite é o da Meta.
          oficial ? LIMITE_PROATIVAS_DIA : limiteProativasDoDia(conexao.conectadoEm, agora),
          m.automacao,
        )
      )
        return segurar(
          new Date(Date.parse(`${hoje}T09:00:00-03:00`) + 86_400_000),
          'Limite diário de mensagens automáticas do número (protege contra restrição).',
        );
    }
    // API oficial: fora das 24 horas da Meta, só um modelo aprovado.
    let formato: EnvioOficial | null = null;
    if (oficial) {
      const f = await formatoOficial(tx, { m, oficial, agora });
      if ('motivo' in f) return descartar(f.motivo);
      if ('aguardar' in f) {
        const tipo = f.aguardar;
        if (lerModelosNaMeta(oficial.modelos)[tipo]?.situacao !== 'aprovado') {
          await tx.mensagem.update({
            where: { id: m.id },
            data: {
              status: 'falhou',
              erro: `Passaram 24 horas da última mensagem. O aviso "${modeloWhatsapp(tipo).nome}" ainda não foi aprovado pela Meta.`,
            },
          });
          return { tipo: 'pular' } as const;
        }
        // Espera a resposta; soltarAguardando a manda quando a pessoa escrever.
        await tx.mensagem.update({ where: { id: m.id }, data: { status: 'aguardando' } });
        // Um chamado por dia basta: as outras mensagens esperam junto.
        const jaChamou = await tx.mensagem.findFirst({
          where: {
            unidadeId: m.unidadeId,
            linha: m.linha,
            telefone: { in: variantesTelefone(m.telefone) },
            direcao: 'saida',
            status: { in: ['pendente', 'enviada'] },
            criadoEm: { gte: new Date(agora.getTime() - 86_400_000) },
            modelo: { path: ['tipo'], equals: tipo },
          },
          select: { id: true },
        });
        if (jaChamou) return { tipo: 'pular' } as const;
        const conta = await tx.conta.findFirst({ select: { nome: true } });
        const uso = usarModelo(tipo, [
          f.nome?.trim().split(/\s+/)[0] || 'tudo bem',
          conta?.nome ?? m.unidade.nome,
        ]);
        const chamado = await tx.mensagem.create({
          data: {
            unidadeId: m.unidadeId,
            linha: m.linha,
            telefone: m.telefone,
            clienteId: m.clienteId,
            autorId: m.autorId,
            direcao: 'saida',
            texto: textoDoModelo(uso),
            status: 'pendente',
            modelo: json(uso),
          },
          select: { id: true },
        });
        return { tipo: 'chamar', mensagemId: chamado.id } as const;
      }
      formato = f;
    }
    // Abertura variada nas proativas: nada de texto idêntico em massa. O histórico guarda o que saiu.
    const texto = formato
      ? formato.modelo
        ? textoDoModelo(formato.modelo)
        : m.texto
      : proativa
        ? variarAbertura(m.texto, m.id)
        : m.texto;
    if (texto !== m.texto) await tx.mensagem.update({ where: { id: m.id }, data: { texto } });
    return {
      tipo: 'enviar',
      instancia: conexao.instancia,
      telefone: m.telefone,
      texto,
      fotoId: m.fotoId ?? null,
      arquivoNome: m.arquivoNome ?? null,
      proativa,
      digitandoMs: formato ? 0 : tempoDigitandoMs(texto),
      oficial: formato,
    } as const;
  });
}

export async function registrarEnvio(
  prisma: PrismaClient,
  contaId: string,
  mensagemId: string,
  r:
    | {
        ok: true;
        idExterno: string | null;
        proativa?: boolean;
        /** Só na API oficial: como a Meta cobra. */
        tarifa?: TarifaMeta | null;
      }
    | {
        ok: false;
        erro: string;
        /** A Meta recusou por algo que o dono resolve lá. */ problema?: string;
        /** A Meta tirou o acesso: o número fica desconectado. */ semAcesso?: boolean;
      },
): Promise<void> {
  await naConta(prisma, contaId, async (tx) => {
    const m = await tx.mensagem.update({
      where: { id: mensagemId },
      data: r.ok
        ? {
            status: 'enviada',
            idExterno: r.idExterno,
            enviadaEm: new Date(),
            erro: null,
            proativa: r.proativa ?? false,
            tarifa: r.tarifa ?? null,
          }
        : { status: 'falhou', erro: r.erro.slice(0, 500) },
    });
    if (r.ok ? r.tarifa : r.problema)
      await tx.whatsappOficial.updateMany({
        where: {
          unidadeId: m.unidadeId,
          // O número da conversa (ADR 0042): a linha vazia é o principal.
          conexao:
            m.linha === LINHA_PRINCIPAL ? { unidadePrincipalId: m.unidadeId } : { id: m.linha },
          ...(r.ok ? { problema: { not: null } } : {}),
        },
        data: { problema: r.ok ? null : r.problema! },
      });
    // Testes da conta de QA (05/12/2026): o envio falhava com a sessão caída e o painel seguia
    // "conectado". A falha de conexão marca o número como desconectado (painel, conversas e o
    // aviso de queda passam a dizer a mesma coisa) até o dono conectar de novo.
    if (!r.ok && (r.semAcesso || falhaDeConexao(r.erro))) {
      const conexao = await conexaoDaLinha(tx, m.unidadeId, m.linha);
      if (conexao)
        await registrarEstadoConexao(
          tx,
          { instancia: conexao.instancia },
          { status: 'desconectado', numero: null },
        );
    }
  });
}

/**
 * Conversas assumidas pela equipe e paradas no tempo da conta voltam ao bot, sem mensagem
 * (pedido do dono em 08/12/2026): na tela saem de "Em atendimento" e, se o cliente escrever, o
 * bot responde. Roda com a rotina dos avisos (a cada 15 minutos). Devolve quantas voltaram.
 */
export async function devolverConversasParadas(
  prisma: PrismaClient,
  contaId: string,
  agora: Date = new Date(),
): Promise<number> {
  return naConta(prisma, contaId, async (tx) => {
    const conta = await tx.conta.findFirst({ select: { botDevolverMin: true } });
    const limiteMin = conta?.botDevolverMin ?? DEVOLVER_AO_BOT_PADRAO_MIN;
    const assumidas = await tx.botSessao.findMany({
      where: { atendenteDesde: null, sessao: { path: ['comAtendente'], equals: true } },
      select: { id: true, sessao: true },
    });
    let total = 0;
    for (const s of assumidas) {
      const sessao = s.sessao as unknown as SessaoBot;
      if (!conversaParada(sessao, false, agora, limiteMin)) continue;
      await origemDaConversa(tx, 'atendimento_parado');
      // Só se nada mudou desde a leitura (a equipe ou o cliente podem ter escrito agora).
      const r = await tx.botSessao.updateMany({
        where: {
          id: s.id,
          atendenteDesde: null,
          sessao: { path: ['ultimaEm'], equals: sessao.ultimaEm },
        },
        data: {
          sessao: json({
            ...sessao,
            comAtendente: false,
            caminho: [],
            erros: 0,
            botDesde: agora.toISOString(),
          }),
        },
      });
      total += r.count;
    }
    return total;
  });
}

/**
 * No tempo da conta depois do pedido de atendente (padrão: 2 horas): se ninguém da equipe assumiu nem respondeu (a espera
 * é a mesma), o bot volta a atender e avisa o cliente. Devolve o que pôr na fila de saída.
 */
export async function encerrarEsperaDoAtendente(
  prisma: PrismaClient,
  job: Omit<FimDaEsperaDoAtendente, 'tipo'>,
  agora: Date = new Date(),
): Promise<
  { contaId: string; instancia: string; mensagemIds: string[] } | { reagendarEm: Date } | null
> {
  return naConta(prisma, job.contaId, async (tx) => {
    const s = await tx.botSessao.findUnique({
      where: {
        unidadeId_linha_telefone: {
          linha: job.linha ?? LINHA_PRINCIPAL,
          unidadeId: job.unidadeId,
          telefone: job.telefone,
        },
      },
      include: {
        unidade: { include: { profissionais: { include: { horarios: true } }, botConexao: true } },
      },
    });
    if (!s?.atendenteDesde || s.atendenteDesde.toISOString() !== job.desde) return null;
    // O tempo da espera só corre com a unidade aberta (relatório de 16/12/2026).
    const conta = await tx.conta.findFirst({ select: { botDevolverMin: true } });
    const { vale } = await situacaoDaUnidade(tx, s.unidade, agora, '');
    const fim = fimDaEsperaNoHorario(
      vale,
      s.atendenteDesde,
      conta?.botDevolverMin ?? DEVOLVER_AO_BOT_PADRAO_MIN,
    );
    if (fim.getTime() - agora.getTime() > 60_000) return { reagendarEm: fim };
    const sessao = s.sessao as unknown as SessaoBot;
    await origemDaConversa(tx, 'espera_venceu');
    await tx.botSessao.update({
      where: { id: s.id },
      data: {
        sessao: json({
          ...sessao,
          comAtendente: false,
          caminho: [],
          erros: 0,
          botDesde: agora.toISOString(),
        }),
        atendenteDesde: null,
      },
    });
    // O aviso sai pelo número da conversa (ADR 0042).
    const conexao = await conexaoDaLinha(tx, job.unidadeId, s.linha);
    if (conexao?.status !== 'conectado') return null;
    // De madrugada o bot volta em silêncio (pedido do dono em 20/11/2026: "mensagens saindo de
    // madrugada, com conversa encerrada"); se o cliente escrever, o bot já responde.
    if (emHorarioDeSilencio(agora)) return null;
    const texto = (await mensagensDoBot(tx, job.unidadeId)).atendente_sem_resposta;
    // Desligada em Mensagens prontas: o bot volta em silêncio.
    if (!texto) return null;
    const m = await tx.mensagem.create({
      data: {
        unidadeId: job.unidadeId,
        linha: s.linha,
        telefone: job.telefone,
        direcao: 'saida',
        texto,
        status: 'pendente',
      },
      select: { id: true },
    });
    return { contaId: job.contaId, instancia: conexao.instancia, mensagemIds: [m.id] };
  });
}

/**
 * Janela em que uma mensagem igual que o bot mandou ainda pode ser o eco dela. A fila espaça as
 * respostas: com várias na frente, o eco pode chegar alguns minutos depois de gravada.
 */
export const JANELA_ECO_MS = 15 * 60_000;

/** Texto comparável do eco: sem diferença de fim de linha, espaços nas pontas ou em sequência. */
export function textoDoEco(t: string): string {
  return t
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .trim();
}

/**
 * Mensagem que saiu do próprio número (pedido do dono em 16/11/2026: "se respondo pelo meu zap,
 * o bot continua na conversa e vira bagunça"). Se foi o bot ou o painel (mesmo id, ou o mesmo
 * texto para o mesmo número há pouco), é só o eco. Senão, é a equipe pelo celular: a mensagem
 * entra no histórico e a conversa fica "com a equipe" (o bot fica quieto até o cliente ficar
 * 2 horas sem escrever ou a equipe devolver em Conversas).
 */
export async function registrarMensagemPropria(
  prisma: PrismaClient,
  evento: Extract<EventoWhatsapp, { tipo: 'propria' }>,
): Promise<'eco' | 'equipe' | 'sem_conexao' | 'sem_etiqueta'> {
  const conexao = await conexaoDaInstancia(prisma, evento.instancia);
  if (!conexao) return 'sem_conexao';
  const { contaId, unidadeId } = conexao;
  return naConta(prisma, contaId, async (tx) => {
    await marcarLinha(tx, conexao.linha);
    if (
      await tx.mensagem.findFirst({ where: { idExterno: evento.idExterno }, select: { id: true } })
    )
      return 'eco';
    const variantes = variantesTelefone(evento.telefone);
    const agora = new Date();
    // O texto do eco pode voltar com outro fim de linha ou espaço sobrando: compara normalizado.
    const recentes = await tx.mensagem.findMany({
      where: {
        unidadeId,
        telefone: { in: variantes },
        direcao: 'saida',
        peloCelular: false,
        // Recém-gravada, recém-enviada (a segurada da madrugada sai horas depois de gravada) ou
        // ainda na fila (o eco pode chegar antes de o envio ser registrado).
        OR: [
          { criadoEm: { gte: new Date(agora.getTime() - JANELA_ECO_MS) } },
          { enviadaEm: { gte: new Date(agora.getTime() - JANELA_ECO_MS) } },
          { status: 'pendente' },
        ],
      },
      select: { texto: true, fotoId: true },
      orderBy: { criadoEm: 'desc' },
      take: 50,
    });
    const alvo = textoDoEco(evento.texto);
    // Foto ou PDF do bot (revisão de 08/12/2026): o eco do documento volta sem texto.
    if (recentes.some((m) => textoDoEco(m.texto) === alvo || (!alvo && m.fotoId))) return 'eco';
    const cliente = await tx.cliente.findFirst({
      where: { telefone: { in: variantes } },
      orderBy: { criadoEm: 'asc' },
      select: { id: true },
    });
    // Número pessoal com o bot só para uma etiqueta: conversa com quem não é cliente não é guardada.
    const { soEtiqueta, etiquetaPessoal } = await escolhasDaUnidade(tx, unidadeId);
    if (!cliente && soEtiqueta) return 'sem_etiqueta';
    // Contato pessoal (ADR 0029): o que o dono escreve para ele também não é guardado.
    if (cliente && etiquetaPessoal && (await temEtiqueta(tx, cliente.id, etiquetaPessoal)))
      return 'sem_etiqueta';
    await tx.mensagem.create({
      data: {
        unidadeId,
        clienteId: cliente?.id ?? null,
        telefone: evento.telefone,
        direcao: 'saida',
        texto: evento.texto,
        status: 'enviada',
        idExterno: evento.idExterno,
        enviadaEm: new Date(evento.recebidaEm),
        criadoEm: new Date(evento.recebidaEm),
        peloCelular: true,
      },
    });
    const salva = await tx.botSessao.findUnique({
      where: {
        unidadeId_linha_telefone: { linha: conexao.linha, unidadeId, telefone: evento.telefone },
      },
    });
    const antes = (salva?.sessao as unknown as SessaoBot | undefined) ?? null;
    await origemDaConversa(tx, 'celular_respondeu');
    // A equipe assumiu: o bot para (e larga o agendamento ou o fluxo que estava no meio).
    const sessao: SessaoBot = {
      caminho: [],
      comAtendente: true,
      erros: 0,
      // As 2 horas do atendimento contam a partir da resposta da equipe.
      ultimaEm: agora.toISOString(),
      ...(antes?.pedido ? { pedido: antes.pedido } : {}),
      ...(antes?.agenda ? { pedido: antes.agenda } : {}),
      ...(antes?.respostasAnuncio ? { respostasAnuncio: antes.respostasAnuncio } : {}),
    };
    await tx.botSessao.upsert({
      where: {
        unidadeId_linha_telefone: { linha: conexao.linha, unidadeId, telefone: evento.telefone },
      },
      create: {
        unidadeId,
        telefone: evento.telefone,
        clienteId: cliente?.id ?? null,
        sessao: json(sessao),
        atendenteDesde: null,
      },
      // Respondeu: ninguém está mais esperando.
      update: { sessao: json(sessao), atendenteDesde: null },
    });
    return 'equipe';
  });
}

/**
 * O número que fala numa linha da unidade (ADR 0042): a linha vazia é o principal; a de um
 * número adicional é o id da conexão. A resposta sai sempre pela linha em que o cliente escreveu.
 */
export async function conexaoDaLinha(tx: Tx, unidadeId: string, linha: string) {
  return linha === LINHA_PRINCIPAL
    ? tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } })
    : tx.botConexao.findFirst({ where: { id: linha, unidadeId } });
}

/** Proteção do número para a tela do Bot: proativas de hoje, limite, aquecimento e pausa. */
export async function protecaoDoNumero(
  tx: Tx,
  unidadeId: string,
  agora: Date = new Date(),
): Promise<ProtecaoDoNumero | null> {
  const c = await tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
  if (!c || c.status !== 'conectado') return null;
  const hoje = dataLocal(agora);
  const proativasHoje = await tx.mensagem.count({
    where: {
      unidadeId,
      linha: LINHA_PRINCIPAL,
      proativa: true,
      enviadaEm: { gte: new Date(`${hoje}T00:00:00-03:00`) },
    },
  });
  const pausado = c.pausadoAte && c.pausadoAte > agora;
  return {
    proativasHoje,
    limiteHoje: limiteProativasDoDia(c.conectadoEm, agora),
    aquecendoAte: fimDoAquecimento(c.conectadoEm, agora)?.toISOString() ?? null,
    pausadoAte: pausado ? c.pausadoAte!.toISOString() : null,
    pausaMotivo: pausado ? c.pausaMotivo : null,
  };
}
