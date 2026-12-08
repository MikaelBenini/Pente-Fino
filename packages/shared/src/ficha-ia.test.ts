import { describe, expect, it } from 'vitest';
import { menuBotPadrao } from './bot.js';
import { conhecimentoDoMenuIa, perguntasDeTesteIa, textoDaFichaIa } from './ficha-ia.js';
import {
  configIaSchema,
  faltaNaFichaIa,
  fichaIaSchema,
  salvarConfigIaSchema,
  TEXTO_AVISO_IA,
  textoAvisoIa,
} from './ia.js';
import { vocabulario } from './vocabulario.js';

const ficha = fichaIaSchema.parse({
  sobre: 'Consultoria de imagem e estilo para homens e mulheres, no centro.',
  tom: 'formal',
  perguntas: [
    { pergunta: 'O que levar na consultoria?', resposta: 'Três peças que você mais usa.' },
  ],
  regras: 'Atraso de 15 minutos remarca.',
  naoFazer: 'Dar desconto.',
});

describe('ficha do negócio para a IA (06/12/2026)', () => {
  it('ligar exige o "o que o negócio faz"; desligado salva sem ficha', () => {
    expect(faltaNaFichaIa(fichaIaSchema.parse({ sobre: 'Barbearia' }))).toMatch(
      /o que o negócio faz/,
    );
    expect(faltaNaFichaIa(ficha)).toBeNull();
    expect(salvarConfigIaSchema.safeParse({ modo: 'creditos' }).success).toBe(false);
    expect(salvarConfigIaSchema.safeParse({ modo: 'creditos', ficha }).success).toBe(true);
    expect(salvarConfigIaSchema.safeParse({ modo: 'desligada' }).success).toBe(true);
    // Configuração gravada antes da ficha continua lendo (ficha vazia).
    expect(configIaSchema.parse({ modo: 'creditos' }).ficha.perguntas).toEqual([]);
  });

  it('no prompt: tipo de negócio, tom, o que faz, perguntas, regras e o que não fazer', () => {
    const t = textoDaFichaIa(ficha, 'estetica').join('\n');
    expect(t).toContain('Tipo de negócio: Clínica de estética.');
    expect(t).toContain('formal');
    expect(t).toContain('O que levar na consultoria? → Três peças que você mais usa.');
    expect(t).toContain('Regras da casa: Atraso de 15 minutos remarca.');
    expect(t).toContain('Nunca prometa nem faça: Dar desconto.');
    expect(textoDaFichaIa(fichaIaSchema.parse({}), null).join('\n')).not.toContain('Regras');
  });

  it('as respostas do menu vão para o prompt, com as variáveis preenchidas', () => {
    const t = conhecimentoDoMenuIa(menuBotPadrao(vocabulario('barbearia'), true), {
      endereco: 'Rua A, 10',
      horario: 'de segunda a sábado, das 9h às 19h',
    });
    expect(t).toContain('Rua A, 10');
    expect(t).toContain('das 9h às 19h');
    expect(t).not.toContain('{endereco}');
  });

  it('perguntas de teste: primeiro as da ficha, sem repetir; sem agenda, não pergunta horário', () => {
    expect(perguntasDeTesteIa(ficha, false)).toEqual([
      'O que levar na consultoria?',
      'Quanto custa?',
      'Onde fica e até que horas abre?',
    ]);
    expect(perguntasDeTesteIa(fichaIaSchema.parse({}), true)[0]).toBe(
      'Tem horário amanhã à tarde?',
    );
  });
});

describe('nome e tom do assistente (07/12/2026)', () => {
  it('com nome, o prompt e o aviso usam o nome e continuam dizendo que é IA', () => {
    const f = fichaIaSchema.parse({ nome: ' Bia ', sobre: 'Salão no centro.', tom: 'objetivo' });
    const t = textoDaFichaIa(f, 'salao').join('\n');
    expect(t).toContain('Seu nome é Bia.');
    expect(t).toContain('nunca finja ser uma pessoa');
    expect(t).toContain('direto e curto');
    expect(textoAvisoIa(f.nome)).toMatch(/^🤖 Aqui é Bia, o atendimento automático \(IA\)\./);
  });

  it('sem nome, o aviso de sempre; ficha gravada antes lê sem nome; tom acolhedor', () => {
    expect(textoAvisoIa('')).toBe(TEXTO_AVISO_IA);
    expect(fichaIaSchema.parse({}).nome).toBe('');
    expect(fichaIaSchema.safeParse({ nome: 'x'.repeat(31) }).success).toBe(false);
    const t = textoDaFichaIa(fichaIaSchema.parse({ tom: 'acolhedor' }), null).join('\n');
    expect(t).toContain('caloroso');
    expect(t).not.toContain('Seu nome');
  });
});
