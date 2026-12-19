import { Inject, Injectable, Logger } from '@nestjs/common';
import { configuracaoDoSistema, textosProntosNoVocabulario, type Transacao } from '@pente-fino/db';
import {
  formatarData,
  lerConfiguracaoPublica,
  formatarMoeda,
  dataLocal,
  EVENTOS_RECUSA,
  faturaDaCobranca,
  automacoesIncluidasNaLicenca,
  limitesDaConta,
  NOME_LICENCA,
  PLANOS_DA_LICENCA,
  type Licenca,
  NOME_PLANO,
  nomeDoPlano,
  valorDaCobranca,
  podeContratarAutomacoes,
  type AssinarEntrada,
  type CancelamentoNaTela,
  type CancelarAssinaturaEntrada,
  type ContaParaCancelar,
  desfazerCancelamento,
  planejarCancelamento,
  textoDoMotivo,
  type CobrancaExterna,
  conferirTrocaDePlano,
  type PlanoConta,
  type PreviaTrocaPlano,
  type UsoDaConta,
  aceitaStatusNota,
  statusDaNotaAsaas,
  agendaCobrada,
  instagramCobrado,
  NOME_ADICIONAL_BOT,
} from '@pente-fino/shared';
import { AssinaturaGuard } from '../assinatura/assinatura.guard.js';
import { PlanoGuard } from '../assinatura/plano.guard.js';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { EmailsService } from '../emails/emails.service.js';
import { PrecosService } from '../comum/precos.service.js';
import {
  cobrancaDoAsaas,
  ErroCobranca,
  PROVEDOR_COBRANCA,
  type ProvedorCobranca,
} from './provedor.js';

export type { NotaWebhook, PagamentoWebhook } from './provedor.js';
import type { NotaWebhook, PagamentoWebhook } from './provedor.js';

/** Mesmo dia, n meses depois (vencimento do Asaas é dia do mês; dia 31 cai no último dia). */
function somarMeses(data: string, n: number): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number];
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo), 12)).toISOString().slice(0, 10);
}
const menosUmDia = (data: string) =>
  new Date(Date.parse(`${data}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const diaDoBanco = (d: Date) => d.toISOString().slice(0, 10);
const dataBanco = (d: string) => new Date(`${d}T00:00:00.000Z`);

/** Assinaturas do clube online que ainda cobram no Asaas. */
const CLUBE_VIVO = { status: { in: ['aguardando', 'ativa'] } };

type Conta = Awaited<ReturnType<Transacao['conta']['findFirstOrThrow']>>;

/** Pagamento como chega no webhook do Asaas (só o que usamos). */
/** Nota fiscal no webhook do Asaas (eventos INVOICE_*, objeto em "invoice"). */

/** Só endereço https vira link na tela da barbearia. */
const linkSeguro = (u: string | null | undefined) =>
  u && /^https:\/\/[^\s]+$/.test(u) ? u.slice(0, 1000) : null;

/**
 * Assinatura do Pente Fino pela barbearia: assina no Asaas, traz as cobranças para a tabela
 * de faturas (pelo webhook ou pelo "conferir") e libera a conta assim que o dinheiro entra.
 */
interface PagamentoParaAvisar {
  contaId: string;
  conta: string;
  donos: { nome: string; email: string }[];
  valor: string;
  periodo: string;
}

/** Texto da assinatura no Asaas: "Pente Fino Básico + Bot que marca sozinho (mensal)". */
export const descricaoDaAssinatura = (
  plano: PlanoConta,
  ciclo: string,
  automacoes: boolean,
  licenca: Licenca = 'barbearia',
  agenda = false,
  instagramContas = 0,
  numerosAdicionais = 0,
) => {
  const instagram = instagramCobrado(plano, licenca, instagramContas) ? ' + Instagram' : '';
  // Números a mais na mesma unidade (ADR 0042).
  const numeros =
    numerosAdicionais > 0
      ? ` + ${numerosAdicionais} ${numerosAdicionais === 1 ? 'número' : 'números'} de WhatsApp`
      : '';
  return licenca === 'atendimento'
    ? `Pente Fino Bot de WhatsApp${agenda ? ' + Agenda' : ''}${instagram}${numeros} (${ciclo})`
    : `Pente Fino ${licenca === 'barbearia' ? '' : `${NOME_LICENCA[licenca]} `}${NOME_PLANO[plano]}${automacoes ? ` + ${NOME_ADICIONAL_BOT}` : ''}${instagram}${numeros} (${ciclo})`;
};

@Injectable()
export class CobrancaService {
  private readonly log = new Logger('Cobrança');

  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(PROVEDOR_COBRANCA) private readonly provedor: ProvedorCobranca,
    @Inject(AssinaturaGuard) private readonly trava: AssinaturaGuard,
    @Inject(EmailsService) private readonly emails: EmailsService,
    @Inject(PrecosService) private readonly precos: PrecosService,
    @Inject(PlanoGuard) private readonly planos: PlanoGuard,
  ) {}

  /** Contas do Instagram conectadas (ADR 0026): cada uma soma ao valor, salvo no Pro e Premium. */
  private contasDoInstagram(): Promise<number> {
    return this.banco.daConta((tx) => tx.instagramConexao.count());
  }

  /** Números de WhatsApp a mais nas unidades (ADR 0042): cada um soma ao valor. */
  private numerosAdicionais(): Promise<number> {
    return this.banco.daConta((tx) => tx.botConexao.count({ where: { unidadePrincipalId: null } }));
  }

  /**
   * Conectou ou desconectou o Instagram, ou pôs ou tirou um número de WhatsApp a mais (ADR 0042):
   * com assinatura no Asaas, o valor novo vale na hora
   * (como a Agenda adicional). Sem assinatura (teste grátis), entra quando assinar.
   */
  async atualizarAdicionais(): Promise<void> {
    const conta = await this.banco.daConta((tx) => tx.conta.findFirstOrThrow());
    if (!conta.asaasAssinaturaId) return;
    const cobrado = await this.valorContratado(conta);
    await this.externo(() => this.provedor.atualizarAssinatura(conta.asaasAssinaturaId!, cobrado));
  }

  /** Valor e descrição da assinatura como a conta contratou (a tabela dela, com os adicionais). */
  private async valorContratado(conta: Conta): Promise<{ valor: number; descricao: string }> {
    const unidades = await this.banco.daConta((tx) => tx.unidade.count({ where: { ativa: true } }));
    const instagram = await this.contasDoInstagram();
    const numeros = await this.numerosAdicionais();
    const ciclo = conta.ciclo ?? 'mensal';
    const tabela = await this.precos.vigente(conta.precosDesde);
    const automacoes = conta.automacoesContratadas;
    return {
      valor: valorDaCobranca(
        conta.plano,
        ciclo,
        unidades,
        tabela,
        conta.descontoBp,
        automacoes,
        conta.licenca,
        agendaCobrada(conta),
        instagram,
        numeros,
      ),
      descricao: descricaoDaAssinatura(
        conta.plano,
        ciclo,
        automacoes,
        conta.licenca,
        agendaCobrada(conta),
        instagram,
        numeros,
      ),
    };
  }

  /** Cancelamento marcado (ADR 0037): mudar de plano agora não teria cobrança. */
  private semCancelamentoMarcado(conta: Conta): void {
    if (conta.cancelaEm)
      throw Erros.conflito(
        'O cancelamento está marcado. Para mudar a assinatura, toque antes em "Continuar com a assinatura".',
      );
  }

  /** Para uma assinatura no Asaas; já cancelada lá (404) conta como feita. */
  private async pararNoAsaas(assinatura: string): Promise<void> {
    await this.externo(() =>
      this.provedor.cancelarAssinatura(assinatura).catch((e: unknown) => {
        if (e instanceof ErroCobranca && e.status === 404) return;
        throw e;
      }),
    );
  }

  /** O que a aba Assinatura mostra para cancelar ou desfazer (ADR 0037). */
  async cancelamentoNaTela(): Promise<CancelamentoNaTela> {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      const hoje = dataLocal(new Date());
      const marcado = conta.cancelaEm ? diaDoBanco(conta.cancelaEm) : null;
      return {
        marcadoPara:
          conta.status !== 'cancelada' && marcado !== null && marcado >= hoje ? marcado : null,
        plano: planejarCancelamento(await this.paraCancelar(tx, conta), hoje),
        clubeOnline: await tx.assinaturaClubeOnline.count({ where: CLUBE_VIVO }),
      };
    });
  }

  private async paraCancelar(tx: Transacao, conta: Conta): Promise<ContaParaCancelar> {
    const faturas = await tx.faturaAssinatura.findMany({
      select: { status: true, periodoFim: true, pagaEm: true },
    });
    return {
      status: conta.status,
      cobrancaAutomatica: conta.asaasAssinaturaId !== null,
      cancelaEm: conta.cancelaEm ? diaDoBanco(conta.cancelaEm) : null,
      cortesiaAte: conta.cortesiaAte ? diaDoBanco(conta.cortesiaAte) : null,
      faturas: faturas.map((f) => ({
        status: f.status,
        periodoFim: diaDoBanco(f.periodoFim),
        pagaEm: f.pagaEm?.toISOString() ?? null,
      })),
    };
  }

  /**
   * O dono cancela a assinatura deste negócio (ADR 0037). A cobrança para no Asaas antes de
   * gravar: se ele não responder, nada muda. As mensalidades do clube cobradas pelo link também
   * param, uma a uma, e tentar de novo continua de onde parou.
   */
  async cancelar(d: CancelarAssinaturaEntrada): Promise<void> {
    // Um Pix que acabou de entrar conta: o período pago decide até quando usa.
    await this.conferir();
    const hoje = dataLocal(new Date());
    const { conta, plano } = await this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      return { conta, plano: planejarCancelamento(await this.paraCancelar(tx, conta), hoje) };
    });
    if (!plano.pode) throw Erros.conflito(plano.motivo);
    if (conta.asaasAssinaturaId) await this.pararNoAsaas(conta.asaasAssinaturaId);
    let clube = 0;
    if (plano.tipo !== 'teste') {
      const vivas = await this.banco.daConta((tx) =>
        tx.assinaturaClubeOnline.findMany({
          where: CLUBE_VIVO,
          select: { id: true, asaasAssinaturaId: true },
        }),
      );
      for (const a of vivas) {
        await this.pararNoAsaas(a.asaasAssinaturaId);
        await this.banco.daConta((tx) =>
          tx.assinaturaClubeOnline.update({ where: { id: a.id }, data: { status: 'cancelada' } }),
        );
        clube++;
      }
    }
    const motivo = textoDoMotivo(d);
    const donos = await this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: conta.id },
        data: {
          asaasAssinaturaId: null,
          ...(plano.tipo === 'teste'
            ? {}
            : plano.tipo === 'agendado'
              ? {
                  cancelaEm: dataBanco(plano.ate!),
                  cancelaRefazCobranca: conta.asaasAssinaturaId !== null,
                  motivoCancelamento: motivo,
                }
              : { status: 'cancelada', canceladaEm: new Date(), motivoCancelamento: motivo }),
        },
      });
      // O que estava em aberto não é mais cobrado.
      await tx.faturaAssinatura.updateMany({
        where: { status: { in: ['aberta', 'recusada'] } },
        data: { status: 'cancelada', linkPagamento: null },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'cancelar_assinatura',
        antes: { status: conta.status, plano: conta.plano, assinatura: conta.asaasAssinaturaId },
        depois: { tipo: plano.tipo, ultimoDia: plano.ate, motivo, clubeCanceladas: clube },
      });
      return tx.usuario.findMany({
        where: { ativo: true, papeis: { some: { papel: 'dono' } } },
        select: { nome: true, email: true },
      });
    });
    this.trava.esquecer(conta.id);
    const br = (dia: string) => formatarData(`${dia}T12:00:00Z`);
    const texto =
      plano.tipo === 'teste'
        ? 'O teste grátis continua como estava.'
        : `${plano.tipo === 'agendado' ? `Você usa tudo até ${br(plano.ate!)} e pode desfazer até lá. Depois, o` : 'O'} sistema fica só para consulta, e os dados ficam guardados até ${br(plano.apagaEm!)}.`;
    for (const dono of donos)
      await this.emails
        .assinaturaCancelada({
          contaId: conta.id,
          para: dono.email,
          nome: dono.nome.split(' ')[0] ?? dono.nome,
          conta: conta.nome,
          motivo: texto,
        })
        .catch((e: Error) => this.log.error(`Aviso de cancelamento: ${e.message}`));
  }

  /**
   * Desfaz o cancelamento marcado: tudo continua, com o preço que a conta já pagava. Quem tinha a
   * cobrança automática volta a ter, a partir do dia seguinte ao fim do período pago.
   */
  async desfazerCancelamento(): Promise<void> {
    const conta = await this.banco.daConta((tx) => tx.conta.findFirstOrThrow());
    const marcado = conta.cancelaEm ? diaDoBanco(conta.cancelaEm) : null;
    const r = desfazerCancelamento(
      { status: conta.status, cancelaEm: marcado },
      dataLocal(new Date()),
    );
    if (!r.pode) throw Erros.conflito(r.motivo);
    // Reserva antes de falar com o Asaas: dois toques não criam duas assinaturas.
    const { count } = await this.banco.daConta((tx) =>
      tx.conta.updateMany({
        where: { id: conta.id, cancelaEm: conta.cancelaEm },
        data: { cancelaEm: null },
      }),
    );
    if (count === 0) throw Erros.conflito('O cancelamento já foi desfeito.');
    let assinatura: string | null = null;
    try {
      if (conta.cancelaRefazCobranca && conta.asaasClienteId) {
        const cobrado = await this.valorContratado(conta);
        assinatura = (
          await this.externo(() =>
            this.provedor.criarAssinatura({
              cliente: conta.asaasClienteId!,
              ...cobrado,
              ciclo: conta.ciclo ?? 'mensal',
              vencimento: r.proximaCobranca,
              referencia: conta.id,
            }),
          )
        ).id;
      }
    } catch (e) {
      await this.banco.daConta((tx) =>
        tx.conta.update({ where: { id: conta.id }, data: { cancelaEm: conta.cancelaEm } }),
      );
      throw e;
    }
    await this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: conta.id },
        data: {
          cancelaRefazCobranca: false,
          motivoCancelamento: null,
          ...(assinatura ? { asaasAssinaturaId: assinatura } : {}),
        },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'desfazer_cancelamento',
        antes: { ultimoDia: marcado, motivo: conta.motivoCancelamento },
        depois: { assinatura, proximaCobranca: r.proximaCobranca },
      });
    });
    this.trava.esquecer(conta.id);
    if (assinatura) {
      await this.ligarNotaFiscal(assinatura);
      // A cobrança nova aparece no próximo aviso do Asaas se a busca falhar agora.
      await this.conferir().catch((e: Error) =>
        this.log.warn(`Cobranças depois de desfazer o cancelamento: ${e.message}`),
      );
    }
  }

  private async externo<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ErroCobranca) throw Erros.conflito(e.message);
      this.log.error(`Asaas indisponível: ${(e as Error).message}`);
      throw Erros.conflito(
        'Não deu para falar com o sistema de cobrança agora. Tente de novo em instantes.',
      );
    }
  }

  /** Dono assina: cria cliente e assinatura no Asaas; devolve o link da primeira cobrança. */
  async assinar(d: AssinarEntrada): Promise<{ linkPagamento: string | null }> {
    const quem = Contexto.usuario();
    const { conta, usuario, unidades, profissionais } = await this.banco.daConta(async (tx) => ({
      conta: await tx.conta.findFirstOrThrow(),
      usuario: await tx.usuario.findUniqueOrThrow({ where: { id: quem.id } }),
      unidades: await tx.unidade.count({ where: { ativa: true } }),
      profissionais: await tx.profissional.count({ where: { ativo: true } }),
    }));
    const instagram = await this.contasDoInstagram();
    const numeros = await this.numerosAdicionais();
    if (conta.asaasAssinaturaId)
      throw Erros.conflito(
        'A conta já tem assinatura. Para trocar de plano, fale com o suporte do Pente Fino.',
      );
    if (
      conta.status !== 'cancelada' &&
      conta.cancelaEm &&
      diaDoBanco(conta.cancelaEm) >= dataLocal(new Date())
    )
      this.semCancelamentoMarcado(conta);
    if (!PLANOS_DA_LICENCA[conta.licenca].includes(d.plano))
      throw Erros.requisicaoInvalida(
        'limite_plano',
        `O produto ${NOME_LICENCA[conta.licenca]} não tem o plano ${NOME_PLANO[d.plano]}.`,
      );
    const limite = limitesDaConta(d.plano, conta.licenca, unidades);
    if (unidades > limite.unidades || profissionais > limite.profissionais)
      throw Erros.requisicaoInvalida(
        'limite_plano',
        `O plano ${nomeDoPlano(d.plano, conta.licenca)} vai até ${limite.unidades} unidade(s) e ${limite.profissionais} profissionais; hoje a conta tem ${unidades} e ${profissionais}. Escolha um plano maior.`,
      );

    const clienteId =
      conta.asaasClienteId ??
      (
        await this.externo(() =>
          this.provedor.criarCliente({
            nome: conta.nome,
            documento: d.documento,
            email: usuario.email,
            telefone: usuario.telefone,
            referencia: conta.id,
          }),
        )
      ).id;
    await this.banco.daConta((tx) =>
      tx.conta.update({
        where: { id: conta.id },
        data: { asaasClienteId: clienteId, documento: d.documento },
      }),
    );
    const tabelaHoje = await this.precos.vigente(dataLocal(new Date()));
    const incluidas = automacoesIncluidasNaLicenca(conta.licenca);
    const automacoes =
      !incluidas && d.automacoes && podeContratarAutomacoes(d.plano, conta.automacoesContratadas);
    // Plano Agenda: o cupom só vale com as Automações juntas (decisão do dono em 13/11).
    if (d.cupom?.trim() && d.plano === 'agenda' && !automacoes && !incluidas)
      throw Erros.validacao([{ campo: 'cupom', mensagem: 'O cupom não vale no plano Agenda.' }]);
    const desconto = await this.descontoAoAssinar(conta, d.cupom);
    const assinatura = await this.externo(() =>
      this.provedor.criarAssinatura({
        cliente: clienteId,
        valor: valorDaCobranca(
          d.plano,
          d.ciclo,
          unidades,
          tabelaHoje,
          desconto.descontoBp,
          automacoes,
          conta.licenca,
          agendaCobrada(conta),
          instagram,
          numeros,
        ),
        ciclo: d.ciclo,
        vencimento: dataLocal(new Date()),
        descricao: descricaoDaAssinatura(
          d.plano,
          d.ciclo,
          automacoes,
          conta.licenca,
          agendaCobrada(conta),
          instagram,
          numeros,
        ),
        referencia: conta.id,
      }),
    );
    const nota = await this.ligarNotaFiscal(assinatura.id);
    await this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: conta.id },
        data: {
          asaasAssinaturaId: assinatura.id,
          plano: d.plano,
          ciclo: d.ciclo,
          automacoesContratadas: automacoes,
          cupom: desconto.cupom,
          descontoBp: desconto.descontoBp,
          // Voltou depois de cancelar (ADR 0037): a data marcada não vale mais.
          // Se a rotina diária ainda não tinha passado, a conta espera o pagamento como cancelada.
          ...(conta.cancelaEm ? { status: 'cancelada' as const, canceladaEm: new Date() } : {}),
          cancelaEm: null,
          cancelaRefazCobranca: false,
          // Assinar é contrato: vale a tabela de hoje.
          precosDesde: this.precos.hoje(),
        },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'assinar',
        antes: { plano: conta.plano, ciclo: conta.ciclo, status: conta.status },
        depois: {
          plano: d.plano,
          ciclo: d.ciclo,
          automacoes,
          assinatura: assinatura.id,
          notaFiscal: nota,
          cupom: desconto.cupom,
        },
      });
    });
    await this.conferir();
    const pendente = await this.banco.daConta((tx) =>
      tx.faturaAssinatura.findFirst({
        where: { status: 'aberta', linkPagamento: { not: null } },
        orderBy: { vencimento: 'asc' },
      }),
    );
    return { linkPagamento: pendente?.linkPagamento ?? null };
  }

  /**
   * Cupom na hora de assinar. O digitado agora precisa valer (400 com o motivo). O do cadastro é
   * conferido de novo: a vaga só conta quando a conta paga, então se as vagas acabaram enquanto
   * a conta estava em teste, ela assina sem o desconto. Conta já ativa (venda presencial) mantém
   * o desconto que tem.
   */
  private async descontoAoAssinar(
    conta: { status: string; cupom: string | null; descontoBp: number },
    digitado: string | undefined,
  ): Promise<{ cupom: string | null; descontoBp: number }> {
    if (digitado?.trim()) {
      const r = await this.precos.conferir(digitado);
      if (!r.ok) throw Erros.validacao([{ campo: 'cupom', mensagem: r.motivo }]);
      return { cupom: r.codigo, descontoBp: r.descontoBp };
    }
    if (!conta.cupom) return { cupom: null, descontoBp: 0 };
    if (conta.status === 'ativa') return { cupom: conta.cupom, descontoBp: conta.descontoBp };
    const r = await this.precos.conferir(conta.cupom);
    return r.ok ? { cupom: r.codigo, descontoBp: r.descontoBp } : { cupom: null, descontoBp: 0 };
  }

  /**
   * Nota fiscal das mensalidades (configurada na administração): o Asaas emite a NFS-e de cada
   * cobrança. Falhar aqui não impede a assinatura; a administração reaplica depois.
   */
  private async ligarNotaFiscal(assinatura: string): Promise<'ligada' | 'desligada' | 'falhou'> {
    const { notaFiscal } = lerConfiguracaoPublica(await configuracaoDoSistema(this.banco.prisma));
    if (!notaFiscal.ativa) return 'desligada';
    try {
      await this.provedor.configurarNotaAssinatura(assinatura, notaFiscal);
      return 'ligada';
    } catch (e) {
      this.log.warn(`Nota fiscal não ligada na assinatura ${assinatura}: ${(e as Error).message}`);
      return 'falhou';
    }
  }

  /** Uso da conta e prévia da troca para o plano escolhido (e as Automações à parte). */
  async previaTroca(para: PlanoConta, automacoes?: boolean): Promise<PreviaTrocaPlano> {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      const hoje = dataLocal(new Date());
      const uso: UsoDaConta = {
        unidades: await tx.unidade.count({ where: { ativa: true } }),
        profissionais: await tx.profissional.count({ where: { ativo: true } }),
        whatsappConectado: (await tx.botConexao.count({ where: { status: 'conectado' } })) > 0,
        adesoesAtivas: await tx.adesaoClube.count({ where: { status: 'ativa' } }),
        esperaAguardando: await tx.listaEspera.count({
          where: { status: 'aguardando', dia: { gte: new Date(`${hoje}T00:00:00Z`) } },
        }),
      };
      return conferirTrocaDePlano({
        de: conta.plano,
        para,
        ciclo: conta.ciclo ?? 'mensal',
        uso,
        tabelaAtual: await this.precos.vigente(conta.precosDesde),
        tabelaNova: await this.precos.vigente(dataLocal(new Date())),
        descontoBp: conta.descontoBp,
        automacoes: conta.automacoesContratadas,
        automacoesNovo:
          (automacoes ?? conta.automacoesContratadas) &&
          podeContratarAutomacoes(para, conta.automacoesContratadas),
        licenca: conta.licenca,
      });
    });
  }

  /**
   * O dono troca de plano: subir vale na hora; descer só se a conta cabe no plano novo. Com
   * assinatura no Asaas, o valor novo vale também para as cobranças em aberto.
   */
  async trocarPlano(para: PlanoConta, pedidas?: boolean): Promise<PreviaTrocaPlano> {
    const previa = await this.previaTroca(para, pedidas);
    const conta = await this.banco.daConta((tx) => tx.conta.findFirstOrThrow());
    this.semCancelamentoMarcado(conta);
    // Do Pro em diante as Automações vêm no plano: a parte contratada deixa de existir.
    const automacoes =
      (pedidas ?? conta.automacoesContratadas) &&
      podeContratarAutomacoes(para, conta.automacoesContratadas);
    if (previa.de === para && automacoes === conta.automacoesContratadas)
      throw Erros.conflito(`A conta já está no plano ${NOME_PLANO[para]}.`);
    if (previa.bloqueios.length)
      throw Erros.requisicaoInvalida('limite_plano', previa.bloqueios.join(' '));
    const ciclo = conta.ciclo ?? 'mensal';
    if (conta.asaasAssinaturaId) {
      const unidades = await this.banco.daConta((tx) =>
        tx.unidade.count({ where: { ativa: true } }),
      );
      const instagram = await this.contasDoInstagram();
      const numeros = await this.numerosAdicionais();
      const tabelaHoje = await this.precos.vigente(dataLocal(new Date()));
      await this.externo(() =>
        this.provedor.atualizarAssinatura(conta.asaasAssinaturaId!, {
          valor: valorDaCobranca(
            para,
            ciclo,
            unidades,
            tabelaHoje,
            conta.descontoBp,
            automacoes,
            conta.licenca,
            agendaCobrada(conta),
            instagram,
            numeros,
          ),
          descricao: descricaoDaAssinatura(
            para,
            ciclo,
            automacoes,
            conta.licenca,
            agendaCobrada(conta),
            instagram,
            numeros,
          ),
        }),
      );
    }
    await this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: conta.id },
        // Trocar de plano é contrato novo: vale a tabela de hoje.
        data: {
          plano: para,
          automacoesContratadas: automacoes,
          precosDesde: this.precos.hoje(),
        },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'trocar_plano',
        antes: { plano: previa.de, automacoes: conta.automacoesContratadas },
        depois: { plano: para, automacoes, perdas: previa.perdas },
      });
    });
    this.planos.esquecer(conta.id);
    return previa;
  }

  /**
   * Bot de WhatsApp (ADR 0021): o dono contrata ou cancela a Agenda adicional. Com assinatura no
   * Asaas, o valor novo vale na hora. Cancelar a cortesia de quem já tinha não tem volta grátis.
   */
  async agendaAdicional(contratar: boolean): Promise<void> {
    const conta = await this.banco.daConta((tx) => tx.conta.findFirstOrThrow());
    if (conta.licenca !== 'atendimento') throw Erros.conflito('A agenda já vem no seu produto.');
    this.semCancelamentoMarcado(conta);
    if (conta.agendaContratada === contratar)
      throw Erros.conflito(
        contratar ? 'A Agenda já está contratada.' : 'A Agenda não está contratada.',
      );
    const depois = { ...conta, agendaContratada: contratar, agendaCortesia: false };
    if (conta.asaasAssinaturaId) {
      const unidades = await this.banco.daConta((tx) =>
        tx.unidade.count({ where: { ativa: true } }),
      );
      const instagram = await this.contasDoInstagram();
      const numeros = await this.numerosAdicionais();
      const ciclo = conta.ciclo ?? 'mensal';
      const tabela = await this.precos.vigente(conta.precosDesde);
      await this.externo(() =>
        this.provedor.atualizarAssinatura(conta.asaasAssinaturaId!, {
          valor: valorDaCobranca(
            conta.plano,
            ciclo,
            unidades,
            tabela,
            conta.descontoBp,
            false,
            conta.licenca,
            agendaCobrada(depois),
            instagram,
            numeros,
          ),
          descricao: descricaoDaAssinatura(
            conta.plano,
            ciclo,
            false,
            conta.licenca,
            agendaCobrada(depois),
            instagram,
            numeros,
          ),
        }),
      );
    }
    await this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: conta.id },
        data: { agendaContratada: contratar, agendaCortesia: false },
      });
      // O menu pronto do bot acompanha: com a Agenda, "Agendar horário"; sem, o menu geral.
      await textosProntosNoVocabulario(
        tx,
        { segmento: conta.segmento, agenda: conta.agendaContratada },
        { segmento: conta.segmento, agenda: contratar },
      );
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: contratar ? 'contratar_agenda' : 'cancelar_agenda',
        antes: { agenda: conta.agendaContratada, cortesia: conta.agendaCortesia },
        depois: { agenda: contratar },
      });
    });
    this.planos.esquecer(conta.id);
  }

  /** "Já paguei, conferir": busca as cobranças no Asaas e atualiza as faturas. */
  async conferir(): Promise<void> {
    const conta = await this.banco.daConta((tx) => tx.conta.findFirstOrThrow());
    if (!conta.asaasAssinaturaId) return;
    const cobrancas = await this.externo(() =>
      this.provedor.cobrancasDaAssinatura(conta.asaasAssinaturaId!),
    );
    const pagos: PagamentoParaAvisar[] = [];
    await this.banco.daConta(async (tx) => {
      for (const c of cobrancas) {
        const p = await this.aplicar(tx, c);
        if (p) pagos.push(p);
      }
    });
    for (const p of pagos) await this.avisarPagamento(p);
    this.trava.esquecer(conta.id);
  }

  /**
   * Webhook do Asaas (já autenticado pelo token). Acha a conta pelo cliente; ignora o que não
   * é da assinatura dela. Nunca lança por dado desconhecido: o Asaas pausa a fila se errar.
   */
  async webhook(evento: string, p: PagamentoWebhook): Promise<'aplicado' | 'ignorado'> {
    const conta = await this.banco.semConta({ clienteAsaas: p.customer }, (tx) =>
      tx.conta.findFirst({ select: { id: true, asaasAssinaturaId: true } }),
    );
    if (!conta || !p.subscription || p.subscription !== conta.asaasAssinaturaId) return 'ignorado';
    const pago = await this.banco.naConta(conta.id, (tx) =>
      this.aplicar(tx, cobrancaDoAsaas(p), EVENTOS_RECUSA[evento]),
    );
    if (pago) await this.avisarPagamento(pago);
    this.trava.esquecer(conta.id);
    return 'aplicado';
  }

  /**
   * Nota fiscal de uma mensalidade (admin R2): grava a situação que o Asaas avisa, sem voltar
   * atrás com aviso atrasado ou repetido. Nota de cliente que não é conta do Pente Fino (por
   * exemplo, de subconta do clube) é ignorada.
   */
  async webhookNota(evento: string, n: NotaWebhook): Promise<'aplicado' | 'ignorado'> {
    const status = statusDaNotaAsaas(evento, n.status);
    if (!status || !n.id || !n.customer) return 'ignorado';
    const conta = await this.banco.semConta({ clienteAsaas: n.customer }, (tx) =>
      tx.conta.findFirst({ select: { id: true } }),
    );
    if (!conta) return 'ignorado';
    return this.banco.naConta(conta.id, async (tx) => {
      const atual = await tx.notaFiscalMensalidade.findUnique({ where: { idExterno: n.id } });
      if (atual && !aceitaStatusNota(atual.status, status)) return 'ignorado';
      const dados = {
        status,
        pagamentoId: n.payment || atual?.pagamentoId || null,
        numero: n.number || atual?.numero || null,
        valor: typeof n.value === 'number' ? Math.round(n.value * 100) : (atual?.valor ?? null),
        pdfUrl: linkSeguro(n.pdfUrl) ?? atual?.pdfUrl ?? null,
        xmlUrl: linkSeguro(n.xmlUrl) ?? atual?.xmlUrl ?? null,
        mensagem:
          status === 'erro'
            ? n.statusDescription?.trim().slice(0, 500) ||
              'O Asaas não informou o motivo. Confira a nota no painel do Asaas.'
            : null,
        emitidaEm:
          status === 'emitida' ? (atual?.emitidaEm ?? new Date()) : (atual?.emitidaEm ?? null),
      };
      await tx.notaFiscalMensalidade.upsert({
        where: { idExterno: n.id },
        create: { idExterno: n.id, ...dados },
        update: dados,
      });
      if (status === 'erro') this.log.warn(`Nota fiscal ${n.id} não emitida: ${dados.mensagem}`);
      return 'aplicado';
    });
  }

  /** Cria ou atualiza a fatura da cobrança; paga tira a conta do teste. */
  /** E-mail "pagamento recebido" aos donos (falha de fila não desfaz o pagamento). */
  private async avisarPagamento(p: PagamentoParaAvisar): Promise<void> {
    for (const d of p.donos)
      await this.emails
        .pagamentoRecebido({
          contaId: p.contaId,
          para: d.email,
          nome: d.nome.split(' ')[0] ?? d.nome,
          conta: p.conta,
          valor: p.valor,
          periodo: p.periodo,
        })
        .catch((e: Error) => this.log.error(`Aviso de pagamento: ${e.message}`));
  }

  /** Aplica a cobrança do Asaas; devolve o aviso de pagamento quando ela acabou de ser paga. */
  private async aplicar(
    tx: Transacao,
    c: CobrancaExterna,
    recusa?: string,
  ): Promise<PagamentoParaAvisar | null> {
    const conta = await tx.conta.findFirstOrThrow();
    const f = faturaDaCobranca(c);
    const atual = await tx.faturaAssinatura.findUnique({
      where: { origem_idExterno: { origem: 'asaas', idExterno: c.id } },
    });
    // Paga não volta atrás por aviso atrasado ou repetido ("criada", "recusada" depois do
    // "paga"); só estorno ou exclusão (cancelada) tira a fatura de paga.
    if (atual?.status === 'paga' && f.status !== 'cancelada') return null;
    // Recusa vale até pagar: a cobrança segue "pendente" no Asaas depois do cartão recusado.
    const status = recusa
      ? 'recusada'
      : f.status === 'aberta' && atual?.status === 'recusada'
        ? 'recusada'
        : f.status;
    const motivoRecusa =
      status === 'recusada' ? (recusa ?? atual?.motivoRecusa ?? 'Pagamento recusado.') : null;
    const dados = {
      valor: c.valor,
      vencimento: dataBanco(c.vencimento),
      status,
      forma: status === 'paga' ? f.forma : null,
      pagaEm: status === 'paga' ? f.pagaEm : null,
      motivoRecusa,
      linkPagamento: c.link,
    };
    const fim = atual
      ? atual.periodoFim.toISOString().slice(0, 10)
      : menosUmDia(somarMeses(c.vencimento, conta.ciclo === 'anual' ? 12 : 1));
    if (atual) await tx.faturaAssinatura.update({ where: { id: atual.id }, data: dados });
    else {
      await tx.faturaAssinatura.create({
        data: {
          ...dados,
          plano: conta.plano,
          ciclo: conta.ciclo,
          origem: 'asaas',
          idExterno: c.id,
          periodoInicio: dataBanco(c.vencimento),
          periodoFim: dataBanco(fim),
        },
      });
    }
    // Pagou: sai do teste; quem tinha cancelado e assinou de novo volta a usar (ADR 0037).
    if (status === 'paga' && (conta.status === 'teste' || conta.status === 'cancelada'))
      await tx.conta.update({
        where: { id: conta.id },
        data: {
          status: 'ativa',
          testeAte: null,
          canceladaEm: null,
          motivoCancelamento: null,
        },
      });
    if (status !== 'paga') return null;
    const donos = await tx.usuario.findMany({
      where: { ativo: true, papeis: { some: { papel: 'dono' } } },
      select: { nome: true, email: true },
    });
    const inicio = atual ? atual.periodoInicio.toISOString().slice(0, 10) : c.vencimento;
    return {
      contaId: conta.id,
      conta: conta.nome,
      donos,
      valor: formatarMoeda(c.valor),
      periodo: `${formatarData(`${inicio}T12:00:00Z`)} a ${formatarData(`${fim}T12:00:00Z`)}`,
    };
  }
}
