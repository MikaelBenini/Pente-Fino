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

describe('usuarioDoContato', () => {
  const recusa = { status: 400, corpo: { error: { code: 190, type: 'OAuthException' } } };
  it('token do login unificado: recusado no instagram.com, busca no facebook.com', async () => {
    const { f, pedidos } = busca([recusa, { status: 200, corpo: { username: 'cliente' } }]);
    expect(await new ProvedorInstagramMeta(f).usuarioDoContato('900', 'tok')).toBe('cliente');
    expect(pedidos.map((p) => new URL(p.url).host)).toEqual([
      'graph.instagram.com',
      'graph.facebook.com',
    ]);
  });
  it('sem nome nos dois, ou no limite da Meta, fica sem nome e não insiste', async () => {
    const duas = busca([recusa, recusa]);
    expect(await new ProvedorInstagramMeta(duas.f).usuarioDoContato('900', 'tok')).toBeNull();
    const limite = busca([{ status: 429, corpo: {} }]);
    expect(await new ProvedorInstagramMeta(limite.f).usuarioDoContato('900', 'tok')).toBeNull();
    expect(limite.pedidos).toHaveLength(1);
  });
});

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

describe('postagens (I4)', () => {
  const nova = { contaIg: '178', token: 'tok', legenda: 'Corte novo', fotos: ['https://x/1.jpg'] };
  const ok = (corpo: unknown) => ({ status: 200, corpo });

  it('uma foto: um contêiner com a legenda, token só no cabeçalho', async () => {
    const { f, pedidos } = busca([ok({ id: 'c1' })]);
    expect(await new ProvedorInstagramMeta(f).prepararPostagem(nova)).toBe('c1');
    expect(pedidos[0]).toEqual({
      url: 'https://graph.instagram.com/v27.0/178/media',
      corpo: { image_url: 'https://x/1.jpg', caption: 'Corte novo' },
      auth: 'Bearer tok',
    });
  });

  it('carrossel: uma mídia por foto e o contêiner com a ordem e a legenda', async () => {
    const { f, pedidos } = busca([ok({ id: 'a' }), ok({ id: 'b' }), ok({ id: 'c' })]);
    const fotos = ['https://x/1.jpg', 'https://x/2.jpg'];
    expect(await new ProvedorInstagramMeta(f).prepararPostagem({ ...nova, fotos })).toBe('c');
    expect(pedidos[0]!.corpo).toEqual({ image_url: fotos[0], is_carousel_item: true });
    expect(pedidos[2]!.corpo).toEqual({
      media_type: 'CAROUSEL',
      children: 'a,b',
      caption: 'Corte novo',
    });
  });

  it('foto recusada não vira "token recusado", mesmo com OAuthException', async () => {
    const { f, pedidos } = busca([
      { status: 400, corpo: { error: { code: 9004, type: 'OAuthException' } } },
    ]);
    const e = (await new ProvedorInstagramMeta(f)
      .prepararPostagem(nova)
      .catch((x: unknown) => x)) as ErroInstagram;
    expect([e.tokenRecusado, e.limite, e.codigo]).toEqual([false, false, 9004]);
    expect(pedidos).toHaveLength(1);
  });

  it('código 9 na publicação é o limite do dia; token do outro login tenta o graph.facebook.com', async () => {
    const { f, pedidos } = busca([
      { status: 400, corpo: { error: { code: 190, type: 'OAuthException' } } },
      { status: 403, corpo: { error: { code: 9, type: 'OAuthException' } } },
    ]);
    const e = (await new ProvedorInstagramMeta(f)
      .publicarMidia('178', 'c1', 'tok')
      .catch((x: unknown) => x)) as ErroInstagram;
    expect([e.tokenRecusado, e.limite]).toEqual([false, true]);
    expect(pedidos[1]!.url).toBe('https://graph.facebook.com/v27.0/178/media_publish');
  });

  it('lê a cota, a situação e o link', async () => {
    const { f } = busca([
      ok({ data: [{ quota_usage: 2, config: { quota_total: 50 } }] }),
      ok({ status_code: 'FINISHED' }),
      ok({ permalink: 'https://www.instagram.com/p/abc/' }),
    ]);
    const p = new ProvedorInstagramMeta(f);
    expect(await p.cotaDePostagens('178', 'tok')).toEqual({ usadas: 2, total: 50 });
    expect(await p.situacaoDaMidia('c1', 'tok')).toBe('pronta');
    expect(await p.linkDaPostagem('m1', 'tok')).toBe('https://www.instagram.com/p/abc/');
  });
});

describe('login da Meta (I5)', () => {
  const aplicativo = { id: '123', segredo: 'segredo-do-app', configId: '456' };
  const retorno = 'https://x.com/instagram/retorno';

  it('monta o endereço do login; sem o aplicativo, não há botão', () => {
    const u = new URL(
      new ProvedorInstagramMeta(fetch, 1, aplicativo).urlDoLogin({ retorno, estado: 'a+b' })!,
    );
    expect(u.origin + u.pathname).toBe('https://www.facebook.com/dialog/oauth');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      client_id: '123',
      config_id: '456',
      redirect_uri: retorno,
      response_type: 'code',
      override_default_response_type: 'true',
      prompt: 'login',
      state: 'a+b',
    });
    expect(u.href).not.toContain('segredo');
    expect(new ProvedorInstagramMeta().urlDoLogin({ retorno, estado: 'x' })).toBeNull();
  });

  it('troca o código pelo token, com e sem validade, e lista as contas', async () => {
    const { f, pedidos } = busca([
      { status: 200, corpo: { access_token: 'tok', expires_in: 60 } },
      { status: 200, corpo: { access_token: 'tok' } },
      {
        status: 200,
        corpo: {
          data: [
            { id: '1', username: 'um' },
            { id: '2', username: 'dois' },
          ],
        },
      },
    ]);
    const p = new ProvedorInstagramMeta(f, 1000, aplicativo);
    expect(await p.trocarCodigo({ codigo: 'c', retorno }, agora)).toEqual({
      token: 'tok',
      expiraEm: new Date(agora.getTime() + 60_000),
    });
    expect(pedidos[0]!.url).toContain('https://graph.facebook.com/v27.0/oauth/access_token?');
    expect((await p.trocarCodigo({ codigo: 'c', retorno })).expiraEm).toBeNull();
    expect(await p.contas('tok')).toEqual([
      { id: '1', usuario: 'um' },
      { id: '2', usuario: 'dois' },
    ]);
  });
});
