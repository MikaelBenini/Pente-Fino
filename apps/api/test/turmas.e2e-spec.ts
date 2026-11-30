// Fase 1c (A4): turmas com vagas, reserva pelo balcão e pelo link (com plano) e lista de presença.
import type { INestApplication } from '@nestjs/common';
import {
  dataLocal,
  somarMeses,
  type AulaDoDia,
  type AulasDoLink,
  type DataISO,
  type TurmaDetalhe,
} from '@pente-fino/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const hoje = dataLocal(new Date()) as DataISO;
const amanha = dataLocal(new Date(Date.now() + 86_400_000)) as DataISO;
let turma = '';
let token = '';
const http = () => request(app.getHttpServer());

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

describe('turmas', () => {
  it('com a função desligada, não cria turma', async () => {
    await dono.put('/conta/funcoes', { funcoes: ['checkin'] }).expect(200);
    const r = await dono
      .post('/turmas', {
        unidadeId: a.unidadeA,
        nome: 'Funcional',
        diasSemana: [0, 1, 2, 3, 4, 5, 6],
        horaInicio: '23:59',
        duracaoMin: 50,
        vagas: 2,
      })
      .expect(400);
    expect(r.body.erro.codigo).toBe('funcao_desligada');
    await dono.put('/conta/funcoes', { funcoes: ['checkin', 'turmas'] }).expect(200);
  });

  it('a recepção não cadastra turma; o dono cadastra', async () => {
    const corpo = {
      unidadeId: a.unidadeA,
      nome: 'Funcional',
      diasSemana: [0, 1, 2, 3, 4, 5, 6],
      horaInicio: '23:59',
      duracaoMin: 50,
      vagas: 2,
    };
    await recepcao.post('/turmas', corpo).expect(403);
    turma = (await dono.post('/turmas', corpo).expect(201)).body.id;
    const lista = (await recepcao.get('/turmas').expect(200)).body as TurmaDetalhe[];
    expect(lista.map((t) => t.nome)).toContain('Funcional');
  });

  it('2 vagas: o balcão reserva (sem plano), lota e a presença fica na lista', async () => {
    const c1 = await novoCliente('Ana Turma', '11977010001');
    const c2 = await novoCliente('Bia Turma', '11977010002');
    const c3 = await novoCliente('Caio Turma', '11977010003');
    const r1 = (
      await recepcao
        .post('/turmas/reservas', { turmaId: turma, clienteId: c1, dia: hoje })
        .expect(201)
    ).body;
    expect(r1.restam).toBe(1);
    await recepcao
      .post('/turmas/reservas', { turmaId: turma, clienteId: c1, dia: hoje })
      .expect(409);
    await recepcao
      .post('/turmas/reservas', { turmaId: turma, clienteId: c2, dia: hoje })
      .expect(201);
    const lotada = await recepcao
      .post('/turmas/reservas', { turmaId: turma, clienteId: c3, dia: hoje })
      .expect(409);
    expect(lotada.body.erro.codigo).toBe('lotada');

    // Cancelar devolve a vaga.
    await recepcao.post(`/turmas/reservas/${r1.id}/cancelar`).expect(204);
    await recepcao
      .post('/turmas/reservas', { turmaId: turma, clienteId: c3, dia: hoje })
      .expect(201);

    const aulas = (await recepcao.get(`/turmas/aulas?unidadeId=${a.unidadeA}`).expect(200))
      .body as AulaDoDia[];
    const aula = aulas.find((x) => x.turma.id === turma)!;
    expect(aula.ocupadas).toBe(2);
    const bia = aula.reservas.find((r) => r.cliente.nome === 'Bia Turma')!;
    await recepcao.put(`/turmas/reservas/${bia.id}/presenca`, { status: 'presente' }).expect(204);
    const caio = aula.reservas.find((r) => r.cliente.nome === 'Caio Turma')!;
    await recepcao.put(`/turmas/reservas/${caio.id}/presenca`, { status: 'faltou' }).expect(204);
    const lista = (await recepcao.get('/turmas').expect(200)).body as TurmaDetalhe[];
    expect(lista.find((t) => t.id === turma)!.presenca).toEqual({
      presentes: 1,
      faltas: 1,
      percentual: 50,
    });
  });

  it('pelo link: sem plano vê as aulas e não reserva; com plano reserva e cancela', async () => {
    const { link } = (await dono.get(`/checkins/qr?unidadeId=${a.unidadeA}`).expect(200)).body as {
      link: string;
    };
    token = link.split('/entrada?t=')[1]!;
    const semPlano = (
      await http()
        .post(`/publico/turmas/${token}/aulas`)
        .send({ telefone: '11977010001' })
        .expect(200)
    ).body as AulasDoLink;
    expect(semPlano.semReserva).toMatch(/Fale com a recepção/);
    expect(semPlano.aulas.some((x) => x.turmaId === turma && x.dia === amanha)).toBe(true);
    await http()
      .post(`/publico/turmas/${token}/reservar`)
      .send({ telefone: '11977010001', turmaId: turma, dia: amanha })
      .expect(409);

    const plano = (
      await dono
        .post('/clube/itens', {
          unidadeId: a.unidadeA,
          tipo: 'acesso',
          nome: 'Livre',
          valor: 12000,
          limiteUsoMes: null,
          servicos: [],
        })
        .expect(201)
    ).body.id;
    const ana = (await recepcao.get('/clientes?busca=Ana%20Turma').expect(200)).body;
    const anaId = (Array.isArray(ana) ? ana : ana.clientes)[0].id as string;
    await recepcao
      .post('/clube/adesoes', {
        clienteId: anaId,
        itemClubeId: plano,
        inicio: hoje,
        vencimento: somarMeses(hoje, 1),
      })
      .expect(201);
    const r = (
      await http()
        .post(`/publico/turmas/${token}/reservar`)
        .send({ telefone: '(11) 97701-0001', turmaId: turma, dia: amanha })
        .expect(201)
    ).body;
    const depois = (
      await http()
        .post(`/publico/turmas/${token}/aulas`)
        .send({ telefone: '11977010001' })
        .expect(200)
    ).body as AulasDoLink;
    expect(depois.semReserva).toBeNull();
    expect(depois.aulas.find((x) => x.turmaId === turma && x.dia === amanha)?.minhaReservaId).toBe(
      r.id,
    );
    // Outro aluno não cancela a reserva da Ana.
    await http()
      .post(`/publico/turmas/${token}/cancelar`)
      .send({ telefone: '11977010002', reservaId: r.id })
      .expect(404);
    await http()
      .post(`/publico/turmas/${token}/cancelar`)
      .send({ telefone: '11977010001', reservaId: r.id })
      .expect(204);
  });
});
