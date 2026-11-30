// Fase 1c (A1 e A2): plano de acesso no clube e check-in na entrada, conferido contra o plano.
import type { INestApplication } from '@nestjs/common';
import { dataLocal, somarMeses, type DataISO, type ResultadoCheckin } from '@pente-fino/shared';
import request from 'supertest';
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

  it('QR fixo do balcão: o aluno entra pelo celular do cadastro; sem plano, manda à recepção', async () => {
    const http = () => request(app.getHttpServer());
    await recepcao.get(`/checkins/qr?unidadeId=${a.unidadeA}`).expect(403);
    const { link } = (await dono.get(`/checkins/qr?unidadeId=${a.unidadeA}`).expect(200)).body as {
      link: string;
    };
    const token = link.split('/entrada?t=')[1]!;
    expect((await http().get(`/publico/checkin/${token}`).expect(200)).body).toMatchObject({
      unidade: expect.any(String),
    });
    // O mesmo link sempre (fixo, para imprimir).
    expect((await dono.get(`/checkins/qr?unidadeId=${a.unidadeA}`)).body.link).toBe(link);

    const aluno = await novoCliente('Maria Aluna Silva', '11977009004');
    await recepcao
      .post('/clube/adesoes', { clienteId: aluno, itemClubeId: plano, inicio: hoje })
      .expect(201);
    const r = (
      await http()
        .post(`/publico/checkin/${token}`)
        .send({ telefone: '(11) 7700-9004' })
        .expect(200)
    ).body;
    expect(r).toEqual({
      primeiroNome: 'Maria',
      hora: expect.any(String),
      repetido: false,
      restam: 2,
      vencidaEm: null,
    });
    const dia = (await recepcao.get(`/checkins?unidadeId=${a.unidadeA}`).expect(200)).body as {
      cliente: { nome: string };
      origem: string;
    }[];
    expect(dia.find((c) => c.cliente.nome === 'Maria Aluna Silva')?.origem).toBe('aluno');

    const semPlano = await http()
      .post(`/publico/checkin/${token}`)
      .send({ telefone: '11977009002' })
      .expect(409);
    expect(semPlano.body.erro.mensagem).toMatch(/Fale com a recepção\.$/);
    await http().post(`/publico/checkin/${token}`).send({ telefone: '11900000000' }).expect(404);
    const adulterado = token.slice(0, 5) + (token[5] === 'A' ? 'B' : 'A') + token.slice(6);
    await http().get(`/publico/checkin/${adulterado}`).expect(404);
  });

  it('frequência do aluno na ficha: as entradas dos últimos 30 dias e a desta semana', async () => {
    const lista = (await recepcao.get(`/checkins?unidadeId=${a.unidadeA}`).expect(200)).body as {
      cliente: { id: string; nome: string };
    }[];
    const aluno = lista.find((c) => c.cliente.nome === 'Aluno Em Dia')!.cliente.id;
    const f = (await recepcao.get(`/checkins/cliente/${aluno}`).expect(200)).body;
    expect(f).toMatchObject({ ultimos30: 1, diasSemVir: 0, ultimaEntrada: hoje });
    expect(f.semanas.at(-1)).toBe(1);
    const barbeiro = await como(app, a.emails.barbeiro);
    await barbeiro.get(`/checkins/cliente/${aluno}`).expect(403);
  });

  it('tolerância (A5): só o dono configura; com 3 dias, o vencido hoje entra e a resposta avisa', async () => {
    await recepcao.put('/conta/checkin', { carenciaDias: 3 }).expect(403);
    await dono.put('/conta/checkin', { carenciaDias: 16 }).expect(400);
    await dono.put('/conta/checkin', { carenciaDias: 3 }).expect(200);
    const aluno = await novoCliente('Aluno Tolerância', '11977009005');
    await recepcao
      .post('/clube/adesoes', {
        clienteId: aluno,
        itemClubeId: plano,
        inicio: somarMeses(hoje, -1),
        vencimento: hoje,
      })
      .expect(201);
    const r = (
      await recepcao.post('/checkins', { unidadeId: a.unidadeA, clienteId: aluno }).expect(200)
    ).body as ResultadoCheckin;
    expect(r).toMatchObject({
      repetido: false,
      vencidaEm: hoje,
      checkin: { liberadoMotivo: null },
    });
    await dono.put('/conta/checkin', { carenciaDias: 0 }).expect(200);
  });
});
