// Créditos da IA do bot (Fase 4, ADR 0020): a compra vira uma cobrança avulsa no Asaas; quando o
// Asaas confirma o pagamento, o webhook lança a compra no extrato (uma vez por cobrança).
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@pente-fino/db';
import { dataLocal, PREFIXO_COBRANCA_CREDITOS_IA, type DataISO } from '@pente-fino/shared';
import {
  PROVEDOR_COBRANCA,
  type PagamentoWebhook,
  type ProvedorCobranca,
} from '../cobranca/provedor.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { ErroApp, Erros } from '../comum/erros.js';

/** Eventos do Asaas em que o dinheiro entrou (Pix e boleto: recebido; cartão: confirmado). */
const PAGO = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']);

const formatoDocumento = /^(\d{11}|\d{14})$/;

@Injectable()
export class CreditosIaService {
  private readonly log = new Logger('CreditosIa');

  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(PROVEDOR_COBRANCA) private readonly provedor: ProvedorCobranca,
  ) {}

  /** Cria a cobrança do pacote e devolve o link de pagamento do Asaas. */
  async comprar(valorCentavos: number, documento?: string): Promise<{ link: string | null }> {
    const u = Contexto.usuario();
    const conta = await this.banco.daConta((tx) =>
      tx.conta.findUniqueOrThrow({
        where: { id: u.contaId },
        select: { id: true, nome: true, asaasClienteId: true },
      }),
    );
    let cliente = conta.asaasClienteId;
    if (!cliente) {
      const doc = documento?.replace(/\D/g, '') ?? '';
      if (!formatoDocumento.test(doc))
        throw Erros.requisicaoInvalida(
          'documento',
          'Para a primeira compra, informe o CPF ou o CNPJ de quem paga.',
        );
      const usuario = await this.banco.daConta((tx) =>
        tx.usuario.findUniqueOrThrow({
          where: { id: u.id },
          select: { email: true, telefone: true },
        }),
      );
      try {
        cliente = (
          await this.provedor.criarCliente({
            nome: conta.nome,
            documento: doc,
            email: usuario.email,
            telefone: usuario.telefone,
            referencia: conta.id,
          })
        ).id;
      } catch {
        throw Erros.indisponivel('O Asaas não respondeu. Tente de novo em instantes.');
      }
      await this.banco.daConta((tx) =>
        tx.conta.update({
          where: { id: conta.id },
          data: { asaasClienteId: cliente, documento: doc },
        }),
      );
    }
    try {
      const r = await this.provedor.criarCobranca({
        cliente,
        valor: valorCentavos,
        vencimento: dataLocal(new Date()) as DataISO,
        descricao: `Créditos do assistente com IA (Pente Fino) · ${conta.nome}`,
        referencia: `${PREFIXO_COBRANCA_CREDITOS_IA}${conta.id}:${valorCentavos}`,
      });
      return { link: r.link };
    } catch {
      throw new ErroApp(
        HttpStatus.SERVICE_UNAVAILABLE,
        'indisponivel',
        'O Asaas não respondeu. Tente de novo em instantes.',
      );
    }
  }

  /** Esta cobrança é de créditos de IA? */
  ehDeCreditos(p: PagamentoWebhook): boolean {
    return !!p.externalReference?.startsWith(PREFIXO_COBRANCA_CREDITOS_IA);
  }

  /**
   * Pagamento confirmado de créditos: lança a compra no extrato. O cliente do Asaas precisa ser o
   * da conta da referência; a mesma cobrança nunca credita duas vezes.
   */
  async webhook(evento: string, p: PagamentoWebhook): Promise<string> {
    if (!PAGO.has(evento)) return 'ignorado';
    const [, contaId, valorTexto] = (p.externalReference ?? '').split(':');
    const valor = Number(valorTexto);
    const conta = await this.banco.semConta({ clienteAsaas: p.customer }, (tx) =>
      tx.conta.findFirst({ select: { id: true } }),
    );
    if (!conta || conta.id !== contaId || !Number.isInteger(valor) || valor <= 0) {
      this.log.warn(`Cobrança de créditos ${p.id} não confere com a conta; ignorada.`);
      return 'ignorado';
    }
    // O que entrou de fato: o valor da cobrança no Asaas (nunca mais que o pacote pedido).
    const pago = Math.min(valor, Math.round(p.value * 100));
    try {
      await this.banco.naConta(conta.id, (tx) =>
        tx.creditoIa.create({
          data: {
            tipo: 'compra',
            valorMilesimos: pago * 1000,
            descricao: `Compra de créditos (R$ ${(pago / 100).toFixed(2).replace('.', ',')})`,
            cobrancaId: p.id,
          },
        }),
      );
    } catch (e) {
      // Aviso repetido do Asaas: a cobrança já foi creditada.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        return 'repetido';
      throw e;
    }
    return 'creditado';
  }
}
