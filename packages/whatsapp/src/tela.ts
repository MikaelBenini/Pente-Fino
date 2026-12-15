// Cifra das telas do WhatsApp (Flows, ADR 0039). O celular do cliente manda os dados com uma chave
// AES de uso único, aberta com a nossa chave RSA; a resposta volta com a mesma chave AES.
import {
  constants,
  createCipheriv,
  createDecipheriv,
  createPublicKey,
  generateKeyPairSync,
  privateDecrypt,
} from 'node:crypto';
import { z } from 'zod';

export function criarChavesDaTela(): { publica: string; privada: string } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publica: publicKey, privada: privateKey };
}

export const chavePublicaDe = (privada: string): string =>
  createPublicKey(privada).export({ type: 'spki', format: 'pem' }).toString();

const corpoSchema = z.object({
  encrypted_flow_data: z.string().min(1),
  encrypted_aes_key: z.string().min(1),
  initial_vector: z.string().min(1),
});
const pedidoSchema = z.object({
  action: z.string().min(1),
  screen: z.string().nullish(),
  data: z.record(z.string(), z.unknown()).nullish(),
  flow_token: z.string().nullish(),
});
export interface PedidoAberto {
  action: string;
  screen: string | null;
  data: Record<string, unknown>;
  codigo: string;
}
const TAG = 16;

/** Nulo: não abriu (o WhatsApp busca a chave pública de novo quando respondemos 421). */
export function abrirPedidoDaTela(
  privada: string,
  corpo: unknown,
): { pedido: PedidoAberto; responder: (resposta: unknown) => string } | null {
  const c = corpoSchema.safeParse(corpo);
  if (!c.success) return null;
  try {
    const chave = privateDecrypt(
      { key: privada, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(c.data.encrypted_aes_key, 'base64'),
    );
    const iv = Buffer.from(c.data.initial_vector, 'base64');
    const dados = Buffer.from(c.data.encrypted_flow_data, 'base64');
    const algoritmo = chave.length === 32 ? 'aes-256-gcm' : 'aes-128-gcm';
    const abrir = createDecipheriv(algoritmo, chave, iv, { authTagLength: TAG });
    abrir.setAuthTag(dados.subarray(-TAG));
    const texto = Buffer.concat([abrir.update(dados.subarray(0, -TAG)), abrir.final()]);
    const p = pedidoSchema.safeParse(JSON.parse(texto.toString('utf8')));
    if (!p.success) return null;
    return {
      pedido: {
        action: p.data.action,
        screen: p.data.screen ?? null,
        data: p.data.data ?? {},
        codigo: p.data.flow_token ?? '',
      },
      // A Meta pede o mesmo vetor com todos os bits invertidos.
      responder: (resposta) => {
        const fechar = createCipheriv(algoritmo, chave, Buffer.from(iv.map((b) => ~b & 0xff)), {
          authTagLength: TAG,
        });
        return Buffer.concat([
          fechar.update(JSON.stringify(resposta), 'utf8'),
          fechar.final(),
          fechar.getAuthTag(),
        ]).toString('base64');
      },
    };
  } catch {
    return null;
  }
}
