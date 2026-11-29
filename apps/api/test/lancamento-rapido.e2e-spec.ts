// Fase 2 (I3; ADR 0018): lançamento rápido. Cada atendimento contado vira uma comanda fechada sem
// cliente, com comissão e caixa como no fechamento de sempre.
import type { INestApplication } from '@nestjs/common';
import { dataLocal, type Indicadores } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let barbeiro: Cliente;
let corte = '';
let barba = '';
let prof = '';
const hoje = dataLocal(new Date());

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  barbeiro = await como(app, a.emails.barbeiro);
  const servico = async (nome: string) =>
    (
      await dono
        .post('/servicos', {
          nome,
          duracaoMin: 30,
          custoProduto: 0,
          ehExtra: false,
          pesoAtendimento: 1,
        })
        .expect(201)
    ).body.id as string;
  corte = await servico('Corte');
  barba = await servico('Barba');
  await dono
    .post('/precos', {
      vigenciaInicio: hoje,
      precos: [
        { servicoId: corte, unidadeId: a.unidadeA, valor: 5000 },
        { servicoId: barba, unidadeId: a.unidadeA, valor: 3000 },
      ],
    })
    .expect(201);
  const usuarios = (await dono.get('/usuarios')).body as { id: string; email: string }[];
  prof = (
    await dono
      .post('/profissionais', {
        unidadeId: a.unidadeA,
        usuarioId: usuarios.find((u) => u.email === a.emails.barbeiro)!.id,
        dataEntrada: `${hoje.slice(0, 7)}-01`,
        comissaoServico: { percentualBp: 4000, valorFixo: null },
        comissaoProduto: { percentualBp: 1000, valorFixo: null },
      })
      .expect(201)
  ).body.id;
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('lançamento rápido', () => {
  const corpo = () => ({
    unidadeId: a.unidadeA,
    profissionalId: prof,
    forma: 'pix',
    itens: [
      { servicoId: corte, quantidade: 2 },
      { servicoId: barba, quantidade: 1 },
    ],
  });

  it('o balcão lança; o profissional não; profissional de outra unidade é recusado', async () => {
    await barbeiro.post('/comandas/rapido', corpo()).expect(403);
    // A recepção é da unidade A: na B, nem chega a procurar o profissional.
    await recepcao.post('/comandas/rapido', { ...corpo(), unidadeId: a.unidadeB }).expect(403);
    await dono.post('/comandas/rapido', { ...corpo(), unidadeId: a.unidadeB }).expect(404);
    await recepcao.post('/comandas/rapido', { ...corpo(), itens: [] }).expect(400);
  });

  it('3 atendimentos viram 3 comandas fechadas, com comissão, no faturamento do dia', async () => {
    const resp = await recepcao.post('/comandas/rapido', corpo());
    expect(resp.body).toMatchObject({ comandas: 3 });
    const r = resp.body as {
      comandas: number;
      total: number;
    };
    expect(r).toEqual({ comandas: 3, total: 13000 });
    const ind = (
      await dono.get(`/indicadores?de=${hoje}&ate=${hoje}&unidadeId=${a.unidadeA}`).expect(200)
    ).body as { atual: Indicadores };
    // Sem cliente, cada comanda fechada com serviço conta como um cliente.
    expect(ind.atual).toMatchObject({
      faturamento: 13000,
      clientes: 3,
      atendimentos: 3,
      comissoes: 5200,
    });
  });
});
