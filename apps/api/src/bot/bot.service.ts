import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  contextoDaConversa,
  fluxoAnuncioDaUnidade,
  podeAgendarPelaConversa,
  responderComAgenda,
  instanciaDaUnidade,
  json,
  lerMenu,
  mensagensDoBot,
  menuPublicado,
  numerosDasAutomacoes,
  Prisma,
  protecaoDoNumero,
  registrarEstadoConexao,
  TEXTO_NUMERO_EM_USO,
  servicosParaAgendar,
  situacaoDaUnidade,
  unidadeDoBot,
  type Transacao,
} from '@pente-fino/db';
import {
  DEVOLVER_AO_BOT_PADRAO_MIN,
  dataLocal,
  lerAutomacoes,
  lerFluxoAnuncio,
  type FluxoAnuncio,
  type FluxoAnuncioDoEscopo,
  type FluxoAnuncioEntrada,
  lerRegrasAgendamento,
  TIPOS_MENSAGEM_BOT,
  validarMenu,
  type AvisoDoBot,
  type TipoMensagemBot,
  type AutomacoesConta,
  type EstadoAutomacoes,
  type ConexaoBot,
  type ConectarOficialEntrada,
  type EstadoBot,
  type HorarioBotEntrada,
  type MensagensBot,
  type MensagensBotEntrada,
  type MenuBot,
  type DiagnosticoSimulacao,
  type RespostaSimulacao,
  type SimularBotDados,
  normalizar,
  voltaAoBotPeloCliente,
  motivoDaFalha,
  lerFluxoInstagram,
  lerModoBotInstagram,
  lerModoEtiqueta,
  type PrivacidadeConversas,
  type QuemRespondeEntrada,
  textosDoDirect,
  type ModoBotInstagram,
} from '@pente-fino/shared';
import type { EstadoConexao, ProvedorWhatsApp } from '@pente-fino/whatsapp';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { OficialService } from '../whatsapp/oficial.service.js';
import { AlertaConexaoService } from '../whatsapp/alerta-conexao.service.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade, filtroUnidade, GESTAO } from '../comum/escopo.js';
import { umPorVez } from '../comum/sequencia.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { PROVEDOR_WHATSAPP } from '../whatsapp/provedor.js';

/** Canal do menu: o do WhatsApp (padrão e unidades) ou o fluxo próprio do Instagram. */
type CanalMenu = 'whatsapp' | 'instagram';

@Injectable()
export class BotService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(PROVEDOR_WHATSAPP) private readonly provedor: ProvedorWhatsApp,
    @Inject(AlertaConexaoService) private readonly alerta: AlertaConexaoService,
    @Inject(OficialService) private readonly oficial: OficialService,
  ) {}

  private readonly logger = new Logger('Bot');

  /** Menu e mensagens valem para a conta inteira: só o dono edita. */
  private podeEditar() {
    return Contexto.usuario().papeis.some((p) => p.papel === 'dono');
  }

  private exigirDono() {
    if (!this.podeEditar()) throw Erros.semPermissao();
  }

  private async unidade(tx: Transacao, unidadeId: string) {
    const u = await unidadeDoBot(tx, unidadeId);
    if (!u) throw Erros.naoEncontrado('Unidade não encontrada.');
    return u;
  }

  /**
   * Unidade do escopo (nulo = padrão da barbearia), conferida e com o nome. O fluxo próprio do
   * Instagram é da conta toda (sem unidade).
   */
  private async escopo(
    tx: Transacao,
    unidadeId: string | null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ) {
    if (etiquetaId) {
      if (unidadeId || canal === 'instagram')
        throw Erros.requisicaoInvalida(
          'etiqueta_da_conta',
          'O fluxo da etiqueta é um só para a conta toda, no WhatsApp.',
        );
      const e = await tx.etiqueta.findUnique({ where: { id: etiquetaId } });
      if (!e) throw Erros.naoEncontrado('Etiqueta não encontrada.');
      return { unidadeId: null, nome: `Fluxo da etiqueta ${e.nome}` };
    }
    if (canal === 'instagram') {
      if (unidadeId)
        throw Erros.requisicaoInvalida(
          'instagram_da_conta',
          'O fluxo do Instagram é um só para a conta toda.',
        );
      return { unidadeId: null, nome: 'Fluxo do Instagram' };
    }
    if (!unidadeId) return { unidadeId: null, nome: 'Padrão da conta' };
    exigirUnidade(unidadeId, GESTAO);
    const u = await this.unidade(tx, unidadeId);
    return { unidadeId: u.id, nome: u.nome };
  }

  /** O publicado exatamente deste escopo (sem cair no padrão). */
  private publicadoDoEscopo(
    tx: Transacao,
    unidadeId: string | null,
    canal: CanalMenu,
    etiquetaId: string | null = null,
  ) {
    return unidadeId || etiquetaId || canal === 'instagram'
      ? tx.botMenu.findFirst({ where: { status: 'publicado', canal, unidadeId, etiquetaId } })
      : menuPublicado(tx);
  }

  async estado(
    unidadeId: string | null = null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ): Promise<EstadoBot> {
    const janelaOficial = await this.oficial.janela();
    return this.banco.daConta(async (tx) => {
      const escopo = await this.escopo(tx, unidadeId, canal, etiquetaId);
      // No Instagram, sem fluxo publicado ainda, o que vale é o menu do WhatsApp (ponto de partida).
      const publicado =
        (canal === 'instagram' || etiquetaId
          ? await this.publicadoDoEscopo(tx, null, canal, etiquetaId)
          : null) ?? (await menuPublicado(tx, unidadeId));
      const rascunho = await tx.botMenu.findFirst({
        where: { status: 'rascunho', canal, unidadeId, etiquetaId },
      });
      const anterior = await tx.botMenu.count({
        where: { status: 'arquivado', canal, unidadeId, etiquetaId },
      });
      const menuProprio =
        (!unidadeId && !etiquetaId) ||
        canal === 'instagram' ||
        (await tx.botMenu.count({
          where: { unidadeId, canal, etiquetaId, status: { in: ['publicado', 'rascunho'] } },
        })) > 0;
      const mensagensProprias = unidadeId
        ? (
            await tx.modeloMensagem.findMany({
              where: { unidadeId, ativo: true, tipo: { in: [...TIPOS_MENSAGEM_BOT] } },
              select: { tipo: true },
            })
          ).map((m) => m.tipo as TipoMensagemBot)
        : [];
      const quem = publicado.publicadoPorId
        ? await tx.usuario.findUnique({
            where: { id: publicado.publicadoPorId },
            select: { nome: true },
          })
        : null;
      const unidades = await tx.unidade.findMany({
        where: { ativa: true, ...filtroUnidade(GESTAO, 'id') },
        include: {
          profissionais: { include: { horarios: true } },
          botConexao: true,
          instagramConexao: { select: { usuario: true, status: true, botModo: true } },
          botEtiqueta: { select: { id: true, nome: true } },
        },
        orderBy: { nome: 'asc' },
      });
      const agora = new Date();
      const hoje = dataLocal(agora);
      const menuRascunho = rascunho ? lerMenu(rascunho.menu) : null;
      const avisos: AvisoDoBot[] = [];
      const situacoes = await umPorVez(unidades, async (u) => {
        const s = await situacaoDaUnidade(tx, u, agora, this.config.appUrl);
        // Lista do dono (16/11): o que faz o bot falhar em cada unidade, antes de publicar.
        const aviso = (mensagem: string) =>
          avisos.push({ unidadeId: u.id, unidade: u.nome, mensagem });
        if (u.botConexao?.status !== 'conectado')
          aviso('Sem número de WhatsApp conectado: o bot não recebe nem responde nada.');
        if ((await servicosParaAgendar(tx, u.id, hoje)).length === 0)
          aviso('Nenhum serviço com preço nesta unidade: o bot não consegue marcar horário.');
        if (!s.link)
          aviso(
            'Sem link de agendamento: quando o bot não conseguir marcar, não há outro caminho para o cliente.',
          );
        return { u, s, protecao: await protecaoDoNumero(tx, u.id, agora) };
      });
      return {
        publicado: {
          menu: lerMenu(publicado.menu),
          publicadoEm: publicado.publicadoEm?.toISOString() ?? null,
          publicadoPor: quem?.nome ?? null,
        },
        rascunho:
          rascunho && menuRascunho
            ? {
                menu: menuRascunho,
                atualizadoEm: rascunho.atualizadoEm.toISOString(),
                problemas: validarMenu(menuRascunho),
              }
            : null,
        temAnterior: anterior > 0,
        mensagens: await mensagensDoBot(tx, unidadeId),
        ...(await tx.conta
          .findFirst({
            select: {
              pesquisaPosAtendimento: true,
              botFotos: true,
              botDevolverMin: true,
              instagramFluxo: true,
            },
          })
          .then((c) => ({
            pesquisaAtiva: c?.pesquisaPosAtendimento ?? false,
            fotosAtivas: c?.botFotos ?? true,
            devolverMin: c?.botDevolverMin ?? DEVOLVER_AO_BOT_PADRAO_MIN,
            fluxoInstagram: lerFluxoInstagram(c?.instagramFluxo),
          }))),
        unidades: situacoes.map(({ u, s, protecao }) => ({
          id: u.id,
          nome: u.nome,
          horario: s.horario,
          expediente: s.expediente,
          descricao: s.descricao,
          aberto: s.aberto,
          link: s.link,
          linkGoogle: u.linkAvaliacaoGoogle,
          conexao: u.botConexao
            ? {
                status: u.botConexao.status,
                tipo: u.botConexao.provedor === 'oficial' ? ('oficial' as const) : ('qr' as const),
                numero: u.botConexao.numero,
                caiuEm: u.botConexao.caiuEm?.toISOString() ?? null,
                protecao,
              }
            : null,
          instagram: u.instagramConexao
            ? {
                usuario: u.instagramConexao.usuario,
                conectado: u.instagramConexao.status === 'conectado',
                botModo: lerModoBotInstagram(u.instagramConexao.botModo),
              }
            : null,
          soEtiqueta: u.botEtiqueta,
          modoEtiqueta: lerModoEtiqueta(u.botEtiquetaModo),
          privacidade: { dias: u.conversasDias, salvarContatos: u.botSalvarContatos },
        })),
        podeEditar: this.podeEditar(),
        janelaOficial,
        escopo: {
          ...escopo,
          menuProprio,
          mensagensProprias,
          ...(canal === 'instagram' ? { canal } : {}),
          ...(etiquetaId ? { etiquetaId } : {}),
        },
        avisos: unidadeId ? avisos.filter((a) => a.unidadeId === unidadeId) : avisos,
      };
    });
  }

  async salvarRascunho(
    menu: MenuBot,
    unidadeId: string | null = null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId, canal, etiquetaId);
      const atual = await tx.botMenu.findFirst({
        where: { status: 'rascunho', canal, unidadeId, etiquetaId },
      });
      if (atual) await tx.botMenu.update({ where: { id: atual.id }, data: { menu: json(menu) } });
      else
        await tx.botMenu.create({
          data: { status: 'rascunho', menu: json(menu), unidadeId, canal, etiquetaId },
        });
      return { problemas: validarMenu(menu) };
    });
  }

  async descartarRascunho(
    unidadeId: string | null = null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ) {
    this.exigirDono();
    await this.banco.daConta((tx) =>
      tx.botMenu.deleteMany({ where: { status: 'rascunho', canal, unidadeId, etiquetaId } }),
    );
  }

  /** Rascunho vira o menu do bot; o que estava publicado fica guardado para voltar. */
  async publicar(
    unidadeId: string | null = null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId, canal, etiquetaId);
      const rascunho = await tx.botMenu.findFirst({
        where: { status: 'rascunho', canal, unidadeId, etiquetaId },
      });
      if (!rascunho)
        throw Erros.requisicaoInvalida('sem_rascunho', 'Não há alterações para publicar.');
      const menu = lerMenu(rascunho.menu);
      const problemas = validarMenu(menu);
      if (problemas.length)
        throw Erros.validacao(problemas.map((p) => ({ campo: p.onde, mensagem: p.mensagem })));
      const antes = await this.publicadoDoEscopo(tx, unidadeId, canal, etiquetaId);
      if (antes)
        await tx.botMenu.update({ where: { id: antes.id }, data: { status: 'arquivado' } });
      await tx.botMenu.update({
        where: { id: rascunho.id },
        data: {
          status: 'publicado',
          publicadoEm: new Date(),
          publicadoPorId: Contexto.usuario().id,
        },
      });
      await auditar(tx, {
        entidade: 'bot_menu',
        entidadeId: rascunho.id,
        acao: 'publicar',
        antes: { versao: antes?.id ?? null, unidadeId, canal, etiquetaId },
        depois: { versao: rascunho.id, unidadeId, canal, etiquetaId },
      });
    });
  }

  /** Volta à última versão publicada antes desta (no mesmo escopo). */
  async restaurarAnterior(
    unidadeId: string | null = null,
    canal: CanalMenu = 'whatsapp',
    etiquetaId: string | null = null,
  ) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId, canal, etiquetaId);
      const anterior = await tx.botMenu.findFirst({
        where: { status: 'arquivado', canal, unidadeId, etiquetaId },
        orderBy: { publicadoEm: 'desc' },
      });
      if (!anterior)
        throw Erros.requisicaoInvalida('sem_anterior', 'Não há versão anterior para voltar.');
      const atual = await this.publicadoDoEscopo(tx, unidadeId, canal, etiquetaId);
      if (atual)
        await tx.botMenu.update({ where: { id: atual.id }, data: { status: 'arquivado' } });
      await tx.botMenu.update({
        where: { id: anterior.id },
        data: {
          status: 'publicado',
          publicadoEm: new Date(),
          publicadoPorId: Contexto.usuario().id,
        },
      });
      await auditar(tx, {
        entidade: 'bot_menu',
        entidadeId: anterior.id,
        acao: 'restaurar',
        antes: { versao: atual?.id ?? null, unidadeId, canal, etiquetaId },
        depois: { versao: anterior.id, unidadeId, canal, etiquetaId },
      });
    });
  }

  /**
   * Mensagens prontas do escopo. Na unidade, só ficam gravadas as que diferem do padrão da
   * barbearia; a igual ao padrão volta a seguir o padrão.
   */
  async salvarMensagens(d: MensagensBotEntrada, unidadeId: string | null = null) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId);
      const padrao = unidadeId ? await mensagensDoBot(tx) : null;
      for (const [tipo, texto] of Object.entries(d.mensagens)) {
        const t = tipo as keyof MensagensBot;
        const atual = await tx.modeloMensagem.findFirst({ where: { unidadeId, tipo: t } });
        if (padrao && texto === padrao[t]) {
          if (atual) await tx.modeloMensagem.delete({ where: { id: atual.id } });
          continue;
        }
        if (atual)
          await tx.modeloMensagem.update({ where: { id: atual.id }, data: { texto, ativo: true } });
        else await tx.modeloMensagem.create({ data: { tipo: t, texto: texto!, unidadeId } });
      }
      return mensagensDoBot(tx, unidadeId);
    });
  }

  /** Mensagens automáticas de quem vem de anúncio (pedido do dono em 16/11/2026). */
  /** Com a unidade: as dela (próprias) ou as da conta (padrão). Sugestão aprovada em 16/11. */
  async fluxoAnuncio(unidadeId: string | null = null): Promise<FluxoAnuncioDoEscopo> {
    return this.banco.daConta(async (tx) => {
      if (unidadeId) {
        await this.escopo(tx, unidadeId);
        const u = await tx.unidade.findUniqueOrThrow({
          where: { id: unidadeId },
          select: { fluxoAnuncio: true },
        });
        return { ...(await fluxoAnuncioDaUnidade(tx, u)), proprio: u.fluxoAnuncio !== null };
      }
      return {
        ...lerFluxoAnuncio(
          (await tx.conta.findFirst({ select: { fluxoAnuncio: true } }))?.fluxoAnuncio,
        ),
        proprio: true,
      };
    });
  }

  async salvarFluxoAnuncio(
    d: FluxoAnuncioEntrada,
    unidadeId: string | null = null,
  ): Promise<FluxoAnuncio> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      if (unidadeId) {
        await this.escopo(tx, unidadeId);
        await tx.unidade.update({
          where: { id: unidadeId },
          data: { fluxoAnuncio: d as unknown as Prisma.InputJsonValue },
        });
        await auditar(tx, {
          entidade: 'unidade',
          entidadeId: unidadeId,
          acao: 'fluxo_anuncio',
          depois: d,
        });
        return lerFluxoAnuncio(d);
      }
      const conta = await tx.conta.findFirstOrThrow({ select: { id: true, fluxoAnuncio: true } });
      await tx.conta.update({
        where: { id: conta.id },
        data: { fluxoAnuncio: d as unknown as Prisma.InputJsonValue },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'fluxo_anuncio',
        antes: conta.fluxoAnuncio,
        depois: d,
      });
      return lerFluxoAnuncio(d);
    });
  }

  /** A unidade volta a usar as mensagens de anúncio da conta. */
  async anuncioDoPadrao(unidadeId: string) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId);
      await tx.unidade.update({ where: { id: unidadeId }, data: { fluxoAnuncio: Prisma.DbNull } });
      await auditar(tx, {
        entidade: 'unidade',
        entidadeId: unidadeId,
        acao: 'fluxo_anuncio_padrao',
      });
    });
  }

  /** A unidade volta a usar o menu e as mensagens do padrão da barbearia. */
  async usarPadrao(unidadeId: string) {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.escopo(tx, unidadeId);
      const menus = await tx.botMenu.deleteMany({ where: { unidadeId } });
      const mensagens = await tx.modeloMensagem.deleteMany({
        where: { unidadeId, tipo: { in: [...TIPOS_MENSAGEM_BOT] } },
      });
      await auditar(tx, {
        entidade: 'unidade',
        entidadeId: unidadeId,
        acao: 'bot_usar_padrao',
        depois: { menus: menus.count, mensagens: mensagens.count },
      });
    });
  }

  /** Liga ou desliga a pesquisa depois do atendimento (só o dono). */
  async salvarPesquisa(ativa: boolean): Promise<{ ativa: boolean }> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      await tx.conta.update({ where: { id: conta.id }, data: { pesquisaPosAtendimento: ativa } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: ativa ? 'ligar_pesquisa' : 'desligar_pesquisa',
        antes: { pesquisaPosAtendimento: conta.pesquisaPosAtendimento },
        depois: { pesquisaPosAtendimento: ativa },
      });
      return { ativa };
    });
  }

  /** Liga ou desliga a foto do item quando o cliente pede (só o dono). */
  /** "Responder também no Instagram" da unidade (ADR 0026, I3): desligado, sempre ou fora do horário. */
  async salvarBotInstagram(
    unidadeId: string,
    modo: ModoBotInstagram,
  ): Promise<{ modo: ModoBotInstagram }> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      await this.unidade(tx, unidadeId);
      const c = await tx.instagramConexao.findUnique({
        where: { unidadeId },
        select: { id: true, botModo: true },
      });
      if (!c) throw Erros.naoEncontrado('Conecte o Instagram desta unidade em Configurações.');
      await tx.instagramConexao.update({ where: { id: c.id }, data: { botModo: modo } });
      await auditar(tx, {
        entidade: 'instagram_conexao',
        entidadeId: c.id,
        acao: 'bot_instagram',
        antes: { botModo: c.botModo },
        depois: { botModo: modo },
      });
      return { modo };
    });
  }

  async salvarFotos(ativa: boolean): Promise<{ ativa: boolean }> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow({ select: { id: true, botFotos: true } });
      await tx.conta.update({ where: { id: conta.id }, data: { botFotos: ativa } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: ativa ? 'ligar_fotos_bot' : 'desligar_fotos_bot',
        antes: { botFotos: conta.botFotos },
        depois: { botFotos: ativa },
      });
      return { ativa };
    });
  }

  /** A quem o bot responde (ADR 0028): todos, só quem tem a etiqueta ou todos menos quem tem. */
  async salvarQuemResponde(
    unidadeId: string,
    { etiquetaId, modo }: QuemRespondeEntrada,
  ): Promise<void> {
    this.exigirDono();
    exigirUnidade(unidadeId, GESTAO);
    await this.banco.daConta(async (tx) => {
      const u = await this.unidade(tx, unidadeId);
      if (
        etiquetaId &&
        !(await tx.etiqueta.findUnique({ where: { id: etiquetaId }, select: { id: true } }))
      )
        throw Erros.naoEncontrado('Etiqueta não encontrada.');
      await tx.unidade.update({
        where: { id: u.id },
        data: { botEtiquetaId: etiquetaId, botEtiquetaModo: modo },
      });
      await auditar(tx, {
        entidade: 'unidade',
        entidadeId: u.id,
        acao: 'bot_quem_responde',
        antes: { botEtiquetaId: u.botEtiquetaId, modo: u.botEtiquetaModo },
        depois: { botEtiquetaId: etiquetaId, modo },
      });
    });
  }

  /** Prazo das conversas e cadastro de quem escreve (ADR 0029). A rotina apaga em até 15 minutos. */
  async salvarPrivacidade(unidadeId: string, d: PrivacidadeConversas): Promise<void> {
    this.exigirDono();
    exigirUnidade(unidadeId, GESTAO);
    await this.banco.daConta(async (tx) => {
      const u = await this.unidade(tx, unidadeId);
      await tx.unidade.update({
        where: { id: u.id },
        data: { conversasDias: d.dias, botSalvarContatos: d.salvarContatos },
      });
      await auditar(tx, {
        entidade: 'unidade',
        entidadeId: u.id,
        acao: 'privacidade_conversas',
        antes: { dias: u.conversasDias, salvarContatos: u.botSalvarContatos },
        depois: d,
      });
    });
  }

  /** Apaga o fluxo da etiqueta: quem a tem volta ao fluxo comum. */
  async apagarFluxoDaEtiqueta(etiquetaId: string): Promise<void> {
    this.exigirDono();
    await this.banco.daConta(async (tx) => {
      const e = await this.escopo(tx, null, 'whatsapp', etiquetaId);
      const r = await tx.botMenu.deleteMany({ where: { etiquetaId } });
      await auditar(tx, {
        entidade: 'etiqueta',
        entidadeId: etiquetaId,
        acao: 'apagar_fluxo',
        antes: { nome: e.nome, versoes: r.count },
        depois: {},
      });
    });
  }

  /** Em quanto tempo a conversa parada com a equipe volta ao bot (só o dono; 08/12/2026). */
  async salvarDevolver(minutos: number): Promise<{ minutos: number }> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow({ select: { id: true, botDevolverMin: true } });
      await tx.conta.update({ where: { id: conta.id }, data: { botDevolverMin: minutos } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'tempo_devolver_ao_bot',
        antes: { botDevolverMin: conta.botDevolverMin },
        depois: { botDevolverMin: minutos },
      });
      return { minutos };
    });
  }

  /** Automações (retorno e aniversário) e os números de cada uma no período (mês por padrão). */
  async automacoes(de: string, ate: string): Promise<EstadoAutomacoes> {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow({ select: { automacoes: true } });
      return {
        config: lerAutomacoes(conta.automacoes),
        numeros: await numerosDasAutomacoes(
          tx,
          filtroUnidade(GESTAO),
          new Date(`${de}T00:00:00-03:00`),
          new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 86_400_000),
        ),
      };
    });
  }

  /** Liga e desliga as automações da conta (só o dono). */
  async salvarAutomacoes(d: AutomacoesConta): Promise<AutomacoesConta> {
    this.exigirDono();
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      await tx.conta.update({
        where: { id: conta.id },
        data: { automacoes: d as unknown as Prisma.InputJsonValue },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'automacoes',
        antes: { automacoes: lerAutomacoes(conta.automacoes) },
        depois: { automacoes: d },
      });
      return d;
    });
  }

  /** Link do Google da unidade: convite depois da nota 5 (null desliga). */
  async salvarLinkGoogle(unidadeId: string, link: string | null): Promise<void> {
    exigirUnidade(unidadeId, GESTAO);
    await this.banco.daConta(async (tx) => {
      const u = await this.unidade(tx, unidadeId);
      await tx.unidade.update({ where: { id: unidadeId }, data: { linkAvaliacaoGoogle: link } });
      await auditar(tx, {
        entidade: 'unidade',
        entidadeId: unidadeId,
        acao: 'link_google',
        antes: { linkAvaliacaoGoogle: u.linkAvaliacaoGoogle },
        depois: { linkAvaliacaoGoogle: link },
      });
    });
  }

  async salvarHorario(unidadeId: string, d: HorarioBotEntrada) {
    exigirUnidade(unidadeId, GESTAO);
    return this.banco.daConta(async (tx) => {
      await this.unidade(tx, unidadeId);
      await tx.unidade.update({
        where: { id: unidadeId },
        data: {
          botHorario:
            d.turnos === null ? Prisma.DbNull : (d.turnos as unknown as Prisma.InputJsonValue),
        },
      });
    });
  }

  /** Conversa de teste no painel: mesmo motor, mesma unidade, sem mandar nada a ninguém. */
  async simular(d: SimularBotDados): Promise<RespostaSimulacao> {
    exigirUnidade(d.unidadeId, GESTAO);
    return this.banco.daConta(async (tx) => {
      const u = await this.unidade(tx, d.unidadeId);
      // O rascunho da unidade; sem menu próprio, o rascunho do padrão da barbearia. "Como no
      // Instagram" com o fluxo próprio escolhido: o rascunho e o menu do Instagram.
      const fluxoIg =
        d.canal === 'instagram' &&
        lerFluxoInstagram(
          (await tx.conta.findFirst({ select: { instagramFluxo: true } }))?.instagramFluxo,
        ) === 'proprio';
      const menuProprio =
        (await tx.botMenu.count({
          where: { unidadeId: u.id, canal: 'whatsapp', status: { in: ['publicado', 'rascunho'] } },
        })) > 0;
      const rascunho =
        d.versao === 'rascunho'
          ? await tx.botMenu.findFirst({
              where: d.etiquetaId
                ? { status: 'rascunho', etiquetaId: d.etiquetaId }
                : fluxoIg
                  ? { status: 'rascunho', canal: 'instagram' }
                  : {
                      status: 'rascunho',
                      canal: 'whatsapp',
                      unidadeId: menuProprio ? u.id : null,
                      etiquetaId: null,
                    },
            })
          : null;
      const linha =
        rascunho ??
        (d.etiquetaId ? await this.publicadoDoEscopo(tx, null, 'whatsapp', d.etiquetaId) : null) ??
        (await menuPublicado(tx, u.id, d.canal === 'instagram' ? 'instagram' : 'whatsapp'));
      const menu = lerMenu(linha.menu);
      // Lista do dono (16/11): o simulador diz de onde veio o menu e por que não há opções.
      const aviso =
        d.versao === 'rascunho' && !rascunho
          ? 'Não há rascunho: este teste usou o menu publicado.'
          : menu.menu.opcoes.length === 0
            ? 'Este menu está sem opções: o cliente só vê o texto e nenhum número funciona. Acrescente opções antes de publicar.'
            : null;
      const diagnostico: DiagnosticoSimulacao = {
        versao: rascunho ? 'rascunho' : 'publicado',
        deQuem: linha.etiquetaId
          ? 'etiqueta'
          : linha.canal === 'instagram'
            ? 'instagram'
            : linha.unidadeId
              ? 'unidade'
              : 'padrao',
        opcoes: menu.menu.opcoes.map((o) => o.rotulo),
        aviso,
      };
      const agora = new Date();
      // "Como no Instagram" (I3): contato sem vínculo, sem convite de avisos e sem marcar pela
      // conversa (o bot manda o link); foto e PDF saem como link.
      const instagram = d.canal === 'instagram';
      const ctx = await contextoDaConversa(tx, u, agora, this.config.appUrl, {
        cliente: d.cliente,
        // Número novo: a primeira conversa termina com o convite para receber avisos.
        pedirConsentimento: d.cliente === null && !instagram,
        agendarPelaConversa:
          !instagram && (await podeAgendarPelaConversa(tx, u.id, dataLocal(agora))),
      });
      if (d.foraDoHorario) ctx.dentroDoHorario = false;
      // O mesmo passo a passo do WhatsApp, sem gravar o agendamento no fim.
      const r = await responderComAgenda(tx, {
        ...(instagram
          ? {}
          : { anuncio: { fluxo: await fluxoAnuncioDaUnidade(tx, u), chegada: d.doAnuncio } }),
        menu,
        mensagens: await mensagensDoBot(tx, u.id),
        // No simulador ninguém assume a conversa: MENU volta ao bot como no WhatsApp esperando.
        sessao:
          d.sessao && voltaAoBotPeloCliente(d.sessao, normalizar(d.entrada), true)
            ? { ...d.sessao, comAtendente: false, caminho: [], erros: 0 }
            : d.sessao,
        entrada: d.entrada,
        ctx,
        dados: {
          unidadeId: u.id,
          clienteId: '',
          barbearia: ctx.barbearia,
          link: ctx.link,
          agora,
          simulacao: true,
          regras: lerRegrasAgendamento(u.regrasAgendamento),
        },
      });
      if (instagram)
        return {
          ...r,
          respostas: textosDoDirect(r, this.config.appUrl),
          fotos: undefined,
          anexos: undefined,
          respostasDepois: undefined,
          diagnostico,
        };
      return { ...r, diagnostico };
    });
  }

  // ─── Conexão do WhatsApp ────────────────────────────────────────────────

  private async linhaConexao(unidadeId: string) {
    return this.banco.daConta(async (tx) => {
      await this.unidade(tx, unidadeId);
      return tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
    });
  }

  private resposta(
    unidadeId: string,
    linha: {
      status: ConexaoBot['status'];
      numero: string | null;
      caiuEm: Date | null;
      numeroEmUsoEm?: Date | null;
      provedor?: string;
    } | null,
    extra: { qr?: string | null; erro?: string | null; verificadoEm?: string | null } = {},
  ): ConexaoBot {
    return {
      unidadeId,
      status: linha?.status ?? 'desconectado',
      numero: linha?.numero ?? null,
      qr: linha?.status === 'aguardando_qr' ? (extra.qr ?? null) : null,
      caiuEm: linha?.caiuEm?.toISOString() ?? null,
      erro:
        extra.erro ??
        (linha?.numeroEmUsoEm && linha.status !== 'conectado' ? TEXTO_NUMERO_EM_USO : null),
      teste: this.provedor.nome === 'falso',
      tipo: linha?.provedor === 'oficial' ? 'oficial' : 'qr',
      verificadoEm: extra.verificadoEm ?? null,
    };
  }

  /** Grava o que o provedor disse e devolve como a tela mostra. */
  private async gravar(unidadeId: string, e: EstadoConexao): Promise<ConexaoBot> {
    const agora = new Date();
    const linha = await this.banco.daConta((tx) => registrarEstadoConexao(tx, unidadeId, e, agora));
    if (linha?.numeroEmUso) {
      await this.provedor.desconectar(linha.instancia).catch(() => undefined);
      return this.resposta(unidadeId, linha);
    }
    // A consulta da tela também descobre a queda (se o webhook não chegou).
    if (this.alerta.caiuAgora(linha, agora))
      await this.alerta.avisar(Contexto.usuario().contaId, unidadeId, agora);
    return this.resposta(unidadeId, linha, { qr: e.qr, verificadoEm: agora.toISOString() });
  }

  private falha(unidadeId: string, linha: Parameters<BotService['resposta']>[1], e: unknown) {
    this.logger.warn(`WhatsApp da unidade ${unidadeId}: ${(e as Error).message}`);
    return this.resposta(unidadeId, linha, {
      erro: 'O serviço do WhatsApp não respondeu. Tente de novo em instantes.',
    });
  }

  /** Estado atual (pergunta ao provedor) e o QR enquanto aguarda a leitura. */
  async conexao(unidadeId: string): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    const linha = await this.linhaConexao(unidadeId);
    if (!linha) return this.resposta(unidadeId, null);
    let r: ConexaoBot;
    if (linha.provedor === 'oficial')
      // A Meta avisa pelo webhook quando algo muda: não há estado para perguntar a cada abertura.
      return {
        ...this.resposta(unidadeId, linha, { verificadoEm: new Date().toISOString() }),
        protecao: await this.banco.daConta((tx) => protecaoDoNumero(tx, unidadeId)),
        ultimaFalha: await this.ultimaFalhaDeEnvio(unidadeId),
        oficial: await this.oficial.detalhe({ unidadeId }),
      };
    try {
      r = await this.gravar(unidadeId, await this.provedor.estado(linha.instancia));
    } catch (e) {
      r = this.falha(unidadeId, linha, e);
    }
    // Proteção do número contra restrição: o que já saiu hoje, o limite e a pausa (27/11/2026).
    return {
      ...r,
      protecao: await this.banco.daConta((tx) => protecaoDoNumero(tx, unidadeId)),
      ultimaFalha: await this.ultimaFalhaDeEnvio(unidadeId),
    };
  }

  /** A última mensagem que não saiu, se nenhuma saiu depois dela (últimas 24 horas). */
  private async ultimaFalhaDeEnvio(unidadeId: string): Promise<ConexaoBot['ultimaFalha']> {
    return this.banco.daConta(async (tx) => {
      const desde = new Date(Date.now() - 24 * 3_600_000);
      const falha = await tx.mensagem.findFirst({
        where: { unidadeId, direcao: 'saida', status: 'falhou', criadoEm: { gte: desde } },
        orderBy: { criadoEm: 'desc' },
        select: { criadoEm: true, erro: true },
      });
      if (!falha) return null;
      const depois = await tx.mensagem.findFirst({
        where: { unidadeId, direcao: 'saida', status: 'enviada', criadoEm: { gt: falha.criadoEm } },
        select: { id: true },
      });
      if (depois) return null;
      return { em: falha.criadoEm.toISOString(), motivo: motivoDaFalha(falha.erro) };
    });
  }

  /** Cria a instância da unidade (uma por unidade), aponta o webhook e devolve o QR. */
  async conectar(unidadeId: string): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    const existente = await this.linhaConexao(unidadeId);
    if (existente?.provedor === 'oficial')
      throw Erros.conflito(
        'Esta unidade usa a API oficial do WhatsApp. Desconecte antes de usar o QR Code.',
      );
    const linha = await this.banco.daConta(async (tx) => {
      if (!existente)
        return tx.botConexao.create({
          data: {
            unidadeId,
            instancia: instanciaDaUnidade(unidadeId),
            provedor: this.provedor.nome,
          },
        });
      if (existente.provedor === this.provedor.nome) return existente;
      return tx.botConexao.update({
        where: { unidadePrincipalId: unidadeId },
        data: { provedor: this.provedor.nome },
      });
    });
    try {
      let e = await this.provedor.conectar(linha.instancia, this.config.whatsapp.webhookUrl);
      // Testes da conta de QA (05/12/2026): o painel dizia desconectado (caiu ou o dono
      // desconectou) e o provedor ainda dizia "conectado", com a sessão morta no celular. O dono
      // pediu para conectar: desfaz a sessão velha e começa outra, com QR novo.
      if (linha.status === 'desconectado' && e.status === 'conectado') {
        const instancia = await this.desfazerSessao(unidadeId, linha.instancia);
        e = await this.provedor.conectar(instancia, this.config.whatsapp.webhookUrl);
      }
      return await this.gravar(unidadeId, e);
    } catch (e) {
      return this.falha(unidadeId, linha, e);
    }
  }

  /**
   * Retoma as automáticas pausadas pela proteção do número: o dono resolveu a causa (chip novo,
   * celular com internet). Fica na auditoria com o motivo e a pausa que havia.
   */
  async retomarAutomaticas(unidadeId: string, motivo: string): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    const linha = await this.linhaConexao(unidadeId);
    if (!linha) throw Erros.naoEncontrado('Esta unidade ainda não conectou o WhatsApp.');
    if (!linha.pausadoAte || linha.pausadoAte <= new Date())
      throw Erros.conflito('As mensagens automáticas deste número não estão pausadas.');
    await this.banco.daConta(async (tx) => {
      await tx.botConexao.update({
        where: { unidadePrincipalId: unidadeId },
        data: { pausadoAte: null, pausaMotivo: null, retomadoEm: new Date() },
      });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: linha.id,
        acao: 'retomar_automaticas',
        antes: { pausadoAte: linha.pausadoAte, pausaMotivo: linha.pausaMotivo },
        depois: { pausadoAte: null, motivo },
      });
    });
    return this.conexao(unidadeId);
  }

  /** API oficial da Meta (ADR 0038): liga o número e, se havia QR Code, encerra a sessão dele. */
  async conectarOficial(unidadeId: string, d: ConectarOficialEntrada): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    const antes = await this.linhaConexao(unidadeId);
    await this.oficial.conectar({ unidadeId }, d);
    if (antes && antes.provedor !== 'oficial')
      await this.provedor
        .desconectar(antes.instancia)
        .catch((e: Error) =>
          this.logger.warn(`Sessão antiga do QR Code (${antes.instancia}): ${e.message}`),
        );
    return this.conexao(unidadeId);
  }

  /** Agendar numa tela dentro do WhatsApp (ADR 0039). */
  async mudarTela(unidadeId: string, ligada: boolean): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    await this.oficial.mudarTela(unidadeId, ligada);
    return this.conexao(unidadeId);
  }

  /** Desliga o número. Gravado antes, para o aviso de "caiu" não aparecer. */
  async desconectar(unidadeId: string): Promise<ConexaoBot> {
    exigirUnidade(unidadeId, GESTAO);
    const linha = await this.linhaConexao(unidadeId);
    if (!linha) throw Erros.naoEncontrado('Esta unidade ainda não conectou o WhatsApp.');
    if (linha.provedor === 'oficial') {
      await this.oficial.desconectar({ unidadeId });
      return this.conexao(unidadeId);
    }
    const atualizada = await this.banco.daConta(async (tx) => {
      const r = await tx.botConexao.update({
        where: { unidadePrincipalId: unidadeId },
        data: { status: 'desconectado', caiuEm: null, numero: null },
      });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: linha.id,
        acao: 'desconectar',
        antes: { status: linha.status, numero: linha.numero },
        depois: { status: 'desconectado' },
      });
      return r;
    });
    try {
      await this.desfazerSessao(unidadeId, linha.instancia);
      return this.resposta(unidadeId, atualizada);
    } catch (e) {
      return this.falha(unidadeId, atualizada, e);
    }
  }

  /**
   * Apaga a sessão no provedor. Se ele não conseguir (produção, 05/12/2026: a Evolution seguia
   * "open" com a sessão encerrada pelo celular e recusava apagar), a unidade passa a usar uma
   * instância nova: o próximo Conectar começa do zero, com QR. A velha fica sem dono (o webhook
   * dela não acha conexão) e é apagada quando der. Devolve a instância que vale agora.
   */
  private async desfazerSessao(unidadeId: string, instancia: string): Promise<string> {
    try {
      await this.provedor.desconectar(instancia);
      return instancia;
    } catch (e) {
      const nova = `${instanciaDaUnidade(unidadeId)}-${Date.now().toString(36)}`;
      this.logger.warn(
        `WhatsApp da unidade ${unidadeId}: não deu para apagar ${instancia} (${(e as Error).message}); segue com ${nova}`,
      );
      await this.banco.daConta((tx) =>
        tx.botConexao.update({
          where: { unidadePrincipalId: unidadeId },
          data: { instancia: nova },
        }),
      );
      return nova;
    }
  }
}
