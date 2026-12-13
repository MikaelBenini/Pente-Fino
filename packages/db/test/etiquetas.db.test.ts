// Etiquetas de cliente (ADR 0028): o bot só para quem tem a etiqueta e o fluxo de cada uma.
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { EventoWhatsapp } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  criarPrisma,
  instanciaDaUnidade,
  lerMenu,
  menuPublicado,
  naConta,
  registrarMensagemPropria,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
const outra = randomUUID();
let unidadeId = '';
let etiquetaId = '';
let clienteId = '';
const agora = new Date();
const fone = () => `55119${randomInt(10_000_000, 99_999_999)}`;
const cadastrado = fone();
const pessoal = fone();
const na = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const chega = (texto: string, telefone: string) =>
  atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia: instanciaDaUnidade(unidadeId),
      idExterno: randomUUID(),
      telefone,
      nome: 'Tia Lúcia',
      texto,
      recebidaEm: agora.toISOString(),
    } satisfies Extract<EventoWhatsapp, { tipo: 'mensagem' }>,
    { appUrl: 'http://app.teste', agora },
  );
const mensagensDe = (telefone: string) =>
  na((tx) => tx.mensagem.findMany({ where: { telefone }, orderBy: { criadoEm: 'asc' } }));
const sessaoDe = (telefone: string) =>
  na((tx) => tx.botSessao.findFirst({ where: { unidadeId, telefone } }));

beforeAll(async () => {
  prisma = criarPrisma();
  await na(async (tx) => {
    await tx.conta.create({ data: { id: conta, nome: 'Navalha', status: 'ativa', plano: 'pro' } });
    const e = await tx.etiqueta.create({ data: { nome: 'Cliente' } });
    etiquetaId = e.id;
    const u = await tx.unidade.create({ data: { nome: 'Centro', botEtiquetaId: e.id } });
    unidadeId = u.id;
    await tx.botConexao.create({
      data: { unidadeId, instancia: instanciaDaUnidade(u.id), status: 'conectado' },
    });
    clienteId = (await tx.cliente.create({ data: { nome: 'Maria Souza', telefone: cadastrado } }))
      .id;
  });
  await naConta(prisma, outra, (tx) =>
    tx.conta.create({ data: { id: outra, nome: 'Outra', status: 'ativa' } }),
  );
});

afterAll(async () => {
  // Apagar a conta leva unidade, etiqueta e menus juntos, mesmo com a etiqueta em uso.
  for (const id of [conta, outra])
    await naConta(prisma, id, (tx) => tx.conta.deleteMany({ where: { id } }));
  expect(await na((tx) => tx.etiqueta.count())).toBe(0);
  await prisma.$disconnect();
});

describe('bot só para quem tem a etiqueta', () => {
  it('quem não está em Clientes: não vira cliente e a mensagem não é guardada', async () => {
    expect(await chega('Oi, meu filho, vem almoçar?', pessoal)).toEqual({ tipo: 'sem_etiqueta' });
    expect(await mensagensDe(pessoal)).toEqual([]);
    expect(await na((tx) => tx.cliente.count())).toBe(1);
    const s = await sessaoDe(pessoal);
    expect(s).toMatchObject({ contatoNome: 'Tia Lúcia', clienteId: null, atendenteDesde: null });
    expect(JSON.stringify(s)).not.toContain('almoçar');
  });

  it('o que o dono escreve para esse contato pelo celular também não é guardado', async () => {
    const r = await registrarMensagemPropria(prisma, {
      tipo: 'propria',
      instancia: instanciaDaUnidade(unidadeId),
      idExterno: randomUUID(),
      telefone: pessoal,
      texto: 'Vou sim, tia!',
      recebidaEm: agora.toISOString(),
    });
    expect(r).toBe('sem_etiqueta');
    expect(await mensagensDe(pessoal)).toEqual([]);
  });

  it('cliente sem a etiqueta: a mensagem fica para a equipe e o bot não responde', async () => {
    expect((await chega('oi', cadastrado)).tipo).toBe('sem_etiqueta');
    expect((await mensagensDe(cadastrado)).map((m) => m.direcao)).toEqual(['entrada']);
    expect(await sessaoDe(cadastrado)).toMatchObject({ clienteId, atendenteDesde: null });
  });

  it('SAIR vale mesmo sem a etiqueta', async () => {
    const r = await chega('SAIR', cadastrado);
    expect(r).toMatchObject({ tipo: 'respondida', consentimento: false });
  });

  it('com a etiqueta, o bot responde', async () => {
    await na((tx) => tx.clienteEtiqueta.create({ data: { clienteId, etiquetaId } }));
    const r = await chega('oi', cadastrado);
    expect(r.tipo === 'respondida' && r.saidas.length).toBeGreaterThan(0);
  });

  it('o banco recusa apagar a etiqueta que limita o bot (senão ele responderia a todos)', async () => {
    await expect(na((tx) => tx.etiqueta.delete({ where: { id: etiquetaId } }))).rejects.toThrow();
  });
});

describe('fluxo da etiqueta', () => {
  const doFluxo = async (id: string | null) =>
    lerMenu((await na((tx) => menuPublicado(tx, unidadeId, 'whatsapp', id))).menu).menu.texto;

  it('quem tem a etiqueta recebe o fluxo dela, até por cima do menu da unidade', async () => {
    const menu = structuredClone(lerMenu((await na((tx) => menuPublicado(tx))).menu));
    const com = (texto: string) => ({ ...menu, menu: { ...menu.menu, texto } }) as object;
    const comum = menu.menu.texto;
    await na((tx) =>
      tx.botMenu.create({ data: { status: 'rascunho', etiquetaId, menu: com('Olá, VIP!') } }),
    );
    expect(await doFluxo(clienteId)).toBe(comum); // rascunho não vale
    await na(async (tx) => {
      await tx.botMenu.updateMany({ where: { etiquetaId }, data: { status: 'publicado' } });
      await tx.botMenu.create({
        data: { status: 'publicado', unidadeId, menu: com('Menu do Centro') },
      });
    });
    expect(await doFluxo(clienteId)).toBe('Olá, VIP!');
    expect(await doFluxo(null)).toBe('Menu do Centro');
    // O padrão da conta continua o de antes (a busca dele ignora os fluxos de etiqueta).
    expect(lerMenu((await na((tx) => menuPublicado(tx))).menu).menu.texto).toBe(comum);
    const r = await chega('menu', cadastrado);
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    const saidas = (await mensagensDe(cadastrado)).filter((m) => r.saidas.includes(m.id));
    expect(saidas.map((m) => m.texto).join('\n')).toContain('Olá, VIP!');
  });

  it('o banco recusa fluxo de etiqueta por unidade ou no Instagram', async () => {
    for (const extra of [{ unidadeId }, { canal: 'instagram' }])
      await expect(
        na((tx) =>
          tx.botMenu.create({ data: { status: 'arquivado', menu: {}, etiquetaId, ...extra } }),
        ),
      ).rejects.toThrow();
  });
});

it('nome repetido (sem diferenciar maiúsculas) é recusado, e outra conta não enxerga', async () => {
  await expect(na((tx) => tx.etiqueta.create({ data: { nome: 'CLIENTE' } }))).rejects.toThrow();
  const deFora = await naConta(prisma, outra, async (tx) => [
    await tx.etiqueta.count(),
    await tx.clienteEtiqueta.count(),
  ]);
  expect(deFora).toEqual([0, 0]);
});
