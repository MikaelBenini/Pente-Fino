import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  enviarParaClienteSchema,
  listarConversasSchema,
  metricasAtendimentoSchema,
  type MetricasAtendimentoNaTela,
  responderConversaSchema,
  vincularConversaSchema,
  type VincularConversaEntrada,
  type EnviarParaClienteEntrada,
  type EnvioParaCliente,
  type ListaConversas,
  type EstadoConversaRegistro,
  type MensagemDoCliente,
  type ResponderConversaEntrada,
} from '@pente-fino/shared';
import type { z } from 'zod';
import { ExigeRecurso, Papeis } from '../auth/decoradores.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { ConversasService, QUEM_CONVERSA } from './conversas.service.js';

@ApiTags('Conversas do bot')
@ApiBearerAuth()
@Controller('conversas')
// Responder, assumir e devolver são do bot (relatório de produção de 30/11/2026); ler, livre.
// Instagram (ADR 0026): o Direct não depende do bot no plano; o serviço confere por conversa
// (conferirRecursoDoCanal). Mandar mensagem nova a um cliente é só do WhatsApp com o bot.
export class ConversasController {
  constructor(@Inject(ConversasService) private readonly servico: ConversasService) {}

  @Get()
  @Papeis(...QUEM_CONVERSA)
  @ApiOperation({
    summary: 'Conversas da unidade: quem espera atendente primeiro, depois as mais recentes',
  })
  listar(
    @Consulta(listarConversasSchema) { unidadeId, canal }: z.infer<typeof listarConversasSchema>,
  ): Promise<ListaConversas> {
    return this.servico.listar(unidadeId, canal);
  }

  // Antes de ':id': "metricas" não é o id de uma conversa.
  @Get('metricas')
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Números do atendimento no período (até três meses)' })
  metricas(
    @Consulta(metricasAtendimentoSchema) d: z.infer<typeof metricasAtendimentoSchema>,
  ): Promise<MetricasAtendimentoNaTela> {
    return this.servico.metricas(d);
  }

  @Get('cliente/:clienteId')
  @Papeis(...QUEM_CONVERSA)
  @ApiOperation({
    summary: 'Dá para mandar mensagem a este cliente pelo número da barbearia? Se não, por quê',
  })
  podeEnviar(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
    @Consulta(listarConversasSchema) { unidadeId }: z.infer<typeof listarConversasSchema>,
  ): Promise<EnvioParaCliente> {
    return this.servico.podeEnviarParaCliente(clienteId, unidadeId);
  }

  @Post('cliente/:clienteId')
  @ExigeRecurso('bot')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Mandar mensagem pelo bot (só para quem já escreveu e não pediu SAIR)',
  })
  enviar(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
    @Corpo(enviarParaClienteSchema) { texto, unidadeId }: EnviarParaClienteEntrada,
  ) {
    return this.servico.enviarParaCliente(clienteId, texto, unidadeId);
  }

  @Get(':id/mensagens')
  @Papeis(...QUEM_CONVERSA)
  @ApiOperation({ summary: 'Mensagens da conversa, em ordem (as 200 mais recentes)' })
  mensagens(@Param('id', ParseUUIDPipe) id: string): Promise<MensagemDoCliente[]> {
    return this.servico.mensagens(id);
  }

  @Get(':id/estados')
  @Papeis(...QUEM_CONVERSA)
  @ApiOperation({ summary: 'Histórico do estado da conversa (bot, aguardando, atendimento)' })
  estados(@Param('id', ParseUUIDPipe) id: string): Promise<EstadoConversaRegistro[]> {
    return this.servico.estados(id);
  }

  @Post(':id/responder')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Responder pelo painel: a equipe assume e o bot fica quieto' })
  responder(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(responderConversaSchema) { texto }: ResponderConversaEntrada,
  ) {
    return this.servico.responder(id, texto);
  }

  @Post(':id/assumir')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assumir a conversa: o bot para de responder este cliente' })
  assumir(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.assumir(id);
  }

  @Post(':id/vincular')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Vincular a conversa (Instagram) a um cliente cadastrado' })
  vincular(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(vincularConversaSchema) d: VincularConversaEntrada,
  ) {
    return this.servico.vincular(id, d);
  }

  @Post(':id/etiquetar')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pôr no contato a etiqueta que libera o bot da unidade' })
  etiquetar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.etiquetar(id);
  }

  @Post(':id/devolver')
  @Papeis(...QUEM_CONVERSA)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Devolver ao bot, com a mensagem de encerramento' })
  devolver(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.devolver(id);
  }
}
