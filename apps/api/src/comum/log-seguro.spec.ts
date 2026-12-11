import { describe, expect, it } from 'vitest';
import { semTokenDaMeta } from './log-seguro.js';

describe('registro sem o token de verificação da Meta', () => {
  it('esconde o token no endereço e na consulta; o resto fica igual', () => {
    const r = semTokenDaMeta({
      url: '/webhooks/instagram?hub.mode=subscribe&hub.verify_token=segredo123&hub.challenge=9&hub_verify_token=segredo123',
      query: {
        'hub.mode': 'subscribe',
        'hub.verify_token': 'segredo123',
        hub_verify_token: 'segredo123',
      },
      method: 'GET',
    });
    expect(JSON.stringify(r)).not.toContain('segredo123');
    expect(r.url).toContain('hub.challenge=9');
    expect(r.query?.['hub.mode']).toBe('subscribe');
  });

  it('pedido sem token passa sem mudar', () => {
    const r = { url: '/health', query: {} };
    expect(semTokenDaMeta(r)).toBe(r);
  });
});
