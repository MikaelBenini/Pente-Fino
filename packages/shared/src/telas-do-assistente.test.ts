import { describe, expect, it } from 'vitest';
import {
  DADOS_ALTERACAO,
  pedeConferencia,
  podeDesfazer,
  telasDoAssistente,
  TIPOS_ALTERACAO,
} from './assistente-painel.js';

describe('telas que o assistente abre', () => {
  it('respeita o papel e o menu de quem pergunta', () => {
    const dono = telasDoAssistente(['dono'], []);
    expect(dono).toContain('assinatura');
    expect(telasDoAssistente(['gestor'], [])).not.toContain('assinatura');
    const soBot = telasDoAssistente(['dono'], ['bot']);
    expect(soBot).toEqual([
      'agenda_google',
      'notificacoes',
      'senha',
      'whatsapp',
      'bot_respostas',
      'bot_testar',
    ]);
    // O menu mandado pela tela nunca dá mais do que o papel.
    expect(telasDoAssistente(['recepcao'], ['financeiro'])).not.toContain('financeiro');
  });
});

describe('o que o assistente muda', () => {
  it('todo tipo tem os dados; dinheiro e acesso pedem conferência', () => {
    expect(Object.keys(DADOS_ALTERACAO).sort()).toEqual([...TIPOS_ALTERACAO].sort());
    expect(pedeConferencia('convite', 1)).toBe(true);
    expect(pedeConferencia('bot_ligar', 1)).toBe(false);
    expect(podeDesfazer('horario_cancelar')).toBe(false);
    expect(podeDesfazer('servicos_novos')).toBe(true);
  });
});
