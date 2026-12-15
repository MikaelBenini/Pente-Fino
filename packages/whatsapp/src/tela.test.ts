import {
  constants,
  createCipheriv,
  createDecipheriv,
  publicEncrypt,
  randomBytes,
} from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { abrirPedidoDaTela, chavePublicaDe, criarChavesDaTela } from './tela.js';

const { publica, privada } = criarChavesDaTela();

/** Faz o papel do WhatsApp do cliente. */
function celular(pedido: object) {
  const chave = randomBytes(16);
  const iv = randomBytes(16);
  const c = createCipheriv('aes-128-gcm', chave, iv);
  const dados = Buffer.concat([c.update(JSON.stringify(pedido)), c.final(), c.getAuthTag()]);
  return {
    corpo: {
      encrypted_flow_data: dados.toString('base64'),
      encrypted_aes_key: publicEncrypt(
        { key: publica, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        chave,
      ).toString('base64'),
      initial_vector: iv.toString('base64'),
    },
    ler(resposta: string): unknown {
      const b = Buffer.from(resposta, 'base64');
      const d = createDecipheriv('aes-128-gcm', chave, Buffer.from(iv.map((x) => x ^ 0xff)));
      d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString());
    },
  };
}

describe('cifra das telas do WhatsApp', () => {
  it('abre o pedido e o celular lê a resposta', () => {
    const c = celular({ version: '3.0', action: 'INIT', flow_token: 'abc' });
    const a = abrirPedidoDaTela(privada, c.corpo)!;
    expect(a.pedido).toEqual({ action: 'INIT', screen: null, data: {}, codigo: 'abc' });
    const r = { screen: 'SERVICOS', data: { texto: 'Coloração ✂️' } };
    expect(c.ler(a.responder(r))).toEqual(r);
  });

  it('chave trocada, corpo mexido ou vazio: não abre', () => {
    const c = celular({ action: 'ping' });
    expect(abrirPedidoDaTela(criarChavesDaTela().privada, c.corpo)).toBeNull();
    const mexido = Buffer.from(c.corpo.encrypted_flow_data, 'base64');
    mexido[0]! ^= 1;
    expect(
      abrirPedidoDaTela(privada, { ...c.corpo, encrypted_flow_data: mexido.toString('base64') }),
    ).toBeNull();
    expect(abrirPedidoDaTela(privada, {})).toBeNull();
    expect(chavePublicaDe(privada)).toBe(publica);
  });
});
