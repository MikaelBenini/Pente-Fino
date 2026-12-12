// Postagens do Instagram (ADR 0026, I4): a rotina enxerga só o que está na fila de publicar, uma
// passada reserva cada postagem, e quem está sem conexão não publica.
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adiarPostagem,
  caminhoDaFotoInstagram,
  criarPrisma,
  fotoInstagramAssinada,
  naConta,
  postagensNaHora,
  registrarFalhaDaPostagem,
  registrarPublicada,
  reservarPostagem,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const CHAVE = Buffer.alloc(32, 3);
const conta = randomUUID();
const agora = new Date();
const min = (n: number) => new Date(agora.getTime() + n * 60_000);
let prisma: PrismaClient;
let unidadeId = '';

const criar = (status: string, quando: Date | null, fotos = 1) =>
  naConta(prisma, conta, async (tx) => {
    const p = await tx.instagramPostagem.create({
      data: { unidadeId, legenda: 'Oi', status, agendadaPara: quando, proximaEm: quando },
    });
    for (let ordem = 0; ordem < fotos; ordem++)
      await tx.instagramFoto.create({
        data: { postagemId: p.id, ordem, largura: 1080, altura: 1080 },
      });
    return p.id;
  });
const ver = (id: string) =>
  naConta(prisma, conta, (tx) => tx.instagramPostagem.findUniqueOrThrow({ where: { id } }));
const reservar = (id: string, quando = agora) => reservarPostagem(prisma, conta, id, CHAVE, quando);

beforeAll(async () => {
  prisma = criarPrisma();
  await naConta(prisma, conta, async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Postagens', status: 'ativa', plano: 'pro' },
    });
    unidadeId = (await tx.unidade.create({ data: { nome: 'Centro' } })).id;
    await tx.usuario.create({
      data: {
        nome: 'Dona',
        email: `${conta}@exemplo.test`,
        senhaHash: 'x',
        papeis: { create: { papel: 'dono' } },
      },
    });
    await tx.instagramConexao.create({
      data: {
        unidadeId,
        igUsuarioId: String(randomInt(1e9, 9e9)),
        usuario: 'postagens',
        tokenCifrado: 'x',
      },
    });
  });
});

afterAll(async () => {
  await naConta(prisma, conta, (tx) => tx.conta.delete({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('fila das postagens', () => {
  it('a rotina vê a agendada que chegou na hora, não a futura, o rascunho nem a publicada', async () => {
    const naHora = await criar('agendada', min(-1));
    const fora = [
      await criar('agendada', min(30)),
      await criar('rascunho', null),
      await criar('publicada', min(-5)),
    ];
    const ids = (await postagensNaHora(prisma, agora)).map((p) => p.id);
    expect(ids).toContain(naHora);
    for (const f of fora) expect(ids).not.toContain(f);
    // Fora da rotina e da conta, ninguém vê nada.
    expect(await prisma.instagramPostagem.count({ where: { id: naHora } })).toBe(0);
  });

  it('duas passadas ao mesmo tempo: só uma reserva; parada no meio, volta em 15 minutos', async () => {
    const id = await criar('agendada', min(-1), 2);
    const r = await Promise.all([reservar(id), reservar(id)]);
    const boa = r.filter((x) => x !== null);
    expect(boa).toHaveLength(1);
    expect(boa[0]).toMatchObject({ legenda: 'Oi', tentativas: 0, midiaId: null });
    expect((boa[0] as { fotos: string[] }).fotos).toHaveLength(2);
    expect(await reservar(id, min(10))).toBeNull();
    expect(await reservar(id, min(16))).not.toBeNull();
  });

  it('adiar, publicar e falhar mudam o estado; a falha avisa o dono uma vez', async () => {
    const id = await criar('agendada', min(-1));
    await reservar(id);
    await adiarPostagem(prisma, conta, id, {
      status: 'agendada',
      proximaEm: min(2),
      contarTentativa: true,
      erro: 'Espere',
    });
    expect(await ver(id)).toMatchObject({ status: 'agendada', tentativas: 1, erro: 'Espere' });
    await reservar(id, min(3));
    await registrarPublicada(prisma, conta, id, { publicacaoId: 'm', link: 'https://x' });
    expect(await ver(id)).toMatchObject({ status: 'publicada', proximaEm: null, erro: null });
    await registrarFalhaDaPostagem(prisma, conta, id, 'não vale mais');
    expect((await ver(id)).status).toBe('publicada');

    const outra = await criar('agendada', min(-1));
    await reservar(outra);
    await registrarFalhaDaPostagem(prisma, conta, outra, 'Foto recusada');
    expect(await ver(outra)).toMatchObject({ status: 'falhou', erro: 'Foto recusada' });
    const avisos = await naConta(prisma, conta, (tx) =>
      tx.aviso.findMany({ where: { tipo: 'instagram_postagem_falhou' } }),
    );
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.link).toBe('/instagram?aba=postagens');
  });

  it('conta desconectada: impedida, com o motivo', async () => {
    const id = await criar('agendada', min(-1));
    await naConta(prisma, conta, (tx) =>
      tx.instagramConexao.update({ where: { unidadeId }, data: { status: 'desconectado' } }),
    );
    expect(await reservar(id)).toEqual({ impedida: expect.stringContaining('desconectado') });
  });
});

describe('endereço assinado da foto', () => {
  const fotoId = randomUUID();
  const q = new URL(caminhoDaFotoInstagram(CHAVE, fotoId, agora), 'https://x').searchParams;
  const d = { fotoId, ate: q.get('ate')!, a: q.get('a')! };
  it('vale 24 horas, só para a foto e a chave certas', () => {
    expect(fotoInstagramAssinada(CHAVE, d, min(24 * 60 - 1))).toBe(true);
    expect(fotoInstagramAssinada(CHAVE, d, min(26 * 60))).toBe(false);
    expect(fotoInstagramAssinada(CHAVE, { ...d, fotoId: randomUUID() }, agora)).toBe(false);
    expect(fotoInstagramAssinada(CHAVE, { ...d, ate: String(+d.ate + 1) }, agora)).toBe(false);
    expect(fotoInstagramAssinada(Buffer.alloc(32, 4), d, agora)).toBe(false);
  });
});
