// Foto do item no bot (ADR 0024, 07/12/2026): o dono põe a foto no serviço; a API guarda os WebP
// do site e uma cópia JPEG (<id>-wa.jpg) que o worker manda no WhatsApp; o dono liga e desliga.
import type { INestApplication } from '@nestjs/common';
import type { EstadoBot, ServicoDetalhe } from '@pente-fino/shared';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

const pasta = resolve(process.env.FOTOS_DIR ?? '.dados/fotos');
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
    await sharp({ create: { width: 64, height: 64, channels: 3, background: '#a70' } })
      .png()
      .toBuffer()
  ).toString('base64');
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('foto do item', () => {
  it('só o dono envia; grava o JPEG do WhatsApp; trocar apaga a antiga; tirar limpa', async () => {
    const s = (
      await dono
        .post('/servicos', {
          nome: 'Progressiva',
          duracaoMin: 90,
          custoProduto: 0,
          ehExtra: false,
          pesoAtendimento: 1,
        })
        .expect(201)
    ).body as ServicoDetalhe;
    expect(s.fotoUrl).toBeNull();
    const corpo = { tipo: 'image/png', dados: imagem };
    await recepcao.post(`/servicos/${s.id}/foto`, corpo).expect(403);

    const com = (await dono.post(`/servicos/${s.id}/foto`, corpo).expect(200))
      .body as ServicoDetalhe;
    expect(com.fotoUrl).toMatch(/^\/f\/[0-9a-f-]{36}-640\.webp$/);
    const id1 = /([0-9a-f-]{36})/.exec(com.fotoUrl!)![1]!;
    expect(existsSync(join(pasta, `${id1}-wa.jpg`))).toBe(true);
    const lista = (await recepcao.get('/servicos').expect(200)).body as ServicoDetalhe[];
    expect(lista.find((x) => x.id === s.id)?.fotoUrl).toBe(com.fotoUrl);

    const troca = (await dono.post(`/servicos/${s.id}/foto`, corpo).expect(200))
      .body as ServicoDetalhe;
    expect(troca.fotoUrl).not.toBe(com.fotoUrl);
    expect(existsSync(join(pasta, `${id1}-wa.jpg`))).toBe(false);

    const id2 = /([0-9a-f-]{36})/.exec(troca.fotoUrl!)![1]!;
    await dono.delete(`/servicos/${s.id}/foto`).expect(204);
    expect(existsSync(join(pasta, `${id2}-wa.jpg`))).toBe(false);
    const depois = (await dono.get('/servicos').expect(200)).body as ServicoDetalhe[];
    expect(depois.find((x) => x.id === s.id)?.fotoUrl).toBeNull();
  });

  it('ligado por padrão; só o dono desliga', async () => {
    expect(((await dono.get('/bot').expect(200)).body as EstadoBot).fotosAtivas).toBe(true);
    await recepcao.put('/bot/fotos', { ativa: false }).expect(403);
    await dono.put('/bot/fotos', { ativa: false }).expect(200);
    expect(((await dono.get('/bot').expect(200)).body as EstadoBot).fotosAtivas).toBe(false);
  });
});
