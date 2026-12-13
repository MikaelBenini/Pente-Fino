import { describe, expect, it } from 'vitest';
import type { SessaoBot } from './bot.js';
import { atendeSemEtiqueta, etiquetaSchema } from './etiquetas.js';

const agora = new Date('2026-12-13T15:00:00Z');
const sessao = (s: Partial<SessaoBot> = {}): SessaoBot => ({
  caminho: [],
  comAtendente: false,
  ultimaEm: '2026-12-13T14:50:00Z',
  ...s,
});
const lembrete = { agendamentoId: 'a', tipo: '24h' as const };

describe('bot só para quem tem a etiqueta', () => {
  it('conversa comum de quem não tem a etiqueta: o bot fica quieto', () => {
    expect(atendeSemEtiqueta(null, 'Oi, filho, vem jantar?', agora)).toBe(false);
    expect(atendeSemEtiqueta(sessao(), '1', agora)).toBe(false);
  });
  it('resposta ao lembrete, à oferta e à pesquisa vale mesmo sem a etiqueta', () => {
    expect(atendeSemEtiqueta(sessao({ lembrete }), '1', agora)).toBe(true);
    expect(atendeSemEtiqueta(sessao({ lembrete }), 'sim', agora)).toBe(true);
    expect(atendeSemEtiqueta(sessao({ oferta: { esperaId: 'e' } }), '2', agora)).toBe(true);
    const p = (passo: 'atendimento' | 'comentario') =>
      sessao({ pesquisa: { avaliacaoId: 'v', passo } });
    expect(atendeSemEtiqueta(p('atendimento'), '5', agora)).toBe(true);
    expect(atendeSemEtiqueta(p('comentario'), 'Gostei muito', agora)).toBe(true);
  });
  it('outro assunto com o lembrete pendente não acorda o bot', () => {
    expect(atendeSemEtiqueta(sessao({ lembrete }), 'Oi, tudo bem?', agora)).toBe(false);
  });
  it('troca de horário em andamento continua por 30 minutos', () => {
    const agenda = {} as NonNullable<SessaoBot['agenda']>;
    expect(atendeSemEtiqueta(sessao({ agenda }), 'sexta', agora)).toBe(true);
    const velha = sessao({ agenda, ultimaEm: '2026-12-13T14:00:00Z' });
    expect(atendeSemEtiqueta(velha, 'sexta', agora)).toBe(false);
  });
  it('SAIR e RECEBER valem sempre; com a equipe, o bot não entra', () => {
    expect(atendeSemEtiqueta(null, 'Sair', agora)).toBe(true);
    expect(atendeSemEtiqueta(sessao({ lembrete, comAtendente: true }), '1', agora)).toBe(false);
  });
  it('nome: tira espaço sobrando e recusa vazio ou longo', () => {
    expect(etiquetaSchema.parse({ nome: '  Cliente   VIP ' }).nome).toBe('Cliente VIP');
    expect(etiquetaSchema.safeParse({ nome: ' ' }).success).toBe(false);
    expect(etiquetaSchema.safeParse({ nome: 'x'.repeat(31) }).success).toBe(false);
  });
});
