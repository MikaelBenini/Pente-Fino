// Fase 1d (E3): fotos de antes e depois, cifradas fora do banco, com a mesma permissão da ficha e
// a abertura registrada; apagar os dados do cliente apaga os arquivos.
import type { INestApplication } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { FotoClienteResumo } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let barbeiro: Cliente;
let clienteId = '';
let fotoId = '';
let imagem = '';
const pasta = join(resolve(process.env.FOTOS_DIR ?? '.dados/fotos'), 'privadas');

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  barbeiro = await como(app, a.emails.barbeiro);
  clienteId = (
    await recepcao.post('/clientes', { nome: 'Cliente Foto', telefone: '11977006001' }).expect(201)
  ).body.id;
  // Imagem vermelha 40x30 com um texto na descrição (dado da câmera, que não pode ficar).
  imagem = (
    await sharp({ create: { width: 40, height: 30, channels: 3, background: '#c00' } })
      .withMetadata({ exif: { IFD0: { ImageDescription: 'segredo-da-camera' } } })
      .jpeg()
      .toBuffer()
  ).toString('base64');
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('fotos de antes e depois', () => {
  it('só com a função ligada; quem atende envia, refeita e cifrada no disco', async () => {
    await dono.put('/conta/funcoes', { funcoes: [] }).expect(200);
    const corpo = { tipo: 'image/jpeg', dados: imagem, momento: 'antes', legenda: 'Rosto' };
    await barbeiro.post(`/fotos-cliente/cliente/${clienteId}`, corpo).expect(400);
    await dono.put('/conta/funcoes', { funcoes: ['fotos'] }).expect(200);
    fotoId = (await barbeiro.post(`/fotos-cliente/cliente/${clienteId}`, corpo).expect(201)).body
      .id;
    const arquivos = (await readdir(pasta)).filter((f) => f.startsWith(fotoId));
    expect(arquivos.sort()).toEqual([`${fotoId}-1600.bin`, `${fotoId}-640.bin`]);
    const bruto = await readFile(join(pasta, `${fotoId}-1600.bin`));
    // Cifrado: nem o cabeçalho WebP ("RIFF") aparece.
    expect(bruto.subarray(0, 4).toString()).not.toBe('RIFF');
  });

  it('ver exige a permissão; a foto grande fica registrada e sai sem os dados da câmera', async () => {
    const lista = (await recepcao.get(`/fotos-cliente/cliente/${clienteId}`).expect(200)).body as {
      fotos: FotoClienteResumo[];
      podeVer: boolean;
    };
    expect(lista).toMatchObject({ podeVer: false, fotos: [{ id: fotoId, momento: 'antes' }] });
    await recepcao.get(`/fotos-cliente/${fotoId}/1600`).expect(403);
    await dono.get(`/fotos-cliente/${fotoId}/999`).expect(400);
    const r = await dono
      .get(`/fotos-cliente/${fotoId}/1600`)
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (c: Buffer) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200);
    expect(r.headers['content-type']).toContain('image/webp');
    expect(r.headers['cache-control']).toContain('no-store');
    const foto = r.body as Buffer;
    expect(foto.subarray(0, 4).toString()).toBe('RIFF');
    expect(foto.includes(Buffer.from('segredo-da-camera'))).toBe(false);
    const leituras = (await dono.get(`/fichas/leituras/cliente/${clienteId}`).expect(200)).body as {
      acao: string;
    }[];
    expect(leituras.map((l) => l.acao)).toEqual(['ver_foto']);
  });

  it('apagar os dados do cliente apaga as fotos e os arquivos', async () => {
    const r = (
      await dono
        .post(`/clientes/${clienteId}/anonimizar`, {
          confirmacao: 'Cliente Foto',
          motivo: 'Pedido do cliente',
        })
        .expect(200)
    ).body as { fotos: number };
    expect(r.fotos).toBe(1);
    expect((await readdir(pasta)).filter((f) => f.startsWith(fotoId))).toEqual([]);
  });
});
