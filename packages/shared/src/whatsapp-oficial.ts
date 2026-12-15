// WhatsApp pela API oficial da Meta (ADR 0038), a opção ao lado do QR Code: quando cabe texto livre,
// quando só o modelo aprovado, quanto custa e como a lista numerada do bot vira botão ou lista.
import { JANELA_CONVERSA_H } from './protecao-whatsapp.js';

// ─── Texto livre ou modelo ────────────────────────────────────────────────

/** Folga no fim da janela: a mensagem sai da fila alguns minutos depois de conferida. */
export const FOLGA_JANELA_OFICIAL_MIN = 5;

/**
 * A Meta só aceita texto livre até 24 horas depois da última mensagem do cliente. Fora disso, só um
 * modelo aprovado.
 */
export function cabeTextoLivre(ultimaDoCliente: Date | null, agora: Date): boolean {
  if (!ultimaDoCliente) return false;
  const limite = JANELA_CONVERSA_H * 3_600_000 - FOLGA_JANELA_OFICIAL_MIN * 60_000;
  return agora.getTime() - ultimaDoCliente.getTime() < limite;
}

// ─── Custo (o cliente paga direto à Meta) ─────────────────────────────────

/**
 * Tarifa da Meta para o Brasil em reais, em décimos de milésimo (R$ 0,0350 = 350): os centavos não
 * bastam. Planilhas da Meta conferidas em 14/12/2026 (vigentes desde 01/10/2026 e em 01/01/2027).
 */
export const TARIFA_META_BR = { conversa: 350, aviso: 350, marketing: 3217 } as const;
/** Como a mensagem entra na conta da Meta (`mensagem.tarifa`). */
export const TARIFAS_META = ['resposta', 'aviso', 'marketing'] as const;
export type TarifaMeta = (typeof TARIFAS_META)[number];
/** Respostas dentro das 24 horas que a Meta não cobra, por número e por mês. */
export const RESPOSTAS_GRATIS_MES = 1000;

/** Estimativa, em centavos, da conta da Meta no mês. Não vale como cobrança. */
export function estimarCustoMeta(d: {
  respostas: number;
  avisos: number;
  marketing: number;
}): number {
  const cobradas = Math.max(0, d.respostas - RESPOSTAS_GRATIS_MES);
  return Math.round(
    (cobradas * TARIFA_META_BR.conversa +
      d.avisos * TARIFA_META_BR.aviso +
      d.marketing * TARIFA_META_BR.marketing) /
      100,
  );
}

// ─── Lista numerada → botões ou lista para tocar ──────────────────────────

export interface OpcaoDeToque {
  /** O número que o cliente digitaria: o toque volta para o bot como esse texto. */
  id: string;
  titulo: string;
  descricao?: string;
}
export interface MensagemDeToque {
  tipo: 'botoes' | 'lista';
  texto: string;
  opcoes: OpcaoDeToque[];
}

/** Limites da Meta (documentação de 04/11/2026). */
export const LIMITES_TOQUE = {
  botoes: 3,
  tituloBotao: 20,
  textoBotoes: 1024,
  linhas: 10,
  tituloLinha: 24,
  descricaoLinha: 72,
  textoLista: 4096,
} as const;

const tamanho = (t: string) => [...t].length;

function cortar(t: string, max: number): string {
  if (tamanho(t) <= max) return t;
  const inicio = [...t].slice(0, max - 1).join('');
  const espaco = inicio.lastIndexOf(' ');
  return `${(espaco > max / 2 ? inicio.slice(0, espaco) : inicio).trimEnd()}…`;
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const ITEM = /^(\d{1,2})\. (.+)$/;
const ZERO = /(?:^Digite|^Responda|,? ou(?: responda)?) 0 para ([^.]+)\.?$/i;
/** Com o toque, "responda o número" não faz mais sentido. */
const INSTRUCAO = /^(?:Responda|Digite)\b.*\bn[úu]mero\b/i;
const LINK = /:?\s*(https?:\/\/\S+)\s*$/;

/**
 * A mensagem do bot com lista numerada ("1. Agendar") vira botões (até 3, curtos) ou lista. Com mais
 * de 10 opções, vira mais de uma lista. Null: não é uma lista que dê para tocar (texto comum, ou
 * pergunta em que se escolhe mais de uma) e a mensagem sai como texto.
 *
 * Só para texto montado pelo bot: a lista escrita pela equipe ou pela IA não é um menu.
 */
export function paraToque(texto: string): MensagemDeToque[] | null {
  const linhas = texto.split('\n');
  // A última lista que começa no 1 e segue sem pular número.
  let inicio = -1;
  let fim = -1;
  for (let i = 0; i < linhas.length; i++) {
    if (ITEM.exec(linhas[i]!)?.[1] !== '1') continue;
    let j = i;
    while (j < linhas.length && ITEM.exec(linhas[j]!)?.[1] === String(j - i + 1)) j++;
    inicio = i;
    fim = j;
    i = j - 1;
  }
  const antes = inicio < 0 ? [] : linhas.slice(0, inicio);
  const depois = inicio < 0 ? linhas : linhas.slice(fim);
  if (depois.some((l) => /escolher mais de uma/i.test(l))) return null;

  const links: string[] = [];
  const opcoes = (inicio < 0 ? [] : linhas.slice(inicio, fim)).map((l) => {
    const [, id, rotulo] = ITEM.exec(l)!;
    const link = LINK.exec(rotulo!)?.[1];
    if (link) links.push(link);
    return { id: id!, rotulo: rotulo!.replace(LINK, '').trim() };
  });
  const resto: string[] = [];
  let zero: string | null = null;
  for (const l of depois) {
    const z = ZERO.exec(l.trim());
    if (z) zero = maiuscula(z[1]!.trim());
    else if (!INSTRUCAO.test(l.trim())) resto.push(l);
  }
  // Texto comum que só cita o 0 no meio não é menu: sem lista, só a linha do atalho sozinha.
  if (opcoes.length === 0 && (!zero || resto.some((l) => l.trim()))) return null;
  if (zero) opcoes.push({ id: '0', rotulo: zero });

  const corpo =
    [...antes, ...(resto.some((l) => l.trim()) ? ['', ...resto] : []), ...links]
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() || (opcoes.length === 1 ? 'Quer continuar?' : 'Escolha uma opção:');
  if (tamanho(corpo) > LIMITES_TOQUE.textoLista) return null;

  const titulos = new Set(opcoes.map((o) => o.rotulo.toLowerCase()));
  if (
    opcoes.length <= LIMITES_TOQUE.botoes &&
    titulos.size === opcoes.length &&
    opcoes.every((o) => tamanho(o.rotulo) <= LIMITES_TOQUE.tituloBotao) &&
    tamanho(corpo) <= LIMITES_TOQUE.textoBotoes
  )
    return [
      { tipo: 'botoes', texto: corpo, opcoes: opcoes.map((o) => ({ id: o.id, titulo: o.rotulo })) },
    ];

  const itens = opcoes.map((o): OpcaoDeToque =>
    tamanho(o.rotulo) <= LIMITES_TOQUE.tituloLinha
      ? { id: o.id, titulo: o.rotulo }
      : {
          id: o.id,
          titulo: cortar(o.rotulo, LIMITES_TOQUE.tituloLinha),
          descricao: cortar(o.rotulo, LIMITES_TOQUE.descricaoLinha),
        },
  );
  const listas: MensagemDeToque[] = [];
  for (let i = 0; i < itens.length; i += LIMITES_TOQUE.linhas)
    listas.push({
      tipo: 'lista',
      texto: i === 0 ? corpo : 'Mais opções:',
      opcoes: itens.slice(i, i + LIMITES_TOQUE.linhas),
    });
  return listas;
}

/** O que a Meta diz do número: limite diário, qualidade e se a empresa foi verificada. */
export interface SaudeDoNumero {
  /** Nulo: a Meta não informou (ou não deu para ler). */
  empresaVerificada: boolean | null;
  /** Pessoas novas por dia que o número pode chamar primeiro; 'ilimitado' no último nível. */
  limite: number | 'ilimitado' | null;
  qualidade: 'alta' | 'media' | 'baixa' | null;
}

export const SAUDE_DESCONHECIDA: SaudeDoNumero = {
  empresaVerificada: null,
  limite: null,
  qualidade: null,
};

/** TIER_250, TIER_1K, TIER_2K, TIER_10K, TIER_100K, TIER_UNLIMITED (messaging_limit_tier). */
export function limiteDoNivel(nivel: unknown): SaudeDoNumero['limite'] {
  if (typeof nivel !== 'string') return null;
  if (nivel === 'TIER_UNLIMITED') return 'ilimitado';
  const m = /^TIER_(\d+)(K)?$/.exec(nivel);
  return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null;
}

/** quality_rating: GREEN, YELLOW, RED (UNKNOWN em número novo). */
export function qualidadeDaMeta(q: unknown): SaudeDoNumero['qualidade'] {
  return q === 'GREEN' ? 'alta' : q === 'YELLOW' ? 'media' : q === 'RED' ? 'baixa' : null;
}

/** business_verification_status da conta do WhatsApp. */
export function verificadaNaMeta(s: unknown): boolean | null {
  if (typeof s !== 'string' || !s) return null;
  return s.toLowerCase() === 'verified';
}

/** Lê o que foi guardado no banco; o que não reconhece vira desconhecido. */
export function lerSaudeDoNumero(v: unknown): SaudeDoNumero {
  if (!v || typeof v !== 'object') return SAUDE_DESCONHECIDA;
  const o = v as Record<string, unknown>;
  return {
    empresaVerificada: typeof o.empresaVerificada === 'boolean' ? o.empresaVerificada : null,
    limite:
      o.limite === 'ilimitado' || (typeof o.limite === 'number' && o.limite > 0)
        ? (o.limite as number | 'ilimitado')
        : null,
    qualidade: ['alta', 'media', 'baixa'].includes(o.qualidade as string)
      ? (o.qualidade as SaudeDoNumero['qualidade'])
      : null,
  };
}

/**
 * A Meta só publica a tela de agendamento (WhatsApp Flows) para empresa verificada ou número que já
 * passou do primeiro nível de limite. Sem saber (leitura falhou), oferece: a Meta diz na hora.
 */
export function telaDisponivel(s: SaudeDoNumero): boolean {
  if (s.empresaVerificada === null && s.limite === null) return true;
  return s.empresaVerificada === true || s.limite === 'ilimitado' || (s.limite ?? 0) > 250;
}
