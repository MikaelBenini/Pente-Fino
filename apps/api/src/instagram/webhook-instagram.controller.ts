import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { conexaoDoInstagram } from '@pente-fino/db';
import {
  assinaturaMetaValida,
  CABECALHO_ASSINATURA_META,
  contasDoWebhook,
} from '@pente-fino/instagram';
import type { Request, Response } from 'express';
import { Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { WebhooksRecusados } from '../comum/webhooks-recusados.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { desafioDaVerificacao } from '@pente-fino/instagram';

/**
 * Webhook do aplicativo do Pente Fino na Meta (ADR 0026). GET = "Verificar e salvar" (devolve o
 * hub.challenge quando o token de verificação confere). POST = avisos da Meta, com a assinatura
 * X-Hub-Signature-256 sobre o corpo bruto. Nesta fase o aviso só marca a conexão (a tela mostra
 * que a ligação funciona); ler e responder o Direct vem na fase I2.
 */
@ApiExcludeController()
@Controller('webhooks')
export class WebhookInstagramController {
  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(WebhooksRecusados) private readonly recusas: WebhooksRecusados,
  ) {}

  @Get('instagram')
  @Publico()
  @SkipThrottle({ padrao: true })
  verificar(@Query() consulta: Record<string, unknown>, @Res() res: Response): void {
    const desafio = desafioDaVerificacao(consulta, this.config.instagram.webhookToken);
    if (desafio === null) {
      res.status(HttpStatus.FORBIDDEN).type('text/plain').send('Token de verificação inválido.');
      return;
    }
    res.status(HttpStatus.OK).type('text/plain').send(desafio);
  }

  @Post('instagram')
  @Publico()
  // Todos os avisos vêm dos servidores da Meta: o limite por IP não se aplica.
  @SkipThrottle({ padrao: true })
  @HttpCode(HttpStatus.OK)
  async receber(
    @Body() corpo: unknown,
    @Req() req: Request & { corpoBruto?: Buffer },
    @Headers(CABECALHO_ASSINATURA_META) assinatura: string | undefined,
    @Ip() ip: string | undefined,
  ): Promise<{ ok: true }> {
    await this.recusas.conferirIp(ip);
    if (!assinaturaMetaValida(this.config.instagram.appSecret, req.corpoBruto, assinatura)) {
      await this.recusas.registrar('instagram', ip);
      throw Erros.naoAutenticado('Assinatura do webhook inválida.');
    }
    const agora = new Date();
    for (const igId of contasDoWebhook(corpo)) {
      const conexao = await conexaoDoInstagram(this.banco.prisma, igId);
      if (!conexao) continue;
      await this.banco.naConta(conexao.contaId, (tx) =>
        tx.instagramConexao.update({
          where: { id: conexao.id },
          data: { ultimoWebhookEm: agora },
        }),
      );
    }
    return { ok: true };
  }
}
