// Pedido do dono em 06/12/2026: conta "só consulta" (teste vencido, bloqueada, suspensa ou
// cancelada) não tem bot, mensagem automática nem IA; e a IA com os créditos da plataforma só
// responde com um saldo mínimo, para nunca gastar a chave da plataforma sem o cliente ter pago.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { SALDO_MINIMO_IA_MILESIMOS } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  criarPrisma,
  iaDisponivel,
  instanciaDaUnidade,
  naConta,
  prepararEnvio,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
let unidadeId = '';
let instancia = '';
const agora = new Date();
const naMinha = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

const mudar = (data: { status?: 'ativa' | 'suspensa'; testeAte?: Date | null }) =>
  naMinha((tx) => tx.conta.update({ where: { id: conta }, data }));

const pendente = (autorId: string | null = null) =>
  naMinha((tx) =>
    tx.mensagem.create({
      data: {
        unidadeId,
        telefone: '5511944440001',
        direcao: 'saida',
        texto: 'Lembrete do seu horário amanhã',
        status: 'pendente',
        autorId,
      },
    }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinha(async (tx) => {
    await tx.conta.create({
      data: {
        id: conta,
        nome: 'Barbearia Parada',
        plano: 'pro',
        ia: { modo: 'creditos', limiteMensalCentavos: 100_000 },
      },
    });
    const u = await tx.unidade.create({ data: { nome: 'Centro' } });
    unidadeId = u.id;
    instancia = instanciaDaUnidade(u.id);
    await tx.botConexao.create({ data: { unidadeId, instancia, status: 'conectado' } });
    // O cliente já escreveu: o lembrete só é descartado por causa da conta.
    await tx.mensagem.create({
      data: {
        unidadeId,
        telefone: '5511944440001',
        direcao: 'entrada',
        texto: 'oi',
        status: 'recebida',
      },
    });
  });
});

afterAll(async () => {
  await naMinha((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('conta só para consulta', () => {
  it('teste vencido: o bot não responde e a IA não entra', async () => {
    await mudar({ testeAte: new Date(agora.getTime() - 86_400_000) });
    const r = await atenderMensagem(
      prisma,
      {
        tipo: 'mensagem',
        instancia,
        idExterno: randomUUID(),
        telefone: '5511944440002',
        nome: null,
        texto: 'oi',
        recebidaEm: agora.toISOString(),
      },
      { appUrl: '' },
    );
    expect(r.tipo).toBe('sem_bot');
    expect(await naMinha((tx) => iaDisponivel(tx, agora))).toEqual({
      pode: false,
      motivo: 'conta_parada',
    });
  });

  it('suspensa: mensagem automática é descartada; a escrita pela equipe sai', async () => {
    await mudar({ status: 'suspensa' });
    const auto = await pendente();
    expect(await prepararEnvio(prisma, conta, auto.id)).toEqual({ tipo: 'pular' });
    const depois = await naMinha((tx) => tx.mensagem.findUniqueOrThrow({ where: { id: auto.id } }));
    expect(depois.status).toBe('descartada');
    const autor = await naMinha((tx) =>
      tx.usuario.create({
        data: { nome: 'Dono', email: `dono-${conta.slice(0, 8)}@teste.dev` },
      }),
    );
    const daEquipe = await pendente(autor.id);
    expect((await prepararEnvio(prisma, conta, daEquipe.id)).tipo).not.toBe('pular');
  });

  it('créditos: abaixo do saldo mínimo a IA não responde; com o mínimo, responde', async () => {
    await mudar({ status: 'ativa', testeAte: null });
    await naMinha((tx) =>
      tx.creditoIa.create({
        data: { tipo: 'compra', valorMilesimos: SALDO_MINIMO_IA_MILESIMOS - 1, descricao: 'Teste' },
      }),
    );
    expect(await naMinha((tx) => iaDisponivel(tx, agora))).toEqual({
      pode: false,
      motivo: 'sem_saldo',
    });
    await naMinha((tx) =>
      tx.creditoIa.create({ data: { tipo: 'compra', valorMilesimos: 1, descricao: 'Teste' } }),
    );
    expect((await naMinha((tx) => iaDisponivel(tx, agora))).pode).toBe(true);
  });
});
