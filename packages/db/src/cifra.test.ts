import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  assinarLinkFicha,
  assinarQrCheckin,
  chaveDaConta,
  cifrar,
  cifrarBytes,
  decifrar,
  decifrarBytes,
  lerLinkFicha,
  lerQrCheckin,
} from './cifra.js';

const chave = Buffer.alloc(32, 7);

describe('cifra da ficha clínica (ADR 0017)', () => {
  it('cada conta tem a sua chave: uma não abre a ficha da outra', () => {
    const a = chaveDaConta(chave, randomUUID());
    const b = chaveDaConta(chave, randomUUID());
    const cifrado = cifrar('{"alergia":true}', a);
    expect(decifrar(cifrado, a)).toBe('{"alergia":true}');
    expect(() => decifrar(cifrado, b)).toThrow();
  });

  it('o link assinado volta igual e não aceita adulteração', () => {
    const contaId = randomUUID();
    const linkId = randomUUID();
    const token = assinarLinkFicha(chave, contaId, linkId);
    expect(lerLinkFicha(chave, token)).toEqual({ contaId, linkId });
    const trocado = token.slice(0, 10) + (token[10] === 'A' ? 'B' : 'A') + token.slice(11);
    expect(lerLinkFicha(chave, trocado)).toBeNull();
    expect(lerLinkFicha(Buffer.alloc(32, 8), token)).toBeNull();
    expect(lerLinkFicha(chave, 'curto')).toBeNull();
  });

  it('o QR do check-in leva conta e unidade; o link da ficha não passa por QR', () => {
    const contaId = randomUUID();
    const unidadeId = randomUUID();
    const token = assinarQrCheckin(chave, contaId, unidadeId);
    expect(lerQrCheckin(chave, token)).toEqual({ contaId, unidadeId });
    // Mesmo tamanho, outra assinatura: um token não vale pelo outro.
    expect(lerQrCheckin(chave, assinarLinkFicha(chave, contaId, unidadeId))).toBeNull();
    expect(lerLinkFicha(chave, token)).toBeNull();
  });

  it('a foto cifrada volta igual só com a chave da conta', () => {
    const a = chaveDaConta(chave, randomUUID(), 'foto-cliente');
    const foto = Buffer.from([1, 2, 3, 250, 0, 9]);
    const cifrada = cifrarBytes(foto, a);
    expect(cifrada.includes(foto)).toBe(false);
    expect(decifrarBytes(cifrada, a).equals(foto)).toBe(true);
    expect(() =>
      decifrarBytes(cifrada, chaveDaConta(chave, randomUUID(), 'foto-cliente')),
    ).toThrow();
  });
});
