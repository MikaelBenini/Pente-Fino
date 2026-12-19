// Assinatura do Pente Fino pela barbearia (Etapa 10.1, lado do dono): em que situação a conta
// está e se o sistema fica só para consulta. Bloqueio suave: nunca apaga dado.
import { dataLocal } from './datas.js';
import { formatarMoeda } from './formatacao.js';
import type { NotaDaFatura } from './nota-fiscal.js';
import { z } from 'zod';
import {
  aplicarDesconto,
  automacoesAParte,
  descontoQueVale,
  PLANOS,
  diasRestantesTeste,
  precoPorMes,
  TABELA_PADRAO,
  type Ciclo,
  type PlanoConta,
  type TabelaPrecosPlanos,
} from './planos.js';
import type { DataISO } from './vigencia.js';
import type { CancelamentoNaTela } from './cancelamento.js';
import { automacoesIncluidasNaLicenca, type Licenca } from './licencas.js';
import { valorDoInstagram, type LugarDirect } from './instagram.js';
import { valorDosNumeros } from './numeros-whatsapp.js';

/** Dias depois do vencimento em que a conta segue normal, só com aviso. */
export const TOLERANCIA_ATRASO_DIAS = 5;

export const STATUS_FATURA = ['aberta', 'paga', 'recusada', 'cancelada'] as const;
export type StatusFatura = (typeof STATUS_FATURA)[number];

export type SituacaoAssinatura =
  'teste' | 'teste_vencido' | 'ativa' | 'em_atraso' | 'bloqueada' | 'suspensa' | 'cancelada';

export interface FaturaParaSituacao {
  status: StatusFatura;
  vencimento: DataISO;
}

export interface EstadoAssinatura {
  situacao: SituacaoAssinatura;
  /** Bloqueio suave: lê tudo, não grava nada (só pagar e sair). */
  somenteLeitura: boolean;
  /** Dias que faltam no teste (0 = termina hoje); null fora do teste. */
  diasRestantesTeste: number | null;
  /** Dias desde o vencimento da fatura mais antiga em aberto; null sem atraso. */
  diasEmAtraso: number | null;
  /** Frase para o aviso no topo do painel. */
  mensagem: string;
}

/** Situação da conta para o painel: a da assinatura mais o plano (o que a tela libera). */
export interface EstadoDaConta extends EstadoAssinatura {
  plano: PlanoConta;
  /** Automações contratadas à parte (Agenda e Básico); do Pro em diante já vêm no plano. */
  automacoes: boolean;
  /** "Experimentar 7 dias" no Agenda: os recursos do Básico até esta data (ISO); null = nunca. */
  experimentaAte: string | null;
  /** Quando a conta foi criada (ISO): o convite do Agenda espera 30 dias. */
  contaDesde: string;
  /** Tem conta do Instagram conectada (ADR 0026): a aba Instagram e o Direct. */
  instagram?: boolean;
  /** Onde as conversas do Direct aparecem: em Conversas também ou só na aba Instagram. */
  directEm?: LugarDirect;
}

const dias = (de: DataISO, ate: DataISO) =>
  Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/**
 * Situação da assinatura:
 * - teste: dentro dos 14 dias; teste_vencido: acabou sem pagamento → só consulta;
 * - ativa; em_atraso: fatura vencida (ou recusada) há até 5 dias → aviso;
 * - bloqueada: vencida há mais de 5 dias → só consulta;
 * - suspensa e cancelada: decididas pela administração → só consulta.
 */
export function situacaoAssinatura(
  conta: {
    status: 'teste' | 'ativa' | 'suspensa' | 'cancelada';
    testeAte: Date | null;
    /** Cortesia do Pente Fino até este dia (AAAA-MM-DD ou data do banco). */
    cortesiaAte?: Date | string | null;
    /** O dono cancelou (ADR 0037): último dia de uso. */
    cancelaEm?: Date | string | null;
  },
  faturas: readonly FaturaParaSituacao[],
  agora: Date,
): EstadoAssinatura {
  const hoje = dataLocal(agora);
  const base = { diasRestantesTeste: null, diasEmAtraso: null };
  if (conta.status === 'suspensa')
    return {
      ...base,
      situacao: 'suspensa',
      somenteLeitura: true,
      mensagem:
        'A conta está suspensa: dá para consultar tudo, mas não lançar. O bot do WhatsApp e as mensagens automáticas estão parados. Fale com o suporte.',
    };
  const cancelaEm =
    conta.cancelaEm instanceof Date
      ? conta.cancelaEm.toISOString().slice(0, 10)
      : (conta.cancelaEm ?? null);
  // Passou o último dia de uso: vale na hora, antes mesmo de a rotina diária trocar o status.
  if (conta.status === 'cancelada' || (cancelaEm && cancelaEm < hoje))
    return {
      ...base,
      situacao: 'cancelada',
      somenteLeitura: true,
      mensagem:
        'A assinatura foi cancelada. O bot do WhatsApp e as mensagens automáticas estão parados. Seus dados continuam aqui para consulta.',
    };

  if (cancelaEm)
    return {
      ...base,
      situacao: 'ativa',
      somenteLeitura: false,
      mensagem: `Assinatura cancelada. Você usa tudo até ${cancelaEm.slice(8, 10)}/${cancelaEm.slice(5, 7)}/${cancelaEm.slice(0, 4)}.`,
    };

  const pagou = faturas.some((f) => f.status === 'paga');
  if (conta.status === 'teste' && !pagou) {
    const restantes = conta.testeAte ? diasRestantesTeste(conta.testeAte, agora) : null;
    if (restantes !== null && conta.testeAte! > agora)
      return {
        ...base,
        situacao: 'teste',
        somenteLeitura: false,
        diasRestantesTeste: restantes,
        mensagem:
          restantes === 0
            ? 'Seu teste grátis termina hoje.'
            : `Faltam ${restantes} ${restantes === 1 ? 'dia' : 'dias'} de teste grátis.`,
      };
    return {
      ...base,
      situacao: 'teste_vencido',
      somenteLeitura: true,
      diasRestantesTeste: restantes,
      mensagem:
        'Seu teste grátis terminou. O sistema está só para consulta e o bot do WhatsApp e as mensagens automáticas estão parados. Assine para voltar a usar. Seus dados continuam aqui.',
    };
  }

  const atrasadas = faturas
    .filter((f) => (f.status === 'aberta' || f.status === 'recusada') && f.vencimento < hoje)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  if (atrasadas.length === 0) {
    const cortesia =
      conta.cortesiaAte instanceof Date
        ? conta.cortesiaAte.toISOString().slice(0, 10)
        : (conta.cortesiaAte ?? null);
    if (cortesia && cortesia >= hoje)
      return {
        ...base,
        situacao: 'ativa',
        somenteLeitura: false,
        mensagem: `Cortesia do Pente Fino até ${cortesia.slice(8, 10)}/${cortesia.slice(5, 7)}/${cortesia.slice(0, 4)}.`,
      };
    return { ...base, situacao: 'ativa', somenteLeitura: false, mensagem: 'Assinatura em dia.' };
  }
  const atraso = dias(atrasadas[0]!.vencimento, hoje);
  if (atraso > TOLERANCIA_ATRASO_DIAS)
    return {
      ...base,
      situacao: 'bloqueada',
      somenteLeitura: true,
      diasEmAtraso: atraso,
      mensagem: `A fatura está vencida há ${atraso} dias. O sistema está só para consulta até o pagamento. O bot do WhatsApp e as mensagens automáticas estão parados. Seus dados continuam aqui.`,
    };
  const faltam = TOLERANCIA_ATRASO_DIAS - atraso;
  return {
    ...base,
    situacao: 'em_atraso',
    somenteLeitura: false,
    diasEmAtraso: atraso,
    mensagem: `Há uma fatura vencida. Pague em até ${faltam} ${faltam === 1 ? 'dia' : 'dias'} para não ficar só para consulta.`,
  };
}

export interface FaturaDetalhe {
  id: string;
  plano: PlanoConta;
  ciclo: 'mensal' | 'anual';
  valor: number;
  vencimento: DataISO;
  periodoInicio: DataISO;
  periodoFim: DataISO;
  status: StatusFatura;
  forma: 'pix' | 'cartao' | 'boleto' | 'dinheiro' | 'transferencia' | null;
  pagaEm: string | null;
  motivoRecusa: string | null;
  linkPagamento: string | null;
  /** Nota fiscal desta mensalidade (null = a emissão não estava ligada ou a nota não chegou). */
  notaFiscal: NotaDaFatura | null;
}

/** Aba Assinatura (só o dono). */
export interface AssinaturaDetalhe {
  estado: EstadoAssinatura;
  plano: PlanoConta;
  /** Licença contratada (ADR 0015): os planos e preços que ela vende. */
  licenca: Licenca;
  ciclo: 'mensal' | 'anual';
  /** Automações contratadas à parte (Agenda e Básico). */
  automacoes: boolean;
  /** Licença Atendimento (ADR 0021): a Agenda adicional (contratada e se é cortesia). */
  agenda?: { contratada: boolean; cortesia: boolean };
  /** Instagram adicional (ADR 0026): contas conectadas e se o plano já o traz. */
  instagram: { contas: number; incluso: boolean };
  /** Números de WhatsApp a mais nas unidades (ADR 0042) e o preço de cada um no ciclo. */
  numerosAdicionais: { quantos: number; precoCada: number };
  /** Fim do teste grátis (ISO); null fora do teste. */
  testeAte: string | null;
  /** Preço por mês do plano no ciclo, com as unidades ativas (centavos). */
  precoPorMes: number;
  /** Tabela de preços de hoje (para assinar agora). */
  tabelaPrecos: TabelaPrecosPlanos;
  /** A tabela que a conta contratou: os adicionais dela saem por este preço. */
  tabelaContratada: TabelaPrecosPlanos;
  /** Desconto do cupom da conta (pontos-base) e o código. */
  descontoBp: number;
  cupom: string | null;
  unidades: number;
  /** A fatura em aberto (ou recusada) mais antiga: a que precisa de atenção. */
  pendente: FaturaDetalhe | null;
  faturas: FaturaDetalhe[];
  /** Já assinou pela cobrança automática (não mostra o formulário de assinar). */
  cobrancaAutomatica: boolean;
  /** Cancelar a assinatura ou desfazer (ADR 0037). */
  cancelamento: CancelamentoNaTela;
}

/** Contratar ou cancelar a Agenda adicional do bot (Licença Atendimento, ADR 0021). */
export const agendaAdicionalSchema = z.object({ contratar: z.boolean() });

export const NOME_SITUACAO_ASSINATURA: Readonly<Record<SituacaoAssinatura, string>> = {
  teste: 'Teste grátis',
  teste_vencido: 'Teste terminado',
  ativa: 'Em dia',
  em_atraso: 'Pagamento atrasado',
  bloqueada: 'Só para consulta',
  suspensa: 'Suspensa',
  cancelada: 'Cancelada',
};

export const NOME_STATUS_FATURA: Readonly<Record<StatusFatura, string>> = {
  aberta: 'Em aberto',
  paga: 'Paga',
  recusada: 'Recusada',
  cancelada: 'Cancelada',
};

// ─── Cobrança automática (Asaas) ──────────────────────────────────────────

/** CPF (11 dígitos) ou CNPJ (14) com os dígitos verificadores certos. */
export function documentoValido(valor: string): boolean {
  const d = valor.replace(/\D/g, '');
  if (!/^(\d{11}|\d{14})$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = (base: string, pesos: number[]) => {
    const soma = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  if (d.length === 11) {
    const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
    const p2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    return dv(d, p1) === Number(d[9]) && dv(d, p2) === Number(d[10]);
  }
  const p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const p2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(d, p1) === Number(d[12]) && dv(d, p2) === Number(d[13]);
}

export const assinarSchema = z.object({
  plano: z.enum(PLANOS),
  ciclo: z.enum(['mensal', 'anual']),
  /** Automações à parte (Agenda e Básico), pelo preço da tabela. */
  automacoes: z.boolean().default(false),
  documento: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine(documentoValido, { error: 'CPF ou CNPJ inválido.' }),
  /** Cupom digitado na hora de assinar (quem se cadastrou sem); vazio = o da conta, se houver. */
  cupom: z.string().trim().max(30).optional(),
});
export type AssinarEntrada = z.infer<typeof assinarSchema>;

/** Valor de cada cobrança: o mês no mensal; os 12 meses de uma vez no anual. */
export function valorDaCobranca(
  plano: PlanoConta,
  ciclo: Ciclo,
  unidades: number,
  tabela?: TabelaPrecosPlanos,
  /** Desconto do cupom da conta (pontos-base). */
  descontoBp = 0,
  /** Automações à parte (Agenda e Básico); no Agenda, o cupom só vale com elas. */
  automacoes = false,
  /** Licença da conta (ADR 0015). */
  licenca: Licenca = 'barbearia',
  /** Agenda adicional cobrada (Licença Atendimento, ADR 0021; a cortesia não entra). */
  agenda = false,
  /** Contas do Instagram conectadas (ADR 0026): somam fora do cupom, salvo no Pro e no Premium. */
  instagramContas = 0,
  /** Números de WhatsApp a mais nas unidades (ADR 0042): somam fora do cupom. */
  numerosAdicionais = 0,
): number {
  const incluidas = automacoesIncluidasNaLicenca(licenca);
  const comAutomacoes = !incluidas && automacoes && automacoesAParte(plano);
  const porMes =
    aplicarDesconto(
      precoPorMes(plano, ciclo, Math.max(1, unidades), tabela, comAutomacoes, licenca, agenda),
      descontoQueVale(plano, comAutomacoes || incluidas, descontoBp),
    ) +
    valorDoInstagram(
      plano,
      licenca,
      instagramContas,
      ciclo === 'anual' ? 'anualPorMes' : 'mensal',
      tabela?.instagram,
    ) +
    valorDosNumeros(
      licenca,
      numerosAdicionais,
      ciclo === 'anual' ? 'anualPorMes' : 'mensal',
      tabela ?? TABELA_PADRAO,
    );
  return ciclo === 'anual' ? porMes * 12 : porMes;
}

/** Uma cobrança como o provedor devolve (status do Asaas). */
export interface CobrancaExterna {
  id: string;
  /** PENDING, OVERDUE, RECEIVED, CONFIRMED, RECEIVED_IN_CASH, REFUNDED, DELETED… */
  status: string;
  valor: number;
  vencimento: DataISO;
  link: string | null;
  /** PIX, BOLETO, CREDIT_CARD… (como foi paga). */
  forma: string | null;
  /** ISO de quando o dinheiro entrou; null se não pagou. */
  pagaEm: string | null;
}

const FORMA_DO_ASAAS: Readonly<Record<string, FaturaDetalhe['forma']>> = {
  PIX: 'pix',
  BOLETO: 'boleto',
  CREDIT_CARD: 'cartao',
  DEBIT_CARD: 'cartao',
  TRANSFER: 'transferencia',
  DEPOSIT: 'transferencia',
};

/** Eventos do webhook que querem dizer "o cartão foi recusado". */
export const EVENTOS_RECUSA: Readonly<Record<string, string>> = {
  PAYMENT_CREDIT_CARD_CAPTURE_REFUSED: 'Cartão recusado pelo banco.',
  PAYMENT_REPROVED_BY_RISK_ANALYSIS: 'Pagamento reprovado na análise de risco do cartão.',
};

/**
 * Como a cobrança do provedor vira a nossa fatura. Paga (inclusive em dinheiro) vale como
 * paga; estornada ou apagada, cancelada; o resto segue em aberto (a situação da conta conta
 * o atraso pelo vencimento).
 */
export function faturaDaCobranca(c: CobrancaExterna): {
  status: StatusFatura;
  forma: FaturaDetalhe['forma'];
  pagaEm: Date | null;
} {
  const pagos = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];
  const cancelados = ['REFUNDED', 'REFUND_REQUESTED', 'DELETED', 'CHARGEBACK_REQUESTED'];
  if (pagos.includes(c.status))
    return {
      status: 'paga',
      forma:
        (c.forma && FORMA_DO_ASAAS[c.forma]) ||
        (c.status === 'RECEIVED_IN_CASH' ? 'dinheiro' : 'pix'),
      pagaEm: c.pagaEm ? new Date(c.pagaEm) : new Date(),
    };
  if (cancelados.includes(c.status)) return { status: 'cancelada', forma: null, pagaEm: null };
  return { status: 'aberta', forma: null, pagaEm: null };
}

// ─── Próxima cobrança na tela da barbearia (painel M10) ───────────────────

const NOME_FORMA_COBRANCA: Readonly<Record<NonNullable<FaturaDetalhe['forma']>, string>> = {
  pix: 'Pix',
  cartao: 'cartão',
  boleto: 'boleto',
  dinheiro: 'dinheiro',
  transferencia: 'transferência',
};

/**
 * O que mostrar em "Próxima cobrança" quando não há fatura em aberto. Antes: "Nada em aberto".
 * Ativa: vence no dia seguinte ao fim do último período pago, no valor do plano e pela forma da
 * última vez. Teste: quantos dias faltam (a cobrança só começa quando assinar).
 */
export function proximaCobrancaSemFatura(d: {
  situacao: SituacaoAssinatura;
  diasRestantesTeste: number | null;
  faturas: readonly Pick<FaturaDetalhe, 'status' | 'periodoFim' | 'forma'>[];
  /** Valor de cada cobrança (o mês no mensal, o ano no anual), já com desconto. */
  valor: number;
  cobrancaAutomatica: boolean;
}): { titulo: string; detalhe: string | null } {
  if (d.situacao === 'teste') {
    const n = d.diasRestantesTeste ?? 0;
    return {
      titulo: n === 0 ? 'O teste termina hoje' : `Faltam ${n} ${n === 1 ? 'dia' : 'dias'} de teste`,
      detalhe: 'Nenhuma cobrança ainda: o teste é sem cartão. A primeira só depois de assinar.',
    };
  }
  if (d.situacao === 'teste_vencido')
    return { titulo: 'O teste terminou', detalhe: 'Assine para voltar a lançar.' };
  const pagas = d.faturas
    .filter((f) => f.status === 'paga')
    .sort((a, b) => b.periodoFim.localeCompare(a.periodoFim));
  const ultima = pagas[0];
  if (!ultima) return { titulo: 'Nada em aberto', detalhe: null };
  const dia = new Date(`${ultima.periodoFim}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + 1);
  const vence = dia.toISOString().slice(0, 10);
  const ddmmaaaa = `${vence.slice(8, 10)}/${vence.slice(5, 7)}/${vence.slice(0, 4)}`;
  const forma = ultima.forma ? NOME_FORMA_COBRANCA[ultima.forma] : null;
  return {
    titulo: `${formatarMoeda(d.valor)} em ${ddmmaaaa}`,
    detalhe: d.cobrancaAutomatica
      ? `Cobrança automática${forma ? ` (${forma})` : ''}: o link chega por e-mail perto do vencimento.`
      : `Pagamento combinado com o Pente Fino${forma ? ` (da última vez, ${forma})` : ''}.`,
  };
}
