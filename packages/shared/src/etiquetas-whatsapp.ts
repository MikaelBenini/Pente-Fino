// Etiquetas do WhatsApp Business (pedido do dono em 14/12/2026, ADR 0032): o sistema lê as que a
// equipe já põe no aplicativo e as repete nos clientes, sem ninguém precisar passar pelo bot.
import { z } from 'zod';
import type { Etiqueta } from './etiquetas.js';
import { telefoneDoJid, variantesTelefone } from './whatsapp.js';

/** Uma etiqueta encontrada no WhatsApp Business do número da unidade. */
export interface EtiquetaWhatsapp {
  id: string;
  nome: string;
  /** Quantos contatos têm a etiqueta no WhatsApp. */
  contatos: number;
  /** Desses, os que o WhatsApp ainda não mostrou o número: entram depois de uma mensagem. */
  semNumero: number;
  /** Falso: estava ligada e não apareceu mais no WhatsApp (foi apagada lá). */
  encontrada: boolean;
  /** A etiqueta do sistema que ela preenche; nulo = desligada. */
  etiqueta: Etiqueta | null;
}

export interface EtiquetasWhatsapp {
  conectado: boolean;
  etiquetas: EtiquetaWhatsapp[];
}

export const ligarEtiquetaWhatsappSchema = z.object({ ligada: z.boolean() });
export type LigarEtiquetaWhatsappEntrada = z.infer<typeof ligarEtiquetaWhatsappSchema>;

/** Origem do cliente cadastrado por uma etiqueta do WhatsApp. */
export const ORIGEM_ETIQUETA_WHATSAPP = 'Etiqueta do WhatsApp';

/**
 * A Evolution guarda o nome sem acentos nem emojis, e sem pôr nada no lugar ("Família" vira
 * "Famlia"): a comparação tira dos dois lados o que ela tira.
 */
const chave = (nome: string): string =>
  nome
    .normalize('NFC')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** A etiqueta do sistema com o mesmo nome da que veio do WhatsApp. */
export function etiquetaDoNomeWhatsapp<T extends { nome: string }>(
  nome: string,
  etiquetas: T[],
): T | null {
  const k = chave(nome);
  return k ? (etiquetas.find((e) => chave(e.nome) === k) ?? null) : null;
}

/** O nome como aparece no sistema: cabe em 30 letras; só de emojis, sobra o número dela. */
export const nomeDaEtiquetaWhatsapp = (nome: string, labelId: string): string =>
  nome.replace(/\s+/g, ' ').trim().slice(0, 30).trim() || `Etiqueta ${labelId}`.slice(0, 30);

export const ehLid = (jid: string): boolean => jid.endsWith('@lid');
/** "123:4@lid" → "123". */
export const usuarioDoJid = (jid: string): string => jid.split('@')[0]!.split(':')[0]!;

/** Uma conversa na Evolution: `etiquetas` nulo = ela ainda não sabe (nunca recebeu nenhuma). */
export interface ConversaEtiquetada {
  jid: string;
  etiquetas: string[] | null;
}

export interface ContatosDaEtiqueta {
  /** Telefone (forma do cadastro) → o endereço no WhatsApp, para achar o nome. */
  com: Map<string, string[]>;
  /** Conversas em que a Evolution sabe que a etiqueta não está. */
  sem: Set<string>;
  semNumero: number;
}

/**
 * Quem tem a etiqueta. Grupos e listas ficam de fora. A mesma pessoa pode aparecer pelo telefone e
 * pelo número escondido (@lid): basta uma das duas ter a etiqueta.
 */
export function contatosDaEtiqueta(
  labelId: string,
  conversas: ConversaEtiquetada[],
  telefonePorLid: ReadonlyMap<string, string>,
): ContatosDaEtiqueta {
  const com = new Map<string, string[]>();
  const sem = new Set<string>();
  let semNumero = 0;
  for (const c of conversas) {
    if (!c.etiquetas) continue;
    const tem = c.etiquetas.includes(labelId);
    const bruto = ehLid(c.jid) ? telefonePorLid.get(usuarioDoJid(c.jid)) : telefoneDoJid(c.jid);
    if (!bruto) {
      if (tem && ehLid(c.jid)) semNumero++;
      continue;
    }
    const telefone = variantesTelefone(bruto)[0]!;
    if (tem) com.set(telefone, [...(com.get(telefone) ?? []), c.jid]);
    else sem.add(telefone);
  }
  for (const t of com.keys()) sem.delete(t);
  return { com, sem, semNumero };
}

/**
 * O que mudou no WhatsApp desde a última leitura. Só a mudança de lá mexe aqui: quem a equipe tirou
 * no sistema não volta sozinho, e quem foi apagado não é cadastrado de novo. Conversa que sumiu
 * (número reconectado) não tira a etiqueta de ninguém.
 */
export function mudancasDaEtiqueta(
  atual: Pick<ContatosDaEtiqueta, 'com' | 'sem'>,
  vistos: ReadonlySet<string>,
  marca: (telefone: string) => string,
): { por: string[]; tirar: string[] } {
  return {
    por: [...atual.com.keys()].filter((t) => !vistos.has(marca(t))),
    tirar: [...atual.sem].filter((t) => vistos.has(marca(t))),
  };
}
