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
import { TRABALHO_EXCLUSAO_INSTAGRAM } from '@pente-fino/shared';
import { abrirPedidoDeExclusao, conexaoDoInstagram } from '@pente-fino/db';
import {
  assinaturaMetaValida,
  CABECALHO_ASSINATURA_META,
  contasDoWebhook,
  lerPedidoAssinado,
  lerWebhookInstagram,
} from '@pente-fino/instagram';
import type { Request, Response } from 'express';
import { Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { Filas } from '../filas/filas.module.js';
import { WebhooksRecusados } from '../comum/webhooks-recusados.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { desafioDaVerificacao } from '@pente-fino/instagram';

/**
 * Webhook do aplicativo do Pente Fino na Meta (ADR 0026). GET = "Verificar e salvar" (devolve o
 * hub.challenge quando o token de verificação confere). POST = avisos da Meta, com a assinatura
 * X-Hub-Signature-256 sobre o corpo bruto. O aviso marca a conexão (a tela mostra que a ligação
 * funciona) e as mensagens do Direct vão para a fila instagram-entrada (o worker grava).
 */
@ApiExcludeController()
@Controller('webhooks')
export class WebhookInstagramController {
  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(WebhooksRecusados) private readonly recusas: WebhooksRecusados,
    @Inject(Filas) private readonly filas: Filas,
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

  /**
   * Exclusão de dados (I5): a Meta chama quando a pessoa pede, com o signed_request. Responde na
   * hora com o código e a página de acompanhamento; o worker apaga em seguida.
   */
  @Post('instagram/exclusao')
  @Publico()
  @SkipThrottle({ padrao: true })
  @HttpCode(HttpStatus.OK)
  async exclusao(
    @Body() corpo: { signed_request?: unknown } | undefined,
    @Ip() ip: string | undefined,
  ): Promise<{ url: string; confirmation_code: string }> {
    await this.recusas.conferirIp(ip);
    const metaId = lerPedidoAssinado(this.config.instagram.appSecret, corpo?.signed_request);
    if (!metaId) {
      await this.recusas.registrar('instagram', ip);
      throw Erros.naoAutenticado('Pedido sem assinatura válida.');
    }
    const codigo = await abrirPedidoDeExclusao(this.banco.prisma, metaId);
    // Sem a fila, a rotina diária conclui do mesmo jeito.
    await this.filas.instagramPostagens.add(TRABALHO_EXCLUSAO_INSTAGRAM, {}).catch(() => undefined);
    const base = this.config.appUrl.replace(/\/+$/, '');
    return { url: `${base}/exclusao-instagram?codigo=${codigo}`, confirmation_code: codigo };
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
    const mensagens = lerWebhookInstagram(corpo, agora);
    for (const igId of contasDoWebhook(corpo)) {
      const conexao = await conexaoDoInstagram(this.banco.prisma, igId);
      if (!conexao) continue;
      await this.banco.naConta(conexao.contaId, (tx) =>
        tx.instagramConexao.update({
          where: { id: conexao.id },
          data: { ultimoWebhookEm: agora },
        }),
      );
      const daConta = mensagens.filter((m) => m.contaIg === igId);
      if (daConta.length)
        await this.filas.instagramEntrada.add('mensagens', {
          contaId: conexao.contaId,
          unidadeId: conexao.unidadeId,
          mensagens: daConta.map(({ contaIg: _conta, ...m }) => m),
        });
    }
    return { ok: true };
  }
}
