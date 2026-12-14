import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  automacoesSchema,
  envioAnexoMenuSchema,
  devolverAoBotSchema,
  type DevolverAoBotEntrada,
  MAXIMO_BYTES_PDF_MENU,
  type AnexoOpcao,
  type EnvioAnexoMenu,
  dataLocal,
  escopoBotSchema,
  escopoMenuSchema,
  type EscopoMenuEntrada,
  fluxoAnuncioSchema,
  type EscopoBotEntrada,
  type FluxoAnuncio,
  type FluxoAnuncioDoEscopo,
  type FluxoAnuncioEntrada,
  horarioBotSchema,
  mensagensBotSchema,
  pesquisaBotSchema,
  linkGoogleSchema,
  type LinkGoogleEntrada,
  menuBotSchema,
  simularBotSchema,
  type AutomacoesConta,
  type ConexaoBot,
  type EstadoAutomacoes,
  type EstadoBot,
  type HorarioBotEntrada,
  type MensagensBotEntrada,
  type MenuBot,
  type PesquisaBotEntrada,
  type RespostaSimulacao,
  type SimularBotDados,
  conectarOficialSchema,
  type ConectarOficialEntrada,
  telaAgendamentoSchema,
  type TelaAgendamentoEntrada,
  retomarAutomaticasSchema,
  type RetomarAutomaticasEntrada,
  privacidadeConversasSchema,
  quemRespondeSchema,
  type PrivacidadeConversas,
  type QuemRespondeEntrada,
  botInstagramSchema,
  type BotInstagramEntrada,
} from '@pente-fino/shared';
import { Auditada } from '../auditoria/auditoria.js';
import { ExigeRecurso, LivreDoPlano, Papeis } from '../auth/decoradores.js';
import { GESTAO } from '../comum/escopo.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { z } from 'zod';
import { BotService } from './bot.service.js';
import { EmailConfirmadoGuard } from '../auth/email-confirmado.guard.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { gravarFoto, gravarFotoWhatsapp, gravarPdfDoMenu, processarFoto } from '../site/fotos.js';
import { randomUUID } from 'node:crypto';

const periodoAutomacoes = z.object({
  de: z.iso.date().optional(),
  ate: z.iso.date().optional(),
});

@ApiTags('Bot do WhatsApp')
@ApiBearerAuth()
@ExigeRecurso('bot', { soEscrita: true })
@Controller('bot')
export class BotController {
  constructor(
    @Inject(BotService) private readonly servico: BotService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  @Get()
  @Papeis(...GESTAO)
  @ApiOperation({
    summary: 'Menu publicado e rascunho, mensagens prontas e horário de cada unidade',
  })
  estado(@Consulta(escopoMenuSchema) e: EscopoMenuEntrada): Promise<EstadoBot> {
    return this.servico.estado(e.unidadeId ?? null, e.canal ?? 'whatsapp', e.etiquetaId ?? null);
  }

  @Put('menu')
  @Papeis('dono')
  @ApiOperation({
    summary: 'Salvar o rascunho do menu (pode estar incompleto; volta os problemas)',
  })
  salvar(@Corpo(menuBotSchema) menu: MenuBot, @Consulta(escopoMenuSchema) e: EscopoMenuEntrada) {
    return this.servico.salvarRascunho(
      menu,
      e.unidadeId ?? null,
      e.canal ?? 'whatsapp',
      e.etiquetaId ?? null,
    );
  }

  @Post('anexos')
  @Papeis('dono')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Foto ou PDF para mandar junto da resposta de uma opção do menu (vai no rascunho ao salvar)',
  })
  async enviarAnexo(@Corpo(envioAnexoMenuSchema) e: EnvioAnexoMenu): Promise<AnexoOpcao> {
    const id = randomUUID();
    if (e.tipo === 'application/pdf') {
      await gravarPdfDoMenu(this.config.fotosDir, id, e.dados, MAXIMO_BYTES_PDF_MENU);
      const base = e.nome.replace(/^.*[\\/]/, '').trim() || 'Arquivo';
      // Até 80 letras com o ".pdf" (o menu não salva nome maior).
      const sem =
        base
          .replace(/\.pdf$/i, '')
          .slice(0, 76)
          .trim() || 'Arquivo';
      return { id, tipo: 'pdf', nome: `${sem}.pdf` };
    }
    // A foto é refeita como as do site (sem os dados da câmera) e ganha o JPEG do WhatsApp.
    const foto = await processarFoto(e.dados);
    await gravarFoto(this.config.fotosDir, id, foto);
    await gravarFotoWhatsapp(this.config.fotosDir, id, foto);
    return { id, tipo: 'imagem', nome: '' };
  }

  @Delete('menu/rascunho')
  @Papeis('dono')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Descartar o rascunho' })
  descartar(@Consulta(escopoMenuSchema) e: EscopoMenuEntrada) {
    return this.servico.descartarRascunho(
      e.unidadeId ?? null,
      e.canal ?? 'whatsapp',
      e.etiquetaId ?? null,
    );
  }

  @Post('menu/publicar')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Publicar o rascunho (só sem problemas); o anterior fica guardado' })
  publicar(@Consulta(escopoMenuSchema) e: EscopoMenuEntrada) {
    return this.servico.publicar(e.unidadeId ?? null, e.canal ?? 'whatsapp', e.etiquetaId ?? null);
  }

  @Post('menu/restaurar')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Voltar à versão publicada antes desta' })
  restaurar(@Consulta(escopoMenuSchema) e: EscopoMenuEntrada) {
    return this.servico.restaurarAnterior(
      e.unidadeId ?? null,
      e.canal ?? 'whatsapp',
      e.etiquetaId ?? null,
    );
  }

  @Delete('unidade/:unidadeId/personalizacao')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'A unidade volta a usar o menu e as mensagens do padrão da barbearia' })
  usarPadrao(@Param('unidadeId', ParseUUIDPipe) unidadeId: string) {
    return this.servico.usarPadrao(unidadeId);
  }

  @Get('anuncio')
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Mensagens automáticas de quem vem de anúncio' })
  anuncio(@Consulta(escopoBotSchema) e: EscopoBotEntrada): Promise<FluxoAnuncioDoEscopo> {
    return this.servico.fluxoAnuncio(e.unidadeId ?? null);
  }

  @Delete('anuncio')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'A unidade volta a usar as mensagens de anúncio da barbearia' })
  anuncioDoPadrao(@Consulta(escopoBotSchema.required()) e: Required<EscopoBotEntrada>) {
    return this.servico.anuncioDoPadrao(e.unidadeId);
  }

  @Put('anuncio')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Gravar o fluxo de quem vem de anúncio: frases, mensagens em sequência e a final',
  })
  salvarAnuncio(
    @Corpo(fluxoAnuncioSchema) d: FluxoAnuncioEntrada,
    @Consulta(escopoBotSchema) e: EscopoBotEntrada,
  ): Promise<FluxoAnuncio> {
    return this.servico.salvarFluxoAnuncio(d, e.unidadeId ?? null);
  }

  @Put('quem-responde/:unidadeId')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'A quem o bot responde: todos, só quem tem a etiqueta ou todos menos quem tem',
  })
  quemResponde(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(quemRespondeSchema) d: QuemRespondeEntrada,
  ) {
    return this.servico.salvarQuemResponde(unidadeId, d);
  }

  @Put('privacidade/:unidadeId')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Por quanto tempo guardar as conversas e se quem escreve vira cliente' })
  privacidade(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(privacidadeConversasSchema) d: PrivacidadeConversas,
  ) {
    return this.servico.salvarPrivacidade(unidadeId, d);
  }

  @Delete('menu/etiqueta/:etiquetaId')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apagar o fluxo da etiqueta (quem a tem volta ao fluxo comum)' })
  apagarFluxoDaEtiqueta(@Param('etiquetaId', ParseUUIDPipe) etiquetaId: string) {
    return this.servico.apagarFluxoDaEtiqueta(etiquetaId);
  }

  @Put('pesquisa')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Ligar ou desligar a pesquisa de 1 a 5 depois do atendimento' })
  pesquisa(@Corpo(pesquisaBotSchema) d: PesquisaBotEntrada) {
    return this.servico.salvarPesquisa(d.ativa);
  }

  @Put('instagram/:unidadeId')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Quando o bot responde no Instagram da unidade (desligado, sempre ou fora do horário)',
  })
  botInstagram(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(botInstagramSchema) d: BotInstagramEntrada,
  ) {
    return this.servico.salvarBotInstagram(unidadeId, d.modo);
  }

  @Put('fotos')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Ligar ou desligar a foto do item quando o cliente pede' })
  fotos(@Corpo(pesquisaBotSchema) d: PesquisaBotEntrada) {
    return this.servico.salvarFotos(d.ativa);
  }

  @Put('devolver')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Em quanto tempo a conversa parada com a equipe volta ao bot (30, 60, 120 ou 240 min)',
  })
  devolver(@Corpo(devolverAoBotSchema) d: DevolverAoBotEntrada) {
    return this.servico.salvarDevolver(d.minutos);
  }

  @Put('mensagens')
  @Papeis('dono')
  @ApiOperation({ summary: 'Mensagens prontas (boas-vindas, fora do horário, não entendi…)' })
  mensagens(
    @Corpo(mensagensBotSchema) d: MensagensBotEntrada,
    @Consulta(escopoBotSchema) e: EscopoBotEntrada,
  ) {
    return this.servico.salvarMensagens(d, e.unidadeId ?? null);
  }

  @Put('horario/:unidadeId')
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Horário do bot na unidade (null = segue o expediente da equipe)' })
  horario(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(horarioBotSchema) d: HorarioBotEntrada,
  ) {
    return this.servico.salvarHorario(unidadeId, d);
  }

  @Get('automacoes')
  @Papeis(...GESTAO)
  @ApiOperation({
    summary: 'Automações (retorno e aniversário) e os números de cada uma no período',
  })
  automacoes(
    @Consulta(periodoAutomacoes) p: z.infer<typeof periodoAutomacoes>,
  ): Promise<EstadoAutomacoes> {
    const hoje = dataLocal(new Date());
    return this.servico.automacoes(p.de ?? `${hoje.slice(0, 7)}-01`, p.ate ?? hoje);
  }

  @ExigeRecurso('automacoes')
  @Put('automacoes')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Ligar e desligar o convite de retorno e o parabéns' })
  salvarAutomacoes(@Corpo(automacoesSchema) d: AutomacoesConta): Promise<AutomacoesConta> {
    return this.servico.salvarAutomacoes(d);
  }

  @Put('google/:unidadeId')
  @Papeis(...GESTAO)
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Link do Google da unidade para o convite depois da nota 5' })
  google(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(linkGoogleSchema) d: LinkGoogleEntrada,
  ) {
    return this.servico.salvarLinkGoogle(unidadeId, d.link);
  }

  @Post('simular')
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Conversa de teste com o rascunho ou o menu publicado (não envia nada)',
  })
  simular(@Corpo(simularBotSchema) d: SimularBotDados): Promise<RespostaSimulacao> {
    return this.servico.simular(d);
  }

  @Get('conexao/:unidadeId')
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Estado do WhatsApp da unidade e o QR Code enquanto aguarda a leitura' })
  conexao(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Promise<ConexaoBot> {
    return this.servico.conexao(unidadeId);
  }

  // O WhatsApp vale em todo plano (decisão do dono em 14/11): os avisos do agendamento saem por
  // ele. Sem as Automações, só o bot deixa de responder sozinho.
  @LivreDoPlano()
  @Post('conexao/:unidadeId')
  @UseGuards(EmailConfirmadoGuard)
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Conectar (ou reconectar) o WhatsApp da unidade: devolve o QR Code' })
  conectar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Promise<ConexaoBot> {
    return this.servico.conectar(unidadeId);
  }

  // Só o dono: a Meta cobra as mensagens no cartão dele.
  @LivreDoPlano()
  @Post('conexao/:unidadeId/oficial')
  @UseGuards(EmailConfirmadoGuard)
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Conectar a unidade pela API oficial do WhatsApp (janela da Meta)' })
  conectarOficial(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(conectarOficialSchema) d: ConectarOficialEntrada,
  ): Promise<ConexaoBot> {
    return this.servico.conectarOficial(unidadeId, d);
  }

  @Put('conexao/:unidadeId/tela')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Ligar ou desligar o agendamento numa tela do WhatsApp (API oficial)' })
  mudarTela(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(telaAgendamentoSchema) d: TelaAgendamentoEntrada,
  ): Promise<ConexaoBot> {
    return this.servico.mudarTela(unidadeId, d.ligada);
  }

  @Post('conexao/:unidadeId/retomar')
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Retomar as mensagens automáticas pausadas pela proteção do número (com motivo)',
  })
  retomar(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(retomarAutomaticasSchema) d: RetomarAutomaticasEntrada,
  ): Promise<ConexaoBot> {
    return this.servico.retomarAutomaticas(unidadeId, d.motivo);
  }

  @LivreDoPlano()
  @Delete('conexao/:unidadeId')
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Desconectar o WhatsApp da unidade' })
  desconectar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Promise<ConexaoBot> {
    return this.servico.desconectar(unidadeId);
  }
}
