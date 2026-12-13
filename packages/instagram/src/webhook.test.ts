import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  assinaturaMetaValida,
  contasDoWebhook,
  desafioDaVerificacao,
  lerPedidoAssinado,
  lerWebhookInstagram,
} from './webhook.js';
import { ProvedorInstagramFalso } from './falso.js';
import { ProvedorInstagramMeta } from './meta.js';

const agora = new Date('2026-12-11T15:00:00Z');

describe('verificação do webhook (Verificar e salvar da Meta)', () => {
  const q = (t: string, desafio = '1158201444') => ({
    'hub.mode': 'subscribe',
    'hub.verify_token': t,
    'hub.challenge': desafio,
  });
  it('devolve o desafio quando o token confere', () => {
    expect(desafioDaVerificacao(q('segredo-de-verificacao'), 'segredo-de-verificacao')).toBe(
      '1158201444',
    );
  });
  it('recusa token errado, sem token configurado, outro modo ou desafio estranho', () => {
    expect(desafioDaVerificacao(q('outro'), 'segredo-de-verificacao')).toBeNull();
    expect(desafioDaVerificacao(q('x'), undefined)).toBeNull();
    expect(desafioDaVerificacao({ ...q('x'), 'hub.mode': 'unsubscribe' }, 'x')).toBeNull();
    expect(desafioDaVerificacao(q('x', '<script>'), 'x')).toBeNull();
  });
});

describe('assinatura do corpo', () => {
  const corpo = Buffer.from('{"object":"instagram","entry":[]}');
  const assinar = (s: string) => `sha256=${createHmac('sha256', s).update(corpo).digest('hex')}`;
  it('confere com o segredo do aplicativo', () => {
    expect(assinaturaMetaValida('segredo', corpo, assinar('segredo'))).toBe(true);
    expect(assinaturaMetaValida('segredo', corpo, assinar('outro'))).toBe(false);
    expect(assinaturaMetaValida('segredo', corpo, undefined)).toBe(false);
    expect(assinaturaMetaValida(undefined, corpo, assinar('segredo'))).toBe(false);
    expect(assinaturaMetaValida('segredo', Buffer.from('{}'), assinar('segredo'))).toBe(false);
  });
});

describe('mensagens do Direct', () => {
  const evento = (message: object, extra: object = {}) => ({
    sender: { id: '900' },
    recipient: { id: '178' },
    timestamp: 1765465200000,
    message,
    ...extra,
  });
  it('ids longos da Meta, iguais no começo, continuam diferentes (13/12/2026)', () => {
    const mid = (fim: string) => `${'aWdfZAG1faXRlbToxOklHTWVzc2FnZAUlE'.repeat(5)}${fim}`;
    const corpo = {
      object: 'instagram',
      entry: [
        {
          id: '178',
          messaging: [
            evento({ mid: mid('A'), text: 'Oi' }),
            evento({ mid: mid('B'), text: 'Tem horário?' }),
          ],
        },
      ],
    };
    expect(lerWebhookInstagram(corpo, agora).map((m) => m.idExterno)).toEqual([mid('A'), mid('B')]);
  });

  it('formato messaging[]: texto, mídia e eco', () => {
    const corpo = {
      object: 'instagram',
      entry: [
        {
          id: '178',
          time: 1,
          messaging: [
            evento({ mid: 'm1', text: 'Oi, tem horário?' }),
            evento({ mid: 'm2', attachments: [{ type: 'image' }] }),
            {
              sender: { id: '178' },
              recipient: { id: '900' },
              timestamp: 1765465201000,
              message: { mid: 'm3', text: 'Temos sim', is_echo: true },
            },
          ],
        },
      ],
    };
    expect(lerWebhookInstagram(corpo, agora)).toEqual([
      {
        contaIg: '178',
        contato: '900',
        idExterno: 'm1',
        texto: 'Oi, tem horário?',
        conteudo: 'texto',
        eco: false,
        recebidaEm: new Date(1765465200000).toISOString(),
      },
      expect.objectContaining({ idExterno: 'm2', texto: '', conteudo: 'midia', eco: false }),
      expect.objectContaining({ idExterno: 'm3', contato: '900', eco: true }),
    ]);
    expect(contasDoWebhook(corpo)).toEqual(['178']);
  });
  it('formato changes[] do login unificado', () => {
    const corpo = {
      object: 'instagram',
      entry: [
        {
          id: '178',
          changes: [
            { field: 'messages', value: evento({ mid: 'm9', text: 'preço do corte?' }) },
            { field: 'comments', value: { id: 'c1', text: 'lindo' } },
          ],
        },
      ],
    };
    expect(lerWebhookInstagram(corpo, agora).map((m) => m.idExterno)).toEqual(['m9']);
  });
  it('ignora outro objeto, apagada, sem id e sem conteúdo', () => {
    expect(lerWebhookInstagram({ object: 'page', entry: [] })).toEqual([]);
    const corpo = {
      object: 'instagram',
      entry: [
        {
          id: '178',
          messaging: [
            evento({ mid: 'a', text: 'x', is_deleted: true }),
            evento({ text: 'sem id' }),
            evento({ mid: 'b' }),
            { sender: { id: '900' }, read: { mid: 'a' } },
          ],
        },
      ],
    };
    expect(lerWebhookInstagram(corpo, agora)).toEqual([]);
  });
});

describe('provedores', () => {
  it('falso: token-<id>-<usuario> abre a conta; o resto é recusado', async () => {
    const p = new ProvedorInstagramFalso();
    await expect(p.conta('token-178-barbearia.centro')).resolves.toEqual({
      id: '178',
      usuario: 'barbearia.centro',
    });
    await expect(p.conta('qualquer')).rejects.toMatchObject({ tokenRecusado: true });
  });

  it('Meta: login unificado primeiro; sem conta atribuída, o login do Instagram', async () => {
    const chamadas: string[] = [];
    const resposta = (status: number, corpo: unknown) =>
      new Response(JSON.stringify(corpo), { status });
    const busca = (async (url: string) => {
      chamadas.push(url.replace(/access_token=[^&]+/, 'access_token=***'));
      if (url.includes('graph.facebook.com'))
        return resposta(400, { error: { code: 190, type: 'OAuthException' } });
      return resposta(200, { user_id: '178', username: 'studio' });
    }) as typeof fetch;
    await expect(new ProvedorInstagramMeta(busca).conta('abc')).resolves.toEqual({
      id: '178',
      usuario: 'studio',
    });
    expect(chamadas).toEqual([
      'https://graph.facebook.com/v27.0/me/assigned_instagram_accounts?fields=id,username&access_token=***',
      'https://graph.instagram.com/v27.0/me?fields=user_id,username&access_token=***',
    ]);
  });

  it('Meta: limite de uso (429 ou código 4/17/32/613) para na hora, sem tentar o outro caminho', async () => {
    let chamadas = 0;
    const busca = (async () => {
      chamadas++;
      return new Response(JSON.stringify({ error: { code: 4 } }), { status: 400 });
    }) as typeof fetch;
    await expect(new ProvedorInstagramMeta(busca).conta('x')).rejects.toMatchObject({
      limite: true,
      tokenRecusado: false,
    });
    expect(chamadas).toBe(1);
  });

  it('Meta: token recusado nos dois caminhos vira tokenRecusado', async () => {
    const busca = (async () =>
      new Response(JSON.stringify({ error: { code: 190 } }), { status: 400 })) as typeof fetch;
    await expect(new ProvedorInstagramMeta(busca).conta('x')).rejects.toMatchObject({
      tokenRecusado: true,
    });
  });
});

describe('pedido assinado da Meta (exclusão de dados)', () => {
  const SEGREDO = 'segredo-do-app-de-teste';
  const pedir = (dados: object, segredo = SEGREDO) => {
    const conteudo = Buffer.from(JSON.stringify(dados)).toString('base64url');
    return `${createHmac('sha256', segredo).update(conteudo).digest('base64url')}.${conteudo}`;
  };
  it('devolve o id só quando a assinatura confere', () => {
    const bom = pedir({ algorithm: 'HMAC-SHA256', user_id: '900' });
    expect(lerPedidoAssinado(SEGREDO, bom)).toBe('900');
    expect(lerPedidoAssinado(SEGREDO, pedir({ user_id: '900' }, 'outro-segredo'))).toBeNull();
    expect(lerPedidoAssinado(SEGREDO, `${bom}x`)).toBeNull();
    expect(lerPedidoAssinado(undefined, bom)).toBeNull();
    for (const x of [undefined, '', 'a.b', 'a', 1])
      expect(lerPedidoAssinado(SEGREDO, x)).toBeNull();
    expect(lerPedidoAssinado(SEGREDO, pedir({ algorithm: 'none', user_id: '900' }))).toBeNull();
  });
});
