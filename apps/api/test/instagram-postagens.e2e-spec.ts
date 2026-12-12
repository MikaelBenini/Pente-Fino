// ADR 0026, I4: rascunho, publicar agora e agendar; a foto só abre com o endereço assinado.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import type { FotoPostagem, PostagensInstagram } from '@pente-fino/shared';
import { randomInt } from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { Filas } from '../src/filas/filas.module.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
let prisma: PrismaClient;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let recepcao: Cliente;
let intruso: Cliente;

const imagem = async (width: number, height: number) => ({
  tipo: 'image/jpeg',
  dados: (
    await sharp({ create: { width, height, channels: 3, background: '#335577' } })
      .jpeg()
      .toBuffer()
  ).toString('base64'),
});
const enviar = async (c: Cliente, l = 900, h = 1600) =>
  (
    await c
      .post('/instagram/postagens/fotos')
      .send(await imagem(l, h))
      .expect(201)
  ).body as FotoPostagem;
const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const lista = async (c = dono) =>
  (await c.get('/instagram/postagens').expect(200)).body as PostagensInstagram;
const baixar = (url: string) => {
  const u = new URL(url, 'http://x');
  return request(app.getHttpServer()).get(
    `/publico/instagram/${u.pathname.split('/').pop()}${u.search}`,
  );
};

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  recepcao = await como(app, a.emails.recepcao);
  intruso = await como(app, b.emails.dono);
  prisma = criarPrisma();
  await dono
    .put(`/instagram/${a.unidadeA}`)
    .send({ token: `token-${randomInt(1e9, 9e9)}-studio.centro` })
    .expect(200);
});

afterAll(async () => {
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('fotos', () => {
  it('a foto em pé do celular vira JPEG 4:5 e só abre com a assinatura', async () => {
    const f = await enviar(dono);
    expect(f.largura / f.altura).toBeCloseTo(0.8, 2);
    const r = await baixar(f.url).expect(200);
    expect(r.headers['content-type']).toBe('image/jpeg');
    expect((await sharp(r.body as Buffer).metadata()).format).toBe('jpeg');
    // Troca a primeira letra por outra diferente (a assinatura pode já começar com a que se põe).
    const adulterada = f.url.replace(/a=(.)/, (_, c: string) => `a=${c === 'A' ? 'B' : 'A'}`);
    await baixar(adulterada).expect(404);
    await request(app.getHttpServer()).get(`/publico/instagram/ig-${f.id}.jpg`).expect(404);
  });

  it('recusa o que não é imagem e a pequena demais', async () => {
    const lixo = { tipo: 'image/jpeg', dados: Buffer.from('nada').toString('base64') };
    await dono.post('/instagram/postagens/fotos').send(lixo).expect(400);
    await dono
      .post('/instagram/postagens/fotos')
      .send(await imagem(200, 200))
      .expect(400);
  });
});

describe('postagens', () => {
  const corpo = (o: object) => ({ unidadeId: a.unidadeA, legenda: 'Corte novo', fotos: [], ...o });

  it('dono e gestor publicam; a recepção não', async () => {
    await recepcao.get('/instagram/postagens').expect(403);
    expect((await lista(gestor)).contas.map((c) => c.usuario)).toContain('studio.centro');
  });

  it('rascunho → agendar → mudar a ordem das fotos → apagar', async () => {
    const [f1, f2] = [await enviar(dono), await enviar(dono, 1000, 1000)];
    let r = (
      await dono
        .post('/instagram/postagens')
        .send(corpo({ acao: 'rascunho', fotos: [f1.id, f2.id] }))
        .expect(201)
    ).body as PostagensInstagram;
    const p = r.postagens.find((x) => x.fotos[0]?.id === f1.id)!;
    expect(p.status).toBe('rascunho');
    const quando = daqui(60);
    r = (
      await dono
        .put(`/instagram/postagens/${p.id}`)
        .send(corpo({ acao: 'agendar', agendadaPara: quando, fotos: [f2.id, f1.id] }))
        .expect(200)
    ).body as PostagensInstagram;
    const nova = r.postagens.find((x) => x.id === p.id)!;
    expect(nova).toMatchObject({ status: 'agendada', agendadaPara: quando });
    expect(nova.fotos.map((f) => f.id)).toEqual([f2.id, f1.id]);
    await dono.delete(`/instagram/postagens/${p.id}`).expect(200);
    expect((await lista()).postagens.some((x) => x.id === p.id)).toBe(false);
    await baixar(f1.url).expect(404);
  });

  it('publicar agora vai para a fila; em cima da hora, sem foto ou sem conexão, não', async () => {
    const f = await enviar(dono);
    const add = vi.spyOn(app.get(Filas).instagramPostagens, 'add');
    await dono
      .post('/instagram/postagens')
      .send(corpo({ acao: 'agora', fotos: [f.id] }))
      .expect(201);
    expect(add).toHaveBeenCalledOnce();
    add.mockRestore();
    await dono
      .post('/instagram/postagens')
      .send(corpo({ acao: 'agora' }))
      .expect(400);
    const outra = await enviar(dono);
    const recusas = [
      corpo({ acao: 'agendar', agendadaPara: daqui(5), fotos: [outra.id] }),
      corpo({ acao: 'agora', fotos: [f.id] }), // já é de outra postagem
      corpo({ acao: 'agora', fotos: [outra.id], unidadeId: a.unidadeB }),
    ];
    for (const c of recusas) await dono.post('/instagram/postagens').send(c).expect(400);
  });

  it('a que está saindo não muda nem é apagada', async () => {
    const f = await enviar(dono);
    const r = (
      await dono
        .post('/instagram/postagens')
        .send(corpo({ acao: 'agendar', agendadaPara: daqui(60), fotos: [f.id] }))
        .expect(201)
    ).body as PostagensInstagram;
    const id = r.postagens.find((x) => x.fotos[0]?.id === f.id)!.id;
    await naConta(prisma, a.contaId, (tx) =>
      tx.instagramPostagem.update({ where: { id }, data: { status: 'publicando' } }),
    );
    await dono.delete(`/instagram/postagens/${id}`).expect(409);
    await dono
      .put(`/instagram/postagens/${id}`)
      .send(corpo({ acao: 'rascunho', fotos: [f.id] }))
      .expect(409);
  });

  it('outra conta não vê, não muda, não apaga e não usa a foto', async () => {
    const f = await enviar(dono);
    const r = (
      await dono
        .post('/instagram/postagens')
        .send(corpo({ acao: 'agendar', agendadaPara: daqui(90), fotos: [f.id] }))
        .expect(201)
    ).body as PostagensInstagram;
    const id = r.postagens.find((x) => x.fotos[0]?.id === f.id)!.id;
    expect((await lista(intruso)).postagens).toEqual([]);
    await intruso.delete(`/instagram/postagens/${id}`).expect(404);
    await intruso
      .post('/instagram/postagens')
      .send({ unidadeId: b.unidadeA, legenda: '', acao: 'rascunho', fotos: [f.id] })
      .expect(400);
  });

  it('desconectar o Instagram: a agendada vira rascunho', async () => {
    await dono.delete(`/instagram/${a.unidadeA}`).expect(200);
    const l = await lista();
    expect(l.postagens.some((p) => p.status === 'agendada')).toBe(false);
    expect(l.postagens.find((p) => p.status === 'rascunho')?.erro).toContain('desconectado');
  });
});
