/* eslint-disable @typescript-eslint/no-explicit-any -- corpo solto dos pedidos à Meta */
import { paraToque, TIPOS_MODELO, usarModelo } from '@pente-fino/shared';
import { describe, expect, it } from 'vitest';
import { ErroWhatsappOficial, motivoDoCodigo, partes, WhatsappOficialMeta } from './oficial.js';

const cred = { telefoneId: '106', wabaId: '102', token: 'segredo-token' };

function meta(responder: (url: string, init: RequestInit) => [number, unknown]) {
  const pedidos: { url: string; init: RequestInit; corpo: any }[] = [];
  const busca = (async (url: string, init: RequestInit = {}) => {
    const corpo = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    pedidos.push({ url, init, corpo });
    const [status, r] = responder(url, init);
    return new Response(JSON.stringify(r), { status });
  }) as typeof fetch;
  return { api: new WhatsappOficialMeta({ id: 'app', segredo: 'segredo-app' }, busca), pedidos };
}
const ok = (): [number, unknown] => [200, { messages: [{ id: 'wamid.1' }] }];

describe('envio pela API oficial', () => {
  it('menu curto sai com botões e o comprido com lista', async () => {
    const { api, pedidos } = meta(ok);
    const [botoes] = paraToque('Oi!\n\n1. Agendar\n2. Preços')!;
    const [lista] = paraToque('Oi!\n\n1. Agendar\n2. Preços\n3. Endereço\n4. Equipe')!;
    await api.enviarToque(cred, '5511999990000', botoes!);
    await api.enviarToque(cred, '5511999990000', lista!);
    expect(pedidos[0]!.url).toBe('https://graph.facebook.com/v27.0/106/messages');
    expect((pedidos[0]!.init.headers as any).authorization).toBe('Bearer segredo-token');
    expect(pedidos[0]!.corpo.interactive).toEqual({
      type: 'button',
      body: { text: 'Oi!' },
      action: {
        buttons: [
          { type: 'reply', reply: { id: '1', title: 'Agendar' } },
          { type: 'reply', reply: { id: '2', title: 'Preços' } },
        ],
      },
    });
    expect(pedidos[1]!.corpo.interactive.type).toBe('list');
    expect(pedidos[1]!.corpo.interactive.action.sections[0].rows).toHaveLength(4);
  });

  it('modelo leva os valores e o que cada botão devolve', async () => {
    const { api, pedidos } = meta(ok);
    await api.enviarModelo(cred, '55', usarModelo('horario_cancelado', ['Ana', 'S', 'D', '14:00']));
    const t = pedidos[0]!.corpo.template;
    expect(t.name).toBe('pf_horario_cancelado_v1');
    expect(t.components[0].parameters.map((p: any) => p.text)).toEqual(['Ana', 'S', 'D', '14:00']);
    expect(t.components[1]).toMatchObject({
      sub_type: 'quick_reply',
      index: '0',
      parameters: [{ type: 'payload', payload: 'AGENDAR' }],
    });
  });

  it('foto: guarda o arquivo e manda pelo id; legenda grande vai em texto à parte', async () => {
    const { api, pedidos } = meta((url) => (url.endsWith('/media') ? [200, { id: 'm1' }] : ok()));
    await api.enviarImagem(cred, '55', Buffer.from('x'), 'a '.repeat(600));
    expect(pedidos.map((p) => p.corpo.type ?? 'arquivo')).toEqual(['arquivo', 'image', 'text']);
    expect(pedidos[1]!.corpo.image).toEqual({ id: 'm1' });
  });

  it('erro da Meta vira motivo, sem token nem segredo na mensagem', async () => {
    const { api } = meta(() => [400, { error: { code: 131047, message: 'segredo-token' } }]);
    const e = await api.enviarTexto(cred, '55', 'oi').catch((x) => x);
    expect(e).toBeInstanceOf(ErroWhatsappOficial);
    expect(e).toMatchObject({ motivo: 'janela', codigo: 131047, passageiro: false });
    expect(e.message).not.toContain('segredo');
    const fora = new WhatsappOficialMeta({ id: 'app', segredo: 'segredo-app' }, (async () => {
      throw new Error('falhou https://x?client_secret=segredo-app');
    }) as unknown as typeof fetch);
    expect((await fora.trocarCodigo('c').catch((x) => x)).message).not.toContain('segredo-app');
  });

  it('classifica os códigos', () => {
    expect([190, 200, 131042, 130429, 131026, 132001, 368, 1, null].map(motivoDoCodigo)).toEqual([
      'acesso',
      'acesso',
      'pagamento',
      'limite',
      'contato',
      'modelo',
      'restrita',
      'outro',
      'outro',
    ]);
  });

  it('texto acima do limite sai em partes, sem perder nada', () => {
    const t = 'palavra '.repeat(1000).trim();
    const p = partes(t);
    expect(p.every((x) => x.length <= 4096)).toBe(true);
    expect(p.join(' ')).toBe(t);
  });
});

describe('modelos na conta do cliente', () => {
  it('cria só os que faltam; um recusado não para os outros', async () => {
    const { api, pedidos } = meta((url, init) => {
      if (init.method !== 'POST')
        return [
          200,
          {
            data: [
              { name: 'pf_retorno_v1', status: 'APPROVED', category: 'MARKETING' },
              { name: 'do_cliente', status: 'APPROVED' },
            ],
          },
        ];
      return String(init.body).includes('pf_vaga_v1')
        ? [400, { error: { code: 100 } }]
        : [200, { id: '1', status: 'PENDING', category: 'UTILITY' }];
    });
    const r = await api.prepararModelos('102', 't');
    expect(r.retorno).toEqual({ situacao: 'aprovado', categoria: 'MARKETING' });
    expect(r.lembrete_primeiro).toEqual({ situacao: 'em_analise', categoria: 'UTILITY' });
    expect(r.vaga).toBeUndefined();
    expect(pedidos.filter((p) => p.init.method === 'POST')).toHaveLength(TIPOS_MODELO.length - 1);
  });
});

describe('tela de agendamento (ADR 0039)', () => {
  const d = { chavePublica: 'PUBLICA', endereco: 'https://api.teste/webhooks/whatsapp-tela/106' };
  const caminho = (p: { url: string; init: RequestInit }) =>
    `${p.init.method ?? 'GET'} ${p.url.split('v27.0/')[1]!.split('?')[0]}`;

  it('manda a chave, cria com o nosso endereço, liga ao aplicativo e publica', async () => {
    const { api, pedidos } = meta((url, init) =>
      url.includes('/flows?')
        ? [200, { data: [{ id: 'velha', name: 'pente_fino_agendar_v1_106', status: 'DRAFT' }] }]
        : init.method === 'POST' && url.endsWith('/flows')
          ? [200, { id: 'flow9' }]
          : [200, { success: true }],
    );
    expect(await api.prepararTela(cred, d)).toBe('flow9');
    expect(pedidos.map(caminho)).toEqual([
      'POST 106/whatsapp_business_encryption',
      'GET 102/flows',
      'DELETE velha',
      'POST 102/flows',
      'POST flow9',
      'POST flow9/publish',
    ]);
    expect((pedidos[0]!.corpo as URLSearchParams).get('business_public_key')).toBe('PUBLICA');
    expect(pedidos[3]!.corpo).toMatchObject({
      name: 'pente_fino_agendar_v1_106',
      categories: ['APPOINTMENT_BOOKING'],
      endpoint_uri: d.endereco,
    });
    expect(JSON.parse(pedidos[3]!.corpo.flow_json).screens).toHaveLength(6);
    expect(pedidos[4]!.corpo).toEqual({ application_id: 'app' });
  });

  it('já publicada: usa a mesma', async () => {
    const { api, pedidos } = meta(() => [
      200,
      { data: [{ id: 'pronta', name: 'pente_fino_agendar_v1_106', status: 'PUBLISHED' }] },
    ]);
    expect(await api.prepararTela(cred, d)).toBe('pronta');
    expect(pedidos).toHaveLength(2);
  });

  it('o botão leva a tela e o código', async () => {
    const { api, pedidos } = meta(ok);
    await api.enviarTela(cred, '55', { flowId: 'flow9', codigo: 'cod', texto: 'Oi' });
    expect(pedidos[0]!.corpo.interactive).toMatchObject({
      type: 'flow',
      body: { text: 'Oi' },
      action: {
        name: 'flow',
        parameters: { flow_id: 'flow9', flow_token: 'cod', flow_action: 'data_exchange' },
      },
    });
  });
});

describe('número fora do celular', () => {
  it('lê se já está na API de Nuvem e registra com o PIN', async () => {
    const { api, pedidos } = meta((url) =>
      url.includes('phone_numbers')
        ? [
            200,
            {
              data: [
                {
                  id: '1',
                  display_phone_number: '+55 15 5592-1391',
                  platform_type: 'NOT_APPLICABLE',
                },
                { id: '2', display_phone_number: '+55 11 9999-0000', is_on_biz_app: true },
              ],
            },
          ]
        : [200, { success: true }],
    );
    expect(await api.numeros('77', 'tk')).toEqual([
      { telefoneId: '1', numero: '551555921391', noCelular: false, registrado: false },
      { telefoneId: '2', numero: '551199990000', noCelular: true, registrado: false },
    ]);
    await api.registrar('1', 'tk', '123456');
    expect(pedidos[1]!.url).toBe('https://graph.facebook.com/v27.0/1/register');
    expect(pedidos[1]!.corpo).toEqual({ messaging_product: 'whatsapp', pin: '123456' });
  });
});
