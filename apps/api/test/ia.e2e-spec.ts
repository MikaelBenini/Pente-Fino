// Fase 4 (ADR 0020): a configuração da IA do bot (a chave nunca volta) e a compra de créditos pelo
// Asaas (o webhook credita uma vez por cobrança). Provedor falso do Asaas.
import type { INestApplication } from '@nestjs/common';
import type { SituacaoIa } from '@pente-fino/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PROVEDOR_COBRANCA, type ProvedorCobrancaFalso } from '../src/cobranca/provedor.js';
import { como, criarApp, criarCenario, noAsaas, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let provedor: ProvedorCobrancaFalso;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  provedor = app.get(PROVEDOR_COBRANCA);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('assistente com IA', () => {
  it('a recepção não vê; começa desligado, com a estimativa', async () => {
    await recepcao.get('/conta/ia').expect(403);
    const s = (await dono.get('/conta/ia').expect(200)).body as SituacaoIa;
    expect(s.config.modo).toBe('desligada');
    expect(s.temChave).toBe(false);
    expect(s.estimativa).toMatchObject({
      nao_entender: expect.any(Number),
      sempre: expect.any(Number),
    });
  });

  it('chave própria exige a chave; guardada, nunca volta na resposta', async () => {
    const corpo = {
      modo: 'chave_propria',
      quando: 'nao_entender_ou_pedido',
      horario: 'qualquer',
      limiteMensalCentavos: 5000,
      ficha: { sobre: 'Barbearia clássica no centro, especialista em navalha.' },
    };
    // Ligar sem a ficha do negócio (06/12/2026): recusado, com o campo.
    const semFicha = await dono
      .put('/conta/ia', {
        ...corpo,
        ficha: undefined,
        chave: 'sk-ant-api03-chave-de-teste-da-barbearia',
      })
      .expect(400);
    expect(JSON.stringify(semFicha.body)).toContain('o que o negócio faz');
    await dono.put('/conta/ia', corpo).expect(400);
    const r = await dono
      .put('/conta/ia', { ...corpo, chave: 'sk-ant-api03-chave-de-teste-da-barbearia' })
      .expect(200);
    expect((r.body as SituacaoIa).temChave).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain('sk-ant');
    expect(JSON.stringify((await dono.get('/conta/ia')).body)).not.toContain('sk-ant');
    expect(((await dono.delete('/conta/ia/chave').expect(200)).body as SituacaoIa).temChave).toBe(
      false,
    );
  });

  it('créditos: pacote inválido recusado; a compra cria a cobrança e o pagamento credita uma vez', async () => {
    await dono.post('/conta/ia/creditos', { valorCentavos: 1234 }).expect(400);
    // Conta sem cliente no Asaas: pede o CPF ou CNPJ na primeira compra.
    const semDoc = await dono.post('/conta/ia/creditos', { valorCentavos: 2000 }).expect(400);
    expect(semDoc.body.erro.codigo).toBe('documento');
    const r = await dono
      .post('/conta/ia/creditos', { valorCentavos: 2000, documento: '123.456.789-09' })
      .expect(201);
    expect(r.body.link).toContain('asaas.com');
    const [id, cobranca] = [...provedor.avulsas].at(-1)!;
    expect(cobranca).toMatchObject({ valor: 2000 });
    expect(cobranca.referencia).toMatch(/^credito_ia:/);

    const corpo = {
      event: 'PAYMENT_RECEIVED',
      payment: {
        id,
        customer: cobranca.cliente,
        status: 'RECEIVED',
        value: 20,
        dueDate: cobranca.vencimento,
        externalReference: cobranca.referencia,
      },
    };
    noAsaas(provedor, corpo);
    const webhook = () =>
      http()
        .post('/webhooks/asaas')
        .set('asaas-access-token', process.env.ASAAS_WEBHOOK_TOKEN!)
        .send(corpo)
        .expect(200);
    expect((await webhook()).body.resultado).toBe('creditado');
    expect((await webhook()).body.resultado).toBe('repetido');
    expect(((await dono.get('/conta/ia')).body as SituacaoIa).saldoCentavos).toBe(2000);
  });
});
