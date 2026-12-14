import { describe, expect, it } from 'vitest';
import {
  conferirRespostasAgenda,
  lerPerguntasAgendamento,
  lerRespostaAgenda,
  perguntasAgendamentoSchema,
  perguntasDosServicos,
  proximaPergunta,
  textoPerguntaAgenda,
  textoPerguntasNoLink,
} from './perguntas-agendamento.js';

const corte = '01900000-0000-7000-8000-000000000001';
const cor = '01900000-0000-7000-8000-000000000002';
const c = perguntasAgendamentoSchema.parse({
  onde: 'ambos',
  perguntas: [
    { id: 'motivo', texto: 'Qual é a ocasião?', tipo: 'texto' },
    { id: 'primeira', texto: 'É a primeira vez?', tipo: 'sim_nao' },
    {
      id: 'tonalidade',
      texto: 'Qual tom?',
      tipo: 'opcoes',
      opcoes: ['Loiro', 'Ruivo'],
      servicoIds: [cor],
    },
    {
      id: 'bebida',
      texto: 'O que quer beber?',
      tipo: 'varias',
      opcoes: ['Água', 'Café', 'Chá'],
      obrigatoria: false,
    },
  ],
});
const [motivo, primeira, tom, bebida] = c.perguntas as [
  (typeof c.perguntas)[0],
  (typeof c.perguntas)[0],
  (typeof c.perguntas)[0],
  (typeof c.perguntas)[0],
];

describe('perguntas antes de marcar (ADR 0031)', () => {
  it('só as dos serviços escolhidos, na ordem; desligado, nenhuma', () => {
    expect(perguntasDosServicos(c, [corte]).map((p) => p.id)).toEqual([
      'motivo',
      'primeira',
      'bebida',
    ]);
    expect(perguntasDosServicos(c, [corte, cor])).toHaveLength(4);
    expect(perguntasDosServicos({ ...c, onde: 'desligado' }, [cor])).toEqual([]);
  });

  it('próxima sem resposta; pulada conta como respondida', () => {
    const ps = perguntasDosServicos(c, [corte]);
    expect(proximaPergunta(ps, {})).toMatchObject({ numero: 1, total: 3 });
    expect(proximaPergunta(ps, { motivo: 'Festa', primeira: 'Sim' })?.pergunta.id).toBe('bebida');
    expect(proximaPergunta(ps, { motivo: 'Festa', primeira: 'Sim', bebida: '' })).toBeNull();
  });

  it('o texto que o bot manda: posição, opções numeradas e como pular', () => {
    expect(textoPerguntaAgenda(motivo, 1, 1)).toBe('Qual é a ocasião?');
    expect(textoPerguntaAgenda(primeira, 2, 3)).toBe('(2/3) É a primeira vez?\n\n1. Sim\n2. Não');
    expect(textoPerguntaAgenda(bebida, 3, 3)).toContain('1 e 3).\nResponda 0 para pular.');
  });

  it('lê número, texto da opção, sim e não; recusa o que não existe', () => {
    expect(lerRespostaAgenda(motivo, '  0 ')).toEqual({ valor: '0' });
    expect(lerRespostaAgenda(primeira, 'sim')).toEqual({ valor: 'Sim' });
    expect(lerRespostaAgenda(primeira, '2')).toEqual({ valor: 'Não' });
    expect(lerRespostaAgenda(tom, 'ruivo')).toEqual({ valor: 'Ruivo' });
    expect(lerRespostaAgenda(tom, '3')).toHaveProperty('erro');
    expect(lerRespostaAgenda(bebida, '3 e 1')).toEqual({ valor: ['Água', 'Chá'] });
    expect(lerRespostaAgenda(bebida, '0')).toEqual({ valor: '' });
    expect(lerRespostaAgenda(motivo, '')).toHaveProperty('erro');
    expect(lerRespostaAgenda(motivo, 'a'.repeat(501))).toHaveProperty('erro');
  });

  it('confere antes de gravar: obrigatória, opção de fora e serviço que não é dela', () => {
    expect(conferirRespostasAgenda(c, [corte], {}).erros.map((e) => e.perguntaId)).toEqual([
      'motivo',
      'primeira',
    ]);
    expect(
      conferirRespostasAgenda(c, [cor], { motivo: 'x', primeira: 'Sim', tonalidade: 'Azul' }).erros,
    ).toEqual([{ perguntaId: 'tonalidade', mensagem: 'Escolha uma das opções: Qual tom?' }]);
    expect(
      conferirRespostasAgenda(c, [corte], {
        motivo: ' Festa ',
        primeira: 'Não',
        tonalidade: 'Loiro',
        bebida: ['Água', 'Café'],
      }),
    ).toEqual({
      erros: [],
      respostas: [
        { perguntaId: 'motivo', pergunta: 'Qual é a ocasião?', resposta: 'Festa' },
        { perguntaId: 'primeira', pergunta: 'É a primeira vez?', resposta: 'Não' },
        { perguntaId: 'bebida', pergunta: 'O que quer beber?', resposta: 'Água, Café' },
      ],
    });
  });

  it('configuração: opções a menos ou repetidas não passam; a gravada inválida vira nenhuma', () => {
    const vale = (opcoes: string[]) =>
      perguntasAgendamentoSchema.safeParse({
        perguntas: [{ id: 'abcd', texto: 'Qual?', tipo: 'opcoes', opcoes }],
      }).success;
    expect(vale(['Um'])).toBe(false);
    expect(vale(['Café', 'cafe'])).toBe(false);
    expect(vale(['Um', 'Dois'])).toBe(true);
    expect(lerPerguntasAgendamento({ onde: 'xis' }).onde).toBe('desligado');
    expect(lerPerguntasAgendamento(null).perguntas).toEqual([]);
  });

  it('só no link: a frase do dono e o endereço; sem frase, só o endereço', () => {
    expect(textoPerguntasNoLink('Oi!', 'https://x')).toMatch(/^Oi!\n\n.*\nhttps:\/\/x$/);
    expect(textoPerguntasNoLink('', 'https://x')).toMatch(/^Responda/);
  });
});
