// Fase 2 (I5): despesa parcelada em X vezes lança uma despesa por mês; "Copiar fixas" não duplica.
import type { INestApplication } from '@nestjs/common';
import type { DespesaDetalhe, FixaParaCopiar } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let fixa = '';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  fixa = (
    await dono.post('/categorias-despesa', { nome: 'Equipamento', grupo: 'fixa' }).expect(201)
  ).body.id;
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

const listar = async (mes: string) =>
  (await dono.get(`/despesas?mes=${mes}&unidadeId=${a.unidadeA}`).expect(200))
    .body as DespesaDetalhe[];

describe('despesa parcelada', () => {
  const corpo = {
    unidadeId: null as string | null,
    categoriaId: '',
    descricao: 'Cadeira nova',
    valor: 100000,
    competencia: '2027-01',
    vencimento: '2027-01-31',
    pago: true,
    parcelas: 3,
  };

  it('com "Repetir todo mês" é recusada', async () => {
    await dono
      .post('/despesas', { ...corpo, unidadeId: a.unidadeA, categoriaId: fixa, repetir: true })
      .expect(400);
  });

  it('3 vezes: uma por mês, centavos exatos, só a primeira paga', async () => {
    await dono
      .post('/despesas', { ...corpo, unidadeId: a.unidadeA, categoriaId: fixa })
      .expect(201);
    const jan = await listar('2027-01');
    const fev = await listar('2027-02');
    const mar = await listar('2027-03');
    expect(jan.map((d) => [d.descricao, d.valor, d.pago, d.vencimento])).toEqual([
      ['Cadeira nova (1/3)', 33334, true, '2027-01-31'],
    ]);
    expect(fev.map((d) => [d.descricao, d.valor, d.pago, d.vencimento])).toEqual([
      ['Cadeira nova (2/3)', 33333, false, '2027-02-28'],
    ]);
    expect(mar.map((d) => d.descricao)).toEqual(['Cadeira nova (3/3)']);
    expect(await listar('2027-04')).toEqual([]);
  });

  it('"Copiar fixas do mês anterior" não oferece a parcela (já tem o mês dela)', async () => {
    const previa = (
      await dono.get(`/despesas/fixas-para-copiar?mes=2027-02&unidadeId=${a.unidadeA}`).expect(200)
    ).body as FixaParaCopiar[];
    expect(previa.map((f) => f.descricao)).not.toContain('Cadeira nova (1/3)');
  });
});
