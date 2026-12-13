import { createHmac, timingSafeEqual } from 'node:crypto';

/** Cabeçalho com a assinatura do corpo (HMAC-SHA256 com o segredo do aplicativo na Meta). */
export const CABECALHO_ASSINATURA_META = 'x-hub-signature-256';

/**
 * "Verificar e salvar" da Meta: GET com hub.mode=subscribe, hub.verify_token e hub.challenge.
 * Devolve o desafio para responder (texto puro) ou null se o token não confere.
 */
export function desafioDaVerificacao(
  consulta: Record<string, unknown>,
  tokenEsperado: string | undefined,
): string | null {
  const modo = consulta['hub.mode'];
  const token = consulta['hub.verify_token'];
  const desafio = consulta['hub.challenge'];
  if (!tokenEsperado || modo !== 'subscribe' || typeof token !== 'string') return null;
  if (typeof desafio !== 'string' || !/^[\w-]{1,200}$/.test(desafio)) return null;
  const a = Buffer.from(token);
  const b = Buffer.from(tokenEsperado);
  return a.length === b.length && timingSafeEqual(a, b) ? desafio : null;
}

/** Confere `sha256=<hex>` contra o HMAC do corpo bruto (os bytes exatos que a Meta mandou). */
export function assinaturaMetaValida(
  segredo: string | undefined,
  corpoBruto: Buffer | undefined,
  cabecalho: string | undefined,
): boolean {
  if (!segredo || !corpoBruto || !cabecalho?.startsWith('sha256=')) return false;
  const esperada = Buffer.from(createHmac('sha256', segredo).update(corpoBruto).digest('hex'));
  const veio = Buffer.from(cabecalho.slice('sha256='.length).toLowerCase());
  return esperada.length === veio.length && timingSafeEqual(esperada, veio);
}

/** Uma mensagem do Direct, como o worker vai tratar na fase I2. */
export interface MensagemInstagram {
  /** Conta do Instagram da unidade (entry.id). */
  contaIg: string;
  /** Quem escreveu (IGSID) ou, no eco, para quem a conta escreveu. */
  contato: string;
  idExterno: string;
  texto: string;
  /** texto, ou mídia sem texto (foto, áudio, figurinha). */
  conteudo: 'texto' | 'midia';
  /** A própria conta mandou (pelo aplicativo do Instagram ou pelo sistema). */
  eco: boolean;
  recebidaEm: string;
}

type Solto = Record<string, unknown>;
const objeto = (v: unknown): Solto | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Solto) : null;
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/**
 * Nunca cortar: o id da mensagem da Meta passa de 100 caracteres e, na mesma conversa, só o final
 * muda. Cortado, toda mensagem parecia repetida da primeira e sumia (13/12/2026).
 */
const id = (v: unknown) => {
  const s = typeof v === 'number' ? String(v) : v;
  return typeof s === 'string' && s.trim() ? s.trim() : null;
};

function lerEvento(contaIg: string, ev: Solto, agora: Date): MensagemInstagram | null {
  const msg = objeto(ev.message);
  if (!msg) return null;
  const idExterno = id(msg.mid);
  if (!idExterno) return null;
  // Apagada, reação e "visto" não são conversa.
  if (msg.is_deleted || msg.is_unsupported) return null;
  const eco = msg.is_echo === true;
  const contato = id(objeto(eco ? ev.recipient : ev.sender)?.id);
  if (!contato || contato === contaIg) return null;
  const texto = typeof msg.text === 'string' ? msg.text.slice(0, 2000) : '';
  if (!texto.trim() && !lista(msg.attachments).length) return null;
  const ms = Number(ev.timestamp);
  return {
    contaIg,
    contato,
    idExterno,
    texto,
    conteudo: texto.trim() ? 'texto' : 'midia',
    eco,
    recebidaEm: (Number.isFinite(ms) && ms > 0 ? new Date(ms) : agora).toISOString(),
  };
}

/**
 * Corpo do webhook (object "instagram") → mensagens. Aceita os dois formatos que a Meta usa:
 * `entry[].messaging[]` (login do Instagram) e `entry[].changes[]` com o campo messages (login
 * unificado, no formato do Facebook Login for Business). O resto (comentário, menção) fica de fora.
 */
export function lerWebhookInstagram(corpo: unknown, agora = new Date()): MensagemInstagram[] {
  const c = objeto(corpo);
  if (!c || c.object !== 'instagram') return [];
  const saida: MensagemInstagram[] = [];
  for (const e of lista(c.entry)) {
    const entrada = objeto(e);
    const contaIg = id(entrada?.id);
    if (!entrada || !contaIg) continue;
    const eventos = [
      ...lista(entrada.messaging),
      ...lista(entrada.changes)
        .map(objeto)
        .filter((ch) => ch?.field === 'messages')
        .map((ch) => ch!.value),
    ];
    for (const ev of eventos) {
      const o = objeto(ev);
      const m = o && lerEvento(contaIg, o, agora);
      if (m) saida.push(m);
    }
  }
  return saida;
}

/** As contas do Instagram citadas no corpo (para marcar "último aviso da Meta"). */
export function contasDoWebhook(corpo: unknown): string[] {
  const c = objeto(corpo);
  if (!c || c.object !== 'instagram') return [];
  const ids = lista(c.entry).map((e) => id(objeto(e)?.id));
  return [...new Set(ids.filter((x): x is string => !!x))];
}

/**
 * Pedido assinado da Meta (signed_request: exclusão de dados): "<assinatura>.<conteúdo>" em
 * base64url, com HMAC-SHA256 do conteúdo ainda codificado. Devolve o id da pessoa na Meta, ou null
 * se a assinatura não confere.
 */
export function lerPedidoAssinado(segredo: string | undefined, pedido: unknown): string | null {
  if (!segredo || typeof pedido !== 'string' || pedido.length > 10_000) return null;
  const [assinatura, conteudo, ...resto] = pedido.split('.');
  if (!assinatura || !conteudo || resto.length) return null;
  const esperada = createHmac('sha256', segredo).update(conteudo).digest();
  const veio = Buffer.from(assinatura, 'base64url');
  if (veio.length !== esperada.length || !timingSafeEqual(veio, esperada)) return null;
  try {
    const d = objeto(JSON.parse(Buffer.from(conteudo, 'base64url').toString('utf8')));
    if (d?.algorithm && String(d.algorithm).toUpperCase() !== 'HMAC-SHA256') return null;
    return id(d?.user_id);
  } catch {
    return null;
  }
}
