import { describe, expect, it } from 'vitest';
import {
  alertasDaFicha,
  conferirRespostas,
  FICHAS_PRONTAS,
  fichasProntas,
  fichaModeloSchema,
  MODELO_ANAMNESE_RASCUNHO,
  temTermo,
  type Pergunta,
} from './ficha-clinica.js';

const perguntas: Pergunta[] = [
  { id: 'alergia', texto: 'Tem alergia?', tipo: 'sim_nao', obrigatoria: true },
  { id: 'qual', texto: 'Qual?', tipo: 'texto', obrigatoria: false },
  { id: 'sol', texto: 'Sol?', tipo: 'opcoes', opcoes: ['Pouco', 'Muito'], obrigatoria: false },
];

describe('ficha clínica (Fase 1d, E1)', () => {
  it('as fichas prontas de cada tipo de negócio são válidas', () => {
    for (const [segmento, lista] of Object.entries(FICHAS_PRONTAS))
      for (const m of lista) expect(fichaModeloSchema.safeParse(m).success, segmento).toBe(true);
    expect(fichasProntas('estetica')[0]).toBe(MODELO_ANAMNESE_RASCUNHO);
    expect(fichasProntas('academia')).toBe(FICHAS_PRONTAS.barbearia);
    // Estética e tatuagem já vêm com o termo de consentimento (rascunho).
    expect(temTermo(fichasProntas('estetica')[0]!.termo)).toBe(true);
    expect(temTermo(fichasProntas('tatuagem')[0]!.termo)).toBe(true);
    expect(temTermo(fichasProntas('barbearia')[0]!.termo)).toBe(false);
  });

  it('recusa pergunta repetida e opções sem lista', () => {
    const repetida = { ...MODELO_ANAMNESE_RASCUNHO, perguntas: [perguntas[0], perguntas[0]] };
    expect(fichaModeloSchema.safeParse(repetida).success).toBe(false);
    const semOpcoes = {
      nome: 'X',
      perguntas: [{ id: 'a', texto: 'Pergunta', tipo: 'opcoes', opcoes: ['Só uma'] }],
    };
    expect(fichaModeloSchema.safeParse(semOpcoes).success).toBe(false);
  });

  it('confere as respostas: obrigatória, tipo, opção; tira o que não é pergunta', () => {
    expect(conferirRespostas(perguntas, {}).erros).toEqual([
      { campo: 'alergia', mensagem: 'Responda: Tem alergia?' },
    ]);
    const r = conferirRespostas(perguntas, {
      alergia: true,
      qual: '  dipirona ',
      sol: 'Muito',
      intrusa: 'x',
    });
    expect(r).toEqual({ respostas: { alergia: true, qual: 'dipirona', sol: 'Muito' }, erros: [] });
    expect(conferirRespostas(perguntas, { alergia: 'sim', sol: 'Nunca' }).erros).toHaveLength(2);
  });

  it('o "sim" vira alerta no topo da ficha', () => {
    expect(alertasDaFicha(perguntas, { alergia: true, sol: 'Muito' })).toEqual(['Tem alergia?']);
    expect(alertasDaFicha(perguntas, { alergia: false })).toEqual([]);
  });
});
