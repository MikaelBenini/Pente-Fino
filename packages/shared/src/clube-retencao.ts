// Clube que não perde assinante: quem está em risco (cartão recusado, mensalidade atrasada, sumiu),
// a previsão do mês e a mensagem pronta para chamar a pessoa. Regras puras.
import { POR_CICLO, somarCiclos, type CicloClube } from './clube.js';
import { formatarMoeda } from './formatacao.js';
import type { DataISO } from './vigencia.js';

/** Por que a cobrança online do assinante não passou. */
export const FALHAS_CLUBE = ['cartao_recusado', 'nao_pagou'] as const;
export type FalhaClube = (typeof FALHAS_CLUBE)[number];

/** Recusas do cartão que o Asaas avisa pelo webhook. */
const RECUSAS = new Set([
  'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED',
  'PAYMENT_REPROVED_BY_RISK_ANALYSIS',
]);

/**
 * O que o aviso do Asaas quer dizer para o clube; null = nada a fazer. O atraso só vale se a
 * cobrança ainda está vencida lá (aviso atrasado não marca quem já pagou).
 */
export function falhaDoEvento(evento: string, status: string): FalhaClube | null {
  if (['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH', 'REFUNDED'].includes(status)) return null;
  if (RECUSAS.has(evento)) return 'cartao_recusado';
  if (evento === 'PAYMENT_OVERDUE' && status === 'OVERDUE') return 'nao_pagou';
  return null;
}

export type MotivoRisco = FalhaClube | 'vencida' | 'sem_vir';
export const NOME_MOTIVO_RISCO: Readonly<Record<MotivoRisco, string>> = {
  cartao_recusado: 'Cartão recusado',
  nao_pagou: 'Cobrança online atrasada',
  vencida: 'Mensalidade vencida',
  sem_vir: 'Parou de vir',
};

/** Dias sem usar o plano que já preocupam: um ciclo do mensal, dois do quinzenal, três do semanal. */
export const DIAS_SEM_VIR: Readonly<Record<CicloClube, number>> = {
  mensal: 30,
  quinzenal: 28,
  semanal: 21,
};

const dias = (de: DataISO, ate: DataISO) =>
  Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

/** Motivos de risco do assinante, do mais urgente ao menos. Vazio = tudo certo. */
export function riscoDoAssinante(d: {
  vencimento: DataISO;
  inicio: DataISO;
  /** Última visita ou check-in; null = ainda não veio desde que entrou no plano. */
  ultimaVisita: DataISO | null;
  falha: FalhaClube | null;
  ciclo: CicloClube;
  hoje: DataISO;
}): { motivos: MotivoRisco[]; diasAtraso: number; diasSemVir: number } {
  // Quem entrou no plano há pouco e ainda não veio não é sumido: conta a partir do início.
  const desde = d.ultimaVisita && d.ultimaVisita > d.inicio ? d.ultimaVisita : d.inicio;
  const diasSemVir = Math.max(0, dias(desde, d.hoje));
  const diasAtraso = Math.max(0, dias(d.vencimento, d.hoje));
  const motivos: MotivoRisco[] = [];
  if (d.falha) motivos.push(d.falha);
  else if (d.hoje >= d.vencimento) motivos.push('vencida');
  if (diasSemVir >= DIAS_SEM_VIR[d.ciclo]) motivos.push('sem_vir');
  return { motivos, diasAtraso, diasSemVir };
}

export interface PrevisaoClube {
  /** Mensalidades que já entraram no mês. */
  recebido: number;
  /** Renovações de hoje até o fim do mês, de quem está em dia. */
  aReceber: number;
  /** Uma mensalidade de cada assinante atrasado: entra só se ele acertar. */
  atrasado: number;
  /** Recebido + a receber (o atrasado fica de fora). */
  total: number;
}

/** Previsão de mensalidades no mês (valor cheio, sem descontar a taxa do online). */
export function preverClube(d: {
  recebido: number;
  adesoes: readonly { vencimento: DataISO; valor: number; ciclo: CicloClube }[];
  hoje: DataISO;
  /** Último dia do mês. */
  fim: DataISO;
}): PrevisaoClube {
  let aReceber = 0;
  let atrasado = 0;
  for (const a of d.adesoes) {
    if (a.vencimento < d.hoje) {
      atrasado += a.valor;
      continue;
    }
    for (let n = 0, v = a.vencimento; v <= d.fim; v = somarCiclos(a.vencimento, ++n, a.ciclo))
      aReceber += a.valor;
  }
  return { recebido: d.recebido, aReceber, atrasado, total: d.recebido + aReceber };
}

const ddmm = (d: DataISO) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Mensagem pronta para a recepção mandar, conforme o motivo mais urgente. */
export function textoParaAssinante(d: {
  cliente: string;
  barbearia: string;
  plano: string;
  valor: number;
  ciclo: CicloClube;
  vencimento: DataISO;
  motivo: MotivoRisco;
  /** Página do Asaas para pagar ou trocar o cartão (assinante do link). */
  linkPagamento: string | null;
}): string {
  const oi = `Oi, ${d.cliente.trim().split(/\s+/)[0]}! Aqui é da ${d.barbearia}.`;
  if (d.motivo === 'sem_vir')
    return `${oi}\n\nFaz um tempinho que você não aparece, e o seu ${d.plano} está ativo. Quer marcar um horário?`;
  const oque =
    d.motivo === 'cartao_recusado'
      ? `O cartão do seu *${d.plano}* não passou (${formatarMoeda(d.valor)} ${POR_CICLO[d.ciclo]}).`
      : `A mensalidade do seu *${d.plano}* venceu em ${ddmm(d.vencimento)}: ${formatarMoeda(d.valor)}.`;
  const como = d.linkPagamento
    ? `Para continuar no plano, pague no Pix ou use outro cartão por aqui: ${d.linkPagamento}`
    : 'Posso mandar o Pix por aqui para você continuar no plano?';
  return `${oi}\n\n${oque}\n\n${como}`;
}

export interface AssinanteEmRisco {
  adesaoId: string;
  clienteId: string;
  cliente: string;
  telefone: string | null;
  plano: string;
  valor: number;
  ciclo: CicloClube;
  vencimento: DataISO;
  motivos: MotivoRisco[];
  diasAtraso: number;
  diasSemVir: number;
  linkPagamento: string | null;
  mensagem: string;
}

export interface RetencaoClube {
  previsao: PrevisaoClube;
  emRisco: AssinanteEmRisco[];
}
