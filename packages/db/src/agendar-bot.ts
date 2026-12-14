// Agendamento pela conversa do WhatsApp (Etapa 11): cada mensagem do cliente avança um passo.
// Usa as mesmas regras da agenda do balcão e do site (agenda.ts) e grava com origem "bot".
import {
  agendaNova,
  normalizar,
  ehAgradecimento,
  ehConfirmacaoSolta,
  TEXTO_POR_NADA,
  respostaSimNao,
  dataLocal,
  DIAS_POR_VEZ,
  formatarDiaPorExtenso,
  formatarHora,
  HORARIOS_POR_VEZ,
  lerNumeros,
  textoAcoesDoHorario,
  textoConfirmarCancelamento,
  textoMeusHorarios,
  textoRemarcado,
  type HorarioDoCliente,
  rotuloDoDia,
  textoConfirmar,
  textoDias,
  textoHorarios,
  textoMarcado,
  textoProfissionais,
  textoServicos,
  textoMaisServico,
  servicosParaSomar,
  type AgendaNaConversa,
  type PedidoNatural,
  type RegrasAgendamento,
  type ResumoAgendamento,
  type ServicoParaAgendar,
  caminhoDoHorario,
  bloqueadoPorFaltas,
  textoEscolherCanal,
  textoLinkDoSite,
  type CanalAgendamento,
  type VagaLiberada,
  deveOferecerAntecipar,
  TEXTO_PERGUNTA_ANTECIPAR,
  TEXTO_PERGUNTA_ANIVERSARIO,
  lerAniversario,
  lerDia,
  lerHora,
  conferirRespostasAgenda,
  lerPerguntasAgendamento,
  lerRespostaAgenda,
  perguntasDosServicos,
  proximaPergunta,
  textoPerguntaAgenda,
  textoPerguntasNoLink,
  type PerguntasAgendamento,
  cabeNaTela,
  TEXTO_TELA_AGENDAMENTO,
} from '@pente-fino/shared';
import {
  calcularLivres,
  cancelarPeloCliente,
  regrasDaUnidade,
  criarAgendamentoNoBanco,
  duracaoDosServicos,
  ErroAgenda,
  faltasRecentes,
  primeiroHorarioPossivel,
} from './agenda.js';
import { criarLinkDoHorario, remarcarPeloCliente } from './link-horario.js';
import { linkDaFichaDoAgendamento } from './ficha-link.js';
import { criarTokenDeAgendamento } from './token-agendamento.js';
import { vagaDe } from './espera.js';
import type { Prisma } from './generated/prisma/client.js';
import { precoDoProfissional, precoServicoVigente } from './vigencia.js';

type Tx = Prisma.TransactionClient;

export interface PassoDaAgenda {
  respostas: string[];
  /** null = terminou (marcou, desistiu ou não deu). */
  agenda: AgendaNaConversa | null;
  /** Desistiu ou não deu: quem chamou mostra o menu de novo. */
  voltarAoMenu: boolean;
  /** Começar pela tela do WhatsApp (ADR 0039): quem chamou cria a tela e manda o botão. */
  tela?: boolean;
  /** Marcou: a comanda prevista criada. */
  comandaId?: string;
  /** Marcou ou remarcou: para agendar os lembretes. */
  agendamento?: { id: string; inicio: string };
  /** O que mudou na agenda, para avisar o profissional (assistente da equipe). */
  mudanca?: { agendamentoId: string; tipo: 'novo' | 'remarcado' | 'cancelado' };
  /** Horário que vagou (cancelou ou remarcou): vai para a lista de espera. */
  vaga?: VagaLiberada;
}

export interface DadosDaConversa {
  unidadeId: string;
  clienteId: string;
  barbearia: string;
  link: string | null;
  agora: Date;
  /** Regras de agendamento da unidade (antecedência, janela, limite, prazo). */
  regras: RegrasAgendamento;
  /** Último canal que o cliente usou: "conversa" pula a pergunta; "site" manda o link. */
  canalPreferido?: CanalAgendamento | null;
  /** Endereço do sistema: a confirmação leva o link do horário (/horario?t=token). */
  appUrl?: string;
  /** Simulador do painel: faz o passo a passo, mas não grava o agendamento. */
  simulacao?: boolean;
  /** Chave da plataforma: a confirmação leva o link da ficha que o serviço pede (Fase 1d). */
  chaveFicha?: Buffer;
  /** A unidade marca pela tela do WhatsApp (ADR 0039), e o cliente não pediu pela conversa. */
  tela?: boolean;
  /** O "por nada" que o dono escreveu; vazio = desligado. */
  porNada?: string;
}

const primeiroNome = (n: string) => n.trim().split(/\s+/)[0]!;
/** Link do site com o token do cliente (nome e telefone preenchidos). */
async function linkDoSite(tx: Tx, d: DadosDaConversa): Promise<string> {
  // O link é /b/<slug> (sem query) desde o painel P3: o código entra com "?" ou "&".
  const base = d.link ?? '';
  const comCodigo = (c: string) =>
    `${base}${base.includes('?') ? '&' : '?'}c=${encodeURIComponent(c)}`;
  if (d.simulacao || !d.clienteId) return comCodigo('exemplo');
  return comCodigo(await criarTokenDeAgendamento(tx, d.unidadeId, d.clienteId, d.agora));
}

async function guardarCanal(tx: Tx, d: DadosDaConversa, canal: CanalAgendamento) {
  if (d.simulacao || !d.clienteId || d.canalPreferido === canal) return;
  await tx.cliente.update({ where: { id: d.clienteId }, data: { canalPreferido: canal } });
}

/** Link da ficha que o serviço pede, quando o cliente ainda não respondeu (Fase 1d). */
const linkDaFicha = async (tx: Tx, d: DadosDaConversa, servicoIds: string[]) =>
  d.chaveFicha && d.appUrl && d.clienteId && !d.simulacao
    ? linkDaFichaDoAgendamento(tx, {
        chave: d.chaveFicha,
        appUrl: d.appUrl,
        clienteId: d.clienteId,
        servicoIds,
        agora: d.agora,
      })
    : null;

const linkDoHorario = async (tx: Tx, d: DadosDaConversa, agendamentoId: string) =>
  d.appUrl ? `${d.appUrl}${caminhoDoHorario(await criarLinkDoHorario(tx, agendamentoId))}` : null;
const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Quantos dias à frente procurar horário antes de desistir (o resto fica com a recepção). */
const DIAS_DE_BUSCA = 21;

/** Serviços que dá para marcar: ativos e com preço na unidade (principais primeiro). */
export async function servicosParaAgendar(
  tx: Tx,
  unidadeId: string,
  dia: string,
): Promise<ServicoParaAgendar[]> {
  const servicos = await tx.servico.findMany({
    where: { ativo: true, unidadeIds: { has: unidadeId } },
    orderBy: [{ ehExtra: 'asc' }, { nome: 'asc' }],
  });
  const r: ServicoParaAgendar[] = [];
  for (const s of servicos) {
    const preco = await precoServicoVigente(tx, s.id, unidadeId, dia);
    if (preco !== undefined)
      r.push({ id: s.id, nome: s.nome, preco, duracaoMin: s.duracaoMin, descricao: s.descricao });
  }
  return r;
}

export async function profissionaisDaUnidade(tx: Tx, unidadeId: string) {
  const ps = await tx.profissional.findMany({
    where: { unidadeId, ativo: true },
    include: { usuario: { select: { nome: true } } },
    orderBy: { usuario: { nome: 'asc' } },
  });
  return ps.map((p) => ({ id: p.id, nome: primeiroNome(p.usuario.nome) }));
}

/** A unidade agenda pela conversa (ligado nas regras, serviço com preço e alguém atendendo)? */
export async function podeAgendarPelaConversa(tx: Tx, unidadeId: string, dia: string) {
  if (!(await regrasDaUnidade(tx, unidadeId)).pelaConversa) return false;
  if ((await profissionaisDaUnidade(tx, unidadeId)).length === 0) return false;
  return (await servicosParaAgendar(tx, unidadeId, dia)).length > 0;
}

/** Horários livres do dia; em "sem preferência", cada horário fica com o primeiro livre. */
export async function horariosDoDia(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
  dia: string,
): Promise<{ inicio: string; profissionalId: string }[]> {
  const duracao = await duracaoDosServicos(tx, a.servicoIds);
  const livres = await calcularLivres(
    tx,
    d.unidadeId,
    dia,
    duracao,
    a.profissionalId ?? undefined,
    d.agora,
    { antecedenciaMin: d.regras.antecedenciaMin, servicoIds: a.servicoIds },
  );
  const porHorario = new Map<string, string>();
  for (const l of livres)
    for (const inicio of l.inicios)
      if (!porHorario.has(inicio)) porHorario.set(inicio, l.profissionalId);
  return [...porHorario]
    .map(([inicio, profissionalId]) => ({ inicio, profissionalId }))
    .sort((x, y) => x.inicio.localeCompare(y.inicio));
}

/**
 * Em "sem preferência", troca o profissional da escolha quando ele não está mais livre no horário
 * e outro está (o primeiro na ordem do "sem preferência"). Sem ninguém livre, deixa como está e a
 * gravação recusa o horário ocupado.
 */
async function outroLivreNoHorario(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
): Promise<AgendaNaConversa> {
  const { inicio, profissionalId } = a.escolha!;
  const livres = (
    await calcularLivres(
      tx,
      d.unidadeId,
      a.dia!,
      await duracaoDosServicos(tx, a.servicoIds),
      undefined,
      d.agora,
      { antecedenciaMin: d.regras.antecedenciaMin, servicoIds: a.servicoIds },
    )
  ).filter((l) => l.inicios.includes(inicio));
  if (livres.length === 0 || livres.some((l) => l.profissionalId === profissionalId)) return a;
  return { ...a, escolha: { inicio, profissionalId: livres[0]!.profissionalId } };
}

/** O que aparece para o cliente conferir antes de confirmar (conversa e tela do WhatsApp). */
export async function resumoDaEscolha(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
): Promise<ResumoAgendamento> {
  const { inicio, profissionalId } = a.escolha!;
  const dia = dataLocal(new Date(inicio));
  const servicos = await tx.servico.findMany({ where: { id: { in: a.servicoIds } } });
  let total = 0;
  // Com o barbeiro escolhido, o preço dele (ou o da unidade).
  for (const id of a.servicoIds)
    total += (await precoDoProfissional(tx, id, profissionalId, d.unidadeId, dia)) ?? 0;
  const prof = await tx.profissional.findUniqueOrThrow({
    where: { id: profissionalId },
    include: { usuario: { select: { nome: true } } },
  });
  return {
    servicos: a.servicoIds.map((id) => servicos.find((s) => s.id === id)?.nome ?? 'Serviço'),
    profissional: primeiroNome(prof.usuario.nome),
    diaRotulo: rotuloDoDia(dia, dataLocal(d.agora)),
    inicio,
    total,
    trocarProfissional: (await profissionaisDaUnidade(tx, d.unidadeId)).length > 1,
  };
}

const sair = (respostas: string[]): PassoDaAgenda => ({
  respostas,
  agenda: null,
  voltarAoMenu: true,
});
/** Termina o passo a passo sem mostrar o menu de novo (a conversa acabou bem). */
const encerrar = (respostas: string[]): PassoDaAgenda => ({
  respostas,
  agenda: null,
  voltarAoMenu: false,
});
const seguir = (a: AgendaNaConversa, respostas: string[]): PassoDaAgenda => ({
  respostas,
  agenda: a,
  voltarAoMenu: false,
});

/**
 * Depois de marcar: pergunta o aniversário a quem ainda não tem na ficha (pedido do dono em
 * 13/11). Na simulação do painel também pergunta, sem gravar nada.
 */
async function precisaAniversario(tx: Tx, d: DadosDaConversa): Promise<boolean> {
  if (!d.clienteId) return false;
  const c = await tx.cliente.findUnique({
    where: { id: d.clienteId },
    select: { aniversario: true },
  });
  return !!c && !c.aniversario;
}

/** Perguntas que o dono faz antes de marcar (ADR 0031), as da conta. */
export async function perguntasDaConta(tx: Tx): Promise<PerguntasAgendamento> {
  const c = await tx.conta.findFirst({ select: { perguntasAgendamento: true } });
  return lerPerguntasAgendamento(c?.perguntasAgendamento);
}

/** Catálogo, equipe ou perguntas grandes demais para a tela: marca pela conversa. */
const cabeAgendarNaTela = async (tx: Tx, unidadeId: string, servicos: number) => {
  const c = await perguntasDaConta(tx);
  return cabeNaTela({
    servicos,
    profissionais: (await profissionaisDaUnidade(tx, unidadeId)).length,
    // "Só no link": a pergunta não pode aparecer aqui.
    perguntas: c.onde === 'link' && c.perguntas.length ? Infinity : c.perguntas.length,
  });
};

/** O link de agendamento com os serviços já escolhidos (o cliente responde e marca lá). */
export async function linkDasPerguntas(tx: Tx, d: DadosDaConversa, servicoIds: string[]) {
  const link = await linkDoSite(tx, d);
  return servicoIds.length ? `${link}&servico=${servicoIds.join(',')}` : link;
}

/**
 * A próxima pergunta sem resposta, ou null quando não falta nenhuma. Só no link: manda o link no
 * lugar das perguntas (sem link ligado na unidade, pergunta na conversa, para não travar).
 */
async function pedirPergunta(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
): Promise<PassoDaAgenda | null> {
  if (a.remarcarId) return null;
  const c = await perguntasDaConta(tx);
  const perguntas = perguntasDosServicos(c, a.servicoIds);
  const respostas = a.respostas ?? {};
  const prox = proximaPergunta(perguntas, respostas);
  if (!prox) return null;
  if (c.onde === 'link' && d.link)
    return encerrar([
      textoPerguntasNoLink(c.abertura, await linkDasPerguntas(tx, d, a.servicoIds)),
    ]);
  const comeco = perguntas.every((p) => respostas[p.id] === undefined);
  return seguir({ ...a, passo: 'pergunta', opcoes: [prox.pergunta.id], erros: 0 }, [
    ...(comeco && c.abertura ? [c.abertura] : []),
    textoPerguntaAgenda(prox.pergunta, prox.numero, prox.total),
  ]);
}

/** Horário escolhido: as perguntas que faltam e, depois, a confirmação. */
async function irParaConfirmar(tx: Tx, a: AgendaNaConversa, d: DadosDaConversa) {
  const falta = await pedirPergunta(tx, a, d);
  if (falta) return falta;
  const prox: AgendaNaConversa = { ...a, passo: 'confirmar', opcoes: [], erros: 0 };
  return seguir(prox, [textoConfirmar(await resumoDaEscolha(tx, prox, d))]);
}

/** Perguntas do dono, profissional (pula quando só um atende) e, depois, os dias. */
async function irParaProfissional(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
): Promise<PassoDaAgenda> {
  const falta = await pedirPergunta(tx, a, d);
  if (falta) return falta;
  const profs = await profissionaisDaUnidade(tx, d.unidadeId);
  if (profs.length === 1) return irParaDias(tx, { ...a, profissionalId: profs[0]!.id }, d);
  // Citou o profissional na frase ("com o Bruno"): não pergunta de novo.
  const pedido = a.pedido?.profissionalId;
  if (pedido && profs.some((p) => p.id === pedido))
    return irParaDias(tx, { ...a, profissionalId: pedido }, d);
  return seguir({ ...a, passo: 'profissional', opcoes: profs.map((p) => p.id) }, [
    textoProfissionais(profs.map((p) => p.nome)),
  ]);
}

/** Anota os serviços e pergunta se quer somar outro; sem outro para somar, segue. */
async function perguntarMaisServico(tx: Tx, a: AgendaNaConversa, d: DadosDaConversa, hoje: string) {
  const todos = await servicosParaAgendar(tx, d.unidadeId, hoje);
  const escolhidos = todos.filter((s) => a.servicoIds.includes(s.id));
  const restantes = servicosParaSomar(todos, a.servicoIds);
  if (restantes.length === 0) return irParaProfissional(tx, a, d);
  return seguir({ ...a, passo: 'mais_servico', opcoes: restantes.map((s) => s.id) }, [
    textoMaisServico(escolhidos, restantes),
  ]);
}

/** Os próximos dias com algum horário livre, até `quantos`. */
export async function proximosDiasLivres(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
  quantos: number,
  /** Para de procurar depois deste tempo, se já achou algum (a tela do WhatsApp tem pressa). */
  tempoMs = Infinity,
): Promise<string[]> {
  const comeco = Date.now();
  const hoje = dataLocal(d.agora);
  const duracao = await duracaoDosServicos(tx, a.servicoIds);
  const dias: string[] = [];
  const ultimo = Math.min(DIAS_DE_BUSCA, d.regras.janelaDias + 1);
  for (let i = 0; i < ultimo && dias.length < quantos; i++) {
    if (dias.length && Date.now() - comeco > tempoMs) break;
    const dia = somarDias(hoje, i);
    const livres = await calcularLivres(
      tx,
      d.unidadeId,
      dia,
      duracao,
      a.profissionalId ?? undefined,
      d.agora,
      { antecedenciaMin: d.regras.antecedenciaMin, servicoIds: a.servicoIds },
    );
    if (livres.some((l) => l.inicios.length > 0)) dias.push(dia);
  }
  return dias;
}

/** Mostra os próximos dias com horário (só os que têm). */
async function irParaDias(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
  aviso?: string,
): Promise<PassoDaAgenda> {
  const hoje = dataLocal(d.agora);
  // Citou o dia na frase ("sábado", "hoje"): vai direto aos horários dele, uma vez só ("0. Outro
  // dia" volta para a lista de dias normal).
  if (a.pedido?.dia && a.pedido.dia >= hoje) {
    const dia = a.pedido.dia;
    const semPedido: AgendaNaConversa = { ...a, pedido: { ...a.pedido, dia: null } };
    if ((await horariosDoDia(tx, semPedido, d, dia)).length > 0)
      return irParaHorarios(tx, semPedido, d, dia, 0, aviso);
    return irParaDias(
      tx,
      semPedido,
      d,
      `${rotuloDoDia(dia, hoje)} não tem horário livre${a.profissionalId ? ' com esse profissional' : ''}. Estes dias têm:`,
    );
  }
  const dias = await proximosDiasLivres(tx, a, d, DIAS_POR_VEZ);
  if (dias.length === 0)
    return sair([
      `Não achei horário livre nos próximos ${DIAS_DE_BUSCA} dias${a.profissionalId ? ' com esse profissional' : ''}. Responda ATENDENTE que a gente encaixa você.`,
    ]);
  const prox: AgendaNaConversa = {
    ...a,
    passo: 'dia',
    opcoes: dias,
    erros: 0,
    dia: null,
    pagina: 0,
  };
  return seguir(prox, [
    ...(aviso ? [aviso] : []),
    textoDias(dias.map((x) => rotuloDoDia(x, hoje))),
  ]);
}

async function irParaHorarios(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
  dia: string,
  pagina: number,
  aviso?: string,
): Promise<PassoDaAgenda> {
  const todos = await horariosDoDia(tx, a, d, dia);
  if (todos.length === 0) return irParaDias(tx, a, d, 'Esse dia acabou de lotar. 😕');
  const inicioPagina = pagina * HORARIOS_POR_VEZ < todos.length ? pagina * HORARIOS_POR_VEZ : 0;
  const pedaco = todos.slice(inicioPagina, inicioPagina + HORARIOS_POR_VEZ);
  const temMais = inicioPagina + HORARIOS_POR_VEZ < todos.length;
  const prox: AgendaNaConversa = {
    ...a,
    passo: 'horario',
    dia,
    pagina: inicioPagina / HORARIOS_POR_VEZ,
    opcoes: pedaco.map((h) => `${h.inicio}|${h.profissionalId}`),
    erros: 0,
    temMais,
  };
  return seguir(prox, [
    ...(aviso ? [aviso] : []),
    textoHorarios(
      rotuloDoDia(dia, dataLocal(d.agora)),
      pedaco.map((h) => h.inicio),
      temMais,
      !a.remarcarId,
    ),
  ]);
}

/** A lista de serviços de novo (mantém a remarcação, se houver). */
async function listaDeServicos(tx: Tx, a: AgendaNaConversa, d: DadosDaConversa, hoje: string) {
  const servicos = await servicosParaAgendar(tx, d.unidadeId, hoje);
  return seguir(
    {
      ...agendaNova(),
      remarcarId: a.remarcarId,
      pedido: a.pedido,
      respostas: a.respostas,
      opcoes: servicos.map((s) => s.id),
    },
    [textoServicos(servicos, d.link)],
  );
}

/** VOLTAR: o passo anterior, sem perder o que já foi escolhido antes dele. */
async function voltarUmPasso(
  tx: Tx,
  a: AgendaNaConversa,
  d: DadosDaConversa,
  hoje: string,
): Promise<PassoDaAgenda> {
  switch (a.passo) {
    case 'mais_servico':
    case 'profissional':
      return listaDeServicos(tx, a, d, hoje);
    case 'pergunta': {
      // A pergunta anterior de novo; na primeira, o passo de antes das perguntas.
      const perguntas = perguntasDosServicos(await perguntasDaConta(tx), a.servicoIds);
      const i = perguntas.findIndex((p) => p.id === a.opcoes[0]);
      if (i > 0) {
        const respostas = { ...a.respostas };
        delete respostas[perguntas[i - 1]!.id];
        const p = await pedirPergunta(tx, { ...a, respostas }, d);
        if (p) return p;
      }
      return a.escolha
        ? irParaHorarios(tx, { ...a, escolha: null }, d, a.dia!, 0)
        : listaDeServicos(tx, a, d, hoje);
    }
    case 'dia':
      // Com um profissional só, o passo dele não aparece: volta aos serviços.
      if ((await profissionaisDaUnidade(tx, d.unidadeId)).length > 1)
        return irParaProfissional(tx, { ...a, profissionalId: null }, d);
      return listaDeServicos(tx, a, d, hoje);
    case 'horario':
      return irParaDias(tx, a, d);
    case 'confirmar':
      return irParaHorarios(tx, { ...a, escolha: null }, d, a.dia!, 0);
    case 'acao':
    case 'cancelar':
      return iniciarMeusHorarios(tx, d);
    default:
      // No primeiro passo, voltar é sair para o menu.
      return sair([]);
  }
}

/** Resposta que não serviu: repete o pedido uma vez; na segunda, volta ao menu. */
function naoServiu(a: AgendaNaConversa, dica: string): PassoDaAgenda {
  if (a.erros >= 1) return sair(['Vamos recomeçar. 🙂']);
  return seguir({ ...a, erros: a.erros + 1 }, [dica]);
}

/** Horários futuros do cliente na unidade (os que ainda podem mudar), em ordem. */
export async function horariosDoCliente(tx: Tx, d: DadosDaConversa) {
  if (!d.clienteId) return [];
  const ags = await tx.agendamento.findMany({
    where: {
      clienteId: d.clienteId,
      unidadeId: d.unidadeId,
      inicio: { gt: d.agora },
      status: { in: ['agendado', 'confirmado'] },
    },
    orderBy: { inicio: 'asc' },
    include: {
      profissional: { include: { usuario: { select: { nome: true } } } },
      comanda: { include: { itens: { include: { servico: { select: { nome: true } } } } } },
    },
  });
  return ags.map((a) => ({
    id: a.id,
    profissionalId: a.profissionalId,
    servicoIds: (a.comanda?.itens ?? [])
      .filter((i) => i.tipo === 'servico' && i.servicoId)
      .map((i) => i.servicoId!),
    texto: {
      inicio: a.inicio.toISOString(),
      servicos: (a.comanda?.itens ?? []).map((i) => i.servico?.nome ?? 'Serviço'),
      profissional: primeiroNome(a.profissional.usuario.nome),
    } satisfies HorarioDoCliente,
  }));
}

/** Começa o "Meus horários": lista, ou mostra direto as ações quando há um só. */
async function iniciarMeusHorarios(tx: Tx, d: DadosDaConversa): Promise<PassoDaAgenda> {
  const hoje = dataLocal(d.agora);
  const hs = await horariosDoCliente(tx, d);
  if (hs.length === 0)
    return sair(['Você não tem horário marcado com a gente. Para marcar, responda AGENDAR.']);
  if (hs.length === 1) return mostrarAcoes(hs[0]!, { ...agendaNova(), opcoes: [hs[0]!.id] }, d);
  return seguir({ ...agendaNova(), passo: 'meus', opcoes: hs.map((h) => h.id) }, [
    textoMeusHorarios(
      hs.map((h) => h.texto),
      hoje,
    ),
  ]);
}

function mostrarAcoes(
  h: Awaited<ReturnType<typeof horariosDoCliente>>[number],
  a: AgendaNaConversa,
  d: DadosDaConversa,
): PassoDaAgenda {
  const hoje = dataLocal(d.agora);
  // Em cima da hora, só com a recepção (o barbeiro já se organizou para o horário).
  if (new Date(h.texto.inicio).getTime() - d.agora.getTime() < d.regras.prazoMudarMin * 60_000)
    return sair([
      `Seu horário é daqui a pouco (${formatarHora(h.texto.inicio)}). Para mudar agora, responda ATENDENTE.`,
    ]);
  return seguir({ ...a, passo: 'acao', remarcarId: h.id, erros: 0 }, [
    textoAcoesDoHorario(h.texto, hoje),
  ]);
}

/**
 * Resposta "2. Remarcar" ou "3. Cancelar" ao lembrete: vai direto ao horário lembrado, com
 * o mesmo prazo do "Meus horários".
 */
export async function mudarHorarioDoLembrete(
  tx: Tx,
  agendamentoId: string,
  acao: 'remarcar' | 'cancelar',
  d: DadosDaConversa,
): Promise<PassoDaAgenda> {
  const h = (await horariosDoCliente(tx, d)).find((x) => x.id === agendamentoId);
  if (!h) return sair(['Esse horário não está mais marcado. Para marcar, responda AGENDAR.']);
  const acoes = mostrarAcoes(h, { ...agendaNova(), opcoes: [h.id] }, d);
  if (!acoes.agenda) return acoes; // em cima da hora: com a recepção
  if (acao === 'cancelar')
    return seguir({ ...acoes.agenda, passo: 'cancelar' }, [
      textoConfirmarCancelamento(h.texto, dataLocal(d.agora)),
    ]);
  return irParaDias(
    tx,
    { ...acoes.agenda, servicoIds: h.servicoIds, profissionalId: h.profissionalId },
    d,
  );
}

/**
 * Um passo da conversa. Sem `agenda`, começa (lista os serviços); depois, cada resposta
 * escolhe pelo número. "0" volta (ou sai), e a escolha final grava o agendamento.
 */
export async function passoDaAgenda(
  tx: Tx,
  agenda: AgendaNaConversa | null,
  entrada: string | null,
  d: DadosDaConversa,
  comecar: 'agendar' | 'meus_horarios' = 'agendar',
): Promise<PassoDaAgenda> {
  const hoje = dataLocal(d.agora);

  if (!agenda && comecar === 'meus_horarios') return iniciarMeusHorarios(tx, d);
  if (!agenda) {
    const futuros = d.simulacao
      ? []
      : await tx.agendamento.findMany({
          where: {
            clienteId: d.clienteId,
            unidadeId: d.unidadeId,
            inicio: { gt: d.agora },
            status: { in: ['agendado', 'confirmado'] },
          },
          orderBy: { inicio: 'asc' },
        });
    if (
      !d.simulacao &&
      bloqueadoPorFaltas(await faltasRecentes(tx, d.clienteId, d.agora, d.regras), d.regras)
    )
      return sair([
        'Para marcar um novo horário, fale com a nossa equipe: responda ATENDENTE que a gente te ajuda.',
      ]);
    if (futuros.length >= d.regras.maxFuturos)
      return sair([
        [
          'Você já tem horários marcados com a gente:',
          '',
          ...futuros.map(
            (f) => `📅 ${formatarDiaPorExtenso(f.inicio)}, às ${formatarHora(f.inicio)}`,
          ),
          '',
          'Para marcar mais um ou mudar algum, responda ATENDENTE.',
        ].join('\n'),
      ]);
    const servicos = await servicosParaAgendar(tx, d.unidadeId, hoje);
    if (servicos.length === 0)
      return sair([
        d.link
          ? `Por aqui ainda não dá para marcar. Marque pelo site: ${d.link}`
          : 'Por aqui ainda não dá para marcar. Responda ATENDENTE que a gente marca para você.',
      ]);
    // Perguntas só no link (ADR 0031): vai direto para ele, sem escolher serviço na conversa.
    if (d.link) {
      const c = await perguntasDaConta(tx);
      if (c.onde === 'link' && c.perguntas.some((p) => p.servicoIds.length === 0))
        return encerrar([textoPerguntasNoLink(c.abertura, await linkDasPerguntas(tx, d, []))]);
    }
    if (d.tela && (await cabeAgendarNaTela(tx, d.unidadeId, servicos.length)))
      return { respostas: [TEXTO_TELA_AGENDAMENTO], agenda: null, voltarAoMenu: false, tela: true };
    // Com site ligado, o cliente escolhe por onde marcar (ou segue pelo que usou da última vez).
    if (d.link && d.canalPreferido !== 'conversa')
      return seguir({ ...agendaNova(), passo: 'canal' }, [
        d.canalPreferido === 'site'
          ? textoLinkDoSite(await linkDoSite(tx, d))
          : textoEscolherCanal(),
      ]);
    return seguir({ ...agendaNova(), opcoes: servicos.map((s) => s.id) }, [
      textoServicos(servicos, d.link),
    ]);
  }

  // Lista do dono (16/11): MENU vai para o início e VOLTAR volta um passo, em qualquer passo.
  const pedido = normalizar(entrada ?? '');
  if (pedido === 'menu' || pedido === 'inicio') return sair([]);
  if (pedido === 'voltar') return voltarUmPasso(tx, agenda, d, hoje);

  const numeros = lerNumeros(entrada ?? '');
  const um = numeros.length === 1 ? numeros[0]! : null;

  switch (agenda.passo) {
    case 'canal': {
      if (um === 0) return sair([]);
      if (um === 1) {
        await guardarCanal(tx, d, 'conversa');
        const servicos = await servicosParaAgendar(tx, d.unidadeId, hoje);
        // O pedido da frase ("com o Bruno sábado") segue para depois do serviço.
        return seguir(
          { ...agendaNova(), pedido: agenda.pedido, opcoes: servicos.map((s) => s.id) },
          [textoServicos(servicos, d.link)],
        );
      }
      if (um === 2) {
        await guardarCanal(tx, d, 'site');
        return seguir({ ...agenda, erros: 0 }, [textoLinkDoSite(await linkDoSite(tx, d))]);
      }
      return naoServiu(agenda, 'Responda 1 para marcar por aqui, 2 para o site, ou 0 para voltar.');
    }
    case 'atraso': {
      if (um === 0) return sair(['Tudo bem! Quando quiser marcar, é só responder AGENDAR.']);
      if (um === null || um > agenda.opcoes.length)
        return naoServiu(agenda, 'Responda com o número do horário, ou 0 para deixar para depois.');
      const [inicio, profissionalId] = agenda.opcoes[um - 1]!.split('|') as [string, string];
      const a: AgendaNaConversa = { ...agenda, escolha: { inicio, profissionalId } };
      const r = await resumoDaEscolha(tx, a, d);
      if (d.simulacao) return sair(['(Simulação: nada foi gravado.)']);
      try {
        await tx.$executeRawUnsafe('SAVEPOINT remarcar_atraso');
        const criado = await criarAgendamentoNoBanco(tx, {
          unidadeId: d.unidadeId,
          profissionalId,
          clienteId: d.clienteId,
          inicio: new Date(inicio),
          servicoIds: agenda.servicoIds,
          origem: 'bot',
          criadoPorId: null,
        });
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT remarcar_atraso');
        return {
          respostas: [
            textoMarcado(
              r,
              d.barbearia,
              await linkDoHorario(tx, d, criado.agendamentoId),
              d.regras.toleranciaAtrasoMin,
            ),
          ],
          agenda: null,
          voltarAoMenu: false,
          comandaId: criado.comandaId,
          agendamento: { id: criado.agendamentoId, inicio },
          mudanca: { agendamentoId: criado.agendamentoId, tipo: 'novo' },
        };
      } catch (e) {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT remarcar_atraso');
        if (!(e instanceof ErroAgenda)) throw e;
        return sair(['Esse horário acabou de ser ocupado. 😕 Responda AGENDAR para ver outros.']);
      }
    }
    case 'antecipar': {
      if (um === 1 && agenda.remarcarId && agenda.escolha && !d.simulacao) {
        const escolhido = new Date(agenda.escolha.inicio);
        await entrarNaLista(
          tx,
          d,
          agenda,
          agenda.dia!,
          0,
          minutoLocal(escolhido) - 15,
          agenda.remarcarId,
        );
        const fim = 'Combinado! Se vagar um horário antes do seu, eu te aviso por aqui. 😉';
        if (await precisaAniversario(tx, d))
          return seguir({ ...agenda, passo: 'aniversario', opcoes: [], erros: 0 }, [
            fim,
            TEXTO_PERGUNTA_ANIVERSARIO,
          ]);
        return encerrar([fim]);
      }
      if (await precisaAniversario(tx, d))
        return seguir({ ...agenda, passo: 'aniversario', opcoes: [], erros: 0 }, [
          'Tudo bem! Te esperamos.',
          TEXTO_PERGUNTA_ANIVERSARIO,
        ]);
      return encerrar(['Tudo bem! Te esperamos.']);
    }
    case 'aniversario': {
      // O horário já está marcado: daqui em diante, nada de menu nem "vamos recomeçar"
      // (testes de 01/12/2026: "obrigado!" depois de marcar voltava com o menu inteiro).
      if (um === 0) return encerrar(['Sem problema! Te esperamos.']);
      const falou = normalizar(entrada ?? '');
      if (ehAgradecimento(falou) || ehConfirmacaoSolta(falou))
        return encerrar([d.porNada ?? TEXTO_POR_NADA].filter(Boolean));
      const data = lerAniversario(entrada ?? '');
      if (!data)
        return agenda.erros >= 1
          ? encerrar([])
          : seguir({ ...agenda, erros: agenda.erros + 1 }, [
              'Mande o dia e o mês, por exemplo 15/03, ou 0 para pular.',
            ]);
      if (!d.simulacao && d.clienteId)
        await tx.cliente.update({
          where: { id: d.clienteId },
          data: { aniversario: new Date(`${data}T00:00:00Z`) },
        });
      return encerrar(['Anotado! 🎉 Te esperamos.']);
    }
    case 'meus': {
      if (um === 0) return sair([]);
      if (um === null || um > agenda.opcoes.length)
        return naoServiu(agenda, 'Responda com o número do horário, ou 0 para voltar ao menu.');
      const h = (await horariosDoCliente(tx, d)).find((x) => x.id === agenda.opcoes[um - 1]);
      if (!h) return iniciarMeusHorarios(tx, d);
      return mostrarAcoes(h, agenda, d);
    }
    case 'acao': {
      if (um === 0) return sair([]);
      const h = (await horariosDoCliente(tx, d)).find((x) => x.id === agenda.remarcarId);
      if (!h) return sair(['Esse horário não está mais marcado.']);
      if (um === 2)
        return seguir({ ...agenda, passo: 'cancelar', erros: 0 }, [
          textoConfirmarCancelamento(h.texto, hoje),
        ]);
      if (um !== 1)
        return naoServiu(agenda, 'Responda 1 para remarcar, 2 para cancelar ou 0 para voltar.');
      // Remarcar: mesmos serviços e mesmo profissional; o cliente escolhe dia e horário.
      return irParaDias(
        tx,
        { ...agenda, servicoIds: h.servicoIds, profissionalId: h.profissionalId },
        d,
      );
    }
    case 'cancelar': {
      if (um === 2) return sair(['Combinado, seu horário continua marcado.']);
      if (um !== 1)
        return naoServiu(agenda, 'Responda 1 para cancelar ou 2 para manter o horário.');
      if (d.simulacao)
        return {
          respostas: ['(Simulação: nada foi gravado.) O horário seria cancelado.'],
          agenda: null,
          voltarAoMenu: false,
        };
      let liberado;
      try {
        liberado = await cancelarPeloCliente(tx, agenda.remarcarId!, 'WhatsApp');
      } catch (e) {
        if (e instanceof ErroAgenda) return sair([e.message]);
        throw e;
      }
      return {
        respostas: [
          'Pronto, horário cancelado. Quando quiser marcar de novo, é só responder AGENDAR.',
        ],
        agenda: null,
        voltarAoMenu: false,
        mudanca: { agendamentoId: agenda.remarcarId!, tipo: 'cancelado' },
        vaga: vagaDe(liberado.contaId, liberado),
      };
    }
    case 'servico': {
      if (um === 0) return sair([]);
      const validos =
        numeros.length > 0 && numeros.every((n) => n >= 1 && n <= agenda.opcoes.length);
      if (!validos)
        return naoServiu(agenda, 'Responda com o número do serviço (por exemplo: 1, ou 1 e 3).');
      return perguntarMaisServico(
        tx,
        { ...agenda, servicoIds: numeros.map((n) => agenda.opcoes[n - 1]!), erros: 0 },
        d,
        hoje,
      );
    }
    case 'mais_servico': {
      if (um === 0) return irParaProfissional(tx, { ...agenda, erros: 0 }, d);
      const validos =
        numeros.length > 0 && numeros.every((n) => n >= 1 && n <= agenda.opcoes.length);
      if (!validos)
        return naoServiu(
          agenda,
          'Responda o número de outro serviço, ou 0 para escolher o horário.',
        );
      return perguntarMaisServico(
        tx,
        {
          ...agenda,
          servicoIds: [
            ...new Set([...agenda.servicoIds, ...numeros.map((n) => agenda.opcoes[n - 1]!)]),
          ],
          erros: 0,
        },
        d,
        hoje,
      );
    }
    case 'pergunta': {
      const p = (await perguntasDaConta(tx)).perguntas.find((x) => x.id === agenda.opcoes[0]);
      let respostas = agenda.respostas ?? {};
      // Pergunta apagada pelo dono no meio da conversa: segue para a próxima.
      if (p) {
        const lida = lerRespostaAgenda(p, entrada ?? '');
        if ('erro' in lida) return naoServiu(agenda, lida.erro);
        respostas = { ...respostas, [p.id]: lida.valor };
      }
      const a: AgendaNaConversa = { ...agenda, respostas, erros: 0 };
      return a.escolha ? irParaConfirmar(tx, a, d) : irParaProfissional(tx, a, d);
    }
    case 'profissional': {
      if (um === null || um > agenda.opcoes.length)
        return naoServiu(
          agenda,
          'Responda com o número do profissional, ou 0 para sem preferência.',
        );
      return irParaDias(
        tx,
        { ...agenda, profissionalId: um === 0 ? null : agenda.opcoes[um - 1]! },
        d,
      );
    }
    case 'dia': {
      if (um === 0) return sair([]);
      // "hoje", "amanhã", "sexta", "05/12" valem como o número (testes de 01/12/2026).
      if (um === null) {
        const dito = lerDia(pedido, entrada ?? '', hoje);
        if (dito && agenda.opcoes.includes(dito)) return irParaHorarios(tx, agenda, d, dito, 0);
        // Fora da lista curta (só os próximos dias livres), mas dentro da janela: confere o dia.
        const limite = somarDias(hoje, d.regras.janelaDias);
        if (
          dito &&
          dito >= hoje &&
          dito <= limite &&
          (await horariosDoDia(tx, agenda, d, dito)).length
        )
          return irParaHorarios(tx, agenda, d, dito, 0);
        if (dito)
          return naoServiu(
            agenda,
            'Nesse dia não tenho horário. Responda com o número de um dos dias.',
          );
      }
      if (um === null || um > agenda.opcoes.length)
        return naoServiu(agenda, 'Responda com o número do dia.');
      return irParaHorarios(tx, agenda, d, agenda.opcoes[um - 1]!, 0);
    }
    case 'horario': {
      if (um === 0) return irParaDias(tx, agenda, d);
      if (agenda.temMais && um === agenda.opcoes.length + 1)
        return irParaHorarios(tx, agenda, d, agenda.dia!, agenda.pagina + 1);
      // "Nenhum serve": entra na lista de espera do dia; o bot avisa se vagar.
      if (!agenda.remarcarId && um === agenda.opcoes.length + (agenda.temMais ? 2 : 1)) {
        if (!d.simulacao) await entrarNaLista(tx, d, agenda, agenda.dia!, 0, 24 * 60, null);
        return sair([
          'Combinado! Se vagar um horário nesse dia, eu te aviso por aqui. Quem responder primeiro leva. 😉',
        ]);
      }
      // "17h", "às 15:30": a hora dita no lugar do número (testes de 01/12/2026).
      const minutoDito = lerHora(pedido, entrada ?? '');
      if (minutoDito !== null && (um === null || um > agenda.opcoes.length + 2))
        return horarioPedido(tx, agenda, d, agenda.dia!, minutoDito, '');
      if (um === null || um > agenda.opcoes.length)
        return naoServiu(agenda, 'Responda com o número do horário (ou 0 para outro dia).');
      const [inicio, profissionalId] = agenda.opcoes[um - 1]!.split('|') as [string, string];
      return irParaConfirmar(tx, { ...agenda, escolha: { inicio, profissionalId } }, d);
    }
    case 'confirmar': {
      // "sim", "ok", "confirmo" valem 1; "não", "cancela" valem 0 (cenários de 19/11/2026).
      const c = um ?? respostaSimNao(pedido);
      if (c === 0) return sair(['Tudo bem, não marquei nada.']);
      if (c === 2) return irParaHorarios(tx, agenda, d, agenda.dia!, 0);
      // Troca só o profissional: o serviço fica (lista do dono em 16/11).
      if (c === 3 && (await profissionaisDaUnidade(tx, d.unidadeId)).length > 1)
        return irParaProfissional(tx, { ...agenda, escolha: null, profissionalId: null }, d);
      if (c !== 1)
        return naoServiu(
          agenda,
          'Responda 1 para confirmar, 2 para outro horário, 3 para trocar o profissional ou 0 para cancelar.',
        );
      // "Sem preferência": confere e escolhe o profissional na hora de gravar. Se quem foi mostrado
      // acabou de ser ocupado e outro está livre no mesmo horário, o horário fica com ele.
      if (!agenda.remarcarId && agenda.profissionalId === null && !d.simulacao)
        agenda.escolha = (await outroLivreNoHorario(tx, agenda, d)).escolha;
      const r = await resumoDaEscolha(tx, agenda, d);
      if (d.simulacao)
        return {
          respostas: [
            `(Simulação: nada foi gravado.) O cliente receberia:\n\n${textoMarcado(r, d.barbearia)}`,
          ],
          agenda: null,
          voltarAoMenu: false,
        };
      try {
        // Ponto de salvamento: se o horário acabou de ser ocupado, o resto da transação segue.
        await tx.$executeRawUnsafe('SAVEPOINT agendar_bot');
        if (agenda.remarcarId) {
          const r2 = await remarcarPeloCliente(
            tx,
            agenda.remarcarId,
            new Date(agenda.escolha!.inicio),
            'WhatsApp',
            agenda.escolha!.profissionalId,
          );
          await tx.$executeRawUnsafe('RELEASE SAVEPOINT agendar_bot');
          return {
            respostas: [
              textoRemarcado(
                r,
                d.barbearia,
                await linkDoHorario(tx, d, agenda.remarcarId),
                d.regras.toleranciaAtrasoMin,
              ),
            ],
            agenda: null,
            voltarAoMenu: false,
            comandaId: r2.comandaId,
            agendamento: { id: agenda.remarcarId, inicio: agenda.escolha!.inicio },
            mudanca: { agendamentoId: agenda.remarcarId, tipo: 'remarcado' },
            vaga: vagaDe(r2.contaId, { ...r2.antes, unidadeId: r2.unidadeId }),
          };
        }
        // Para o "avisar se vagar antes": a grade que ele viu ao marcar e o primeiro horário do dia.
        const livresAntes = (await horariosDoDia(tx, agenda, d, agenda.dia!)).map((h) => h.inicio);
        const primeiroPossivel = await primeiroHorarioDoDia(tx, d, agenda, agenda.dia!);
        const criado = await criarAgendamentoNoBanco(tx, {
          unidadeId: d.unidadeId,
          profissionalId: agenda.escolha!.profissionalId,
          clienteId: d.clienteId,
          inicio: new Date(agenda.escolha!.inicio),
          servicoIds: agenda.servicoIds,
          origem: 'bot',
          criadoPorId: null,
          respostas: conferirRespostasAgenda(
            await perguntasDaConta(tx),
            agenda.servicoIds,
            agenda.respostas ?? {},
          ).respostas,
        });
        await guardarCanal(tx, d, 'conversa');
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT agendar_bot');
        const perguntar =
          !!primeiroPossivel &&
          deveOferecerAntecipar({
            livres: livresAntes,
            escolhido: agenda.escolha!.inicio,
            primeiroPossivel,
            jaNaLista: false,
          });
        // Sem a pergunta do "avisar se vagar antes", já pede o aniversário (se faltar).
        const perguntarAniversario = !perguntar && (await precisaAniversario(tx, d));
        return {
          respostas: [
            textoMarcado(
              r,
              d.barbearia,
              await linkDoHorario(tx, d, criado.agendamentoId),
              d.regras.toleranciaAtrasoMin,
              await linkDaFicha(tx, d, agenda.servicoIds),
            ),
            ...(perguntar ? [TEXTO_PERGUNTA_ANTECIPAR] : []),
            ...(perguntarAniversario ? [TEXTO_PERGUNTA_ANIVERSARIO] : []),
          ],
          agenda: perguntar
            ? {
                ...agenda,
                passo: 'antecipar',
                remarcarId: criado.agendamentoId,
                opcoes: [],
                erros: 0,
              }
            : perguntarAniversario
              ? { ...agenda, passo: 'aniversario', remarcarId: null, opcoes: [], erros: 0 }
              : null,
          voltarAoMenu: false,
          comandaId: criado.comandaId,
          agendamento: { id: criado.agendamentoId, inicio: agenda.escolha!.inicio },
          mudanca: { agendamentoId: criado.agendamentoId, tipo: 'novo' },
        };
      } catch (e) {
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT agendar_bot');
        const ocupado =
          (e instanceof ErroAgenda && e.codigo === 'conflito') ||
          (e as { code?: string }).code === 'P2010' ||
          /agendamento_sem_sobreposicao/.test(String((e as Error).message));
        if (!ocupado) throw e;
        return irParaHorarios(
          tx,
          { ...agenda, escolha: null },
          d,
          agenda.dia!,
          0,
          'Esse horário acabou de ser ocupado. 😕 Escolha outro:',
        );
      }
    }
  }
}

/** Minutos desde 00:00 em São Paulo (-03:00 fixo). */
function minutoLocal(d: Date): number {
  const l = new Date(d.getTime() - 3 * 3_600_000);
  return l.getUTCHours() * 60 + l.getUTCMinutes();
}

/** Lista de espera pela conversa (nenhum horário serviu, ou "avisar se vagar antes"). */
async function entrarNaLista(
  tx: Tx,
  d: DadosDaConversa,
  a: AgendaNaConversa,
  dia: string,
  deMin: number,
  ateMin: number,
  agendamentoId: string | null,
) {
  const ja = await tx.listaEspera.findFirst({
    where: {
      clienteId: d.clienteId,
      unidadeId: d.unidadeId,
      dia: new Date(`${dia}T00:00:00.000Z`),
      status: { in: ['aguardando', 'oferecido'] },
    },
  });
  if (ja) return ja;
  return tx.listaEspera.create({
    data: {
      unidadeId: d.unidadeId,
      clienteId: d.clienteId,
      profissionalId: a.profissionalId,
      servicoIds: a.servicoIds,
      dia: new Date(`${dia}T00:00:00.000Z`),
      deMin,
      ateMin: Math.max(deMin, ateMin),
      origem: agendamentoId ? 'antecipar' : 'bot',
      agendamentoId,
    },
  });
}

/** Primeiro horário possível do dia para quem o cliente escolheu (ou todos, sem preferência). */
async function primeiroHorarioDoDia(tx: Tx, d: DadosDaConversa, a: AgendaNaConversa, dia: string) {
  const profs = a.profissionalId
    ? [a.profissionalId]
    : (await tx.profissional.findMany({ where: { unidadeId: d.unidadeId, ativo: true } })).map(
        (p) => p.id,
      );
  return primeiroHorarioPossivel(tx, d.unidadeId, profs, dia, d.agora, d.regras.antecedenciaMin);
}

/**
 * "Quero cortar amanhã às 15h" (lista do dono em 16/11/2026): já com serviço, dia e hora, pula
 * direto para o que falta. Hora livre: vai para a confirmação. Ocupada: os livres mais perto
 * dela. Sem hora: os horários do dia. As mesmas travas do começo (faltas, horários demais) valem.
 */
/**
 * A hora pedida num dia: livre, vai direto para a confirmação; ocupada, os livres mais perto (do
 * pedido em frase e da hora escrita na lista de horários).
 */
async function horarioPedido(
  tx: Tx,
  base: AgendaNaConversa,
  d: DadosDaConversa,
  dia: string,
  minuto: number,
  prefixo: string,
): Promise<PassoDaAgenda> {
  const hoje = dataLocal(d.agora);
  const todos = await horariosDoDia(tx, base, d, dia);
  if (todos.length === 0) return irParaDias(tx, base, d, 'Esse dia acabou de lotar. 😕');
  const exato = todos.find((h) => minutoLocal(new Date(h.inicio)) === minuto);
  if (exato)
    return irParaConfirmar(
      tx,
      { ...base, dia, escolha: { inicio: exato.inicio, profissionalId: exato.profissionalId } },
      d,
    );
  // Ocupado: os horários livres mais perto do pedido, em ordem.
  const pertos = [...todos]
    .sort(
      (x, y) =>
        Math.abs(minutoLocal(new Date(x.inicio)) - minuto) -
        Math.abs(minutoLocal(new Date(y.inicio)) - minuto),
    )
    .slice(0, HORARIOS_POR_VEZ)
    .sort((x, y) => x.inicio.localeCompare(y.inicio));
  const prox: AgendaNaConversa = {
    ...base,
    passo: 'horario',
    dia,
    pagina: 0,
    erros: 0,
    opcoes: pertos.map((h) => `${h.inicio}|${h.profissionalId}`),
    temMais: false,
  };
  const pedida = `${Math.floor(minuto / 60)}h${minuto % 60 ? String(minuto % 60).padStart(2, '0') : ''}`;
  return seguir(prox, [
    `${prefixo}Às ${pedida} já está ocupado. Os horários livres mais perto:`,
    textoHorarios(
      rotuloDoDia(dia, hoje),
      pertos.map((h) => h.inicio),
      false,
      true,
    ),
  ]);
}

export async function agendarPeloPedido(
  tx: Tx,
  pedido: PedidoNatural,
  d: DadosDaConversa,
): Promise<PassoDaAgenda> {
  // O começo normal confere as travas; o canal do site não entra (o cliente já está conversando).
  const inicio = await passoDaAgenda(tx, null, null, {
    ...d,
    canalPreferido: 'conversa',
    tela: false,
  });
  if (!inicio.agenda) return inicio;
  const hoje = dataLocal(d.agora);
  const nomes = (await servicosParaAgendar(tx, d.unidadeId, hoje))
    .filter((s) => pedido.servicoIds.includes(s.id))
    .map((s) => s.nome);
  if (nomes.length === 0) return inicio;
  const base: AgendaNaConversa = {
    ...agendaNova(),
    servicoIds: pedido.servicoIds,
    profissionalId: null,
  };
  const anotado = `Anotei: ${nomes.join(' + ')}${pedido.dia ? `, ${rotuloDoDia(pedido.dia, hoje)}` : ''}.`;
  if (!pedido.dia || pedido.dia < hoje) return irParaDias(tx, base, d, anotado);
  const todos = await horariosDoDia(tx, base, d, pedido.dia);
  if (todos.length === 0)
    return irParaDias(tx, base, d, `${anotado} Nesse dia não tenho horário livre. Estes dias têm:`);
  if (pedido.minuto === null) {
    // "de tarde": abre na página do primeiro horário do período (testes de 01/12/2026).
    const desde = pedido.aPartirDe ?? 0;
    const i = todos.findIndex((h) => minutoLocal(new Date(h.inicio)) >= desde);
    const pagina = i <= 0 ? 0 : Math.floor(i / HORARIOS_POR_VEZ);
    return irParaHorarios(tx, base, d, pedido.dia, pagina, anotado);
  }
  return horarioPedido(tx, base, d, pedido.dia, pedido.minuto, `${anotado} `);
}
