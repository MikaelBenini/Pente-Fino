// Métricas do atendimento pelo WhatsApp e pelo Direct (pedido do dono em 18/12/2026: o agente de
// WhatsApp como produto próprio, com os números dele). Regra pura: a API lê as mensagens e as
// mudanças de estado do período e chama `metricasDoAtendimento`.
import { z } from 'zod';
import { dataLocal } from './datas.js';
import type { DataISO } from './vigencia.js';

export interface MensagemParaMetrica {
  telefone: string;
  direcao: 'entrada' | 'saida';
  criadoEm: Date;
  /** Quem da equipe escreveu pelo painel; nulo = bot, automação ou celular. */
  autorId: string | null;
  /** A equipe respondeu pelo WhatsApp do celular, fora do sistema. */
  peloCelular: boolean;
}

export interface EventoParaMetrica {
  telefone: string;
  /** Estado novo da conversa: bot, aguardando (pediu a equipe) ou atendimento. */
  para: string;
  criadoEm: Date;
}

export interface MetricasPorPessoa {
  /** Usuário da equipe; nulo = respondido pelo celular (sem saber quem). */
  usuarioId: string | null;
  /** Conversas em que a pessoa escreveu no período. */
  conversas: number;
  mensagens: number;
  /** Vezes em que foi a primeira a responder quem pediu a equipe. */
  primeiras: number;
  /** Mediana, em minutos, do tempo até a primeira resposta dela; nulo sem nenhuma. */
  primeiraRespostaMin: number | null;
}

export interface MetricasAtendimento {
  /** Pessoas diferentes que escreveram no período. */
  conversas: number;
  /** Escreveram pela primeira vez (o número não tinha mensagem antes do período). */
  novos: number;
  /** Pediram para falar com a equipe ao menos uma vez. */
  pediramEquipe: number;
  /** Escreveram e não precisaram da equipe: o bot resolveu. */
  resolvidasPeloBot: number;
  /** Pedidos de equipe ainda sem resposta da equipe. */
  semResposta: number;
  /** Mediana, em minutos, de quem pediu a equipe até a primeira resposta dela. */
  primeiraRespostaMin: number | null;
  porDia: { dia: DataISO; conversas: number; pediramEquipe: number }[];
  porPessoa: MetricasPorPessoa[];
}

const mediana = (valores: number[]): number | null => {
  if (!valores.length) return null;
  const v = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(v.length / 2);
  return Math.round(v.length % 2 ? v[meio]! : (v[meio - 1]! + v[meio]!) / 2);
};

const daEquipe = (m: MensagemParaMetrica) =>
  m.direcao === 'saida' && (m.autorId !== null || m.peloCelular);

/**
 * Os números do período. `novos` são os telefones cuja primeira mensagem de todas está no período
 * (a API confere no banco). Um pedido de equipe é respondido pela primeira mensagem da equipe
 * depois dele; o próximo pedido do mesmo telefone só conta depois dessa resposta.
 */
export function metricasDoAtendimento(
  mensagens: readonly MensagemParaMetrica[],
  eventos: readonly EventoParaMetrica[],
  novos: ReadonlySet<string>,
): MetricasAtendimento {
  const ordenadas = [...mensagens].sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
  const escreveram = new Set(
    ordenadas.filter((m) => m.direcao === 'entrada').map((m) => m.telefone),
  );
  const pedidos = [...eventos]
    .filter((e) => e.para === 'aguardando')
    .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
  const pediram = new Set(pedidos.map((e) => e.telefone));

  // Primeira resposta da equipe a cada pedido.
  const tempos: number[] = [];
  const temposPorPessoa = new Map<string | null, number[]>();
  let semResposta = 0;
  const respondidoAte = new Map<string, number>();
  for (const p of pedidos) {
    const desde = Math.max(p.criadoEm.getTime(), respondidoAte.get(p.telefone) ?? 0);
    if ((respondidoAte.get(p.telefone) ?? 0) > p.criadoEm.getTime()) continue;
    const resposta = ordenadas.find(
      (m) => m.telefone === p.telefone && daEquipe(m) && m.criadoEm.getTime() >= desde,
    );
    if (!resposta) {
      semResposta += 1;
      respondidoAte.set(p.telefone, Number.POSITIVE_INFINITY);
      continue;
    }
    const min = (resposta.criadoEm.getTime() - p.criadoEm.getTime()) / 60_000;
    tempos.push(min);
    const quem = resposta.autorId;
    temposPorPessoa.set(quem, [...(temposPorPessoa.get(quem) ?? []), min]);
    respondidoAte.set(p.telefone, resposta.criadoEm.getTime() + 1);
  }

  // Quem escreveu pela equipe.
  const pessoas = new Map<string | null, { conversas: Set<string>; mensagens: number }>();
  for (const m of ordenadas.filter(daEquipe)) {
    const p = pessoas.get(m.autorId) ?? { conversas: new Set<string>(), mensagens: 0 };
    p.conversas.add(m.telefone);
    p.mensagens += 1;
    pessoas.set(m.autorId, p);
  }
  const porPessoa: MetricasPorPessoa[] = [...pessoas.entries()]
    .map(([usuarioId, p]) => ({
      usuarioId,
      conversas: p.conversas.size,
      mensagens: p.mensagens,
      primeiras: temposPorPessoa.get(usuarioId)?.length ?? 0,
      primeiraRespostaMin: mediana(temposPorPessoa.get(usuarioId) ?? []),
    }))
    .sort((a, b) => b.conversas - a.conversas || b.mensagens - a.mensagens);

  // Por dia (no fuso de exibição).
  const dias = new Map<DataISO, { conversas: Set<string>; pediram: Set<string> }>();
  const doDia = (d: DataISO) => {
    const v = dias.get(d) ?? { conversas: new Set<string>(), pediram: new Set<string>() };
    dias.set(d, v);
    return v;
  };
  for (const m of ordenadas)
    if (m.direcao === 'entrada') doDia(dataLocal(m.criadoEm)).conversas.add(m.telefone);
  for (const e of pedidos) doDia(dataLocal(e.criadoEm)).pediram.add(e.telefone);
  const porDia = [...dias.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, v]) => ({ dia, conversas: v.conversas.size, pediramEquipe: v.pediram.size }));

  return {
    conversas: escreveram.size,
    novos: [...escreveram].filter((t) => novos.has(t)).length,
    pediramEquipe: pediram.size,
    resolvidasPeloBot: [...escreveram].filter((t) => !pediram.has(t)).length,
    semResposta,
    primeiraRespostaMin: mediana(tempos),
    porDia,
    porPessoa,
  };
}

/** "3 min", "1 h 20 min", "2 dias": o tempo da primeira resposta na tela. */
export function tempoDeResposta(min: number | null): string {
  if (min === null) return '—';
  if (min < 1) return 'menos de 1 min';
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const d = Math.round(min / (24 * 60));
  return `${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** Até três meses por vez: a conta lê as mensagens do período, sem tabela de resumo. */
export const DIAS_MAXIMOS_METRICAS = 92;

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida.' });
export const metricasAtendimentoSchema = z
  .object({
    de: dia,
    ate: dia,
    unidadeId: z.uuid({ error: 'Unidade inválida.' }).optional(),
  })
  .refine((p) => p.de <= p.ate, { error: 'O início precisa ser antes do fim.', path: ['ate'] })
  .refine(
    (p) =>
      (Date.parse(`${p.ate}T00:00:00Z`) - Date.parse(`${p.de}T00:00:00Z`)) / 86_400_000 <
      DIAS_MAXIMOS_METRICAS,
    { error: 'Escolha um período de até três meses.', path: ['de'] },
  );

/** O que a tela recebe: as métricas com o nome de cada pessoa. */
export interface MetricasAtendimentoNaTela extends Omit<MetricasAtendimento, 'porPessoa'> {
  porPessoa: (MetricasPorPessoa & { nome: string })[];
}
