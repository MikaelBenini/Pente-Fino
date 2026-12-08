import { describe, expect, it } from 'vitest';
import { normalizar } from './bot.js';
import {
  lerDia,
  lerHora,
  lerPedidoNatural,
  pedidoDeFoto,
  perguntaDePreco,
  proximaAbertura,
  servicosCitados,
} from './pedido-bot.js';

const SERVICOS = [
  { id: 'c', nome: 'Corte' },
  { id: 'b', nome: 'Barba' },
  { id: 'cb', nome: 'Corte + barba' },
  { id: 's', nome: 'Sobrancelha' },
];
// 16/11/2026 é segunda-feira.
const HOJE = '2026-11-16';

describe('pedido em uma frase (lista do dono em 16/11/2026)', () => {
  it('acha o serviço pelo começo da palavra, sem confundir com barbearia', () => {
    expect(servicosCitados(normalizar('quero cortar o cabelo'), SERVICOS).map((s) => s.id)).toEqual(
      ['c'],
    );
    expect(servicosCitados(normalizar('fazer a barba'), SERVICOS).map((s) => s.id)).toEqual(['b']);
    expect(servicosCitados(normalizar('corte e barba'), SERVICOS).map((s) => s.id)).toEqual(['cb']);
    expect(servicosCitados(normalizar('a barbearia abre?'), SERVICOS)).toEqual([]);
  });

  it('lê o dia: hoje, amanhã, dia da semana e data', () => {
    const d = (t: string) => lerDia(normalizar(t), t, HOJE);
    expect(d('amanhã')).toBe('2026-11-17');
    expect(d('depois de amanhã')).toBe('2026-11-18');
    expect(d('no sábado')).toBe('2026-11-21');
    expect(d('segunda')).toBe('2026-11-16');
    expect(d('dia 25/12')).toBe('2026-12-25');
    expect(d('10/01')).toBe('2027-01-10');
    expect(d('quando der')).toBeNull();
  });

  it('lê a hora em vários jeitos', () => {
    const h = (t: string) => lerHora(normalizar(t), t);
    expect(h('às 15h')).toBe(15 * 60);
    expect(h('15h30')).toBe(15 * 60 + 30);
    expect(h('15:30')).toBe(15 * 60 + 30);
    expect(h('as 3')).toBe(15 * 60);
    expect(h('10 horas')).toBe(10 * 60);
    expect(h('meio-dia')).toBe(12 * 60);
    expect(h('quero cortar')).toBeNull();
  });

  it('"quero cortar amanhã às 15h" vira serviço, dia e hora; sem serviço ou sem quando, não', () => {
    expect(lerPedidoNatural('Quero cortar amanhã às 15h', SERVICOS, HOJE, 10 * 60)).toEqual({
      servicoIds: ['c'],
      dia: '2026-11-17',
      minuto: 15 * 60,
      aPartirDe: null,
    });
    // Hora sem dia: hoje se ainda vai dar, senão amanhã.
    expect(lerPedidoNatural('barba às 9h', SERVICOS, HOJE, 10 * 60)?.dia).toBe('2026-11-17');
    expect(lerPedidoNatural('barba às 18h', SERVICOS, HOJE, 10 * 60)?.dia).toBe(HOJE);
    expect(lerPedidoNatural('quero marcar amanhã', SERVICOS, HOJE, 600)).toBeNull();
    // Só o serviço (testes de 01/12/2026): começa o agendamento com ele anotado.
    expect(lerPedidoNatural('quero cortar', SERVICOS, HOJE, 600)).toEqual({
      servicoIds: ['c'],
      dia: null,
      minuto: null,
      aPartirDe: null,
    });
    // Pergunta de preço não é pedido para marcar.
    expect(lerPedidoNatural('quanto é o corte amanhã?', SERVICOS, HOJE, 600)).toBeNull();
  });

  it('período do dia e o serviço sozinho (testes de 01/12/2026)', () => {
    expect(lerPedidoNatural('quero marcar um corte amanhã de tarde', SERVICOS, HOJE, 600)).toEqual({
      servicoIds: ['c'],
      dia: '2026-11-17',
      minuto: null,
      aPartirDe: 12 * 60,
    });
    expect(lerPedidoNatural('barba sexta a noite', SERVICOS, HOJE, 600)?.aPartirDe).toBe(18 * 60);
    // Hora dita vale mais que o período.
    expect(
      lerPedidoNatural('corte amanhã de tarde às 15h', SERVICOS, HOJE, 600)?.aPartirDe,
    ).toBeNull();
    expect(lerPedidoNatural('corte', SERVICOS, HOJE, 600)?.servicoIds).toEqual(['c']);
    expect(
      lerPedidoNatural('Boa tarde, queria fazer a barba', SERVICOS, HOJE, 600)?.servicoIds,
    ).toEqual(['b']);
    // Dúvida sobre o serviço não é pedido para marcar.
    expect(lerPedidoNatural('vocês fazem corte infantil', SERVICOS, HOJE, 600)).toBeNull();
    expect(lerPedidoNatural('corte demora?', SERVICOS, HOJE, 600)).toBeNull();
  });

  it('pergunta de preço', () => {
    expect(perguntaDePreco(normalizar('Quanto é a barba?'))).toBe(true);
    expect(perguntaDePreco(normalizar('qual o valor do corte'))).toBe(true);
    expect(perguntaDePreco(normalizar('quero marcar'))).toBe(false);
  });

  it('quando a recepção volta', () => {
    const turnos = [
      { diaSemana: 1, inicioMin: 9 * 60, fimMin: 12 * 60 },
      { diaSemana: 1, inicioMin: 14 * 60, fimMin: 19 * 60 },
      { diaSemana: 2, inicioMin: 9 * 60, fimMin: 19 * 60 },
    ];
    // Segunda 12h30 em São Paulo (15h30 UTC): volta hoje às 14h.
    expect(proximaAbertura(turnos, new Date('2026-11-16T15:30:00Z'))).toBe('hoje às 14h');
    // Segunda 20h: amanhã às 9h.
    expect(proximaAbertura(turnos, new Date('2026-11-16T23:00:00Z'))).toBe('amanhã às 9h');
    // Terça 20h: a próxima é segunda.
    expect(proximaAbertura(turnos, new Date('2026-11-17T23:00:00Z'))).toBe('segunda às 9h');
    expect(proximaAbertura([], new Date())).toBeNull();
  });
});

describe('pedido de foto (07/12/2026)', () => {
  it('reconhece quem pede para ver o item', () => {
    const foto = (t: string) => pedidoDeFoto(normalizar(t));
    expect(foto('tem foto do corte?')).toBe(true);
    expect(foto('me mostra a progressiva')).toBe(true);
    expect(foto('Como é a luzes?')).toBe(true);
    expect(foto('quero marcar um corte amanhã')).toBe(false);
  });

  it('pedido de foto não vira pedido de horário', () => {
    expect(lerPedidoNatural('manda foto do corte amanhã', SERVICOS, HOJE, 600)).toBeNull();
  });

  it('"mostra" com dia ou hora continua sendo pedido de horário (revisão de 08/12/2026)', () => {
    expect(
      lerPedidoNatural('me mostra um horário pra corte amanhã às 15h', SERVICOS, HOJE, 600)?.minuto,
    ).toBe(15 * 60);
    expect(lerPedidoNatural('me mostra o corte', SERVICOS, HOJE, 600)).toBeNull();
  });
});
