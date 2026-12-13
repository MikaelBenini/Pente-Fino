import { describe, expect, it } from 'vitest';
import {
  aplicarMapa,
  CAMPOS_IMPORTACAO,
  faltandoNoMapa,
  planilhaNoModelo,
  sugerirMapa,
} from './importacao-mapa.js';
import {
  converterLinha,
  decodificarTexto,
  lerCsv,
  lerData,
  lerDuracao,
  modeloCsv,
  MODELOS_CSV,
  TIPOS_IMPORTACAO,
} from './importacao.js';

describe('planilha de outro sistema', () => {
  it('reconhece as colunas, junta o sobrenome e deixa o resto de fora', () => {
    const p = lerCsv(
      'Relatório de clientes\n\nCódigo,Nome,Sobrenome,Celular,E-mail,Data de Nascimento,Saldo\n7,Ana,Lima,(11) 98888-7777,ana@x.com,02/03/1990 00:00:00,10\n',
    );
    expect(p.primeiraLinha).toBe(4);
    const mapa = sugerirMapa('clientes', p.colunas);
    expect(mapa).toEqual({
      nome: 'nome',
      sobrenome: 'sobrenome',
      telefone: 'celular',
      email: 'e_mail',
      aniversario: 'data_de_nascimento',
    });
    const [l] = aplicarMapa('clientes', p.linhas, mapa);
    expect(l).toEqual({
      nome: 'Ana Lima',
      telefone: '(11) 98888-7777',
      email: 'ana@x.com',
      aniversario: '02/03/1990 00:00:00',
    });
    expect(converterLinha('clientes', l!)).toMatchObject({
      ok: true,
      valor: { telefone: '5511988887777', aniversario: '1990-03-02' },
    });
  });

  it('serviço com preço e duração em hora; o que falta usa o valor para todas as linhas', () => {
    const p = lerCsv('Descrição;Grupo;Valor\nCorte;Cabelo;R$ 45,00\n');
    const mapa = sugerirMapa('servicos', p.colunas);
    expect(faltandoNoMapa('servicos', mapa, {}).map((c) => c.campo)).toEqual(['duracao_min']);
    expect(faltandoNoMapa('servicos', mapa, { duracao_min: '00:40' })).toEqual([]);
    const [l] = aplicarMapa('servicos', p.linhas, mapa, { duracao_min: '00:40' });
    expect(converterLinha('servicos', l!)).toMatchObject({
      ok: true,
      valor: { nome: 'Corte', categoria: 'Cabelo', duracaoMin: 40, preco: 4500 },
    });
  });

  it('uma coluna serve a um campo só, e o nome exato vem antes do apelido', () => {
    expect(sugerirMapa('precos', ['nome', 'servico', 'preco', 'unidade'])).toEqual({
      servico: 'servico',
      unidade: 'unidade',
      valor: 'preco',
    });
  });

  it('o nosso modelo passa direto; toda coluna do modelo é um campo', () => {
    for (const tipo of TIPOS_IMPORTACAO) {
      expect(planilhaNoModelo(tipo, lerCsv(modeloCsv(tipo)).colunas)).toBe(true);
      const campos = CAMPOS_IMPORTACAO[tipo].map((c) => c.campo);
      expect(MODELOS_CSV[tipo].colunas.every((c) => campos.includes(c))).toBe(true);
    }
    expect(planilhaNoModelo('clientes', ['nome', 'celular'])).toBe(false);
  });
});

describe('leitura tolerante', () => {
  it.each([
    ['30', 30],
    ['45 min', 45],
    ['00:30', 30],
    ['01:30:00', 90],
    ['1h', 60],
    ['1h30', 90],
    ['1 hora', 60],
  ])('duração %s → %i', (t, n) => expect(lerDuracao(t)).toBe(n));
  it.each(['meia hora', '', '1:75'])('duração que não entende: "%s"', (t) =>
    expect(lerDuracao(t)).toBeNull(),
  );
  it('data em número do Excel', () => {
    expect(lerData('33232')).toBe('1990-12-25');
    expect(lerData('33232.0')).toBe('1990-12-25');
  });
  it('arquivo em Windows-1252 mantém o acento; tabulação também separa', () => {
    const antigo = Uint8Array.from([0x4a, 0x6f, 0xe3, 0x6f]);
    expect(decodificarTexto(antigo)).toBe('João');
    expect(decodificarTexto(new TextEncoder().encode('João'))).toBe('João');
    expect(lerCsv('nome\ttelefone\nAna\t11988887777').linhas[0]).toEqual({
      nome: 'Ana',
      telefone: '11988887777',
    });
  });
  it('coluna repetida ganha número', () => {
    expect(lerCsv('nome;telefone;telefone\nAna;1;2').colunas).toEqual([
      'nome',
      'telefone',
      'telefone_2',
    ]);
  });
});
