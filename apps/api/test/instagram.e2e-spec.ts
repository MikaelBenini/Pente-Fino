// ADR 0026, parte 1: conexão do Instagram pelo token e o webhook do aplicativo na Meta.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import { CABECALHO_ASSINATURA_META, type ProvedorInstagramFalso } from '@pente-fino/instagram';
import type { EstadoInstagram } from '@pente-fino/shared';
import { createHmac, randomInt } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PROVEDOR_COBRANCA, type ProvedorCobrancaFalso } from '../src/cobranca/provedor.js';
import { PROVEDOR_INSTAGRAM } from '../src/instagram/provedor.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let intruso: Cliente;
let provedor: ProvedorInstagramFalso;
let prisma: PrismaClient;
// Id único por execução: o índice de ig_usuario_id vale para o banco inteiro.
const ig = String(randomInt(1e9, 9e9));
const token = (id = ig, usuario = 'studio.centro') => `token-${id}-${usuario}`;

const assinar = (corpo: string, segredo = process.env.INSTAGRAM_APP_SECRET!) =>
  `sha256=${createHmac('sha256', segredo).update(corpo).digest('hex')}`;
const webhook = (corpo: object, assinatura?: string | null) => {
  const texto = JSON.stringify(corpo);
  const r = request(app.getHttpServer())
    .post('/webhooks/instagram')
    .set('content-type', 'application/json');
  const a = assinatura === undefined ? assinar(texto) : assinatura;
  if (a) r.set(CABECALHO_ASSINATURA_META, a);
  return r.send(texto);
};
const aviso = (id = ig) => ({
  object: 'instagram',
  entry: [
    {
      id,
      time: Date.now(),
      messaging: [
        {
          sender: { id: '900' },
          recipient: { id },
          timestamp: Date.now(),
          message: { mid: 'm1', text: 'oi' },
        },
      ],
    },
  ],
});

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  intruso = await como(app, b.emails.dono);
  provedor = app.get(PROVEDOR_INSTAGRAM);
  prisma = criarPrisma();
});

afterAll(async () => {
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('verificar e salvar (GET)', () => {
  const verificar = (t: string) =>
    request(app.getHttpServer())
      .get('/webhooks/instagram')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '1158201444' });

  it('devolve o desafio em texto quando o token de verificação confere', async () => {
    const r = await verificar(process.env.INSTAGRAM_WEBHOOK_TOKEN!).expect(200);
    expect(r.text).toBe('1158201444');
    expect(r.headers['content-type']).toContain('text/plain');
  });

  it('token errado: 403', async () => {
    await verificar('outro-token-qualquer').expect(403);
  });
});

describe('conexão pelo token', () => {
  it('a tela mostra a URL do webhook e as unidades sem Instagram', async () => {
    const r = await dono.get('/instagram').expect(200);
    const e = r.body as EstadoInstagram;
    expect(e.webhook).toEqual({
      url: expect.stringMatching(/\/webhooks\/instagram$/),
      pronto: true,
    });
    expect(e.unidades.find((u) => u.unidadeId === a.unidadeA)?.conectada).toBeNull();
  });

  it('só o dono vê e conecta', async () => {
    await gestor.get('/instagram').expect(403);
    await gestor.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(403);
  });

  it('token que a Meta recusa: 400 com a explicação', async () => {
    const r = await dono
      .put(`/instagram/${a.unidadeA}`)
      .send({ token: 'um-token-que-nao-vale-nada-123' })
      .expect(400);
    expect(JSON.stringify(r.body)).toContain('não aceitou');
  });

  it('conecta, guarda o token cifrado e assina o webhook', async () => {
    const r = await dono.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(200);
    const u = (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA);
    expect(u?.conectada).toMatchObject({ usuario: 'studio.centro', status: 'conectado' });
    expect(JSON.stringify(r.body)).not.toContain(token());
    expect(provedor.assinados).toContain(ig);
    const linha = await naConta(prisma, a.contaId, (tx) =>
      tx.instagramConexao.findUniqueOrThrow({ where: { unidadeId: a.unidadeA } }),
    );
    expect(linha.tokenCifrado).not.toContain(token());
    expect(linha.botModo).toBe('desligado');
  });

  it('a mesma conta do Instagram em outro negócio: 409', async () => {
    await intruso.put(`/instagram/${b.unidadeA}`).send({ token: token() }).expect(409);
  });
});

describe('avisos da Meta (POST)', () => {
  it('sem assinatura ou com assinatura errada: 401', async () => {
    await webhook(aviso(), null).expect(401);
    await webhook(aviso(), assinar('{}', 'outro-segredo-qualquer')).expect(401);
  });

  it('assinado: marca o último aviso na conta conectada; conta desconhecida é ignorada', async () => {
    await webhook(aviso()).expect(200);
    await webhook(aviso('123')).expect(200);
    const r = await dono.get('/instagram').expect(200);
    const u = (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA);
    expect(u?.conectada?.ultimoWebhookEm).toEqual(expect.any(String));
  });

  it('desconectar apaga a conexão', async () => {
    await dono.delete(`/instagram/${a.unidadeA}`).expect(200);
    const r = await dono.get('/instagram').expect(200);
    expect(
      (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA)?.conectada,
    ).toBeNull();
    await dono.delete(`/instagram/${a.unidadeA}`).expect(404);
  });
});

describe('adicional na assinatura (R$ 10,00 por conta, incluído no Pro e no Premium)', () => {
  it('Premium: a tela diz que vem no plano e conectar não mexe na assinatura', async () => {
    const r = await dono.get('/instagram').expect(200);
    expect((r.body as EstadoInstagram).preco).toEqual({ incluso: true, porConta: 0 });
  });

  it('Básico com assinatura: conectar soma R$ 10,00 e desconectar tira', async () => {
    const cobranca = app.get<ProvedorCobrancaFalso>(PROVEDOR_COBRANCA);
    const espiao = vi.spyOn(cobranca, 'atualizarAssinatura');
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({
        where: { id: a.contaId },
        data: { plano: 'basico', ciclo: 'mensal', asaasAssinaturaId: `sub_ig_${ig}` },
      }),
    );
    try {
      const estado = await dono.get('/instagram').expect(200);
      expect((estado.body as EstadoInstagram).preco).toEqual({ incluso: false, porConta: 1000 });
      const semInstagram = (await dono.get('/conta/assinatura').expect(200)).body.precoPorMes;

      await dono.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(200);
      const ligado = espiao.mock.calls.at(-1)![1];
      expect(ligado.descricao).toContain('+ Instagram');
      const assinatura = (await dono.get('/conta/assinatura').expect(200)).body;
      expect(assinatura.instagram).toEqual({ contas: 1, incluso: false });
      expect(assinatura.precoPorMes).toBe(semInstagram + 1000);
      expect(ligado.valor).toBe(assinatura.precoPorMes);

      await dono.delete(`/instagram/${a.unidadeA}`).expect(200);
      const desligado = espiao.mock.calls.at(-1)![1];
      expect(desligado.valor).toBe(semInstagram);
      expect(desligado.descricao).not.toContain('Instagram');
    } finally {
      espiao.mockRestore();
      await naConta(prisma, a.contaId, (tx) =>
        tx.conta.update({
          where: { id: a.contaId },
          data: { plano: 'premium', asaasAssinaturaId: null },
        }),
      );
    }
  });
});
