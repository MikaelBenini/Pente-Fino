import { CreditosIaService } from '../ia/creditos-ia.service.js';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Logger,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import { Publico } from '../auth/decoradores.js';
import { Erros } from '../comum/erros.js';
import { WebhooksRecusados } from '../comum/webhooks-recusados.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { ClubeOnlineService } from '../clube/clube-online.service.js';
import { CobrancaService } from './cobranca.service.js';
import {
  PROVEDOR_COBRANCA,
  type NotaWebhook,
  type PagamentoWebhook,
  type ProvedorCobranca,
} from './provedor.js';

const iguais = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Webhook do Asaas: confere o token do cabeçalho asaas-access-token (o mesmo cadastrado no
 * Asaas) e aplica a cobrança. Do corpo só usa o evento e o id: a cobrança e a nota são buscadas
 * no próprio Asaas (segurança W1), então nem com o token vazado dá para inventar pagamento,
 * valor ou repasse. Responde 200 mesmo para o que ignora: com erro, o Asaas pausa a fila de
 * avisos da conta inteira.
 */
@ApiExcludeController()
@Controller('webhooks')
export class WebhookAsaasController {
  private readonly log = new Logger('Webhook Asaas');

  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(CobrancaService) private readonly cobranca: CobrancaService,
    @Inject(ClubeOnlineService) private readonly clube: ClubeOnlineService,
    @Inject(PROVEDOR_COBRANCA) private readonly provedor: ProvedorCobranca,
    @Inject(WebhooksRecusados) private readonly recusas: WebhooksRecusados,
    @Inject(CreditosIaService) private readonly creditosIa: CreditosIaService,
  ) {}

  @Post('asaas')
  @Publico()
  @SkipThrottle({ padrao: true })
  @HttpCode(HttpStatus.OK)
  async asaas(
    @Body() corpo: { event?: string; payment?: PagamentoWebhook; invoice?: NotaWebhook },
    @Headers('asaas-access-token') token: string | undefined,
    @Ip() ip: string | undefined,
  ): Promise<{ ok: true; resultado: string }> {
    await this.recusas.conferirIp(ip);
    // Espaço ou quebra de linha sobrando no .env ou no painel do Asaas não conta.
    const esperado = this.config.cobranca.webhookToken?.trim() ?? '';
    const recebido = token?.trim() ?? '';
    if (!esperado || !recebido || !iguais(recebido, esperado)) {
      // O motivo e o evento vão para a Saúde do sistema (20/11/2026): o "Webhook para chaves de
      // API" do Asaas, sem token, era recusado e parecia problema da chave.
      await this.recusas.registrar('asaas', ip, {
        motivo: !esperado ? 'sem_configuracao' : !recebido ? 'sem_token' : 'token_diferente',
        evento: typeof corpo?.event === 'string' ? corpo.event : null,
      });
      throw Erros.naoAutenticado('Token do webhook inválido.');
    }
    const r = await this.aplicar(corpo);
    // Admin U9: a Saúde do sistema mostra quando chegou o último aviso aceito.
    await this.recusas.registrarRecebido(corpo?.event ?? 'sem_evento', r.resultado);
    return r;
  }

  private async aplicar(corpo: {
    event?: string;
    payment?: PagamentoWebhook;
    invoice?: NotaWebhook;
  }): Promise<{ ok: true; resultado: string }> {
    // Nota fiscal da mensalidade (INVOICE_*): o objeto vem em "invoice", não em "payment".
    const notaId = typeof corpo?.invoice?.id === 'string' ? corpo.invoice.id : null;
    if (corpo?.event?.startsWith('INVOICE_') && notaId) {
      try {
        const nota = await this.provedor.nota(notaId);
        if (!nota?.id) return { ok: true, resultado: 'ignorado' };
        // A situação vem do status atual da nota no Asaas, não do nome do evento recebido.
        return { ok: true, resultado: await this.cobranca.webhookNota('INVOICE_UPDATED', nota) };
      } catch (e) {
        this.log.error(`Falhou ao aplicar ${corpo.event} (${notaId}): ${(e as Error).message}`);
        return { ok: true, resultado: 'erro' };
      }
    }
    // Avisos da chave de API (ACCESS_TOKEN_CREATED, _DELETED, _DISABLED, _EXPIRED...): não mexem em
    // cobrança. Ficam no log e no "último aviso" da Saúde; chave apagada ou desativada para a API.
    if (corpo?.event?.startsWith('ACCESS_TOKEN_')) {
      if (/DELETED|DISABLED|EXPIRED|EXPIRING/.test(corpo.event))
        this.log.warn(
          `Asaas avisou ${corpo.event}: confira se a ASAAS_API_KEY do servidor ainda vale.`,
        );
      return { ok: true, resultado: 'chave_api' };
    }
    const pagamentoId = typeof corpo?.payment?.id === 'string' ? corpo.payment.id : null;
    if (!corpo?.event || !pagamentoId) return { ok: true, resultado: 'ignorado' };
    try {
      const p = await this.provedor.pagamento(pagamentoId);
      if (!p?.id || !p.customer) return { ok: true, resultado: 'ignorado' };
      // Créditos da IA do bot (Fase 4): cobrança avulsa com a referência "credito_ia:".
      if (this.creditosIa.ehDeCreditos(p))
        return { ok: true, resultado: await this.creditosIa.webhook(corpo.event, p) };
      // Mensalidade do clube online (assinatura de cliente de barbearia, com split).
      const contaClube = p.subscription ? await this.clube.contaDaAssinatura(p.subscription) : null;
      if (contaClube)
        return { ok: true, resultado: await this.clube.webhook(contaClube, corpo.event, p) };
      return { ok: true, resultado: await this.cobranca.webhook(corpo.event, p) };
    } catch (e) {
      // Registra e responde 200: o "conferir" da tela recupera o que faltar.
      this.log.error(`Falhou ao aplicar ${corpo.event} (${pagamentoId}): ${(e as Error).message}`);
      return { ok: true, resultado: 'erro' };
    }
  }
}
