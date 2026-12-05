import { describe, expect, it } from 'vitest';
import { falhaDeConexao, motivoDaFalha } from './falha-envio.js';

describe('falha de envio do WhatsApp', () => {
  it('reconhece a sessão caída nos erros do provedor', () => {
    expect(falhaDeConexao('POST /message/sendText/pf-1 → 500: Connection Closed')).toBe(true);
    expect(falhaDeConexao('POST /message/sendText/pf-1 → 404: instance does not exist')).toBe(true);
    expect(falhaDeConexao('POST /message/sendText/pf-1 → 400: número inválido')).toBe(false);
    expect(falhaDeConexao(null)).toBe(false);
  });

  it('explica o motivo em palavras de quem usa', () => {
    expect(motivoDaFalha('O WhatsApp da unidade não está conectado.')).toBe(
      'O WhatsApp da unidade estava desconectado.',
    );
    expect(motivoDaFalha('POST x → 500: Connection Closed')).toBe(
      'O WhatsApp da unidade estava desconectado.',
    );
    expect(motivoDaFalha('O número nunca falou com a unidade.')).toBe(
      'O número nunca escreveu para a unidade.',
    );
    expect(motivoDaFalha('fetch failed')).toBe('O serviço do WhatsApp não respondeu.');
    expect(motivoDaFalha(null)).toBe('O WhatsApp não aceitou a mensagem.');
  });
});
