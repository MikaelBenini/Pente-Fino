// Pedido de exclusão de dados da Meta (ADR 0026, I5): apaga o Direct da pessoa em todas as contas,
// sem tocar no WhatsApp nem em outra pessoa, e guarda só o código e as datas.
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { contatoInstagram } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  abrirPedidoDeExclusao,
  concluirPedidosDeExclusao,
  criarPrisma,
  naConta,
  pedidoDeExclusao,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const contas = [randomUUID(), randomUUID()];
const pessoa = String(randomInt(1e9, 9e9));
const outra = String(randomInt(1e9, 9e9));
const ig = String(randomInt(1e9, 9e9));
let prisma: PrismaClient;
const codigos: string[] = [];

const concluir = () =>
  concluirPedidosDeExclusao(prisma, { tokenVazio: () => 'vazio', avisar: async () => undefined });
const mensagens = (conta: string) =>
  naConta(prisma, conta, async (tx) =>
    (await tx.mensagem.findMany({ orderBy: { telefone: 'asc' } })).map((m) => m.telefone),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  for (const [i, id] of contas.entries())
    await naConta(prisma, id, async (tx) => {
      await tx.conta.create({ data: { id, nome: `Exclusão ${i}`, status: 'ativa', plano: 'pro' } });
      const unidadeId = (await tx.unidade.create({ data: { nome: 'Centro' } })).id;
      for (const contato of [pessoa, outra]) {
        const telefone = contatoInstagram(contato);
        await tx.botSessao.create({
          data: { unidadeId, telefone, canal: 'instagram', sessao: {} },
        });
        await tx.mensagem.create({
          data: {
            unidadeId,
            telefone,
            canal: 'instagram',
            direcao: 'entrada',
            texto: 'oi',
            status: 'recebida',
          },
        });
      }
      if (i === 0)
        await tx.instagramConexao.create({
          data: { unidadeId, igUsuarioId: ig, usuario: 'exclusao', tokenCifrado: 'token' },
        });
    });
});

afterAll(async () => {
  for (const id of contas) await naConta(prisma, id, (tx) => tx.conta.delete({ where: { id } }));
  await prisma.pedidoExclusaoInstagram.deleteMany({ where: { codigo: { in: codigos } } });
  await prisma.$disconnect();
});

describe('exclusão pedida pela Meta', () => {
  it('a pessoa some de todas as contas; a outra fica; o id dela sai do pedido', async () => {
    const codigo = await abrirPedidoDeExclusao(prisma, pessoa);
    codigos.push(codigo);
    expect(codigo).toMatch(/^[A-Z0-9]{20}$/);
    expect(await abrirPedidoDeExclusao(prisma, pessoa)).toBe(codigo);
    expect((await pedidoDeExclusao(prisma, codigo))?.concluidoEm).toBeNull();
    expect(await concluir()).toBeGreaterThanOrEqual(1);
    for (const c of contas) expect(await mensagens(c)).toEqual([contatoInstagram(outra)]);
    expect(await pedidoDeExclusao(prisma, codigo)).toMatchObject({
      encontrou: true,
      concluidoEm: expect.any(String),
    });
    expect(await prisma.pedidoExclusaoInstagram.findUnique({ where: { codigo } })).toMatchObject({
      metaId: null,
    });
  });

  it('id de uma conta conectada: apaga o token e desconecta', async () => {
    codigos.push(await abrirPedidoDeExclusao(prisma, ig));
    await concluir();
    const c = await naConta(prisma, contas[0]!, (tx) => tx.instagramConexao.findFirstOrThrow());
    expect(c).toMatchObject({ status: 'desconectado', tokenCifrado: 'vazio' });
  });

  it('nada encontrado: conclui dizendo que não havia dados', async () => {
    const codigo = await abrirPedidoDeExclusao(prisma, String(randomInt(1e9, 9e9)));
    codigos.push(codigo);
    await concluir();
    expect(await pedidoDeExclusao(prisma, codigo)).toMatchObject({ encontrou: false });
  });
});
