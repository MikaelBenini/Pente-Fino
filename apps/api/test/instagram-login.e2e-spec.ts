// ADR 0026, I5: conectar pelo login da Meta (o estado só vale para quem começou) e o pedido de
// exclusão de dados assinado.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma } from '@pente-fino/db';
import type { EstadoInstagram, PedidoExclusaoPublico } from '@pente-fino/shared';
import { createHmac, randomInt } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let intruso: Cliente;
const novoId = () => String(randomInt(1e9, 9e9));
const token = (usuario: string, id = novoId()) => `token-${id}-${usuario}`;

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  intruso = await como(app, b.emails.dono);
});
afterAll(async () => {
  await a.remover();
  await b.remover();
  await app.close();
});

const comecar = async (unidade: string, c = dono) => {
  const r = await c.post(`/instagram/${unidade}/entrar`).expect(200);
  const u = new URL((r.body as { url: string }).url);
  expect(u.pathname).toBe('/instagram/retorno');
  return u.searchParams.get('state')!;
};
const voltar = (codigo: string, estado: string, c = dono) =>
  c.post('/instagram/retorno').send({ codigo, estado });
const conectada = async (unidade: string) =>
  ((await dono.get('/instagram').expect(200)).body as EstadoInstagram).unidades.find(
    (u) => u.unidadeId === unidade,
  )?.conectada?.usuario;

describe('conectar com o Instagram', () => {
  it('só o dono começa, e só na unidade da conta dele', async () => {
    const gestor = await como(app, a.emails.gestor);
    await gestor.post(`/instagram/${a.unidadeA}/entrar`).expect(403);
    await intruso.post(`/instagram/${a.unidadeA}/entrar`).expect(404);
  });

  it('uma conta liberada: conecta direto', async () => {
    const r = await voltar(token('um'), await comecar(a.unidadeA)).expect(200);
    expect(r.body).toEqual({ tipo: 'conectado', usuario: 'um' });
    expect(await conectada(a.unidadeA)).toBe('um');
  });

  it('estado de outra pessoa, mexido ou código recusado: não conecta', async () => {
    const estado = await comecar(a.unidadeB);
    await voltar(token('x'), estado, intruso).expect(400);
    // Sempre outra letra: em 1 de 64 vezes o estado já começa com A e nada mudaria.
    const mexido = `${estado.startsWith('A') ? 'B' : 'A'}${estado.slice(1)}`;
    await voltar(token('x'), mexido).expect(400);
    await voltar('codigo-ruim', estado).expect(400);
    expect(await conectada(a.unidadeB)).toBeUndefined();
  });

  it('duas contas liberadas: pergunta qual, sem devolver o token', async () => {
    const ids = [novoId(), novoId()];
    const codigo = `${token('dois', ids[0])}+${token('tres', ids[1])}`;
    const r = await voltar(codigo, await comecar(a.unidadeB)).expect(200);
    expect(r.body).toEqual({
      tipo: 'escolher',
      contas: [
        { id: ids[0], usuario: 'dois' },
        { id: ids[1], usuario: 'tres' },
      ],
    });
    await dono.post('/instagram/retorno/escolha').send({ contaIg: 'outra' }).expect(400);
    await intruso.post('/instagram/retorno/escolha').send({ contaIg: ids[1] }).expect(400);
    await dono.post('/instagram/retorno/escolha').send({ contaIg: ids[1] }).expect(200);
    expect(await conectada(a.unidadeB)).toBe('tres');
    // A escolha vale uma vez.
    await dono.post('/instagram/retorno/escolha').send({ contaIg: ids[0] }).expect(400);
  });
});

describe('exclusão de dados pedida pela Meta', () => {
  const pedido = (segredo = process.env.INSTAGRAM_APP_SECRET!) => {
    const c = Buffer.from(JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: novoId() })).toString(
      'base64url',
    );
    return `${createHmac('sha256', segredo).update(c).digest('base64url')}.${c}`;
  };
  const mandar = (signed_request: string) =>
    request(app.getHttpServer())
      .post('/webhooks/instagram/exclusao')
      .type('form')
      .send({ signed_request });

  it('assinado: devolve o código e o endereço, e a página pública mostra o andamento', async () => {
    const r = await mandar(pedido()).expect(200);
    const { url, confirmation_code: codigo } = r.body as Record<string, string>;
    expect(url).toContain(`/exclusao-instagram?codigo=${codigo}`);
    const p = await request(app.getHttpServer())
      .get(`/publico/exclusao-instagram/${codigo}`)
      .expect(200);
    expect(p.body as PedidoExclusaoPublico).toMatchObject({ codigo, concluidoEm: null });
    const prisma = criarPrisma();
    await prisma.pedidoExclusaoInstagram.deleteMany({ where: { codigo } });
    await prisma.$disconnect();
  });

  it('assinatura errada: 401; código que não existe: 404', async () => {
    await mandar(pedido('outro-segredo-qualquer')).expect(401);
    await request(app.getHttpServer())
      .get('/publico/exclusao-instagram/AAAAAAAAAAAAAAAAAAAA')
      .expect(404);
  });
});
