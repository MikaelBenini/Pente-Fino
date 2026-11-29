// Fase 2 (I6): fluxo de caixa dos próximos 3 meses com a despesa parcelada e as fixas que repetem.
import type { INestApplication } from '@nestjs/common';
import { dataLocal, mesesDoFluxo, type FluxoDeCaixa } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const [atual, proximo, depois] = mesesDoFluxo(dataLocal(new Date())) as [string, string, string];

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  const fixa = (
    await dono.post('/categorias-despesa', { nome: 'Aluguel', grupo: 'fixa' }).expect(201)
  ).body.id as string;
  // Aluguel de R$ 2.000 que repete todo mês e uma cadeira de R$ 900 em 3 vezes, ambos a partir de hoje.
  await dono
    .post('/despesas', {
      unidadeId: a.unidadeA,
      categoriaId: fixa,
      descricao: 'Aluguel',
      valor: 200000,
      competencia: atual,
      repetir: true,
    })
    .expect(201);
  await dono
    .post('/despesas', {
      unidadeId: a.unidadeA,
      categoriaId: fixa,
      descricao: 'Cadeira',
      valor: 90000,
      competencia: atual,
      parcelas: 3,
    })
    .expect(201);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('fluxo de caixa', () => {
  it('só dono e gestor', async () => {
    await recepcao.get(`/fluxo-caixa?unidadeId=${a.unidadeA}`).expect(403);
  });

  it('3 meses: o lançado no mês atual; nos seguintes, a parcela lançada e o aluguel previsto', async () => {
    const f = (await dono.get(`/fluxo-caixa?unidadeId=${a.unidadeA}`).expect(200))
      .body as FluxoDeCaixa;
    expect(f.meses.map((m) => m.mes)).toEqual([atual, proximo, depois]);
    expect(f.meses.map((m) => [m.despesasLancadas, m.despesasPrevistas])).toEqual([
      [230000, 0],
      [30000, 200000],
      [30000, 200000],
    ]);
    // Sem movimento nos meses anteriores: entradas zero, então os três meses fecham no vermelho.
    expect(f.mesesNoVermelho).toEqual([atual, proximo, depois]);
    expect(f.meses[2]!.acumulado).toBe(-(230000 + 230000 + 230000));
  });
});
