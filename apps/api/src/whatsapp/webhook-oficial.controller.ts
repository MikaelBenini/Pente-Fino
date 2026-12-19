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
import {
  conexaoDaInstancia,
  conexoesDaWaba,
  gravarAviso,
  registrarEstadoConexao,
  registrarFalhaDeEntrega,
  registrarSituacaoDaTela,
} from '@pente-fino/db';
import {
  assinaturaMetaValida,
  CABECALHO_ASSINATURA_META,
  desafioDaVerificacao,
} from '@pente-fino/instagram';
import { dataLocal, TENTATIVAS_REPETIVEIS } from '@pente-fino/shared';
import {
  lerWebhookOficial,
  motivoDoCodigo,
  MOTIVOS_DO_DONO,
  TEXTO_MOTIVO_OFICIAL,
} from '@pente-fino/whatsapp';
import type { Request, Response } from 'express';
import { Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { WebhooksRecusados } from '../comum/webhooks-recusados.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { Filas } from '../filas/filas.module.js';
import { AlertaConexaoService } from './alerta-conexao.service.js';
import { OficialService } from './oficial.service.js';

/**
 * Avisos da Meta sobre os números ligados pela API oficial (ADR 0038). As mensagens vão para a
 * mesma fila do QR Code; o worker não sabe por onde chegaram.
 */
@ApiExcludeController()
@Controller('webhooks')
export class WebhookOficialController {
  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(WebhooksRecusados) private readonly recusas: WebhooksRecusados,
    @Inject(Filas) private readonly filas: Filas,
    @Inject(AlertaConexaoService) private readonly alerta: AlertaConexaoService,
    @Inject(OficialService) private readonly oficial: OficialService,
  ) {}

  @Get('whatsapp-oficial')
  @Publico()
  @SkipThrottle({ padrao: true })
  verificar(@Query() consulta: Record<string, unknown>, @Res() res: Response): void {
    const desafio = desafioDaVerificacao(consulta, this.config.whatsappOficial.webhookToken);
    if (desafio === null) {
      res.status(HttpStatus.FORBIDDEN).type('text/plain').send('Token de verificação inválido.');
      return;
    }
    res.status(HttpStatus.OK).type('text/plain').send(desafio);
  }

  @Post('whatsapp-oficial')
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
    if (!assinaturaMetaValida(this.config.whatsappOficial.appSecret, req.corpoBruto, assinatura)) {
      await this.recusas.registrar('whatsapp', ip);
      throw Erros.naoAutenticado('Assinatura do webhook inválida.');
    }
    const agora = new Date();
    const avisos = lerWebhookOficial(corpo, agora);

    // A fila primeiro: se ela falhar, a Meta manda o aviso de novo, e a repetida é descartada.
    for (const e of avisos.eventos)
      await this.filas.whatsappEntrada.add(e.tipo, e, {
        jobId: `${e.instancia}_${e.idExterno}`.replace(/[^\w-]/g, '_'),
        ...TENTATIVAS_REPETIVEIS,
      });

    const conhecidas = new Map<string, Awaited<ReturnType<typeof conexaoDaInstancia>>>();
    for (const instancia of new Set([
      ...avisos.eventos.map((e) => e.instancia),
      ...avisos.falhas.map((f) => f.instancia),
      ...avisos.semNumero,
    ])) {
      const c = await conexaoDaInstancia(this.banco.prisma, instancia);
      conhecidas.set(instancia, c);
      if (c)
        await this.banco.naConta(c.contaId, (tx) =>
          tx.whatsappOficial.updateMany({
            where: { conexaoId: c.id },
            data: { ultimoWebhookEm: agora },
          }),
        );
    }

    for (const f of avisos.falhas) {
      const c = conhecidas.get(f.instancia);
      if (!c) continue;
      const motivo = motivoDoCodigo(f.codigo);
      await registrarFalhaDeEntrega(this.banco.prisma, {
        contaId: c.contaId,
        unidadeId: c.unidadeId,
        conexaoId: c.id,
        idExterno: f.idExterno,
        erro: `${TEXTO_MOTIVO_OFICIAL[motivo]}${f.codigo === null ? '' : ` (código ${f.codigo})`}`,
        ...(MOTIVOS_DO_DONO.includes(motivo) ? { problema: TEXTO_MOTIVO_OFICIAL[motivo] } : {}),
      });
    }

    for (const instancia of avisos.semNumero) {
      const c = conhecidas.get(instancia);
      if (!c) continue;
      const notificacoes = await this.banco.naConta(c.contaId, (tx) =>
        gravarAviso(tx, c.contaId, c.unidadeId, {
          tipo: 'cliente_esperando',
          titulo: 'Cliente sem número visível no WhatsApp',
          texto:
            'Um cliente que esconde o número escreveu, e o sistema não consegue responder. Responda pelo WhatsApp do celular.',
          link: '/bot',
          chave: `sem_numero:${c.unidadeId}:${dataLocal(agora)}`,
        }),
      );
      for (const n of notificacoes) await this.filas.notificacoes.add('aviso', n);
    }

    for (const wabaId of avisos.desligadas)
      for (const c of await conexoesDaWaba(this.banco.prisma, wabaId)) {
        // Cada número ligado a esta conta da Meta (o principal ou um adicional, ADR 0042).
        const linha = await this.banco.naConta(c.contaId, async (tx) => {
          const conexao = await tx.botConexao.findUnique({
            where: { id: c.conexaoId },
            select: { instancia: true },
          });
          return conexao
            ? registrarEstadoConexao(
                tx,
                { instancia: conexao.instancia },
                { status: 'desconectado', numero: null },
                agora,
              )
            : null;
        });
        if (this.alerta.caiuAgora(linha, agora))
          await this.alerta.avisar(
            c.contaId,
            c.unidadeId,
            agora,
            linha!.unidadePrincipalId ? null : linha!.nome,
          );
      }

    for (const t of avisos.telas) await registrarSituacaoDaTela(this.banco.prisma, t);

    // Conversa com a Meta de novo: não segura a resposta deste aviso (ela tem prazo curto).
    if (avisos.modelosMudaram.length) void this.relerModelos(avisos.modelosMudaram);
    return { ok: true };
  }

  private async relerModelos(wabas: string[]) {
    try {
      for (const wabaId of wabas)
        for (const c of await conexoesDaWaba(this.banco.prisma, wabaId))
          await this.oficial.atualizarModelos(c);
    } catch {
      // A tela relê quando o dono abrir.
    }
  }
}
