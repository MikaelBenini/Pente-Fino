import { Inject, Injectable } from '@nestjs/common';
import {
  apagarConversaDoContato,
  janelaOficialAberta,
  conexaoDaLinha,
  TEXTO_FORA_DAS_24H,
  TEXTO_ESPERA_RESPOSTA,
  respostaEspera,
  json,
  NOME_PADRAO_CLIENTE,
  mensagensDoBot,
  origemDaConversa,
  carteiraDaConta,
  pessoasQueAtendem,
  trocarResponsavel,
  type Prisma,
} from '@pente-fino/db';
import {
  dataLocal,
  instanteLocal,
  metricasDoAtendimento,
  somarDias,
  type MetricasAtendimentoNaTela,
  descreverPedido,
  resumoDoAnuncio,
  preencher,
  rotuloOrigem,
  situacaoDaConversa,
  variantesTelefone,
  linhaDaConexao,
  type EstadoConversaRegistro,
  type SituacaoConversa,
  type ConversaResumo,
  type EnvioParaCliente,
  type ListaConversas,
  type MensagemDoCliente,
  type Papel,
  type SessaoBot,
  motivoDaFalha,
  podeEnviarNoInstagram,
  cabeTextoLivre,
  TEXTO_SEM_ENVIO_INSTAGRAM,
  type VincularConversaEntrada,
  recursoDaConta,
  textoRecursoBloqueado,
  directEmConversas,
  lerLugarDirect,
  lerModoBotInstagram,
  lerModoEtiqueta,
  podeNaUnidade,
  primeiroNome,
  unidadesPermitidas,
  temAlgumPapel,
  ORIGENS_RESPONSAVEL,
  type CarteiraConta,
  type CarteiraEntrada,
  type CarteiraNaTela,
  type TrocaDeResponsavel,
} from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade, filtroUnidade } from '../comum/escopo.js';
import { Filas } from '../filas/filas.module.js';
import { PlanoGuard } from '../assinatura/plano.guard.js';

type Tx = Prisma.TransactionClient;

/** Quem vê e responde as conversas do bot: a recepção, e dono e gestor junto. */
export const QUEM_CONVERSA: readonly Papel[] = ['dono', 'gestor', 'recepcao'];
/** Com a divisão das conversas (ADR 0040), quem vê todas e passa para alguém. */
const GESTAO_CONVERSA: readonly Papel[] = ['dono', 'gestor'];
/** Quem passa pela guarda das rotas de conversa; o serviço confere o resto (ADR 0040). */
export const QUEM_PODE_CONVERSAR: readonly Papel[] = [...QUEM_CONVERSA, 'profissional'];
const LIMITE_LISTA = 60;

function lerSessao(valor: unknown): SessaoBot {
  const s = (valor ?? {}) as Partial<SessaoBot>;
  return {
    caminho: Array.isArray(s.caminho) ? s.caminho : [],
    ultimaEm: s.ultimaEm ?? new Date(0).toISOString(),
    comAtendente: s.comAtendente === true,
    erros: s.erros ?? 0,
  };
}

/**
 * Tela Conversas: o número que pediu atendente entra na fila da unidade; a equipe responde
 * pelo painel (o bot fica quieto) e devolve ao bot quando termina. As mensagens saem pela
 * mesma fila do worker que espaça as respostas do bot.
 */
/** Números do atendimento: dono e gestor. */
const QUEM_VE_METRICAS: readonly Papel[] = ['dono', 'gestor'];

@Injectable()
export class ConversasService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(Filas) private readonly filas: Filas,
    @Inject(PlanoGuard) private readonly planos: PlanoGuard,
  ) {}

  /**
   * Números do atendimento no período (o agente de WhatsApp como produto, 18/12/2026): conversas,
   * novos, o que o bot resolveu, pedidos da equipe e o tempo até a primeira resposta, por pessoa.
   */
  async metricas(d: {
    de: string;
    ate: string;
    unidadeId?: string;
  }): Promise<MetricasAtendimentoNaTela> {
    if (d.unidadeId) exigirUnidade(d.unidadeId, QUEM_VE_METRICAS);
    const inicio = instanteLocal(d.de, 0);
    const fim = instanteLocal(somarDias(d.ate, 1), 0);
    return this.banco.daConta(async (tx) => {
      const ondeUnidade = d.unidadeId
        ? { unidadeId: d.unidadeId }
        : filtroUnidade(QUEM_VE_METRICAS);
      const mensagens = await tx.mensagem.findMany({
        where: { ...ondeUnidade, criadoEm: { gte: inicio, lt: fim } },
        select: { telefone: true, direcao: true, criadoEm: true, autorId: true, peloCelular: true },
      });
      const eventos = await tx.botSessaoEvento.findMany({
        where: { ...ondeUnidade, para: 'aguardando', criadoEm: { gte: inicio, lt: fim } },
        select: { para: true, criadoEm: true, sessao: { select: { telefone: true } } },
      });
      const telefones = [
        ...new Set(mensagens.filter((m) => m.direcao === 'entrada').map((m) => m.telefone)),
      ];
      const antigos = new Set(
        (
          await tx.mensagem.groupBy({
            by: ['telefone'],
            where: {
              ...ondeUnidade,
              telefone: { in: telefones },
              direcao: 'entrada',
              criadoEm: { lt: inicio },
            },
          })
        ).map((g) => g.telefone),
      );
      const r = metricasDoAtendimento(
        mensagens,
        eventos.map((e) => ({ telefone: e.sessao.telefone, para: e.para, criadoEm: e.criadoEm })),
        new Set(telefones.filter((t) => !antigos.has(t))),
      );
      const ids = r.porPessoa.flatMap((p) => (p.usuarioId ? [p.usuarioId] : []));
      const nomes = new Map(
        (
          await tx.usuario.findMany({
            where: { id: { in: ids } },
            select: { id: true, nome: true },
          })
        ).map((u) => [u.id, u.nome]),
      );
      return {
        ...r,
        porPessoa: r.porPessoa.map((p) => ({
          ...p,
          nome: p.usuarioId ? (nomes.get(p.usuarioId) ?? 'Alguém que saiu') : 'Pelo celular',
        })),
      };
    });
  }

  /**
   * Conversas da tela Conversas ou, com `canal: 'instagram'`, só o Direct (aba Instagram). Na
   * tela Conversas o Direct entra só se o dono não escolheu vê-lo apenas na aba Instagram.
   */
  async listar(
    unidadeId: string | undefined,
    canal?: 'instagram',
    numero?: string,
  ): Promise<ListaConversas> {
    const plano = await this.planos.plano(Contexto.usuario().contaId);
    const temBot = recursoDaConta(plano, 'bot');
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirst({ select: { instagramDirectEm: true } });
      const doCanal =
        canal === 'instagram'
          ? { canal: 'instagram' }
          : directEmConversas(lerLugarDirect(conta?.instagramDirectEm))
            ? {}
            : { canal: 'whatsapp' };
      // Carteira de clientes (ADR 0040): quem atende vê só as suas; dono e gestor, todas.
      const al = await this.alcance(tx);
      if (unidadeId) exigirUnidade(unidadeId, al.aceitos);
      else if (!temAlgumPapel(Contexto.usuario().papeis, al.aceitos)) throw Erros.semPermissao();
      const visivel = this.filtroVisivel(al.carteira);
      // Só um número (ADR 0042): a conversa é da unidade e da linha dele, no WhatsApp.
      const doNumero = numero
        ? await tx.botConexao.findFirst({
            where: {
              id: numero,
              ...(unidadeId ? { unidadeId } : filtroUnidade(al.aceitos)),
            },
            select: { id: true, unidadeId: true, unidadePrincipalId: true },
          })
        : null;
      if (numero && !doNumero) throw Erros.naoEncontrado('Número não encontrado.');
      const escopo = {
        ...(unidadeId ? { unidadeId } : filtroUnidade(al.aceitos)),
        ...doCanal,
        ...visivel,
        ...(doNumero
          ? {
              unidadeId: doNumero.unidadeId,
              linha: linhaDaConexao(doNumero),
              canal: 'whatsapp',
            }
          : {}),
      };
      const [aguardando, primeiro, recentes, conexoes] = await Promise.all([
        tx.botSessao.count({
          where: {
            ...filtroUnidade(al.aceitos),
            ...doCanal,
            ...visivel,
            atendenteDesde: { not: null },
          },
        }),
        tx.botSessao.findMany({
          where: { ...escopo, atendenteDesde: { not: null } },
          orderBy: { atendenteDesde: 'asc' },
          include: {
            cliente: { select: { nome: true } },
            responsavel: { select: { id: true, nome: true } },
          },
        }),
        tx.botSessao.findMany({
          where: { ...escopo, atendenteDesde: null },
          orderBy: { atualizadoEm: 'desc' },
          take: LIMITE_LISTA,
          include: {
            cliente: { select: { nome: true } },
            responsavel: { select: { id: true, nome: true } },
          },
        }),
        tx.botConexao.findMany({
          where: unidadeId ? { unidadeId } : filtroUnidade(al.aceitos),
          select: {
            id: true,
            nome: true,
            unidadeId: true,
            unidadePrincipalId: true,
            status: true,
            provedor: true,
            criadoEm: true,
          },
          orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
        }),
      ]);
      const instagrams = await tx.instagramConexao.findMany({
        where: {
          ...(unidadeId ? { unidadeId } : filtroUnidade(al.aceitos)),
          status: 'conectado',
        },
        select: { unidadeId: true, botModo: true },
      });
      // Bot só para uma etiqueta (ADR 0028): quem não a tem aparece marcado na lista.
      const limitadas = new Map(
        (
          await tx.unidade.findMany({
            where: { botEtiquetaId: { not: null } },
            select: {
              id: true,
              botEtiquetaModo: true,
              botEtiqueta: { select: { id: true, nome: true } },
            },
          })
        ).map((u) => [u.id, { ...u.botEtiqueta!, modo: lerModoEtiqueta(u.botEtiquetaModo) }]),
      );
      const comInstagram = new Set(instagrams.map((c) => c.unidadeId));
      const botNoDirect = new Map(
        instagrams.map((c) => [c.unidadeId, temBot ? lerModoBotInstagram(c.botModo) : 'desligado']),
      );
      const achadas = [...primeiro, ...recentes];
      const marcados = new Set(
        limitadas.size
          ? (
              await tx.clienteEtiqueta.findMany({
                where: {
                  etiquetaId: { in: [...limitadas.values()].map((e) => e.id) },
                  clienteId: { in: achadas.flatMap((s) => s.clienteId ?? []) },
                },
                select: { clienteId: true, etiquetaId: true },
              })
            ).map((x) => `${x.clienteId}:${x.etiquetaId}`)
          : [],
      );
      // Contato pessoal (ADR 0029) não aparece, a não ser que esteja com a equipe.
      const sessoes = achadas.filter((s) => {
        const e = s.canal === 'whatsapp' ? limitadas.get(s.unidadeId) : undefined;
        return !(
          e?.modo === 'exceto' &&
          marcados.has(`${s.clienteId}:${e.id}`) &&
          !s.atendenteDesde &&
          !lerSessao(s.sessao).comAtendente
        );
      });
      const ultimas = sessoes.length
        ? await tx.mensagem.findMany({
            where: {
              OR: sessoes.map((s) => ({
                unidadeId: s.unidadeId,
                linha: s.linha,
                telefone: s.telefone,
              })),
            },
            orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
            distinct: ['unidadeId', 'linha', 'telefone'],
            select: {
              unidadeId: true,
              linha: true,
              telefone: true,
              texto: true,
              direcao: true,
              criadoEm: true,
            },
          })
        : [];
      // Cada número da unidade é uma linha de conversa (ADR 0042): conectado é o da linha.
      const daConversa = (x: { unidadeId: string; linha: string; telefone: string }) =>
        `${x.unidadeId}:${x.linha}:${x.telefone}`;
      const conectadas = new Set(
        conexoes
          .filter((c) => c.status === 'conectado')
          .map((c) => `${c.unidadeId}:${linhaDaConexao(c)}`),
      );
      const ultimaDe = new Map(ultimas.map((m) => [daConversa(m), m]));
      // A última resposta da equipe (pelo painel, com o nome, ou pelo celular) de cada conversa.
      const respostas = sessoes.length
        ? await tx.mensagem.findMany({
            where: {
              direcao: 'saida',
              OR: [{ autorId: { not: null } }, { peloCelular: true }],
              AND: [
                {
                  OR: sessoes.map((s) => ({
                    unidadeId: s.unidadeId,
                    linha: s.linha,
                    telefone: s.telefone,
                  })),
                },
              ],
            },
            orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
            distinct: ['unidadeId', 'linha', 'telefone'],
            select: {
              unidadeId: true,
              linha: true,
              telefone: true,
              criadoEm: true,
              peloCelular: true,
              autor: { select: { nome: true } },
            },
          })
        : [];
      const respostaDe = new Map(respostas.map((m) => [daConversa(m), m]));
      // Instagram (ADR 0026): a última mensagem do cliente decide se a equipe ainda responde.
      // Na API oficial do WhatsApp (ADR 0038) é igual, e só conta o que chegou depois de conectar.
      // Cada número tem a sua ligação com a Meta (ADR 0042): a chave é a unidade e a linha.
      const oficiais = new Map(
        (
          await tx.whatsappOficial.findMany({
            select: {
              unidadeId: true,
              criadoEm: true,
              modelos: true,
              conexao: { select: { id: true, unidadePrincipalId: true } },
            },
          })
        ).map((o) => [`${o.unidadeId}:${o.conexao.unidadePrincipalId ? '' : o.conexao.id}`, o]),
      );
      const doDirect = sessoes.filter(
        (s) => s.canal === 'instagram' || oficiais.has(`${s.unidadeId}:${s.linha}`),
      );
      const entradasDirect = doDirect.length
        ? await tx.mensagem.findMany({
            where: {
              direcao: 'entrada',
              OR: doDirect.map((s) => ({
                unidadeId: s.unidadeId,
                linha: s.linha,
                telefone: s.telefone,
              })),
            },
            orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
            distinct: ['unidadeId', 'linha', 'telefone'],
            select: {
              unidadeId: true,
              linha: true,
              telefone: true,
              enviadaEm: true,
              criadoEm: true,
            },
          })
        : [];
      const entradaDe = new Map(
        entradasDirect.map((m) => [daConversa(m), m.enviadaEm ?? m.criadoEm]),
      );
      const agora = new Date();
      // A última mudança de estado de cada conversa: por que o bot parou (testes de 19/11).
      const estados = sessoes.length
        ? await tx.botSessaoEvento.findMany({
            where: { sessaoId: { in: sessoes.map((s) => s.id) } },
            orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
            distinct: ['sessaoId'],
            select: {
              sessaoId: true,
              criadoEm: true,
              origem: true,
              autor: { select: { nome: true } },
            },
          })
        : [];
      const estadoDe = new Map(estados.map((e) => [e.sessaoId, e]));
      // O que cada cliente já tinha escolhido no bot antes de pedir atendente.
      const pedidos = sessoes.map((s) => lerSessao(s.sessao).pedido).filter((p) => !!p);
      const ids = [
        ...new Set(
          pedidos.flatMap((p) => [
            ...p!.servicoIds,
            ...(p!.escolha ? [p!.escolha.profissionalId] : []),
            ...(p!.profissionalId ? [p!.profissionalId] : []),
          ]),
        ),
      ];
      const nomes = new Map<string, string>();
      if (ids.length) {
        for (const sv of await tx.servico.findMany({
          where: { id: { in: ids } },
          select: { id: true, nome: true },
        }))
          nomes.set(sv.id, sv.nome);
        for (const p of await tx.profissional.findMany({
          where: { id: { in: ids } },
          select: { id: true, usuario: { select: { nome: true } } },
        }))
          nomes.set(p.id, p.usuario.nome.trim().split(/\s+/)[0]!);
      }
      // Quem é o cliente (08/12/2026): atendimentos (comanda fechada com serviço), o último, o
      // próximo horário e a primeira conversa do número na unidade.
      const clienteIds = [...new Set(sessoes.flatMap((s) => (s.clienteId ? [s.clienteId] : [])))];
      const atendido = {
        clienteId: { in: clienteIds },
        status: 'fechada' as const,
        itens: { some: { tipo: 'servico' as const } },
      };
      // Quantos atendimentos e a data do último, agrupados no banco (revisão de 08/12/2026: o
      // distinct do Prisma trazia todas as comandas de cada cliente para a memória).
      const [contagens, proximos, primeiras] = await Promise.all([
        clienteIds.length
          ? tx.comanda.groupBy({
              by: ['clienteId'],
              where: atendido,
              _count: { _all: true },
              _max: { fechadaEm: true },
            })
          : [],
        clienteIds.length
          ? tx.agendamento.findMany({
              where: {
                clienteId: { in: clienteIds },
                status: { in: ['agendado', 'confirmado'] },
                inicio: { gte: new Date() },
              },
              orderBy: { inicio: 'asc' },
              distinct: ['clienteId'],
              select: { clienteId: true, inicio: true },
            })
          : [],
        sessoes.length
          ? tx.mensagem.groupBy({
              by: ['unidadeId', 'telefone'],
              where: { OR: sessoes.map((s) => ({ unidadeId: s.unidadeId, telefone: s.telefone })) },
              _min: { criadoEm: true },
            })
          : [],
      ]);
      // Só a última comanda de cada cliente, com os serviços.
      const comUltima = contagens.filter((c) => c.clienteId && c._max.fechadaEm);
      const ultimosAtend = comUltima.length
        ? await tx.comanda.findMany({
            where: {
              ...atendido,
              OR: comUltima.map((c) => ({ clienteId: c.clienteId, fechadaEm: c._max.fechadaEm })),
            },
            orderBy: [{ fechadaEm: 'desc' }, { id: 'desc' }],
            select: {
              clienteId: true,
              fechadaEm: true,
              itens: {
                where: { tipo: 'servico' },
                select: { descricao: true, servico: { select: { nome: true } } },
              },
            },
          })
        : [];
      const contagemDe = new Map(contagens.map((c) => [c.clienteId, c._count._all]));
      const ultimoDe = new Map<string | null, (typeof ultimosAtend)[number]>();
      for (const c of ultimosAtend) if (!ultimoDe.has(c.clienteId)) ultimoDe.set(c.clienteId, c);
      const proximoDe = new Map(proximos.map((a) => [a.clienteId, a.inicio]));
      const primeiraDe = new Map(
        primeiras.map((m) => [`${m.unidadeId}:${m.telefone}`, m._min.criadoEm]),
      );
      const historicoDe = (s: (typeof sessoes)[number]): ConversaResumo['historico'] => {
        const u = s.clienteId ? ultimoDe.get(s.clienteId) : undefined;
        return {
          atendimentos: (s.clienteId && contagemDe.get(s.clienteId)) || 0,
          ultimo: u?.fechadaEm
            ? {
                em: u.fechadaEm.toISOString(),
                servicos: [
                  ...new Set(
                    u.itens.map((i) => i.servico?.nome ?? i.descricao ?? '').filter(Boolean),
                  ),
                ],
              }
            : null,
          proximo: (s.clienteId && proximoDe.get(s.clienteId)?.toISOString()) || null,
          // A primeira conversa com a unidade, em qualquer número.
          primeiraConversa: primeiraDe.get(`${s.unidadeId}:${s.telefone}`)?.toISOString() ?? null,
        };
      };
      // Vários números na unidade (ADR 0042): o nome do número aparece na conversa e no filtro.
      const porUnidade = new Map<string, number>();
      for (const c of conexoes) porUnidade.set(c.unidadeId, (porUnidade.get(c.unidadeId) ?? 0) + 1);
      const variosNumeros = conexoes.filter((c) => (porUnidade.get(c.unidadeId) ?? 0) > 1);
      const numeroDaLinha = new Map(
        variosNumeros.map((c) => [`${c.unidadeId}:${linhaDaConexao(c)}`, c]),
      );
      const hoje = dataLocal(new Date());
      const conversas: ConversaResumo[] = sessoes.map((s) => {
        const sessao = lerSessao(s.sessao);
        const m = ultimaDe.get(daConversa(s));
        return {
          id: s.id,
          unidadeId: s.unidadeId,
          telefone: s.telefone,
          canal: s.canal === 'instagram' ? 'instagram' : 'whatsapp',
          contatoNome: s.contatoNome,
          instagram:
            s.canal === 'instagram'
              ? (() => {
                  const r = podeEnviarNoInstagram({
                    ultimaDoCliente: entradaDe.get(daConversa(s)) ?? null,
                    agora,
                    quem: 'equipe',
                  });
                  return {
                    podeResponder: r.pode,
                    motivo: r.pode ? null : TEXTO_SEM_ENVIO_INSTAGRAM[r.motivo],
                    botModo: botNoDirect.get(s.unidadeId) ?? 'desligado',
                  };
                })()
              : null,
          ...(() => {
            const o =
              s.canal === 'whatsapp' ? oficiais.get(`${s.unidadeId}:${s.linha}`) : undefined;
            if (!o) return { foraDaJanela: null, aguardaResposta: null };
            const ultima = entradaDe.get(daConversa(s)) ?? null;
            if (ultima && ultima >= o.criadoEm && cabeTextoLivre(ultima, agora))
              return { foraDaJanela: null, aguardaResposta: null };
            // Com o aviso aprovado, a resposta espera o cliente (pedido do dono em 15/12/2026).
            return respostaEspera(o.modelos)
              ? { foraDaJanela: null, aguardaResposta: TEXTO_ESPERA_RESPOSTA }
              : { foraDaJanela: TEXTO_FORA_DAS_24H, aguardaResposta: null };
          })(),
          semEtiqueta: (() => {
            const e = s.canal === 'whatsapp' ? limitadas.get(s.unidadeId) : undefined;
            return e?.modo === 'so' && !marcados.has(`${s.clienteId}:${e.id}`)
              ? { id: e.id, nome: e.nome }
              : null;
          })(),
          etiquetaPessoal: (() => {
            const e = s.canal === 'whatsapp' ? limitadas.get(s.unidadeId) : undefined;
            return e?.modo === 'exceto' ? { id: e.id, nome: e.nome } : null;
          })(),
          clienteId: s.clienteId,
          cliente: s.cliente?.nome ?? null,
          situacao: s.atendenteDesde ? 'aguardando' : sessao.comAtendente ? 'atendimento' : 'bot',
          aguardandoDesde: s.atendenteDesde?.toISOString() ?? null,
          conectado:
            s.canal === 'instagram'
              ? comInstagram.has(s.unidadeId)
              : conectadas.has(`${s.unidadeId}:${s.linha}`),
          ultimaMensagem: m
            ? { texto: m.texto, direcao: m.direcao, criadoEm: m.criadoEm.toISOString() }
            : null,
          atualizadoEm: s.atualizadoEm.toISOString(),
          pedido: !sessao.comAtendente
            ? null
            : sessao.respostasAnuncio
              ? resumoDoAnuncio(sessao.respostasAnuncio)
              : sessao.pedido
                ? descreverPedido(sessao.pedido, nomes, hoje)
                : null,
          equipe: (() => {
            const e = respostaDe.get(daConversa(s));
            if (!e) return null;
            return {
              quem: e.peloCelular ? null : (e.autor?.nome.trim().split(/\s+/)[0] ?? null),
              peloCelular: e.peloCelular,
              em: e.criadoEm.toISOString(),
            };
          })(),
          pedidoDados:
            sessao.comAtendente && sessao.pedido
              ? {
                  servicoIds: sessao.pedido.servicoIds,
                  profissionalId:
                    sessao.pedido.escolha?.profissionalId ?? sessao.pedido.profissionalId,
                  dia: sessao.pedido.escolha
                    ? dataLocal(new Date(sessao.pedido.escolha.inicio))
                    : sessao.pedido.dia,
                  inicio: sessao.pedido.escolha?.inicio ?? null,
                }
              : null,
          anuncio: s.anuncioEm
            ? { desde: s.anuncioEm.toISOString(), titulo: s.anuncioTitulo }
            : null,
          ultimoEstado: (() => {
            const e = estadoDe.get(s.id);
            return e
              ? {
                  em: e.criadoEm.toISOString(),
                  origem: e.origem,
                  origemTexto: rotuloOrigem(e.origem),
                  quem: e.autor?.nome.trim().split(/\s+/)[0] ?? null,
                }
              : null;
          })(),
          historico: historicoDe(s),
          responsavel: s.responsavel
            ? { id: s.responsavel.id, nome: primeiroNome(s.responsavel.nome) }
            : null,
          numero: (() => {
            const n =
              s.canal === 'whatsapp' ? numeroDaLinha.get(`${s.unidadeId}:${s.linha}`) : undefined;
            return n ? { id: n.id, nome: n.nome } : null;
          })(),
        };
      });
      return {
        conversas,
        // O principal primeiro em cada unidade; os outros na ordem em que entraram.
        numeros: [...variosNumeros]
          .sort((a, b) => Number(!!b.unidadePrincipalId) - Number(!!a.unidadePrincipalId))
          .map((c) => ({
            id: c.id,
            unidadeId: c.unidadeId,
            nome: c.nome,
            principal: c.unidadePrincipalId !== null,
          })),
        aguardando,
        conectado: conectadas.size > 0,
        // Direct só na aba Instagram: a tela Conversas fica só com o WhatsApp.
        instagram: comInstagram.size > 0 && doCanal.canal !== 'whatsapp',
        ...(al.carteira.ligada
          ? {
              carteira: {
                ligada: true,
                veTodas: unidadeId
                  ? this.vePorInteiro(al.carteira, unidadeId)
                  : Object.keys(visivel).length === 0,
                pessoas: (
                  await tx.usuario.findMany({
                    where: { ativo: true, atendeConversas: true },
                    select: { id: true, nome: true },
                    orderBy: { nome: 'asc' },
                  })
                ).map((p) => ({ id: p.id, nome: p.nome })),
              },
            }
          : {}),
      };
    });
  }

  private async sessao(tx: Tx, id: string) {
    const s = await tx.botSessao.findUnique({
      where: { id },
      include: {
        cliente: { select: { nome: true } },
        unidade: { include: { instagramConexao: true } },
      },
    });
    if (!s) throw Erros.naoEncontrado('Conversa não encontrada.');
    const al = await this.alcance(tx);
    exigirUnidade(s.unidadeId, al.aceitos);
    // Carteira (ADR 0040): conversa de outra pessoa não abre para quem só vê as suas.
    if (!this.vePorInteiro(al.carteira, s.unidadeId) && s.responsavelId !== Contexto.usuario().id)
      throw Erros.semPermissao('Esta conversa é de outra pessoa da equipe.');
    return s;
  }

  /**
   * Quem conversa (ADR 0040): sem a divisão, dono, gestor e recepção; com ela, também quem o
   * dono marcou para atender (qualquer papel, inclusive o profissional).
   */
  private async alcance(
    tx: Tx,
  ): Promise<{ carteira: CarteiraConta; aceitos: readonly Papel[]; atende: boolean }> {
    // A rota aceita também o profissional (quem atende, com a divisão ligada): a guarda deixa
    // passar sem reler os papéis. Relê aqui, como ela faz, para o papel dado agora valer na hora.
    const eu = Contexto.usuario();
    if (!eu.suporte) {
      const atuais = await tx.papelUsuario.findMany({
        where: { usuarioId: eu.id, usuario: { ativo: true } },
        select: { papel: true, unidadeId: true },
      });
      eu.papeis = atuais.map((p) => ({ papel: p.papel as Papel, unidadeId: p.unidadeId }));
    }
    const carteira = await carteiraDaConta(tx);
    if (!carteira.ligada) return { carteira, aceitos: QUEM_CONVERSA, atende: false };
    const u = await tx.usuario.findUnique({
      where: { id: Contexto.usuario().id },
      select: { atendeConversas: true },
    });
    const atende = u?.atendeConversas === true;
    return {
      carteira,
      aceitos: atende ? [...QUEM_CONVERSA, 'profissional'] : QUEM_CONVERSA,
      atende,
    };
  }

  /** Dono e gestor da unidade (ou a divisão desligada): vê todas as conversas dela. */
  private vePorInteiro(carteira: CarteiraConta, unidadeId: string): boolean {
    return !carteira.ligada || podeNaUnidade(Contexto.usuario().papeis, unidadeId, GESTAO_CONVERSA);
  }

  /** O filtro da lista: com a divisão, as unidades onde é gestão, mais as conversas suas. */
  private filtroVisivel(carteira: CarteiraConta): Prisma.BotSessaoWhereInput {
    if (!carteira.ligada) return {};
    const gestao = unidadesPermitidas(Contexto.usuario().papeis, GESTAO_CONVERSA);
    if (gestao === 'todas') return {};
    return {
      OR: [
        ...(gestao.length ? [{ unidadeId: { in: gestao } }] : []),
        { responsavelId: Contexto.usuario().id },
      ],
    };
  }

  /**
   * Passar a conversa para alguém (ADR 0040). Dono e gestor passam qualquer uma (ou tiram o
   * responsável); quem atende passa as suas para outra pessoa.
   */
  async passar(id: string, usuarioId: string | null): Promise<{ ok: true }> {
    await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      const al = await this.alcance(tx);
      if (!al.carteira.ligada)
        throw Erros.conflito('Ligue "Dividir as conversas" para escolher quem atende.');
      const gestao = this.vePorInteiro(al.carteira, s.unidadeId);
      if (!gestao && (s.responsavelId !== Contexto.usuario().id || usuarioId === null))
        throw Erros.semPermissao('Só o dono ou o gestor passa conversas de outra pessoa.');
      if (usuarioId && !(await pessoasQueAtendem(tx, s.unidadeId)).some((p) => p.id === usuarioId))
        throw Erros.conflito('Essa pessoa não atende conversas nesta unidade.');
      await trocarResponsavel(tx, {
        sessaoId: s.id,
        clienteId: s.clienteId,
        de: s.responsavelId,
        para: usuarioId,
        autorId: Contexto.usuario().id,
        origem: 'painel',
      });
    });
    return { ok: true };
  }

  /** Quem atendeu a conversa ao longo do tempo (ADR 0040), das mais novas. */
  async trocas(id: string): Promise<TrocaDeResponsavel[]> {
    return this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      const ts = await tx.botSessaoResponsavel.findMany({
        where: { sessaoId: s.id },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: 50,
        include: {
          de: { select: { nome: true } },
          para: { select: { nome: true } },
          autor: { select: { nome: true } },
        },
      });
      return ts.map((t) => ({
        id: t.id,
        em: t.criadoEm.toISOString(),
        de: t.de ? primeiroNome(t.de.nome) : null,
        para: t.para ? primeiroNome(t.para.nome) : null,
        quem: t.autor ? primeiroNome(t.autor.nome) : null,
        origem: t.origem,
        origemTexto: ORIGENS_RESPONSAVEL[t.origem as keyof typeof ORIGENS_RESPONSAVEL] ?? t.origem,
      }));
    });
  }

  /** "Dividir as conversas": a escolha da conta e quem atende (dono e gestor veem). */
  async carteira(): Promise<CarteiraNaTela> {
    return this.banco.daConta(async (tx) => {
      const carteira = await carteiraDaConta(tx);
      const usuarios = await tx.usuario.findMany({
        where: { ativo: true },
        select: {
          id: true,
          nome: true,
          atendeConversas: true,
          papeis: { select: { papel: true } },
          _count: { select: { clientesResponsavel: true } },
        },
        orderBy: { nome: 'asc' },
      });
      return {
        carteira,
        pessoas: usuarios.map((u) => ({
          id: u.id,
          nome: u.nome,
          papeis: [...new Set(u.papeis.map((p) => p.papel))],
          atende: u.atendeConversas,
          clientes: u._count.clientesResponsavel,
        })),
      };
    });
  }

  async salvarCarteira(d: CarteiraEntrada): Promise<CarteiraNaTela> {
    await this.banco.daConta(async (tx) => {
      const antes = await carteiraDaConta(tx);
      await tx.conta.updateMany({ data: { carteira: json(d) } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: Contexto.usuario().contaId,
        acao: 'carteira',
        antes,
        depois: d,
      });
    });
    return this.carteira();
  }

  async marcarQuemAtende(usuarioId: string, atende: boolean): Promise<CarteiraNaTela> {
    await this.banco.daConta(async (tx) => {
      const u = await tx.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
      if (!u) throw Erros.naoEncontrado('Pessoa não encontrada.');
      await tx.usuario.update({ where: { id: usuarioId }, data: { atendeConversas: atende } });
      await auditar(tx, {
        entidade: 'usuario',
        entidadeId: usuarioId,
        acao: 'atende_conversas',
        depois: { atende },
      });
    });
    return this.carteira();
  }

  async mensagens(id: string): Promise<MensagemDoCliente[]> {
    return this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      const ms = await tx.mensagem.findMany({
        where: {
          unidadeId: s.unidadeId,
          // Cada número da unidade tem a sua conversa (ADR 0042).
          linha: s.linha,
          // No Instagram o contato é "ig:<id>" (não é telefone: sem variantes).
          telefone: { in: s.canal === 'instagram' ? [s.telefone] : variantesTelefone(s.telefone) },
        },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: 200,
      });
      return ms.reverse().map((m) => ({
        id: m.id,
        direcao: m.direcao,
        texto: m.texto,
        status: m.status,
        motivo: m.status === 'falhou' || m.status === 'descartada' ? motivoDaFalha(m.erro) : null,
        daEquipe: m.autorId !== null || m.peloCelular,
        unidade: s.unidade.nome,
        criadoEm: m.criadoEm.toISOString(),
      }));
    });
  }

  /** Responde pelo painel: a equipe assume a conversa e o bot fica quieto. */
  async responder(id: string, texto: string): Promise<{ id: string }> {
    const r = await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      await this.conferirRecursoDoCanal(s.canal);
      if (s.canal === 'instagram')
        return {
          canal: 'instagram' as const,
          mensagemId: await this.responderNoDirect(tx, s, texto),
        };
      // Responde pelo número em que o cliente escreveu (ADR 0042).
      const conexao = await conexaoDaLinha(tx, s.unidadeId, s.linha);
      if (conexao?.status !== 'conectado')
        throw Erros.conflito(
          s.linha === ''
            ? 'O WhatsApp desta unidade está desconectado. Reconecte na tela Bot para responder.'
            : `O número ${conexao?.nome ?? 'desta conversa'} está desconectado. Reconecte na tela Bot para responder.`,
        );
      await this.conferirJanelaOficial(tx, s.unidadeId, s.linha, s.telefone);
      const sessao = lerSessao(s.sessao);
      await origemDaConversa(tx, 'painel_respondeu', Contexto.usuario().id);
      await tx.botSessao.update({
        where: { id },
        // O tempo para voltar ao bot conta a partir da resposta da equipe (revisão de 08/12/2026).
        data: {
          sessao: json({
            ...sessao,
            comAtendente: true,
            erros: 0,
            ultimaEm: new Date().toISOString(),
          }),
          atendenteDesde: null,
        },
      });
      const m = await this.gravarSaida(tx, s, texto);
      return {
        canal: 'whatsapp' as const,
        contaId: s.contaId,
        instancia: conexao.instancia,
        mensagemId: m,
      };
    });
    if (r.canal === 'instagram') {
      await this.filas.instagramSaida.add(
        'responder',
        { contaId: Contexto.usuario().contaId, mensagemId: r.mensagemId },
        { jobId: `ig_${r.mensagemId}` },
      );
      return { id: r.mensagemId };
    }
    await this.enfileirar(r.contaId, r.instancia, [r.mensagemId]);
    return { id: r.mensagemId };
  }

  /**
   * Instagram (ADR 0026): a regra da Meta antes de aceitar (o worker confere de novo na hora de
   * mandar). Ninguém escreve primeiro; a equipe só até 24 horas da última mensagem do cliente.
   */
  private async responderNoDirect(
    tx: Tx,
    s: Awaited<ReturnType<ConversasService['sessao']>>,
    texto: string,
  ): Promise<string> {
    if (s.unidade.instagramConexao?.status !== 'conectado')
      throw Erros.conflito(
        'O Instagram desta unidade está desconectado. Conecte de novo em Configurações → Instagram.',
      );
    const ultima = await tx.mensagem.findFirst({
      where: { unidadeId: s.unidadeId, telefone: s.telefone, direcao: 'entrada' },
      orderBy: { criadoEm: 'desc' },
      select: { enviadaEm: true, criadoEm: true },
    });
    const regra = podeEnviarNoInstagram({
      ultimaDoCliente: ultima ? (ultima.enviadaEm ?? ultima.criadoEm) : null,
      agora: new Date(),
      quem: 'equipe',
    });
    if (!regra.pode) throw Erros.conflito(TEXTO_SEM_ENVIO_INSTAGRAM[regra.motivo]);
    const sessao = lerSessao(s.sessao);
    await origemDaConversa(tx, 'painel_respondeu', Contexto.usuario().id);
    await tx.botSessao.update({
      where: { id: s.id },
      data: {
        sessao: json({
          ...sessao,
          comAtendente: true,
          erros: 0,
          ultimaEm: new Date().toISOString(),
        }),
        atendenteDesde: null,
      },
    });
    return this.gravarSaida(tx, s, texto);
  }

  /**
   * "Vincular a um cliente" (Instagram, ADR 0026): o contato do Direct não tem telefone, então a
   * equipe aponta quem é. A conversa e as mensagens passam a aparecer no cliente.
   */
  async vincular(id: string, d: VincularConversaEntrada): Promise<{ ok: true }> {
    await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      await this.conferirRecursoDoCanal(s.canal);
      const clienteId = d.clienteId ?? (await this.clienteNovo(tx, d.clienteNovo!, s.unidadeId));
      const c = await tx.cliente.findFirst({ where: { id: clienteId }, select: { id: true } });
      if (!c) throw Erros.naoEncontrado('Cliente não encontrado.');
      await tx.botSessao.update({ where: { id: s.id }, data: { clienteId } });
      await tx.mensagem.updateMany({
        where: { unidadeId: s.unidadeId, telefone: s.telefone },
        data: { clienteId },
      });
    });
    return { ok: true };
  }

  /**
   * Põe no contato a etiqueta da unidade: a que libera o bot (ADR 0028) ou a que marca o contato
   * como pessoal (ADR 0029), e aí a conversa guardada é apagada. Quem ainda não está em Clientes é
   * cadastrado com o nome do WhatsApp.
   */
  async etiquetar(id: string): Promise<{ ok: true }> {
    await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      const u = await tx.unidade.findUnique({
        where: { id: s.unidadeId },
        select: { botEtiquetaId: true, botEtiquetaModo: true },
      });
      if (s.canal !== 'whatsapp' || !u?.botEtiquetaId)
        throw Erros.conflito('O bot desta unidade responde a todos: não falta etiqueta.');
      const clienteId =
        s.clienteId ??
        (await this.clienteNovo(
          tx,
          { nome: s.contatoNome ?? NOME_PADRAO_CLIENTE, telefone: s.telefone },
          s.unidadeId,
        ));
      if (!s.clienteId) {
        await tx.botSessao.update({ where: { id: s.id }, data: { clienteId } });
        await tx.mensagem.updateMany({
          where: { unidadeId: s.unidadeId, telefone: s.telefone, clienteId: null },
          data: { clienteId },
        });
      }
      await tx.clienteEtiqueta.createMany({
        data: [{ clienteId, etiquetaId: u.botEtiquetaId }],
        skipDuplicates: true,
      });
      if (lerModoEtiqueta(u.botEtiquetaModo) !== 'exceto') return;
      const apagadas = await apagarConversaDoContato(tx, {
        unidadeId: s.unidadeId,
        telefones: variantesTelefone(s.telefone),
      });
      await auditar(tx, {
        entidade: 'cliente',
        entidadeId: clienteId,
        acao: 'contato_pessoal',
        depois: { mensagensApagadas: apagadas },
      });
    });
    return { ok: true };
  }

  /** Assume sem precisar escrever: o bot fica quieto e a conversa sai da fila de espera. */
  async assumir(id: string): Promise<{ ok: true }> {
    await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      await this.conferirRecursoDoCanal(s.canal);
      const sessao = lerSessao(s.sessao);
      // Carteira (ADR 0040): quem assume uma conversa sem responsável passa a ser o dela.
      const al = await this.alcance(tx);
      if (al.carteira.ligada && al.atende && !s.responsavelId)
        await trocarResponsavel(tx, {
          sessaoId: s.id,
          clienteId: s.clienteId,
          de: null,
          para: Contexto.usuario().id,
          autorId: Contexto.usuario().id,
          origem: 'painel',
        });
      await origemDaConversa(tx, 'painel_assumiu', Contexto.usuario().id);
      await tx.botSessao.update({
        where: { id },
        data: {
          // Conta a partir de agora: assumir não pode fazer a conversa vencer na hora.
          sessao: json({
            ...sessao,
            comAtendente: true,
            erros: 0,
            ultimaEm: new Date().toISOString(),
          }),
          atendenteDesde: null,
        },
      });
    });
    return { ok: true };
  }

  /**
   * Terminou: o bot volta a responder, com a mensagem de encerramento. Devolve o estado que ficou
   * gravado, para a tela mostrar o que vale de fato (testes de 19/11/2026). A trava contra loop
   * passa a contar a partir de agora (botDesde), e o eco do encerramento não pausa o bot: ele é
   * reconhecido como mensagem do sistema (mesmo texto, gravado aqui).
   */
  async devolver(id: string): Promise<{ ok: true; situacao: SituacaoConversa }> {
    const r = await this.banco.daConta(async (tx) => {
      const s = await this.sessao(tx, id);
      await this.conferirRecursoDoCanal(s.canal);
      if (s.canal === 'instagram') await this.conferirBotNoDirect(tx, s.unidadeId);
      const sessao = lerSessao(s.sessao);
      await origemDaConversa(tx, 'painel_devolveu', Contexto.usuario().id);
      const gravada = await tx.botSessao.update({
        where: { id },
        data: {
          sessao: json({
            ...sessao,
            comAtendente: false,
            caminho: [],
            erros: 0,
            botDesde: new Date().toISOString(),
          }),
          atendenteDesde: null,
        },
      });
      const situacao = situacaoDaConversa(
        gravada.atendenteDesde,
        lerSessao(gravada.sessao).comAtendente,
      );
      // Instagram: sem mensagem de encerramento; o bot volta na próxima mensagem do cliente.
      if (s.canal === 'instagram') return { situacao, envio: null };
      const conexao = await conexaoDaLinha(tx, s.unidadeId, s.linha);
      // Sem conexão, devolve em silêncio: o encerramento não teria como sair.
      if (conexao?.status !== 'conectado') return { situacao, envio: null };
      const conta = await tx.conta.findFirst({ select: { nome: true } });
      const texto = preencher((await mensagensDoBot(tx, s.unidadeId)).encerramento, {
        cliente: s.cliente?.nome.split(/\s+/)[0] ?? null,
        barbearia: conta?.nome ?? s.unidade.nome,
        unidade: s.unidade.nome,
      });
      if (!texto.trim()) return { situacao, envio: null };
      const m = await this.gravarSaida(tx, s, texto);
      return {
        situacao,
        envio: { contaId: s.contaId, instancia: conexao.instancia, mensagemId: m },
      };
    });
    if (r.envio) await this.enfileirar(r.envio.contaId, r.envio.instancia, [r.envio.mensagemId]);
    return { ok: true, situacao: r.situacao };
  }

  /** Cliente novo pela conversa: com telefone que já existe, usa o cadastro de antes. */
  private async clienteNovo(
    tx: Tx,
    novo: { nome: string; telefone?: string | null },
    unidadeId: string,
  ): Promise<string> {
    if (novo.telefone) {
      const existente = await tx.cliente.findFirst({
        where: { telefone: { in: variantesTelefone(novo.telefone) } },
        orderBy: { criadoEm: 'asc' },
        select: { id: true },
      });
      if (existente) return existente.id;
    }
    const c = await tx.cliente.create({
      data: { nome: novo.nome, telefone: novo.telefone ?? null, unidadeOrigemId: unidadeId },
      select: { id: true },
    });
    return c.id;
  }

  /**
   * No WhatsApp, responder, assumir e devolver são do bot (plano); no Instagram (ADR 0026), do
   * adicional, que já está pago por estar conectado.
   */
  private async conferirRecursoDoCanal(canal: string): Promise<void> {
    if (canal === 'instagram') return;
    const conta = await this.planos.plano(Contexto.usuario().contaId);
    if (!recursoDaConta(conta, 'bot'))
      throw Erros.recursoDoPlano(textoRecursoBloqueado('bot', conta.plano, conta.licenca));
  }

  /** Devolver no Direct só faz sentido com o bot respondendo lá; senão, ninguém responderia. */
  private async conferirBotNoDirect(tx: Tx, unidadeId: string): Promise<void> {
    const plano = await this.planos.plano(Contexto.usuario().contaId);
    if (!recursoDaConta(plano, 'bot'))
      throw Erros.recursoDoPlano(textoRecursoBloqueado('bot', plano.plano, plano.licenca));
    const c = await tx.instagramConexao.findUnique({
      where: { unidadeId },
      select: { botModo: true, status: true },
    });
    if (c?.status !== 'conectado')
      throw Erros.conflito('O Instagram desta unidade está desconectado.');
    if (lerModoBotInstagram(c.botModo) === 'desligado')
      throw Erros.conflito(
        'O bot está desligado no Instagram. Ligue na aba Instagram, em Conta e bot.',
      );
  }

  /** Histórico do estado da conversa: cada mudança com horário, de, para, origem e quem. */
  async estados(id: string): Promise<EstadoConversaRegistro[]> {
    return this.banco.daConta(async (tx) => {
      await this.sessao(tx, id);
      const eventos = await tx.botSessaoEvento.findMany({
        where: { sessaoId: id },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: 100,
        include: { autor: { select: { nome: true } } },
      });
      return eventos.reverse().map((e) => ({
        id: e.id,
        em: e.criadoEm.toISOString(),
        de: (e.de as SituacaoConversa | null) ?? null,
        para: e.para as SituacaoConversa,
        origem: e.origem,
        origemTexto: rotuloOrigem(e.origem),
        quem: e.autor?.nome.trim().split(/\s+/)[0] ?? null,
      }));
    });
  }

  /**
   * Pode mandar pelo número da barbearia? Só para quem já escreveu (proteção do número), não
   * pediu SAIR e com o WhatsApp da unidade conectado. Sai pela unidade em que ele escreveu.
   */
  private async envioParaCliente(tx: Tx, clienteId: string, unidadeId?: string) {
    if (unidadeId) exigirUnidade(unidadeId, QUEM_CONVERSA);
    const cliente = await tx.cliente.findUnique({ where: { id: clienteId } });
    if (!cliente) throw Erros.naoEncontrado('Cliente não encontrado.');
    const nao = (motivo: string, u: { id: string; nome: string } | null = null) => ({
      resposta: { podeBot: false, motivo, unidadeId: u?.id ?? null, unidade: u?.nome ?? null },
      envio: null,
    });
    if (!cliente.telefone) return nao('O cliente não tem telefone cadastrado.');
    const ultima = await tx.mensagem.findFirst({
      where: {
        telefone: { in: variantesTelefone(cliente.telefone) },
        direcao: 'entrada',
        ...(unidadeId ? { unidadeId } : filtroUnidade(QUEM_CONVERSA)),
      },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      include: { unidade: true },
    });
    if (!ultima)
      return nao(
        'Este cliente ainda não escreveu para o WhatsApp da unidade. Para proteger o número, o bot só manda mensagem para quem já conversou: use o seu WhatsApp.',
      );
    const u = { id: ultima.unidadeId, nome: ultima.unidade.nome };
    if (cliente.consentimentoMsg === false && cliente.consentimentoEm !== null)
      return nao('O cliente respondeu SAIR e não quer receber mensagens automáticas.', u);
    // Sai pelo número em que o cliente escreveu por último (ADR 0042).
    const conexao = await conexaoDaLinha(tx, ultima.unidadeId, ultima.linha);
    if (conexao?.status !== 'conectado')
      return nao(`O WhatsApp da unidade ${u.nome} está desconectado.`, u);
    const oficial = await tx.whatsappOficial.findUnique({
      where: { conexaoId: conexao.id },
      select: { criadoEm: true, modelos: true },
    });
    if (
      oficial &&
      !respostaEspera(oficial.modelos) &&
      !(await janelaOficialAberta(
        tx,
        {
          unidadeId: u.id,
          linha: ultima.linha,
          telefone: ultima.telefone,
          desde: oficial.criadoEm,
        },
        new Date(),
      ))
    )
      return nao(TEXTO_FORA_DAS_24H, u);
    return {
      resposta: { podeBot: true, motivo: null, unidadeId: u.id, unidade: u.nome },
      envio: {
        unidadeId: u.id,
        linha: ultima.linha,
        telefone: ultima.telefone,
        instancia: conexao.instancia,
        cliente,
      },
    };
  }

  async podeEnviarParaCliente(clienteId: string, unidadeId?: string): Promise<EnvioParaCliente> {
    return this.banco.daConta(
      async (tx) => (await this.envioParaCliente(tx, clienteId, unidadeId)).resposta,
    );
  }

  /** Manda pelo bot e deixa a conversa com a equipe: a resposta do cliente cai em Conversas. */
  async enviarParaCliente(
    clienteId: string,
    texto: string,
    unidadeId?: string,
  ): Promise<{ id: string; conversaId: string }> {
    const r = await this.banco.daConta(async (tx) => {
      const { resposta, envio } = await this.envioParaCliente(tx, clienteId, unidadeId);
      if (!envio) throw Erros.conflito(resposta.motivo!);
      const chave = {
        unidadeId: envio.unidadeId,
        linha: envio.linha,
        telefone: envio.telefone,
      };
      const atual = await tx.botSessao.findUnique({ where: { unidadeId_linha_telefone: chave } });
      const sessao = {
        ...lerSessao(atual?.sessao),
        // A conversa recomeça agora: conta como recente para não expirar na hora.
        ultimaEm: new Date().toISOString(),
        comAtendente: true,
        erros: 0,
      };
      await origemDaConversa(tx, 'painel_enviou', Contexto.usuario().id);
      const s = await tx.botSessao.upsert({
        where: { unidadeId_linha_telefone: chave },
        create: { ...chave, clienteId, sessao: json(sessao), atendenteDesde: null },
        update: { clienteId, sessao: json(sessao), atendenteDesde: null },
      });
      const m = await this.gravarSaida(tx, { ...chave, clienteId }, texto);
      return { contaId: s.contaId, instancia: envio.instancia, mensagemId: m, conversaId: s.id };
    });
    await this.enfileirar(r.contaId, r.instancia, [r.mensagemId]);
    return { id: r.mensagemId, conversaId: r.conversaId };
  }

  /**
   * API oficial (ADR 0038): fora das 24 horas, a Meta não aceita texto livre. Com o aviso que chama
   * o cliente aprovado, a resposta é gravada e espera (prepararEnvio).
   */
  private async conferirJanelaOficial(tx: Tx, unidadeId: string, linha: string, telefone: string) {
    const o = await tx.whatsappOficial.findFirst({
      where: {
        unidadeId,
        // O número da conversa (ADR 0042): a linha vazia é o principal.
        conexao: linha === '' ? { unidadePrincipalId: unidadeId } : { id: linha },
      },
      select: { criadoEm: true, modelos: true },
    });
    if (
      o &&
      !respostaEspera(o.modelos) &&
      !(await janelaOficialAberta(
        tx,
        { unidadeId, linha, telefone, desde: o.criadoEm },
        new Date(),
      ))
    )
      throw Erros.conflito(TEXTO_FORA_DAS_24H);
  }

  private async gravarSaida(
    tx: Tx,
    s: {
      unidadeId: string;
      linha: string;
      clienteId: string | null;
      telefone: string;
      canal?: string;
    },
    texto: string,
  ): Promise<string> {
    const m = await tx.mensagem.create({
      data: {
        unidadeId: s.unidadeId,
        linha: s.linha,
        clienteId: s.clienteId,
        telefone: s.telefone,
        canal: s.canal === 'instagram' ? 'instagram' : 'whatsapp',
        direcao: 'saida',
        texto,
        status: 'pendente',
        // Quem respondeu (Conversas mostra; sugestão aprovada em 16/11/2026).
        autorId: Contexto.usuario().id,
      },
      select: { id: true },
    });
    return m.id;
  }

  private async enfileirar(contaId: string, instancia: string, mensagemIds: string[]) {
    await this.filas.whatsappEntrada.add(
      'enviar',
      { tipo: 'enviar', contaId, instancia, mensagemIds },
      { jobId: `enviar_${mensagemIds[0]}` },
    );
  }
}
