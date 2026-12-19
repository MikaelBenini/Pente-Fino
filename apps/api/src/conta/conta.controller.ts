import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { configuracaoDoSistema, estadoAssinatura, Prisma } from '@pente-fino/db';
import {
  DIAS_EXPERIMENTAR,
  podeExperimentar,
  assinarSchema,
  contaSchema,
  automacoesIncluidasNaLicenca,
  limitesDaConta,
  aplicarDesconto,
  descontoQueVale,
  dataLocal,
  precoPorMes,
  type AssinarEntrada,
  type AssinaturaDetalhe,
  type ContaEntrada,
  type EstadoDaConta,
  type FaturaDetalhe,
  trocarPlanoSchema,
  type PreviaTrocaPlano,
  type TrocarPlanoEntrada,
  type EstadoPrimeirosPassos,
  HORAS_LIBERACAO_SUPORTE,
  liberarSuporteSchema,
  type AcessoSuporteDaConta,
  type LiberarSuporteEntrada,
  funcoesDaConta,
  funcoesContaSchema,
  type FuncoesContaEntrada,
  DESCONTO_SEGUNDA_CONTA_BP,
  lerConfiguracaoPublica,
  licencaDaContaNova,
  outroNegocioSchema,
  type OutroNegocioEntrada,
  type Sessao,
  envioFotoSchema,
  NOME_ARQUIVO_FOTO,
  urlDaFoto,
  type EnvioFoto,
  carenciaCheckinSchema,
  agendaAdicionalSchema,
  cancelarAssinaturaSchema,
  type CancelarAssinaturaEntrada,
  agendaCobrada,
  instagramIncluso,
  valorDoInstagram,
  valorDosNumeros,
  precoDoNumeroAdicional,
} from '@pente-fino/shared';
import { randomUUID } from 'node:crypto';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { AuthService } from '../auth/auth.service.js';
import { EmailConfirmadoGuard } from '../auth/email-confirmado.guard.js';
import { criarContaComDono } from './criar-conta.js';
import { PlanoGuard } from '../assinatura/plano.guard.js';
import { Erros } from '../comum/erros.js';
import { LivreSemAssinatura, Papeis } from '../auth/decoradores.js';
import { CobrancaService } from '../cobranca/cobranca.service.js';
import { PrecosService } from '../comum/precos.service.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { emSequencia } from '../comum/sequencia.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { apagarFoto, gravarFoto, processarFoto } from '../site/fotos.js';

@ApiTags('Conta')
@ApiBearerAuth()
@Controller('conta')
export class ContaController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CobrancaService) private readonly cobranca: CobrancaService,
    @Inject(PrecosService) private readonly precos: PrecosService,
    @Inject(PlanoGuard) private readonly planos: PlanoGuard,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  @Get('situacao')
  @ApiOperation({
    summary: 'Situação da assinatura (teste, em dia, atrasada, só consulta) para o aviso do painel',
  })
  situacao(): Promise<EstadoDaConta> {
    return this.banco.daConta((tx) => estadoAssinatura(tx));
  }

  @Get('assinatura')
  @Papeis('dono')
  @ApiOperation({ summary: 'Plano, situação, fatura pendente e histórico de faturas (dono)' })
  async assinatura(): Promise<AssinaturaDetalhe> {
    const cancelamento = await this.cobranca.cancelamentoNaTela();
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      const unidades = await tx.unidade.count({ where: { ativa: true } });
      const instagram = await tx.instagramConexao.count();
      const numeros = await tx.botConexao.count({ where: { unidadePrincipalId: null } });
      const faturas = await tx.faturaAssinatura.findMany({
        orderBy: { vencimento: 'desc' },
        take: 24,
      });
      const dia = (d: Date) => d.toISOString().slice(0, 10);
      // Nota fiscal de cada mensalidade, pelo pagamento do Asaas (admin R2).
      const pagamentos = faturas.flatMap((f) => (f.idExterno ? [f.idExterno] : []));
      const notas = pagamentos.length
        ? await tx.notaFiscalMensalidade.findMany({
            where: { pagamentoId: { in: pagamentos } },
            orderBy: { atualizadoEm: 'desc' },
          })
        : [];
      const notaDe = (idExterno: string | null) => {
        // A mais recente vale: a cancelada que foi reemitida dá lugar à nova.
        const n = idExterno ? notas.find((x) => x.pagamentoId === idExterno) : undefined;
        return n
          ? {
              status: n.status,
              numero: n.numero,
              pdfUrl: n.status === 'emitida' ? n.pdfUrl : null,
            }
          : null;
      };
      const lista: FaturaDetalhe[] = faturas.map((f) => ({
        id: f.id,
        plano: f.plano,
        ciclo: f.ciclo,
        valor: f.valor,
        vencimento: dia(f.vencimento),
        periodoInicio: dia(f.periodoInicio),
        periodoFim: dia(f.periodoFim),
        status: f.status,
        forma: f.forma,
        pagaEm: f.pagaEm?.toISOString() ?? null,
        motivoRecusa: f.motivoRecusa,
        linkPagamento: f.linkPagamento,
        notaFiscal: notaDe(f.idExterno),
      }));
      const pendente =
        [...lista]
          .filter((f) => f.status === 'aberta' || f.status === 'recusada')
          .sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] ?? null;
      const contratada = await this.precos.vigente(conta.precosDesde);
      return {
        estado: await estadoAssinatura(tx),
        plano: conta.plano,
        licenca: conta.licenca,
        ciclo: conta.ciclo,
        automacoes: conta.automacoesContratadas,
        agenda:
          conta.licenca === 'atendimento'
            ? { contratada: conta.agendaContratada, cortesia: conta.agendaCortesia }
            : undefined,
        instagram: {
          contas: instagram,
          incluso: instagramIncluso(conta.plano, conta.licenca),
        },
        numerosAdicionais: {
          quantos: numeros,
          precoCada: precoDoNumeroAdicional(conta.licenca, contratada)[
            conta.ciclo === 'anual' ? 'anualPorMes' : 'mensal'
          ],
        },
        testeAte: conta.testeAte?.toISOString() ?? null,
        precoPorMes:
          aplicarDesconto(
            precoPorMes(
              conta.plano,
              conta.ciclo,
              Math.max(1, unidades),
              contratada,
              conta.automacoesContratadas,
              conta.licenca,
              agendaCobrada(conta),
            ),
            descontoQueVale(
              conta.plano,
              conta.automacoesContratadas || automacoesIncluidasNaLicenca(conta.licenca),
              conta.descontoBp,
            ),
          ) +
          valorDoInstagram(
            conta.plano,
            conta.licenca,
            instagram,
            conta.ciclo === 'anual' ? 'anualPorMes' : 'mensal',
            contratada.instagram,
          ) +
          valorDosNumeros(
            conta.licenca,
            numeros,
            conta.ciclo === 'anual' ? 'anualPorMes' : 'mensal',
            contratada,
          ),
        // A tabela que a conta contratou (os adicionais dela).
        tabelaContratada: contratada,
        descontoBp: conta.descontoBp,
        cupom: conta.cupom,
        // Para assinar agora: a tabela de hoje.
        tabelaPrecos: await this.precos.vigente(dataLocal(new Date())),
        unidades,
        pendente,
        faturas: lista,
        cobrancaAutomatica: conta.asaasAssinaturaId !== null,
        cancelamento,
      };
    });
  }

  @Post('assinatura')
  @Papeis('dono')
  @LivreSemAssinatura()
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Assinar: cria a assinatura no Asaas e devolve a página de pagamento (Pix, boleto ou cartão)',
  })
  assinar(@Corpo(assinarSchema) d: AssinarEntrada) {
    return this.cobranca.assinar(d);
  }

  @Post('assinatura/cancelar')
  @Papeis('dono')
  @LivreSemAssinatura()
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cancelar a assinatura deste negócio: a cobrança para e o uso segue até o fim do período pago',
  })
  async cancelarAssinatura(
    @Corpo(cancelarAssinaturaSchema) d: CancelarAssinaturaEntrada,
  ): Promise<AssinaturaDetalhe> {
    await this.cobranca.cancelar(d);
    return this.assinatura();
  }

  @Post('assinatura/desfazer-cancelamento')
  @Papeis('dono')
  @LivreSemAssinatura()
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desfazer o cancelamento marcado, com o mesmo preço' })
  async desfazerCancelamento(): Promise<AssinaturaDetalhe> {
    await this.cobranca.desfazerCancelamento();
    return this.assinatura();
  }

  @Get('plano/previa')
  @Papeis('dono')
  @LivreSemAssinatura()
  @ApiOperation({
    summary: 'Prévia da troca de plano: valor novo, o que impede e o que deixa de usar',
  })
  previaPlano(@Consulta(trocarPlanoSchema) d: TrocarPlanoEntrada): Promise<PreviaTrocaPlano> {
    return this.cobranca.previaTroca(d.plano, d.automacoes);
  }

  @Put('plano')
  @Papeis('dono')
  @LivreSemAssinatura()
  @Auditada()
  @ApiOperation({
    summary: 'Trocar de plano (subir vale na hora; descer só cabendo no plano novo)',
  })
  trocarPlano(@Corpo(trocarPlanoSchema) d: TrocarPlanoEntrada): Promise<PreviaTrocaPlano> {
    return this.cobranca.trocarPlano(d.plano, d.automacoes);
  }

  @Put('assinatura/agenda')
  @Papeis('dono')
  @LivreSemAssinatura()
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Bot de WhatsApp (Licença Atendimento): contratar ou cancelar a Agenda adicional',
  })
  async agendaAdicional(@Corpo(agendaAdicionalSchema) d: { contratar: boolean }): Promise<void> {
    await this.cobranca.agendaAdicional(d.contratar);
  }

  @Post('experimentar')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Plano Agenda: experimentar os recursos do Básico por 7 dias (uma vez por conta)',
  })
  async experimentar(): Promise<EstadoDaConta> {
    const contaId = Contexto.usuario().contaId;
    const estado = await this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      if (!podeExperimentar(conta.plano, conta.experimentaBasicoAte))
        throw Erros.conflito(
          conta.plano === 'agenda'
            ? 'A conta já experimentou o Básico. Para usar de novo, mude de plano em Assinatura.'
            : 'O seu plano já traz esses recursos.',
        );
      const ate = new Date(Date.now() + DIAS_EXPERIMENTAR * 86_400_000);
      await tx.conta.update({ where: { id: conta.id }, data: { experimentaBasicoAte: ate } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'experimentar_basico',
        antes: null,
        depois: { ate: ate.toISOString() },
      });
      return estadoAssinatura(tx);
    });
    this.planos.esquecer(contaId);
    return estado;
  }

  @Post('assinatura/conferir')
  @Papeis('dono')
  @LivreSemAssinatura()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '"Já paguei": busca as cobranças no Asaas e atualiza as faturas' })
  async conferir(): Promise<AssinaturaDetalhe> {
    await this.cobranca.conferir();
    return this.assinatura();
  }

  @Get('primeiros-passos')
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Tutorial do Início: quais primeiros passos a barbearia já fez' })
  async primeirosPassos(): Promise<EstadoPrimeirosPassos> {
    const usuarioId = Contexto.usuario().id;
    return this.banco.daConta(async (tx) => {
      const [
        servicos,
        equipe,
        convite,
        whatsapp,
        agendamento,
        comanda,
        meta,
        notificacoes,
        ficha,
        pacote,
      ] = await emSequencia([
        tx.precoServico.count(),
        tx.profissional.count({ where: { ativo: true } }),
        tx.usuario.count({
          where: { papeis: { some: { papel: { in: ['gestor', 'recepcao', 'profissional'] } } } },
        }),
        tx.botConexao.count({ where: { status: 'conectado' } }),
        tx.agendamento.count(),
        tx.comanda.count({ where: { status: 'fechada' } }),
        tx.meta.count(),
        tx.inscricaoPush.count({ where: { usuarioId } }),
        // Passos das funções (Fase 2, I9): a tela só mostra se a função estiver ligada.
        tx.fichaModelo.count({ where: { ativo: true } }),
        tx.pacote.count({ where: { ativo: true } }),
      ]);
      return {
        servicos: servicos > 0,
        equipe: equipe > 0,
        convite: convite > 0,
        whatsapp: whatsapp > 0,
        agendamento: agendamento > 0,
        comanda: comanda > 0,
        meta: meta > 0,
        notificacoes: notificacoes > 0,
        ficha: ficha > 0,
        pacote: pacote > 0,
      };
    });
  }

  @Get()
  @ApiOperation({ summary: 'Conta, plano e uso dos limites' })
  async ver() {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findUniqueOrThrow({ where: { id: Contexto.usuario().contaId } });
      const [unidades, profissionais] = await emSequencia([
        tx.unidade.count({ where: { ativa: true } }),
        tx.profissional.count({ where: { ativo: true } }),
      ]);
      const limites = limitesDaConta(conta.plano, conta.licenca, unidades);
      return {
        id: conta.id,
        nome: conta.nome,
        plano: conta.plano,
        licenca: conta.licenca,
        segmento: conta.segmento,
        funcoes: funcoesDaConta(
          conta.segmento,
          Array.isArray(conta.funcoes) ? (conta.funcoes as string[]) : null,
        ),
        checkinCarenciaDias: conta.checkinCarenciaDias,
        ciclo: conta.ciclo,
        status: conta.status,
        testeAte: conta.testeAte?.toISOString() ?? null,
        uso: { unidades, profissionais },
        limites: {
          unidades: Number.isFinite(limites.unidades) ? limites.unidades : null,
          profissionais: Number.isFinite(limites.profissionais) ? limites.profissionais : null,
        },
      };
    });
  }

  @Get('suporte')
  @Papeis('dono')
  @ApiOperation({ summary: 'Até quando o suporte do Pente Fino pode ver o painel (admin F5)' })
  acessoSuporte(): Promise<AcessoSuporteDaConta> {
    return this.banco.daConta(async (tx) => {
      const c = await tx.conta.findUniqueOrThrow({
        where: { id: Contexto.usuario().contaId },
        select: { suporteLiberadoAte: true },
      });
      const ate = c.suporteLiberadoAte;
      return { liberadoAte: ate && ate > new Date() ? ate.toISOString() : null };
    });
  }

  @Put('suporte')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Liberar por 24 h (ou cancelar) o acesso de suporte, só leitura (admin F5)',
  })
  liberarSuporte(
    @Corpo(liberarSuporteSchema) d: LiberarSuporteEntrada,
  ): Promise<AcessoSuporteDaConta> {
    return this.banco.daConta(async (tx) => {
      const id = Contexto.usuario().contaId;
      const ate = d.liberar ? new Date(Date.now() + HORAS_LIBERACAO_SUPORTE * 3_600_000) : null;
      await tx.conta.update({ where: { id }, data: { suporteLiberadoAte: ate } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: id,
        acao: d.liberar ? 'liberar_suporte' : 'cancelar_suporte',
        depois: { liberadoAte: ate?.toISOString() ?? null },
      });
      return { liberadoAte: ate?.toISOString() ?? null };
    });
  }

  /**
   * Abrir outro negócio com o mesmo login (duas contas, um login; ADR 0015): o dono cria mais uma
   * conta com o mesmo e-mail e a mesma senha, em teste e com 20% de desconto na mensalidade, e já
   * entra nela (a sessão volta para o painel trocar de negócio).
   */
  @Post('outro-negocio')
  @Papeis('dono')
  @UseGuards(EmailConfirmadoGuard)
  @LivreSemAssinatura()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Abrir outro negócio com o mesmo login (20% de desconto na segunda conta)',
  })
  async outroNegocio(@Corpo(outroNegocioSchema) d: OutroNegocioEntrada): Promise<Sessao> {
    const quem = Contexto.usuario();
    if (quem.suporte) throw Erros.semPermissao('A sessão de suporte não abre negócio.');
    const licencaNova = licencaDaContaNova(d);
    if ('erro' in licencaNova)
      throw Erros.validacao([{ campo: 'plano', mensagem: licencaNova.erro }]);
    const [dono, atual] = await this.banco.daConta(async (tx) => [
      await tx.usuario.findUniqueOrThrow({ where: { id: quem.id } }),
      await tx.conta.findUniqueOrThrow({
        where: { id: quem.contaId },
        select: { interna: true },
      }),
    ]);
    const { teste } = lerConfiguracaoPublica(await configuracaoDoSistema(this.banco.prisma));
    const contaId = randomUUID();
    return this.banco.naConta(contaId, async (tx) => {
      const { donoId } = await criarContaComDono(tx, {
        contaId,
        nome: d.nome,
        plano: d.plano,
        ciclo: d.ciclo,
        licenca: licencaNova.licenca,
        segmento: licencaNova.segmento,
        automacoesContratadas: false,
        testeAte: new Date(Date.now() + teste.dias * 86_400_000),
        cupom: null,
        descontoBp: DESCONTO_SEGUNDA_CONTA_BP,
        interna: atual.interna,
        aceiteTermos: teste.versaoTermos,
        dono: {
          nome: dono.nome,
          email: dono.email,
          senhaHash: dono.senhaHash,
          emailConfirmadoEm: dono.emailConfirmadoEm,
          telefone: dono.telefone,
        },
        auditoria: { segundaContaDe: quem.contaId },
      });
      return this.auth.montarSessao(tx, donoId);
    });
  }

  @Put('funcoes')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Funções ligadas (pacotes, anamnese...); licença e segmento só a administração troca',
  })
  funcoes(@Corpo(funcoesContaSchema) d: FuncoesContaEntrada) {
    return this.banco.daConta(async (tx) => {
      const id = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({ where: { id } });
      const depois = await tx.conta.update({
        where: { id },
        data: { funcoes: d.funcoes ?? Prisma.DbNull },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: id,
        acao: 'funcoes',
        antes: { funcoes: antes.funcoes },
        depois: { funcoes: depois.funcoes },
      });
      return {
        funcoes: funcoesDaConta(depois.segmento, d.funcoes),
      };
    });
  }

  @Put('checkin')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Tolerância do check-in: dias depois do vencimento em que o aluno ainda entra',
  })
  carenciaCheckin(@Corpo(carenciaCheckinSchema) d: { carenciaDias: number }) {
    return this.banco.daConta(async (tx) => {
      const id = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({ where: { id } });
      await tx.conta.update({ where: { id }, data: { checkinCarenciaDias: d.carenciaDias } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: id,
        acao: 'carencia_checkin',
        antes: { carenciaDias: antes.checkinCarenciaDias },
        depois: d,
      });
      return { carenciaDias: d.carenciaDias };
    });
  }

  @Patch()
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Alterar o nome da barbearia' })
  alterar(@Corpo(contaSchema) dados: ContaEntrada) {
    return this.banco.daConta(async (tx) => {
      const id = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({ where: { id } });
      const depois = await tx.conta.update({ where: { id }, data: { nome: dados.nome } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: id,
        acao: 'alterar',
        antes: { nome: antes.nome },
        depois: { nome: depois.nome },
      });
      return { id, nome: depois.nome };
    });
  }

  @Post('logo')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Enviar a logo do negócio (topo do menu); refeita aqui sem os dados da câmera',
  })
  async enviarLogo(@Corpo(envioFotoSchema) envio: EnvioFoto): Promise<{ logoUrl: string }> {
    const foto = await processarFoto(envio.dados);
    const id = randomUUID();
    await gravarFoto(this.config.fotosDir, id, foto);
    const logoUrl = urlDaFoto(id, 640);
    const antiga = await this.banco.daConta(async (tx) => {
      const contaId = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { logoUrl: true },
      });
      await tx.conta.update({ where: { id: contaId }, data: { logoUrl } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: contaId,
        acao: 'logo',
        antes: { logoUrl: antes.logoUrl },
        depois: { logoUrl },
      });
      return antes.logoUrl;
    });
    await this.apagarLogoAntiga(antiga);
    return { logoUrl };
  }

  @Delete('logo')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Tirar a logo (volta a inicial na cor do negócio)' })
  async tirarLogo(): Promise<void> {
    const antiga = await this.banco.daConta(async (tx) => {
      const contaId = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { logoUrl: true },
      });
      await tx.conta.update({ where: { id: contaId }, data: { logoUrl: null } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: contaId,
        acao: 'logo',
        antes: { logoUrl: antes.logoUrl },
        depois: { logoUrl: null },
      });
      return antes.logoUrl;
    });
    await this.apagarLogoAntiga(antiga);
  }

  /** Apaga os arquivos da logo anterior (só se for uma foto nossa: /f/<id>-640.webp). */
  private async apagarLogoAntiga(url: string | null) {
    const id = url ? NOME_ARQUIVO_FOTO.exec(url.replace(/^\/f\//, ''))?.[1] : undefined;
    if (id) await apagarFoto(this.config.fotosDir, id);
  }
}
