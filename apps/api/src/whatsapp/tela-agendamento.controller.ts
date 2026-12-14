import {
  Body,
  Controller,
  Headers,
  HttpStatus,
  Inject,
  Ip,
  Logger,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { conexaoDaInstancia, responderNaTela } from '@pente-fino/db';
import { assinaturaMetaValida, CABECALHO_ASSINATURA_META } from '@pente-fino/instagram';
import { abrirPedidoDaTela, instanciaOficial } from '@pente-fino/whatsapp';
import type { Request, Response } from 'express';
import { Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { WebhooksRecusados } from '../comum/webhooks-recusados.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { OficialService } from './oficial.service.js';

/** Respostas que o WhatsApp do cliente entende nas telas (documentação de 14/12/2026). */
const NAO_ABRIU = 421;
const TELA_VENCIDA = 427;
const ASSINATURA_ERRADA = 432;

/**
 * A tela de agendamento aberta no WhatsApp do cliente (ADR 0039) pede aqui cada passo. O corpo vem
 * cifrado com a chave da unidade, e a resposta volta cifrada. Precisa responder em menos de 1 segundo.
 */
@ApiExcludeController()
@Controller('webhooks')
export class TelaAgendamentoController {
  private readonly logger = new Logger('Tela do WhatsApp');

  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(WebhooksRecusados) private readonly recusas: WebhooksRecusados,
    @Inject(OficialService) private readonly oficial: OficialService,
  ) {}

  @Post('whatsapp-tela/:telefoneId')
  @Publico()
  // Vem dos servidores da Meta, para todos os clientes: o limite por IP não se aplica.
  @SkipThrottle({ padrao: true })
  async receber(
    @Param('telefoneId') telefoneId: string,
    @Body() corpo: unknown,
    @Req() req: Request & { corpoBruto?: Buffer },
    @Headers(CABECALHO_ASSINATURA_META) assinatura: string | undefined,
    @Ip() ip: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.recusas.conferirIp(ip);
    if (!assinaturaMetaValida(this.config.whatsappOficial.appSecret, req.corpoBruto, assinatura)) {
      await this.recusas.registrar('whatsapp', ip);
      res.status(ASSINATURA_ERRADA).end();
      return;
    }
    const conexao = await conexaoDaInstancia(this.banco.prisma, instanciaOficial(telefoneId));
    const chave = conexao && (await this.oficial.chaveDaTela(conexao.contaId, conexao.unidadeId));
    const aberto = chave ? abrirPedidoDaTela(chave, corpo) : null;
    if (!conexao || !aberto) {
      res.status(NAO_ABRIU).end();
      return;
    }
    const enviar = (r: unknown) =>
      res.status(HttpStatus.OK).type('text/plain').send(aberto.responder(r));
    const { pedido } = aberto;
    if (pedido.action === 'ping') {
      enviar({ data: { status: 'active' } });
      return;
    }
    if (pedido.data.error !== undefined) {
      this.logger.warn(
        `Unidade ${conexao.unidadeId}, ${pedido.screen}: ${String(pedido.data.error).slice(0, 200)}`,
      );
      enviar({ data: { acknowledged: true } });
      return;
    }
    const r = await this.banco.naConta(conexao.contaId, (tx) =>
      responderNaTela(tx, conexao.unidadeId, pedido),
    );
    if ('vencida' in r) {
      res.status(TELA_VENCIDA).json({ error_msg: r.vencida });
      return;
    }
    enviar(
      'fim' in r
        ? {
            screen: 'SUCCESS',
            data: { extension_message_response: { params: { flow_token: pedido.codigo } } },
          }
        : r,
    );
  }
}
