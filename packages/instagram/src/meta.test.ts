// Envio no Direct (ADR 0026, I2): a marca HUMAN_AGENT só vai quando a regra deu, e o limite da
// Meta não é insistido (o erro volta com limite = true para a fila esperar).
import { podeEnviarNoInstagram } from '@pente-fino/shared';
import { describe, expect, it } from 'vitest';
import { ProvedorInstagramMeta } from './meta.js';
import { ErroInstagram } from './provedor.js';

const agora = new Date('2026-12-11T12:00:00Z');
const autorizar = (horas: number, humanoLiberado = false) => {
  const r = podeEnviarNoInstagram({
    ultimaDoCliente: new Date(agora.getTime() - horas * 3_600_000),
    agora,
    quem: 'equipe',
    humanoLiberado,
  });
  if (!r.pode) throw new Error('sem autorização');
  return r.autorizacao;
};
const envio = { contaIg: '178', contato: '900', texto: 'Oi!', token: 'tok' };

function busca(respostas: { status: number; corpo: unknown }[]) {
  const pedidos: { url: string; corpo: unknown; auth: string | null }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    pedidos.push({
      url,
      corpo: init.body ? JSON.parse(String(init.body)) : null,
      auth: new Headers(init.headers).get('authorization'),
    });
    const r = respostas.shift()!;
    return new Response(JSON.stringify(r.corpo), { status: r.status });
  }) as typeof fetch;
  return { f, pedidos };
}

describe('enviarTexto', () => {
  it('dentro das 24 horas: sem marca, pelo graph.instagram.com, com o token no cabeçalho', async () => {
    const { f, pedidos } = busca([{ status: 200, corpo: { message_id: 'mid.1' } }]);
    const r = await new ProvedorInstagramMeta(f).enviarTexto(envio, autorizar(2));
    expect(r).toEqual({ idExterno: 'mid.1' });
    expect(pedidos[0]!.url).toBe('https://graph.instagram.com/v27.0/178/messages');
    expect(pedidos[0]!.auth).toBe('Bearer tok');
    expect(pedidos[0]!.corpo).toEqual({ recipient: { id: '900' }, message: { text: 'Oi!' } });
  });

  it('pessoa da equipe depois das 24 horas (com a permissão): marca HUMAN_AGENT', async () => {
    const { f, pedidos } = busca([{ status: 200, corpo: { message_id: 'mid.2' } }]);
    await new ProvedorInstagramMeta(f).enviarTexto(envio, autorizar(30, true));
    expect(pedidos[0]!.corpo).toMatchObject({ messaging_type: 'MESSAGE_TAG', tag: 'HUMAN_AGENT' });
  });

  it('limite da Meta: para na hora, sem tentar o outro endereço', async () => {
    const { f, pedidos } = busca([{ status: 400, corpo: { error: { code: 613 } } }]);
    const erro = await new ProvedorInstagramMeta(f)
      .enviarTexto(envio, autorizar(1))
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroInstagram);
    expect((erro as ErroInstagram).limite).toBe(true);
    expect(pedidos).toHaveLength(1);
  });
});
