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
  conectarOficialSchema,
  novoNumeroSchema,
  type ConectarOficialEntrada,
  type EstadoNumeroWhatsapp,
  type NovoNumeroEntrada,
  type NumerosDaUnidade,
} from '@pente-fino/shared';
import { Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { EmailConfirmadoGuard } from '../auth/email-confirmado.guard.js';
import { GESTAO } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';
import { NumerosWhatsappService } from './numeros.service.js';

// Vários números de WhatsApp na unidade (ADR 0042). O WhatsApp vale em todo plano, como a conexão
// do principal: sem exigir recurso. Pôr e tirar número é só do dono (muda a assinatura).
@ApiTags('Bot do WhatsApp')
@ApiBearerAuth()
@Controller('bot/numeros/:unidadeId')
export class NumerosController {
  constructor(@Inject(NumerosWhatsappService) private readonly servico: NumerosWhatsappService) {}

  @Get()
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Números de WhatsApp da unidade, o preço de cada um a mais e o limite' })
  listar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Promise<NumerosDaUnidade> {
    return this.servico.listar(unidadeId);
  }

  @Post()
  @UseGuards(EmailConfirmadoGuard)
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Pôr um número de WhatsApp a mais na unidade (soma na assinatura)' })
  criar(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(novoNumeroSchema) d: NovoNumeroEntrada,
  ): Promise<NumerosDaUnidade> {
    return this.servico.criar(unidadeId, d.nome);
  }

  @Get(':id')
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Estado de um número a mais e o QR Code enquanto aguarda a leitura' })
  estado(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EstadoNumeroWhatsapp> {
    return this.servico.estado(unidadeId, id);
  }

  @Post(':id/conectar')
  @UseGuards(EmailConfirmadoGuard)
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Conectar (ou reconectar) um número a mais: devolve o QR Code' })
  conectar(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EstadoNumeroWhatsapp> {
    return this.servico.conectar(unidadeId, id);
  }

  // Só o dono: a Meta cobra as mensagens no cartão dele (como no número principal).
  @Post(':id/oficial')
  @UseGuards(EmailConfirmadoGuard)
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Conectar um número a mais pela API oficial do WhatsApp (janela da Meta)',
  })
  conectarOficial(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(conectarOficialSchema) d: ConectarOficialEntrada,
  ): Promise<EstadoNumeroWhatsapp> {
    return this.servico.conectarOficial(unidadeId, id, d);
  }

  @Delete(':id/oficial')
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Voltar um número a mais da API oficial para o QR Code' })
  desconectarOficial(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EstadoNumeroWhatsapp> {
    return this.servico.desconectarOficial(unidadeId, id);
  }

  @Put(':id')
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Renomear um número da unidade (o principal também)' })
  renomear(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(novoNumeroSchema) d: NovoNumeroEntrada,
  ): Promise<NumerosDaUnidade> {
    return this.servico.renomear(unidadeId, id, d.nome);
  }

  @Delete(':id')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Tirar um número a mais: desconecta e sai da assinatura' })
  remover(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NumerosDaUnidade> {
    return this.servico.remover(unidadeId, id);
  }
}
