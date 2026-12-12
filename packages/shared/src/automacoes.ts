// Automações do pós-atendimento (Etapa 12): convite de retorno e mensagem de aniversário,
// pelo WhatsApp da barbearia, uma vez por rotina diária. Regras puras; o banco escolhe e grava.
import { z } from 'zod';

export interface AutomacoesConta {
  /** Convite para quem passou do intervalo habitual de visitas. */
  retorno: boolean;
  /** Intervalo usado para quem ainda não tem histórico (2 visitas ou mais). */
  retornoDiasPadrao: number;
  aniversario: boolean;
  /** Aviso ao assinante do clube antes do vencimento, com o Pix (ligado por padrão). */
  avisoClube: boolean;
}

/** Começam desligadas: o dono escolhe ligar (mensagem que o cliente não pediu). */
export const AUTOMACOES_PADRAO: Readonly<AutomacoesConta> = {
  retorno: false,
  retornoDiasPadrao: 30,
  aniversario: false,
  avisoClube: true,
};

/** Dias antes do vencimento em que o assinante recebe o aviso. */
export const AVISO_CLUBE_DIAS = 3;

export const automacoesSchema = z.object({
  retorno: z.boolean(),
  retornoDiasPadrao: z.number().int().min(14, { error: 'Pelo menos 14 dias.' }).max(120),
  aniversario: z.boolean(),
  avisoClube: z.boolean().default(true),
});

export function lerAutomacoes(valor: unknown): AutomacoesConta {
  const r = automacoesSchema.partial().safeParse(valor ?? {});
  return { ...AUTOMACOES_PADRAO, ...(r.success ? r.data : {}) };
}

/** Mensagens por número da unidade, por dia, somando as automações (protege o número). */
export const LIMITE_AUTOMACOES_DIA = 20;
/** Hora da rotina diária (São Paulo). */
export const HORA_DAS_AUTOMACOES = 10;

const DIA_MS = 86_400_000;

/**
 * Intervalo habitual entre visitas (dias): a mediana das últimas idas (até 6), entre 14 e 120.
 * Com menos de 2 visitas, o padrão da conta.
 */
export function intervaloHabitual(visitas: readonly Date[], padrao: number): number {
  const ordenadas = [...visitas].sort((a, b) => b.getTime() - a.getTime()).slice(0, 6);
  if (ordenadas.length < 2) return padrao;
  const intervalos = ordenadas
    .slice(1)
    .map((v, i) => (ordenadas[i]!.getTime() - v.getTime()) / DIA_MS)
    .sort((a, b) => a - b);
  const meio = Math.floor(intervalos.length / 2);
  const mediana =
    intervalos.length % 2 ? intervalos[meio]! : (intervalos[meio - 1]! + intervalos[meio]!) / 2;
  return Math.min(120, Math.max(14, Math.round(mediana)));
}

/**
 * De qual unidade sai o convite de retorno: a que o cliente mais frequenta (sugestão aprovada em
 * 11/11/2026). `porUnidade` vem da visita mais recente para a mais antiga: no empate, vale a última.
 */
export function unidadeMaisFrequentada(porUnidade: ReadonlyMap<string, number>): string | null {
  let melhor: string | null = null;
  let visitas = 0;
  for (const [unidadeId, n] of porUnidade)
    if (n > visitas) {
      melhor = unidadeId;
      visitas = n;
    }
  return melhor;
}

/**
 * Intervalo do convite de retorno: se a última visita teve serviço com retorno próprio (ex.:
 * manutenção de unhas em 21 dias), vale o menor deles; senão, o intervalo habitual do cliente.
 */
export function intervaloDeRetorno(
  visitas: readonly Date[],
  padrao: number,
  retornoDosServicos: readonly (number | null)[],
): number {
  const proprios = retornoDosServicos.filter((d): d is number => typeof d === 'number' && d > 0);
  return proprios.length ? Math.min(...proprios) : intervaloHabitual(visitas, padrao);
}

/**
 * Convite de retorno: passou do intervalo habitual desde a última visita, sem horário marcado
 * e sem convite desde essa visita (um por ciclo).
 */
export function deveConvidarRetorno(d: {
  ultimaVisita: Date;
  intervaloDias: number;
  convidadoEm: Date | null;
  temHorarioMarcado: boolean;
  agora: Date;
}): boolean {
  if (d.temHorarioMarcado) return false;
  if (d.convidadoEm && d.convidadoEm >= d.ultimaVisita) return false;
  return d.agora.getTime() - d.ultimaVisita.getTime() >= d.intervaloDias * DIA_MS;
}

/** Hoje (AAAA-MM-DD) é o aniversário? 29/02 comemora em 28/02 nos anos sem 29. */
export function ehAniversario(nascimento: string, hoje: string): boolean {
  const md = nascimento.slice(5, 10);
  const hojeMd = hoje.slice(5, 10);
  if (md === hojeMd) return true;
  const ano = Number(hoje.slice(0, 4));
  const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
  return md === '02-29' && !bissexto && hojeMd === '02-28';
}

// ─── Números de cada automação ────────────────────────────────────────────

export const AUTOMACOES = [
  'retorno',
  'aniversario',
  'clube',
  'espera',
  'pesquisa',
  'lembrete',
] as const;
export type Automacao = (typeof AUTOMACOES)[number];

export const NOME_AUTOMACAO: Readonly<Record<Automacao, string>> = {
  retorno: 'Convite de retorno',
  aniversario: 'Aniversário',
  clube: 'Aviso de vencimento do clube',
  espera: 'Oferta da lista de espera',
  pesquisa: 'Pesquisa depois do atendimento',
  lembrete: 'Lembrete do horário',
};

/** Respondida = o cliente escreveu até 48 h depois; agendou = horário criado até 7 dias depois. */
export const RESPOSTA_ATE_H = 48;
export const AGENDOU_ATE_DIAS = 7;

export interface NumerosAutomacao {
  automacao: Automacao;
  enviadas: number;
  respondidas: number;
  agendamentos: number;
}

export interface EstadoAutomacoes {
  config: AutomacoesConta;
  numeros: NumerosAutomacao[];
}

// ─── Clientes para recuperar ──────────────────────────────────────────────

export type MotivoRecuperar = 'nota_baixa' | 'faltou' | 'sumiu';

export const NOME_MOTIVO_RECUPERAR: Readonly<Record<MotivoRecuperar, string>> = {
  nota_baixa: 'Nota baixa sem resolver',
  faltou: 'Faltou e não voltou',
  sumiu: 'Passou do tempo de costume',
};

/** Nota baixa e falta contam por este tempo. */
export const RECUPERAR_JANELA_DIAS = 90;

export interface ClienteParaRecuperar {
  id: string;
  nome: string;
  /** null quando a conta esconde (barbeiro não vê esta lista). */
  telefone: string | null;
  motivos: MotivoRecuperar[];
  ultimaVisita: string | null;
  diasSemVir: number | null;
  /** Tempo de costume (dias) de quem já veio. */
  intervaloDias: number | null;
  /** Último convite de retorno da automação, se saiu. */
  conviteRetornoEm: string | null;
  /** A nota baixa mais recente sem resolver. */
  notaBaixa: { nota: number; comentario: string | null; em: string } | null;
}

/**
 * Por que o cliente está para recuperar (vazio = não está). Nota baixa sem resolver; falta
 * nos últimos 90 dias sem visita depois; passou do tempo de costume sem horário marcado.
 */
export function motivosParaRecuperar(d: {
  visitas: readonly Date[];
  padraoDias: number;
  /** Retorno próprio dos serviços da última visita (ex.: unhas em 21 dias). */
  retornoDosServicos?: readonly (number | null)[];
  temHorarioMarcado: boolean;
  notaBaixaAberta: boolean;
  ultimaFalta: Date | null;
  agora: Date;
}): MotivoRecuperar[] {
  const motivos: MotivoRecuperar[] = [];
  const ultima = d.visitas.reduce<Date | null>((m, v) => (!m || v > m ? v : m), null);
  if (d.notaBaixaAberta) motivos.push('nota_baixa');
  const janela = d.agora.getTime() - RECUPERAR_JANELA_DIAS * DIA_MS;
  if (
    !d.temHorarioMarcado &&
    d.ultimaFalta &&
    d.ultimaFalta.getTime() >= janela &&
    (!ultima || ultima < d.ultimaFalta)
  )
    motivos.push('faltou');
  if (
    ultima &&
    deveConvidarRetorno({
      ultimaVisita: ultima,
      intervaloDias: intervaloDeRetorno(d.visitas, d.padraoDias, d.retornoDosServicos ?? []),
      convidadoEm: null,
      temHorarioMarcado: d.temHorarioMarcado,
      agora: d.agora,
    })
  )
    motivos.push('sumiu');
  return motivos;
}

/**
 * Hora do cliente (sugestão aprovada em 27/11/2026): retorno, aniversário e aviso do clube saem
 * perto da hora em que o cliente costuma escrever no WhatsApp (a hora mais comum das últimas
 * mensagens dele), entre a rotina das 10 h e as 20 h. Sem histórico, sai na hora da rotina.
 */
export const HORA_MAIS_TARDE_AUTOMACOES = 20;

export function horaDoCliente(horasLocais: readonly number[]): number {
  if (horasLocais.length < 3) return HORA_DAS_AUTOMACOES;
  const contagem = new Map<number, number>();
  for (const h of horasLocais) contagem.set(h, (contagem.get(h) ?? 0) + 1);
  const [hora] = [...contagem].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
  return Math.min(HORA_MAIS_TARDE_AUTOMACOES, Math.max(HORA_DAS_AUTOMACOES, hora));
}

/**
 * Quando a automática do cliente sai hoje: na hora dele, com até 30 minutos ao acaso (para não
 * saírem todas juntas); null = agora (a hora dele já chegou ou é a da rotina).
 */
export function horarioDoEnvio(
  hoje: string,
  hora: number,
  agora: Date,
  aleatorio: number,
): Date | null {
  const horaAgora = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(agora),
  );
  if (hora <= horaAgora) return null;
  const minutos = Math.round(Math.min(Math.max(aleatorio, 0), 1) * 30);
  const quando = new Date(
    `${hoje}T${String(hora).padStart(2, '0')}:${String(minutos).padStart(2, '0')}:00-03:00`,
  );
  return quando.getTime() - agora.getTime() > 60_000 ? quando : null;
}
