// Fase 1c (A1 e A2): plano de acesso no clube e check-in na entrada, conferido contra o plano.
import type { INestApplication } from '@nestjs/common';
import { dataLocal, somarMeses, type DataISO, type ResultadoCheckin } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const hoje = dataLocal(new Date()) as DataISO;
let plano = '';

const novoCliente = async (nome: string, telefone: string) =>
  (await recepcao.post('/clientes', { nome, telefone }).expect(201)).body.id as string;

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('plano de acesso e check-in', () => {
  it('com a função desligada, não cria plano de acesso nem faz check-in', async () => {
    await dono.put('/conta/funcoes', { funcoes: [] }).expect(200);
    const r = await dono
      .post('/clube/itens', {
        unidadeId: a.unidadeA,
        tipo: 'acesso',
        nome: 'Mensal',
        valor: 12000,
        limiteUsoMes: null,
        servicos: [],
      })
      .expect(400);
    expect(r.body.erro.codigo).toBe('funcao_desligada');
    await dono.put('/conta/funcoes', { funcoes: ['checkin'] }).expect(200);
  });

  it('plano de acesso não leva serviço', async () => {
    await dono
      .post('/clube/itens', {
        unidadeId: a.unidadeA,
        tipo: 'acesso',
        nome: 'Mensal',
        valor: 12000,
        limiteUsoMes: null,
        servicos: [{ servicoId: a.unidadeA, quantidade: 1, comissaoValorFixo: null }],
      })
      .expect(400);
  });

  it('3 entradas por mês: entra, repete no dia sem contar de novo, e mostra o uso no clube', async () => {
    plano = (
      await dono
        .post('/clube/itens', {
          unidadeId: a.unidadeA,
          tipo: 'acesso',
          nome: '3x por mês',
          valor: 9000,
          limiteUsoMes: 3,
          servicos: [],
        })
        .expect(201)
    ).body.id;
    const aluno = await novoCliente('Aluno Em Dia', '11977009001');
    await recepcao
      .post('/clube/adesoes', { clienteId: aluno, itemClubeId: plano, inicio: hoje })
      .expect(201);
    const r1 = (
      await recepcao.post('/checkins', { unidadeId: a.unidadeA, clienteId: aluno }).expect(200)
    ).body as ResultadoCheckin;
    expect(r1).toMatchObject({ repetido: false, restam: 2, checkin: { plano: '3x por mês' } });
    const r2 = (
      await recepcao.post('/checkins', { unidadeId: a.unidadeA, clienteId: aluno }).expect(200)
    ).body as ResultadoCheckin;
    expect(r2).toMatchObject({ repetido: true, checkin: { id: r1.checkin.id } });
    const dia = (await recepcao.get(`/checkins?unidadeId=${a.unidadeA}`).expect(200)).body;
    expect(dia).toHaveLength(1);
    const assinante = (await recepcao.get(`/clube/cliente/${aluno}`).expect(200)).body;
    expect(assinante.adesao).toMatchObject({ usosNoCiclo: 1, restantes: [] });
  });

  it('sem plano ou vencido: recusa com o motivo; o balcão libera com motivo e fica gravado', async () => {
    const semPlano = await novoCliente('Aluno Sem Plano', '11977009002');
    const r = await recepcao
      .post('/checkins', { unidadeId: a.unidadeA, clienteId: semPlano })
      .expect(409);
    expect(r.body.erro.codigo).toBe('sem_plano');

    const vencido = await novoCliente('Aluno Vencido', '11977009003');
    await recepcao
      .post('/clube/adesoes', {
        clienteId: vencido,
        itemClubeId: plano,
        inicio: somarMeses(hoje, -1),
        vencimento: hoje,
      })
      .expect(201);
    const v = await recepcao
      .post('/checkins', { unidadeId: a.unidadeA, clienteId: vencido })
      .expect(409);
    expect(v.body.erro.codigo).toBe('plano_vencido');
    const liberado = (
      await recepcao
        .post('/checkins', {
          unidadeId: a.unidadeA,
          clienteId: vencido,
          liberar: { motivo: 'Vai pagar amanhã' },
        })
        .expect(200)
    ).body as ResultadoCheckin;
    expect(liberado.checkin.liberadoMotivo).toBe('Vai pagar amanhã');
  });

  it('o profissional não registra check-in', async () => {
    const barbeiro = await como(app, a.emails.barbeiro);
    await barbeiro.post('/checkins', { unidadeId: a.unidadeA, clienteId: a.unidadeA }).expect(403);
  });
});
