import { describe, expect, it } from 'vitest';
import { lerAvisoDaJanela } from './janela-meta';

const META = 'https://www.facebook.com';
const fim = {
  type: 'WA_EMBEDDED_SIGNUP',
  event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
  data: { waba_id: '123456' },
};

describe('lerAvisoDaJanela', () => {
  it('lê a conta escolhida, em texto ou objeto', () => {
    expect(lerAvisoDaJanela(META, JSON.stringify(fim))).toEqual({
      escolhido: { wabaId: '123456' },
    });
    expect(
      lerAvisoDaJanela(META, { ...fim, data: { waba_id: 123456, phone_number_id: '99' } }),
    ).toEqual({ escolhido: { wabaId: '123456', telefoneId: '99' } });
  });

  it('só aceita a Meta, por HTTPS', () => {
    for (const origem of [
      'https://facebook.com.golpe.com',
      'https://meufacebook.com',
      'http://www.facebook.com',
      'null',
      '',
    ])
      expect(lerAvisoDaJanela(origem, fim)).toBeNull();
  });

  it('ignora o resto da conversa do SDK e mostra o erro da Meta', () => {
    expect(lerAvisoDaJanela(META, 'cb=abc')).toBeNull();
    expect(lerAvisoDaJanela(META, { type: 'outro' })).toBeNull();
    expect(lerAvisoDaJanela(META, null)).toBeNull();
    expect(
      lerAvisoDaJanela(META, {
        type: 'WA_EMBEDDED_SIGNUP',
        event: 'CANCEL',
        data: { error_message: 'número inválido' },
      }),
    ).toEqual({ erro: 'A Meta parou no meio: número inválido' });
  });
});
