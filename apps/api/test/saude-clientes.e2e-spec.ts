// Fase 2 (I8): saúde dos clientes no período (retorno, faltas, em risco e o clube).
import type { INestApplication } from '@nestjs/common';
import { dataLocal, type SaudeDoNegocio } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const hoje = dataLocal(new Date());
const inicioMes = `${hoje.slice(0, 7)}-01`;

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  const corte = (
    await dono
      .post('/servicos', {
        nome: 'Corte',
        duracaoMin: 30,
        custoProduto: 0,
        ehExtra: false,
        pesoAtendimento: 1,
      })
      .expect(201)
  ).body.id as string;
  await dono
    .post('/precos', {
      vigenciaInicio: hoje,
      precos: [{ servicoId: corte, unidadeId: a.unidadeA, valor: 5000 }],
    })
    .expect(201);
  const usuarios = (await dono.get('/usuarios')).body as { id: string; email: string }[];
  const prof = (
    await dono
      .post('/profissionais', {
        unidadeId: a.unidadeA,
        usuarioId: usuarios.find((u) => u.email === a.emails.barbeiro)!.id,
        dataEntrada: inicioMes,
        comissaoServico: { percentualBp: 4000, valorFixo: null },
        comissaoProduto: { percentualBp: 1000, valorFixo: null },
      })
      .expect(201)
  ).body.id as string;
  // Um cliente atendido hoje (primeira vez) e um assinante novo do clube.
  const c = (
    await recepcao
      .post('/comandas', {
        unidadeId: a.unidadeA,
        profissionalId: prof,
        clienteNovo: { nome: 'Cliente Saúde', telefone: '11977008001' },
        servicoIds: [corte],
      })
      .expect(201)
  ).body as { id: string; clienteId: string };
  await dono
    .post(`/comandas/${c.id}/fechar`, { pagamentos: [{ forma: 'pix', valor: 5000 }] })
    .expect(200);
  const plano = (
    await dono
      .post('/clube/itens', {
        unidadeId: a.unidadeA,
        tipo: 'assinatura',
        nome: 'Clube',
        valor: 9990,
        limiteUsoMes: null,
        servicos: [{ servicoId: corte, quantidade: 4, comissaoValorFixo: null }],
      })
      .expect(201)
  ).body.id as string;
  await recepcao
    .post('/clube/adesoes', { clienteId: c.clienteId, itemClubeId: plano, inicio: hoje })
    .expect(201);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('saúde dos clientes', () => {
  it('só dono e gestor', async () => {
    await recepcao
      .get(`/saude-clientes?de=${inicioMes}&ate=${hoje}&unidadeId=${a.unidadeA}`)
      .expect(403);
  });

  it('o cliente novo, nenhuma falta e o clube com a receita recorrente', async () => {
    const s = (
      await dono
        .get(`/saude-clientes?de=${inicioMes}&ate=${hoje}&unidadeId=${a.unidadeA}`)
        .expect(200)
    ).body as SaudeDoNegocio;
    expect(s.retorno).toMatchObject({ atendidos: 1, novos: 1 });
    expect(s.faltas).toEqual({ marcados: 0, faltas: 0, fracao: 0 });
    expect(s.emRisco).toBe(0);
    expect(s.clube).toEqual({ ativos: 1, novos: 1, cancelamentos: 0, recorrenteMes: 9990 });
  });
});
