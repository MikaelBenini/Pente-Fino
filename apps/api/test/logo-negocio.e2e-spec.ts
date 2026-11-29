// Fase 2 (pedido do dono em 29/11/2026): a logo do negócio no topo do menu.
import type { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import type { UsuarioSessao } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let imagem = '';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  imagem = (
    await sharp({ create: { width: 64, height: 64, channels: 3, background: '#0a7' } })
      .png()
      .toBuffer()
  ).toString('base64');
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('logo do negócio', () => {
  it('só o dono envia; a sessão passa a trazer a logo; tirar volta a nada', async () => {
    await recepcao.post('/conta/logo', { tipo: 'image/png', dados: imagem }).expect(403);
    const { logoUrl } = (
      await dono.post('/conta/logo', { tipo: 'image/png', dados: imagem }).expect(200)
    ).body as { logoUrl: string };
    expect(logoUrl).toMatch(/^\/f\/[0-9a-f-]{36}-640\.webp$/);
    const eu = (await recepcao.get('/auth/eu').expect(200)).body as UsuarioSessao;
    expect(eu.logoConta).toBe(logoUrl);
    await dono.delete('/conta/logo').expect(204);
    expect(((await dono.get('/auth/eu').expect(200)).body as UsuarioSessao).logoConta).toBeNull();
  });
});
