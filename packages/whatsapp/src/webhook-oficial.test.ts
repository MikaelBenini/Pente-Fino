import { describe, expect, it } from 'vitest';
import { lerWebhookOficial } from './webhook-oficial.js';

const aviso = (field: string, value: object, waba = '102') => ({
  object: 'whatsapp_business_account',
  entry: [{ id: waba, changes: [{ field, value }] }],
});
const metadata = { display_phone_number: '551133334444', phone_number_id: '106' };
const contacts = [{ profile: { name: 'Ana' }, wa_id: '5511999990000', user_id: 'BR.1' }];
const mensagem = (m: object) =>
  aviso('messages', {
    metadata,
    contacts,
    messages: [{ from: '5511999990000', id: 'wamid.A', timestamp: '1765800000', ...m }],
  });

describe('avisos da Meta (API oficial)', () => {
  it('texto do cliente', () => {
    expect(lerWebhookOficial(mensagem({ type: 'text', text: { body: 'Oi' } })).eventos).toEqual([
      {
        tipo: 'mensagem',
        instancia: 'wa-106',
        idExterno: 'wamid.A',
        telefone: '5511999990000',
        nome: 'Ana',
        texto: 'Oi',
        conteudo: 'texto',
        toque: null,
        anuncio: null,
        recebidaEm: new Date(1765800000_000).toISOString(),
      },
    ]);
  });

  it('toque em botão, em lista e em botão de modelo chega como o número da opção', () => {
    const toque = (m: object) =>
      lerWebhookOficial(mensagem({ context: { id: 'wamid.M' }, ...m })).eventos[0];
    const r = { id: '2', title: 'Preços' };
    const esperado = { texto: '2', toque: { rotulo: 'Preços', mensagemId: 'wamid.M' } };
    expect(toque({ type: 'interactive', interactive: { button_reply: r } })).toMatchObject(
      esperado,
    );
    expect(toque({ type: 'interactive', interactive: { list_reply: r } })).toMatchObject(esperado);
    expect(
      toque({ type: 'button', button: { payload: 'AGENDAR', text: 'Agendar' } }),
    ).toMatchObject({ texto: 'AGENDAR', toque: { rotulo: 'Agendar' } });
  });

  it('áudio, foto, o que não dá para ler e reação', () => {
    const tipo = (m: object) =>
      (lerWebhookOficial(mensagem(m)).eventos[0] as { conteudo?: string } | undefined)?.conteudo;
    expect(tipo({ type: 'audio', audio: { id: '1' } })).toBe('audio');
    expect(tipo({ type: 'image', image: { id: '1' } })).toBe('midia');
    expect(tipo({ type: 'image', image: { caption: 'olha' } })).toBe('texto');
    expect(tipo({ type: 'unsupported' })).toBe('ilegivel');
    expect(tipo({ type: 'reaction', reaction: { emoji: '👍' } })).toBeUndefined();
  });

  it('quem esconde o número não some em silêncio', () => {
    const r = lerWebhookOficial(
      aviso('messages', {
        metadata,
        contacts: [{ profile: { name: 'Ana' }, user_id: 'BR.1' }],
        messages: [{ from_user_id: 'BR.1', id: 'x', type: 'text', text: { body: 'Oi' } }],
      }),
    );
    expect(r.eventos).toEqual([]);
    expect(r.semNumero).toEqual(['wa-106']);
  });

  it('resposta pelo celular, falha de entrega, modelo e acesso retirado', () => {
    const eco = { to: '5511999990000', id: 'wamid.E', timestamp: '1', type: 'text' };
    expect(
      lerWebhookOficial(
        aviso('smb_message_echoes', {
          metadata,
          message_echoes: [
            { ...eco, text: { body: 'Já respondo' } },
            { ...eco, type: 'revoke' },
          ],
        }),
      ).eventos,
    ).toEqual([
      expect.objectContaining({ tipo: 'propria', telefone: '5511999990000', texto: 'Já respondo' }),
    ]);
    expect(
      lerWebhookOficial(
        aviso('messages', {
          metadata,
          statuses: [
            { id: 'a', status: 'delivered' },
            { id: 'b', status: 'failed', errors: [{ code: 131042 }] },
          ],
        }),
      ).falhas,
    ).toEqual([{ instancia: 'wa-106', idExterno: 'b', codigo: 131042 }]);
    expect(
      lerWebhookOficial(aviso('message_template_status_update', { event: 'APPROVED' }))
        .modelosMudaram,
    ).toEqual(['102']);
    expect(
      lerWebhookOficial(
        aviso('account_update', { event: 'PARTNER_REMOVED', waba_info: { waba_id: '7' } }),
      ).desligadas,
    ).toEqual(['7']);
  });

  it('corpo estranho não quebra', () => {
    for (const c of [null, 1, {}, { object: 'instagram' }, aviso('messages', {})])
      expect(lerWebhookOficial(c).eventos).toEqual([]);
  });
});

describe('tela de agendamento (ADR 0039)', () => {
  it('o cliente terminou: chega com o código da tela', () => {
    const m = (response_json: unknown) =>
      lerWebhookOficial(
        mensagem({
          type: 'interactive',
          interactive: {
            type: 'nfm_reply',
            nfm_reply: { name: 'flow', body: 'Sent', response_json },
          },
        }),
      ).eventos;
    expect(m('{"flow_token":"cod-1"}')).toMatchObject([
      { tela: 'cod-1', toque: null, texto: 'Escolheu o horário pela tela' },
    ]);
    expect(m('{quebrado')).toEqual([]);
    expect(m('{}')).toEqual([]);
  });

  it('a Meta suspendeu a tela', () => {
    const v = { event: 'FLOW_STATUS_CHANGE', flow_id: 'f1', new_status: 'BLOCKED' };
    expect(lerWebhookOficial(aviso('flows', v)).telas).toEqual([
      { wabaId: '102', flowId: 'f1', situacao: 'BLOCKED' },
    ]);
    expect(lerWebhookOficial(aviso('flows', { event: 'OUTRO' })).telas).toEqual([]);
  });
});
