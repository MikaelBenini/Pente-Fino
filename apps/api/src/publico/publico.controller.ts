import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  configuracaoDoSistema,
  fotoInstagramAssinada,
  pedidoDeExclusao,
  clienteDoToken,
  criarLinkDoHorario,
  linkDaFichaDoAgendamento,
  duracaoDosServicos,
  primeiroHorarioPossivel,
  faltasRecentes,
  usarToken,
  precosPropriosVigentes,
  precoServicoVigente,
  Prisma,
  type Transacao,
  estadoAssinatura,
  temNaConta,
  paginasDeBarbeariaNoGoogle,
  sitesDeBarbeariaNoGoogle,
  whatsappDaUnidade,
  agendaDaConta,
} from '@pente-fino/db';
import {
  lerRegrasAgendamento,
  conferirRespostasAgenda,
  lerPerguntasAgendamento,
  NOME_ARQUIVO_FOTO_INSTAGRAM,
  CODIGO_EXCLUSAO_INSTAGRAM,
  type PedidoExclusaoPublico,
  agendamentoPublicoSchema,
  deveOferecerAntecipar,
  esperaPublicaSchema,
  type EsperaPublicaCriada,
  type EsperaPublicaEntrada,
  bloqueadoPorFaltas,
  caminhoDoHorario,
  cadastroContaSchema,
  confirmarEmailSchema,
  emailDescartavel,
  pareceRobo,
  type ConfirmarEmailEntrada,
  dataLocal,
  formatarDiaPorExtenso,
  formatarHora,
  slugSchema,
  TEXTO_AGENDAR_POR_AQUI,
  TEXTO_ATIVAR_LEMBRETES,
  type ClienteDoLink,
  variantesTelefone,
  type LembretesDoSite,
  type AgendamentoPublicoCriado,
  type AgendamentoPublicoEntrada,
  type CadastroContaEntrada,
  type HorarioLivre,
  type Sessao,
  type UnidadePublica,
  lerConfiguracaoPublica,
  type ContatoSite,
  type TabelaPrecosPlanos,
  temRecurso,
  CORES_SITE,
  lerSite,
  estiloDoAgendamento,
  lerVisualAgendamento,
  previaDoLink,
  siteBarbeariaSchema,
  normalizarDominio,
  type VisualAgendamentoPublico,
  type DominioPublico,
  type SitePublico,
  type TipoEndereco,
  podeContratarAutomacoes,
  DIAS_TESTE_INDICADA,
  linkWaMe,
  enderecoCompleto,
  linkMapaDaUnidade,
  vocabulario,
  automacoesIncluidasNaLicenca,
  licencaDaContaNova,
  temAgenda,
} from '@pente-fino/shared';
import { lerFotoPostagem } from '../instagram/fotos-postagem.js';
import { IndicacaoService } from '../indicacao/indicacao.controller.js';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { criarContaComDono } from '../conta/criar-conta.js';
import { AgendaService } from '../agenda/agenda.service.js';
import { AuthService } from '../auth/auth.service.js';
import { LimiteAutenticacao, Publico } from '../auth/decoradores.js';
import { gerarHashSenha } from '../auth/senhas.js';
import { BancoService } from '../comum/banco.service.js';
import { PrecosService } from '../comum/precos.service.js';
import { EmailsService } from '../emails/emails.service.js';
import { Erros } from '../comum/erros.js';
import { LimiteCadastro } from './limite-cadastro.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { EventosService } from '../filas/filas.module.js';
import { Consulta, Corpo, PipeZod } from '../comum/validacao.js';
import { emSequencia, umPorVez } from '../comum/sequencia.js';
import { ChatService } from '../chat/chat.service.js';
import { montarSitePublico } from './site.js';
import { lerFoto, lerPdfDoMenu } from '../site/fotos.js';

const slugParam = new PipeZod(slugSchema);

/** Lote 7l: o visual da página de agendamento, só quando o dono ligou. */
function visualPublico(u: {
  agendamentoVisual: unknown;
  sitePublicado: unknown;
  siteSlug: string | null;
}): VisualAgendamentoPublico | null {
  const v = lerVisualAgendamento(u.agendamentoVisual);
  if (!v?.ativo) return null;
  return {
    cor: CORES_SITE[v.cor].hex,
    logo: v.logo ?? null,
    capa: v.capa ?? null,
    capaNoFundo: !!v.capa && !!v.capaNoFundo,
    titulo: v.titulo,
    texto: v.texto,
    site: v.linkSite && u.sitePublicado && u.siteSlug ? `/s/${u.siteSlug}` : null,
    ...estiloDoAgendamento(v, u.sitePublicado),
    marcaPenteFino: v.marcaPenteFino ?? true,
  };
}
const consultaDominio = z.object({ domain: z.string().min(4).max(260) });

/** "Prefere pelo WhatsApp?": o bot conectado e marcando pela conversa. */
async function linkAgendarPelaConversa(tx: Transacao, unidadeId: string, regras: unknown) {
  if (!lerRegrasAgendamento(regras).pelaConversa) return null;
  const c = await tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
  if (c?.status !== 'conectado' || !c.numero) return null;
  return `https://wa.me/${c.numero}?text=${encodeURIComponent(TEXTO_AGENDAR_POR_AQUI)}`;
}

const consultaToken = z.object({ c: z.string().regex(/^[A-Za-z0-9_-]{10,20}$/, 'Link inválido.') });

/** Avisos pelo WhatsApp: ligados se já conversou; se não, o botão para ativar (proteção do número). */
export async function ativacaoDosAvisos(
  tx: Transacao,
  unidadeId: string,
  telefone: string,
): Promise<EsperaPublicaCriada> {
  const c = await tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
  if (c?.status !== 'conectado' || !c.numero) return { lembretes: null, linkLembretes: null };
  const falou = await tx.mensagem.findFirst({
    where: { unidadeId, telefone: { in: variantesTelefone(telefone) }, direcao: 'entrada' },
    select: { id: true },
  });
  return falou
    ? { lembretes: 'ligados', linkLembretes: null }
    : {
        lembretes: 'ativar',
        linkLembretes: `https://wa.me/${c.numero}?text=${encodeURIComponent(TEXTO_ATIVAR_LEMBRETES)}`,
      };
}

/** Número do bot que manda os lembretes: WhatsApp conectado e lembretes ligados nas regras. */
async function numeroDosLembretes(tx: Transacao, unidadeId: string, regras: unknown) {
  if (lerRegrasAgendamento(regras).lembretesHoras.length === 0) return null;
  const c = await tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
  return c?.status === 'conectado' && c.numero ? c.numero : null;
}
const consultaHorarios = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida.' }),
  servicoIds: z
    .string()
    .transform((s) => s.split(',').filter(Boolean))
    .pipe(z.array(z.uuid()).min(1).max(5)),
  profissionalId: z.uuid().optional(),
});
/** Até quantos horários futuros um mesmo telefone pode ter pelo link. */
/** Até quantos dias à frente o link aceita agendar. */

@ApiTags('Público (sem login)')
@Controller('publico')
export class PublicoController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AgendaService) private readonly agenda: AgendaService,
    @Inject(EventosService) private readonly eventos: EventosService,
    @Inject(PrecosService) private readonly precosServico: PrecosService,
    @Inject(EmailsService) private readonly emails: EmailsService,
    @Inject(LimiteCadastro) private readonly limiteCadastro: LimiteCadastro,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(ChatService) private readonly chat: ChatService,
    @Inject(IndicacaoService) private readonly indicacao: IndicacaoService,
  ) {}

  // ─── Cadastro de conta ──────────────────────────────────────────────────

  @Get('precos')
  @Publico()
  @ApiOperation({ summary: 'Preços dos planos que valem hoje (site e cadastro)' })
  async precos(): Promise<TabelaPrecosPlanos> {
    return this.precosServico.vigente(dataLocal(new Date()));
  }

  @Get('contato')
  @Publico()
  @ApiOperation({ summary: 'WhatsApp comercial do site de vendas (rodapé e fim da página)' })
  async contato(): Promise<ContatoSite> {
    return lerConfiguracaoPublica(await configuracaoDoSistema(this.banco.prisma)).contatoSite;
  }

  // Sem o limite do login (10/min): toda página do site confere a oferta, e quem navegava
  // estourava o limite e perdia o cupom (revisão de 16/11/2026). Fica o limite geral por IP.
  @Get('cupom/:codigo')
  @Publico()
  @ApiOperation({ summary: 'Conferir um cupom antes de se cadastrar (desconto ou o motivo)' })
  async cupom(
    @Param('codigo') codigo: string,
  ): Promise<{ codigo: string; descontoBp: number; restantes: number | null }> {
    const r = await this.precosServico.cupomValido(codigo.slice(0, 30));
    return { codigo: r.cupom!, descontoBp: r.descontoBp, restantes: r.restantes };
  }

  @Post('contas')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar conta (barbearia + dono) e já entrar' })
  async cadastrar(
    @Corpo(cadastroContaSchema) d: CadastroContaEntrada,
    @Req() req: Request,
  ): Promise<Sessao> {
    // Robôs (Etapa 15.4): campo isca ou envio rápido demais; recusa sem dizer por quê.
    if (pareceRobo(d, Date.now(), this.config.cadastro.tempoMinimoMs))
      throw Erros.requisicaoInvalida(
        'cadastro_recusado',
        'Não foi possível criar a conta agora. Confira os dados e tente de novo.',
      );
    if (emailDescartavel(d.email))
      throw Erros.validacao([
        {
          campo: 'email',
          mensagem: 'Use um e-mail permanente: ele recebe a confirmação e os avisos.',
        },
      ]);
    await this.limiteCadastro.conferir(req.ip);
    const existente = await this.banco.semConta({ loginEmail: d.email }, (tx) =>
      tx.usuario.findFirst({ where: { email: d.email } }),
    );
    if (existente)
      throw Erros.conflito(
        'Este e-mail já tem conta. Entre com ele e, no menu, use "Abrir outro negócio" para criar mais um (ou "Esqueci minha senha").',
      );
    const senhaHash = await gerarHashSenha(d.senha);
    const contaId = randomUUID();
    // Dias de teste e versão dos termos vêm da administração (com padrão do sistema).
    const { teste } = lerConfiguracaoPublica(await configuracaoDoSistema(this.banco.prisma));
    const desconto = await this.precosServico.cupomValido(d.cupom);
    // Indique e ganhe: quem chega pelo link de indicação ganha 30 dias de teste.
    // Licença escolhida na página de vendas (ADR 0015).
    const licencaNova = licencaDaContaNova(d);
    if ('erro' in licencaNova)
      throw Erros.validacao([{ campo: 'plano', mensagem: licencaNova.erro }]);
    const indicadoPor = await this.indicacao.codigoValido(d.indicacao);
    const dias = indicadoPor ? Math.max(teste.dias, DIAS_TESTE_INDICADA) : teste.dias;
    const testeAte = new Date(Date.now() + dias * 86_400_000);
    let sessao: Sessao;
    let linkConfirmacao: string | undefined;
    try {
      sessao = await this.banco.naConta(contaId, async (tx) => {
        const { donoId } = await criarContaComDono(tx, {
          contaId,
          nome: d.barbearia,
          plano: d.plano,
          ciclo: d.ciclo,
          licenca: licencaNova.licenca,
          segmento: licencaNova.segmento,
          automacoesContratadas:
            d.automacoes &&
            podeContratarAutomacoes(d.plano) &&
            !automacoesIncluidasNaLicenca(licencaNova.licenca),
          agendaContratada: licencaNova.licenca === 'atendimento' && d.agenda,
          testeAte,
          cupom: desconto.cupom,
          descontoBp: desconto.descontoBp,
          indicadoPor,
          // De onde veio (anúncio, campanha, site): site T2 e admin F2.
          ...(d.origem && Object.keys(d.origem).length ? { origem: d.origem } : {}),
          aceiteTermos: teste.versaoTermos,
          // Começa sem e-mail confirmado: o link vai no e-mail de boas-vindas.
          dono: {
            nome: d.nome,
            email: d.email,
            senhaHash,
            emailConfirmadoEm: null,
            telefone: d.whatsapp ?? null,
          },
        });
        linkConfirmacao = (await this.auth.criarLinkDeConfirmacao(tx, donoId)).link;
        return this.auth.montarSessao(tx, donoId);
      });
    } catch (e) {
      // Dois cadastros com o mesmo e-mail ao mesmo tempo.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw Erros.conflito(
          'Este e-mail já tem conta. Entre com ele ou use "Esqueci minha senha".',
        );
      }
      throw e;
    }
    // Admin F6: se conversou no chat antes, a conversa fica ligada à conta (conversão do chat).
    if (d.chat)
      await this.chat.vincularConta(d.chat.id, d.chat.token, contaId).catch(() => undefined);
    // A conta já existe: falha no e-mail não desfaz o cadastro.
    await this.emails
      .boasVindas({
        contaId,
        para: d.email,
        nome: d.nome,
        conta: d.barbearia,
        testeAte,
        dias: teste.dias,
        link: linkConfirmacao,
      })
      .catch(() => undefined);
    return sessao;
  }

  @Post('confirmar-email')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirmar o e-mail pelo link (cadastro pelo site)' })
  async confirmarEmail(@Corpo(confirmarEmailSchema) d: ConfirmarEmailEntrada): Promise<void> {
    await this.auth.confirmarEmail(d.token);
  }

  // ─── Link público de agendamento ────────────────────────────────────────

  /** Acha a unidade pelo endereço (só com o link ligado) e devolve a conta dela. */
  private async unidade(slug: string) {
    const u = await this.banco.semConta({ slugPublico: slug }, (tx) =>
      tx.unidade.findUnique({ where: { slug } }),
    );
    if (!u || !u.agendamentoPublico || !u.ativa)
      throw Erros.naoEncontrado('Esta página de agendamento não existe ou foi desligada.');
    return u;
  }

  @Get('agendamento/:slug')
  @Publico()
  @ApiOperation({ summary: 'Dados da página de agendamento: serviços com preço e barbeiros' })
  async pagina(@Param('slug', slugParam) slug: string): Promise<UnidadePublica> {
    const u = await this.unidade(slug);
    const hoje = dataLocal(new Date());
    return this.banco.naConta(u.contaId, async (tx) => {
      const [conta, servicos, profissionais] = await emSequencia([
        tx.conta.findUniqueOrThrow({ where: { id: u.contaId } }),
        tx.servico.findMany({
          where: { ativo: true, unidadeIds: { has: u.id } },
          orderBy: [{ ehExtra: 'asc' }, { nome: 'asc' }],
        }),
        tx.profissional.findMany({
          where: { unidadeId: u.id, ativo: true },
          include: { usuario: true },
          orderBy: { usuario: { nome: 'asc' } },
        }),
      ]);
      // Bot de WhatsApp sem a Agenda adicional (ADR 0021): não há link de agendamento.
      if (!temAgenda(conta.licenca, conta.agendaContratada))
        throw Erros.naoEncontrado('Este endereço não marca horário pelo link.');
      const comPreco = await umPorVez(servicos, async (s) => ({
        id: s.id,
        nome: s.nome,
        duracaoMin: s.duracaoMin,
        ehExtra: s.ehExtra,
        preco: (await precoServicoVigente(tx, s.id, u.id, hoje)) ?? null,
      }));
      return {
        nome: u.nome,
        barbearia: conta.nome,
        segmento: conta.segmento,
        aparecerNoGoogle: u.aparecerNoGoogle,
        endereco: enderecoCompleto(u),
        mapa: linkMapaDaUnidade(u),
        telefone: u.telefone,
        whatsapp: await whatsappDaUnidade(tx, u),
        // Só o que tem preço na unidade pode ser agendado pelo cliente.
        servicos: comPreco.filter((s) => s.preco !== null),
        profissionais: await (async () => {
          // Fotos da equipe postas no site (publicado ou, sem ele, o rascunho).
          const fotosDaEquipe =
            siteBarbeariaSchema.safeParse(u.sitePublicado ?? u.siteRascunho).data?.equipe ?? {};
          // Preço por barbeiro: o próprio de cada serviço (só os que ele mudou), numa consulta só.
          const proprios = await precosPropriosVigentes(
            tx,
            profissionais.map((p) => p.id),
            hoje,
          );
          const doCatalogo = new Set(comPreco.map((s) => s.id));
          return profissionais.map((p) => ({
            id: p.id,
            nome: p.usuario.nome.split(' ')[0]!,
            servicoIds: p.servicoIds,
            foto: fotosDaEquipe[p.id]?.foto ?? null,
            precos: Object.fromEntries(
              Object.entries(proprios.get(p.id) ?? {}).filter(([id]) => doCatalogo.has(id)),
            ),
          }));
        })(),
        lembretesWhatsapp: !!(await numeroDosLembretes(tx, u.id, u.regrasAgendamento)),
        linkWhatsappAgendar: await linkAgendarPelaConversa(tx, u.id, u.regrasAgendamento),
        listaEspera: await temNaConta(tx, 'listaEspera'),
        outrasUnidades: (
          await tx.unidade.findMany({
            where: {
              id: { not: u.id },
              ativa: true,
              agendamentoPublico: true,
              slug: { not: null },
            },
            select: { slug: true, nome: true, endereco: true },
            orderBy: { nome: 'asc' },
          })
        ).map((o) => ({ slug: o.slug!, nome: o.nome, endereco: o.endereco })),
        visual: visualPublico(u),
        perguntas: (() => {
          const c = lerPerguntasAgendamento(conta.perguntasAgendamento);
          return c.onde === 'desligado' ? [] : c.perguntas;
        })(),
        previa: previaDoLink(
          lerVisualAgendamento(u.agendamentoVisual),
          siteBarbeariaSchema.safeParse(u.sitePublicado ?? u.siteRascunho).data ?? null,
        ),
      };
    });
  }

  @Get('site/:slug')
  @Publico()
  @ApiOperation({
    summary: 'Site publicado da barbearia (blocos do dono e dados vivos); 404 sem site publicado',
  })
  async site(@Param('slug', slugParam) slug: string): Promise<SitePublico> {
    // Lote 7d: o site tem endereço próprio (/s/<site_slug>), separado do link de agendamento.
    const u = await this.banco.semConta({ slugSite: slug }, (tx) =>
      tx.unidade.findUnique({ where: { siteSlug: slug } }),
    );
    if (!u || !u.ativa || !u.sitePublicado)
      throw Erros.naoEncontrado('Este site ainda não foi publicado.');
    return this.banco.naConta(u.contaId, async (tx) => {
      const conta = await tx.conta.findUniqueOrThrow({ where: { id: u.contaId } });
      return montarSitePublico(
        tx,
        u,
        lerSite(u.sitePublicado, conta.nome, vocabulario(conta.segmento)),
      );
    });
  }

  @Get('dominio/:host')
  @Publico()
  @ApiOperation({
    summary: 'Domínio próprio (lote 7e): os endereços do site e do agendamento da unidade',
  })
  async dominio(@Param('host') host: string): Promise<DominioPublico> {
    const u = await this.unidadePeloDominio(host);
    if (!u) throw Erros.naoEncontrado('Domínio não cadastrado.');
    return { siteSlug: u.siteSlug!, slugAgendamento: u.agendamentoPublico && u.slug ? u.slug : '' };
  }

  @Get('dominio-liberado')
  @Publico()
  @ApiOperation({
    summary: 'Pergunta do Caddy antes de emitir o certificado: o domínio é de uma barbearia?',
  })
  async dominioLiberado(@Consulta(consultaDominio) q: z.infer<typeof consultaDominio>): Promise<{
    ok: true;
  }> {
    if (!(await this.unidadePeloDominio(q.domain)))
      throw Erros.naoEncontrado('Domínio não cadastrado.');
    return { ok: true };
  }

  /** Unidade do domínio conferido, com site publicado; aceita com ou sem "www.". */
  private async unidadePeloDominio(host: string) {
    const dominio = normalizarDominio(host);
    if (!dominio) return null;
    const u = await this.banco.semConta({ dominio }, (tx) =>
      tx.unidade.findUnique({ where: { dominio } }),
    );
    return u?.ativa && u.siteSlug && u.sitePublicado ? u : null;
  }

  @Get('endereco-antigo/:tipo/:slug')
  @Publico()
  @ApiOperation({
    summary:
      'Endereço que a unidade deixou de usar: devolve o atual (link ou site) para redirecionar',
  })
  async enderecoAntigo(
    @Param('tipo', new PipeZod(z.enum(['agendamento', 'site']))) tipo: TipoEndereco,
    @Param('slug', slugParam) slug: string,
  ): Promise<{ slug: string }> {
    const antigo = await this.banco.semConta({ enderecoAntigo: `${tipo}:${slug}` }, (tx) =>
      tx.enderecoAntigo.findFirst({ where: { tipo, slug }, orderBy: { criadoEm: 'desc' } }),
    );
    const atual = antigo
      ? await this.banco.naConta(antigo.contaId, async (tx) => {
          const u = await tx.unidade.findUnique({ where: { id: antigo.unidadeId } });
          if (!u?.ativa) return null;
          if (tipo === 'site') return u.sitePublicado ? u.siteSlug : null;
          return u.agendamentoPublico ? u.slug : null;
        })
      : null;
    if (!atual || atual === slug) throw Erros.naoEncontrado('Endereço não encontrado.');
    return { slug: atual };
  }

  @Get('fotos/:arquivo')
  @Publico()
  @ApiOperation({ summary: 'Foto do site da barbearia (<id>-640.webp ou <id>-1600.webp)' })
  async foto(@Param('arquivo') arquivo: string, @Res() res: Response): Promise<void> {
    const dados = await lerFoto(this.config.fotosDir, arquivo);
    if (!dados) {
      res
        .status(404)
        .json({ erro: { codigo: 'nao_encontrado', mensagem: 'Foto não encontrada.' } });
      return;
    }
    // O id não muda e o arquivo nunca é reescrito: pode guardar por um ano.
    res
      .status(200)
      .set({
        'content-type': 'image/webp',
        'cache-control': 'public, max-age=31536000, immutable',
      })
      .send(dados);
  }

  @Get('exclusao-instagram/:codigo')
  @Publico()
  @ApiOperation({ summary: 'Andamento do pedido de exclusão de dados do Instagram, pelo código' })
  async exclusaoInstagram(@Param('codigo') codigo: string): Promise<PedidoExclusaoPublico> {
    const p = CODIGO_EXCLUSAO_INSTAGRAM.test(codigo)
      ? await pedidoDeExclusao(this.banco.prisma, codigo)
      : null;
    if (!p) throw Erros.naoEncontrado('Pedido não encontrado. Confira o código.');
    return p;
  }

  @Get('instagram/:arquivo')
  @Publico()
  @ApiOperation({
    summary: 'Foto de postagem do Instagram (ig-<id>.jpg), só com o endereço assinado',
  })
  async fotoInstagram(
    @Param('arquivo') arquivo: string,
    @Query('ate') ate: string,
    @Query('a') a: string,
    @Res() res: Response,
  ): Promise<void> {
    const fotoId = NOME_ARQUIVO_FOTO_INSTAGRAM.exec(arquivo)?.[1];
    const vale =
      fotoId &&
      fotoInstagramAssinada(this.config.plataforma.chave, {
        fotoId,
        ate: String(ate),
        a: String(a),
      });
    const dados = vale ? await lerFotoPostagem(this.config.fotosDir, fotoId) : null;
    if (!dados) {
      res
        .status(404)
        .json({ erro: { codigo: 'nao_encontrado', mensagem: 'Foto não encontrada.' } });
      return;
    }
    res
      .status(200)
      .set({ 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=3600' })
      .send(dados);
  }

  @Get('arquivos/:arquivo')
  @Publico()
  @ApiOperation({ summary: 'PDF do menu do bot (<id>.pdf), mandado como link no Instagram' })
  async arquivo(@Param('arquivo') arquivo: string, @Res() res: Response): Promise<void> {
    const dados = await lerPdfDoMenu(this.config.fotosDir, arquivo);
    if (!dados) {
      res
        .status(404)
        .json({ erro: { codigo: 'nao_encontrado', mensagem: 'Arquivo não encontrado.' } });
      return;
    }
    res
      .status(200)
      .set({
        'content-type': 'application/pdf',
        'content-disposition': 'inline',
        'x-content-type-options': 'nosniff',
        'cache-control': 'public, max-age=31536000, immutable',
      })
      .send(dados);
  }

  @Get('paginas')
  @Publico()
  @ApiOperation({
    summary: 'Páginas de barbearia que aparecem no Google (para o sitemap): endereço e data',
  })
  async paginas(): Promise<{ slug: string; atualizadoEm: string }[]> {
    const linhas = await paginasDeBarbeariaNoGoogle(this.banco.prisma);
    return linhas.map((l) => ({ slug: l.slug, atualizadoEm: l.atualizado_em.toISOString() }));
  }

  @Get('sites')
  @Publico()
  @ApiOperation({
    summary: 'Sites de barbearia publicados que aparecem no Google (para o sitemap)',
  })
  async sites(): Promise<{ slug: string; atualizadoEm: string }[]> {
    const linhas = await sitesDeBarbeariaNoGoogle(this.banco.prisma);
    return linhas.map((l) => ({ slug: l.site_slug, atualizadoEm: l.publicado_em.toISOString() }));
  }

  @Get('agendamento/:slug/cliente')
  @Publico()
  @LimiteAutenticacao()
  @ApiOperation({ summary: 'Quem veio pelo link do bot: nome e telefone para preencher' })
  async clienteDoLink(
    @Param('slug', slugParam) slug: string,
    @Consulta(consultaToken) q: z.infer<typeof consultaToken>,
  ): Promise<ClienteDoLink> {
    const u = await this.unidade(slug);
    return this.banco.naConta(u.contaId, async (tx) => {
      const t = await clienteDoToken(tx, u.id, q.c);
      if (!t?.cliente.telefone)
        throw Erros.naoEncontrado('Este link já foi usado ou venceu. Preencha seus dados.');
      return { nome: t.cliente.nome, telefone: t.cliente.telefone };
    });
  }

  @Get('agendamento/:slug/horarios')
  @Publico()
  @ApiOperation({ summary: 'Horários livres para os serviços escolhidos' })
  async horarios(
    @Param('slug', slugParam) slug: string,
    @Consulta(consultaHorarios) c: z.infer<typeof consultaHorarios>,
  ): Promise<HorarioLivre[]> {
    const u = await this.unidade(slug);
    const regras = lerRegrasAgendamento(u.regrasAgendamento);
    this.exigirJanela(c.data, regras.janelaDias);
    return this.banco.naConta(u.contaId, async (tx) => {
      const duracao = await this.duracao(tx, c.servicoIds, u.id);
      return this.agenda.calcularLivres(tx, u.id, c.data, duracao, c.profissionalId, {
        antecedenciaMin: regras.antecedenciaMin,
        servicoIds: c.servicoIds,
      });
    });
  }

  @Post('agendamento/:slug')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Agendar pelo link (cria cliente pelo telefone e a comanda prevista)' })
  async agendar(
    @Param('slug', slugParam) slug: string,
    @Corpo(agendamentoPublicoSchema) d: AgendamentoPublicoEntrada,
  ): Promise<AgendamentoPublicoCriado> {
    const u = await this.unidade(slug);
    const regras = lerRegrasAgendamento(u.regrasAgendamento);
    this.exigirJanela(dataLocal(new Date(d.inicio)), regras.janelaDias);
    if (new Date(d.inicio).getTime() < Date.now() + regras.antecedenciaMin * 60_000)
      throw Erros.requisicaoInvalida(
        'horario_passado',
        regras.antecedenciaMin > 0
          ? `Pelo link, marque com pelo menos ${regras.antecedenciaMin} minutos de antecedência. Escolha outro horário.`
          : 'Este horário já passou. Escolha outro.',
      );
    const r = await this.banco.naConta(u.contaId, async (tx) => {
      if (!(await agendaDaConta(tx)))
        throw Erros.naoEncontrado('Este endereço não marca horário pelo link.');
      // Veio pelo link do bot: o telefone é o do token (uso único), não o digitado.
      const doLink = d.c ? await clienteDoToken(tx, u.id, d.c) : null;
      if (doLink) {
        if (!(await usarToken(tx, doLink.tokenId)))
          throw Erros.conflito('Este link já foi usado. Preencha seus dados.');
        if (doLink.cliente.telefone) d = { ...d, telefone: doLink.cliente.telefone };
      }
      // Perguntas do dono antes de marcar (ADR 0031): obrigatória sem resposta não passa.
      const perguntas = conferirRespostasAgenda(
        lerPerguntasAgendamento(
          (await tx.conta.findFirstOrThrow({ select: { perguntasAgendamento: true } }))
            .perguntasAgendamento,
        ),
        d.servicoIds,
        d.respostas ?? {},
      );
      if (perguntas.erros.length)
        throw Erros.validacao(
          perguntas.erros.map((e) => ({
            campo: `respostas.${e.perguntaId}`,
            mensagem: e.mensagem,
          })),
        );
      // Conta só para consulta não recebe agendamento novo pelo link.
      if ((await estadoAssinatura(tx)).somenteLeitura)
        throw Erros.conflito(
          'O agendamento pelo link está indisponível no momento. Fale com a equipe pelo telefone ou WhatsApp.',
        );
      const cliente = await tx.cliente.findFirst({
        where: { telefone: { in: variantesTelefone(d.telefone) } },
        orderBy: { criadoEm: 'asc' },
      });
      if (
        cliente &&
        bloqueadoPorFaltas(await faltasRecentes(tx, cliente.id, new Date(), regras), regras)
      )
        throw Erros.conflito(
          'Para marcar um novo horário, fale com a equipe pelo WhatsApp ou telefone.',
        );
      if (cliente) {
        const futuros = await tx.agendamento.count({
          where: {
            clienteId: cliente.id,
            unidadeId: u.id,
            inicio: { gt: new Date() },
            status: { in: ['agendado', 'confirmado'] },
          },
        });
        if (futuros >= regras.maxFuturos) {
          throw Erros.conflito(
            'Você já tem horários marcados com a gente. Para mudar, fale com a equipe pelo WhatsApp.',
          );
        }
      }
      // "Avisar se vagar antes": a grade do dia antes de marcar e o primeiro horário possível.
      const diaEscolhido = dataLocal(new Date(d.inicio));
      const livresAntes = (
        await this.agenda.calcularLivres(
          tx,
          u.id,
          diaEscolhido,
          await duracaoDosServicos(tx, d.servicoIds),
          d.profissionalId,
          {
            antecedenciaMin: regras.antecedenciaMin,
          },
        )
      ).flatMap((l) => l.inicios);
      const primeiroPossivel = await primeiroHorarioPossivel(
        tx,
        u.id,
        [d.profissionalId],
        diaEscolhido,
        new Date(),
        regras.antecedenciaMin,
      );
      const comandaId = await this.agenda.criarAgendamento(
        tx,
        {
          unidadeId: u.id,
          profissionalId: d.profissionalId,
          ...(cliente
            ? { clienteId: cliente.id }
            : { clienteNovo: { nome: d.nome, telefone: d.telefone } }),
          inicio: d.inicio,
          servicoIds: d.servicoIds,
          origem: 'link',
          encaixe: false,
          confirmarEncaixe: false,
        },
        null,
        perguntas.respostas,
      );
      const c = await tx.comanda.findUniqueOrThrow({
        where: { id: comandaId },
        include: {
          agendamento: true,
          profissional: { include: { usuario: true } },
          itens: { include: { servico: true } },
        },
      });
      // Marcou pelo site: da próxima vez o bot já manda o link.
      if (c.clienteId)
        await tx.cliente.update({ where: { id: c.clienteId }, data: { canalPreferido: 'site' } });
      // Caixa de lembretes marcada: aceite gravado no cliente. Os lembretes só saem para quem
      // já escreveu para a unidade (proteção do número); se ainda não, o botão abre a conversa.
      let lembretes: LembretesDoSite = null;
      let linkLembretes: string | null = null;
      const numero = d.lembretes ? await numeroDosLembretes(tx, u.id, u.regrasAgendamento) : null;
      if (d.lembretes && c.clienteId) {
        await tx.cliente.update({
          where: { id: c.clienteId },
          data: { consentimentoMsg: true, consentimentoEm: new Date() },
        });
        if (numero) {
          const falou = await tx.mensagem.findFirst({
            where: {
              unidadeId: u.id,
              telefone: { in: variantesTelefone(d.telefone) },
              direcao: 'entrada',
            },
            select: { id: true },
          });
          lembretes = falou ? 'ligados' : 'ativar';
          if (!falou)
            linkLembretes = `https://wa.me/${numero}?text=${encodeURIComponent(TEXTO_ATIVAR_LEMBRETES)}`;
        }
      }
      const aceita =
        !!c.clienteId &&
        !!(await tx.cliente.findUnique({ where: { id: c.clienteId } }))?.consentimentoMsg;
      const podeAntecipar =
        aceita &&
        (await temNaConta(tx, 'listaEspera')) &&
        !!primeiroPossivel &&
        deveOferecerAntecipar({
          livres: livresAntes,
          escolhido: new Date(d.inicio).toISOString(),
          primeiroPossivel,
          jaNaLista: false,
        });
      // Link para o cliente remarcar ou cancelar sozinho (o token só aparece aqui).
      // Ficha que o serviço pede (Fase 1d): o cliente já responde daqui, antes de vir.
      const linkFicha = c.clienteId
        ? await linkDaFichaDoAgendamento(tx, {
            chave: this.config.plataforma.chave,
            appUrl: this.config.appUrl,
            clienteId: c.clienteId,
            servicoIds: d.servicoIds,
            agora: new Date(),
          })
        : null;
      return {
        ...c,
        token: await criarLinkDoHorario(tx, c.agendamentoId!),
        linkFicha,
        lembretes,
        linkLembretes,
        podeAntecipar,
      };
    });
    await this.eventos
      .publicar('agendamento.criado', u.contaId, { comandaId: r.id, origem: 'link' })
      .catch(() => undefined);
    await this.agenda.agendarLembretes(u.contaId, r.id);
    await this.agenda.avisarEquipeDaComanda(u.contaId, r.id, 'novo');
    const servicos = r.itens.map((i) => i.servico?.nome ?? 'Serviço');
    const profissional = r.profissional.usuario.nome.split(' ')[0]!;
    const quando = `${formatarDiaPorExtenso(r.agendamento!.inicio)} às ${formatarHora(r.agendamento!.inicio)}`;
    const whatsapp = await this.banco.naConta(u.contaId, (tx) => whatsappDaUnidade(tx, u));
    const mensagem = `Olá! Agendei pelo link: ${servicos.join(' + ')} na ${u.nome}, ${quando}, com ${profissional}. Nome: ${d.nome}.`;
    return {
      inicio: r.agendamento!.inicio.toISOString(),
      fim: r.agendamento!.fim.toISOString(),
      profissional,
      servicos,
      total: r.totalLiquido,
      // O mesmo número do "Prefere marcar pelo WhatsApp?" (testes de 19/11/2026).
      linkWhatsapp: linkWaMe(whatsapp, mensagem),
      linkGerenciar: caminhoDoHorario(r.token),
      linkFicha: r.linkFicha,
      lembretes: r.lembretes,
      linkLembretes: r.linkLembretes,
      podeAntecipar: r.podeAntecipar,
      toleranciaMin: regras.toleranciaAtrasoMin,
    };
  }

  @Post('agendamento/:slug/espera')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: '"Avise-me se vagar": entra na lista de espera do dia pelo site' })
  async esperar(
    @Param('slug', slugParam) slug: string,
    @Corpo(esperaPublicaSchema) d: EsperaPublicaEntrada,
  ): Promise<EsperaPublicaCriada> {
    const u = await this.unidade(slug);
    const regras = lerRegrasAgendamento(u.regrasAgendamento);
    this.exigirJanela(d.dia, regras.janelaDias);
    return this.banco.naConta(u.contaId, async (tx) => {
      const estado = await estadoAssinatura(tx);
      if (estado.somenteLeitura)
        throw Erros.conflito('Indisponível no momento. Fale com a equipe.');
      if (!temRecurso(estado.plano, 'listaEspera', estado.automacoes))
        throw Erros.conflito('Esta unidade não usa lista de espera. Tente outro dia.');
      await duracaoDosServicos(tx, d.servicoIds).catch(() => {
        throw Erros.naoEncontrado('Serviço não encontrado.');
      });
      if (d.profissionalId) {
        const p = await tx.profissional.findUnique({ where: { id: d.profissionalId } });
        if (!p || p.unidadeId !== u.id || !p.ativo)
          throw Erros.naoEncontrado('Profissional não encontrado.');
      }
      const doLink = d.c ? await clienteDoToken(tx, u.id, d.c) : null;
      const telefone = doLink?.cliente.telefone ?? d.telefone;
      const cliente =
        doLink?.cliente ??
        (await tx.cliente.findFirst({
          where: { telefone: { in: variantesTelefone(telefone) } },
          orderBy: { criadoEm: 'asc' },
        })) ??
        (await tx.cliente.create({
          data: { nome: d.nome, telefone, unidadeOrigemId: u.id, origemLead: 'site' },
        }));
      // Pediu para ser avisado: é o aceite para receber mensagens.
      await tx.cliente.update({
        where: { id: cliente.id },
        data: { consentimentoMsg: true, consentimentoEm: new Date() },
      });
      const dia = new Date(`${d.dia}T00:00:00.000Z`);
      const ja = await tx.listaEspera.findFirst({
        where: {
          clienteId: cliente.id,
          unidadeId: u.id,
          dia,
          status: { in: ['aguardando', 'oferecido'] },
        },
      });
      if (!ja)
        await tx.listaEspera.create({
          data: {
            unidadeId: u.id,
            clienteId: cliente.id,
            profissionalId: d.profissionalId,
            servicoIds: d.servicoIds,
            dia,
            deMin: 0,
            ateMin: 24 * 60,
            origem: 'site',
          },
        });
      return ativacaoDosAvisos(tx, u.id, telefone);
    });
  }

  private exigirJanela(dia: string, janelaDias: number) {
    const hoje = dataLocal(new Date());
    const limite = new Date(`${hoje}T12:00:00Z`);
    limite.setUTCDate(limite.getUTCDate() + janelaDias);
    if (dia < hoje || dia > limite.toISOString().slice(0, 10)) {
      throw Erros.validacao([
        { campo: 'data', mensagem: `Escolha um dia entre hoje e os próximos ${janelaDias} dias.` },
      ]);
    }
  }

  private async duracao(tx: Transacao, servicoIds: string[], unidadeId: string): Promise<number> {
    const servicos = await tx.servico.findMany({
      where: { id: { in: servicoIds }, ativo: true, unidadeIds: { has: unidadeId } },
    });
    if (servicos.length !== new Set(servicoIds).size)
      throw Erros.naoEncontrado('Serviço não encontrado.');
    return servicos.reduce((s, x) => s + x.duracaoMin, 0);
  }
}
