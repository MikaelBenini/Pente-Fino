import { describe, expect, it } from 'vitest';
import {
  GUARDA_SEMPRE,
  guardaAlemDoPadrao,
  automaticasDesligadas,
  cortesDaGuarda,
  GUARDAS_DAS_CONVERSAS,
  horasDaCopia,
  NOME_GUARDA,
  privacidadeConversasSchema,
} from './privacidade-conversas.js';

const agora = new Date('2026-12-14T15:00:00Z');

describe('privacidade das conversas', () => {
  it('com prazo, sai o que passou dele; conversa em andamento não sai antes', () => {
    expect(cortesDaGuarda(7, agora)).toEqual({
      antesDe: new Date('2026-12-07T15:00:00Z'),
      paradaDesde: null,
    });
  });
  it('sem guardar: uma hora parada, e nunca mais de um dia', () => {
    expect(cortesDaGuarda(0, agora)).toEqual({
      antesDe: new Date('2026-12-13T15:00:00Z'),
      paradaDesde: new Date('2026-12-14T14:00:00Z'),
    });
  });
  it('só "não guardar" desliga as automáticas', () => {
    expect(GUARDAS_DAS_CONVERSAS.filter(automaticasDesligadas)).toEqual([0]);
  });
  it('a cópia da Evolution segue o prazo escolhido; sem guardar ou por etiqueta, um dia', () => {
    expect([90, 30, 7, 0].map((d) => horasDaCopia(d, false))).toEqual([2160, 720, 168, 24]);
    expect(horasDaCopia(90, true)).toBe(24);
  });
  it('só aceita os prazos da lista, e todos têm nome', () => {
    for (const dias of GUARDAS_DAS_CONVERSAS) {
      expect(NOME_GUARDA[dias]).toBeTruthy();
      expect(privacidadeConversasSchema.safeParse({ dias, salvarContatos: true }).success).toBe(
        true,
      );
    }
    expect(privacidadeConversasSchema.safeParse({ dias: 1, salvarContatos: true }).success).toBe(
      false,
    );
  });
  it('"Não apagar": nada sai, a cópia da Evolution fica nos 90 dias e as automáticas seguem', () => {
    const agora = new Date('2026-12-18T12:00:00Z');
    const { antesDe, paradaDesde } = cortesDaGuarda(GUARDA_SEMPRE, agora);
    expect(antesDe.getUTCFullYear()).toBeLessThan(1930);
    expect(paradaDesde).toBeNull();
    expect(horasDaCopia(GUARDA_SEMPRE, false)).toBe(2160);
    expect(automaticasDesligadas(GUARDA_SEMPRE)).toBe(false);
    expect(guardaAlemDoPadrao(GUARDA_SEMPRE)).toBe(true);
    expect([90, 30, 7, 0].some(guardaAlemDoPadrao)).toBe(false);
  });
});
