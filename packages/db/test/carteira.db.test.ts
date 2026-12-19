import { LINHA_PRINCIPAL } from '@pente-fino/shared';
// Carteira de clientes (ADR 0040): com a divisão ligada, quem pede a equipe vai para uma pessoa
// só. O cliente escolhe pelo número (ou pelo nome), o rodízio reparte, e quem volta cai com a
// mesma pessoa. A pessoa recebe o aviso "conversa_sua".
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  criarPrisma,
  instanciaDaUnidade,
  naConta,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
let unidadeId = '';
let instancia = '';
let anaId = '';
let brunoId = '';
const agora = new Date('2026-12-01T15:00:00Z');
const naMinhaConta = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

async function fala(telefone: string, texto: string, quando = agora) {
  const r = await atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia,
      idExterno: randomUUID(),
      telefone,
      nome: 'Cliente Teste',
      texto,
      recebidaEm: quando.toISOString(),
    },
    { appUrl: 'http://app.teste', agora: quando },
  );
  if (r.tipo !== 'respondida') return `(${r.tipo})`;
  const ms = await naMinhaConta((tx) =>
    tx.mensagem.findMany({ where: { id: { in: r.saidas } }, orderBy: { criadoEm: 'asc' } }),
  );
  return r.saidas.map((id) => ms.find((m) => m.id === id)!.texto).join('\n---\n');
}

const sessao = (telefone: string) =>
  naMinhaConta((tx) =>
    tx.botSessao.findUniqueOrThrow({
      where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone } },
    }),
  );

const dividir = (novos: 'cliente_escolhe' | 'rodizio' | 'distribuir') =>
  naMinhaConta((tx) =>
    tx.conta.update({ where: { id: conta }, data: { carteira: { ligada: true, novos } } }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinhaConta(async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Loja Teste', status: 'ativa', plano: 'pro' },
    });
    const u = await tx.unidade.create({
      data: { nome: 'Unidade principal', diasTrabalho: [0, 1, 2, 3, 4, 5, 6] },
    });
    unidadeId = u.id;
    instancia = instanciaDaUnidade(u.id);
    await tx.botConexao.create({ data: { unidadeId, instancia, status: 'conectado' } });
    const ana = await tx.usuario.create({
      data: { nome: 'Ana Lima', email: `ana-${conta}@teste.dev`, atendeConversas: true },
    });
    const bruno = await tx.usuario.create({
      data: { nome: 'Bruno Reis', email: `bruno-${conta}@teste.dev`, atendeConversas: true },
    });
    // Não atende conversas: nunca entra na lista.
    const caio = await tx.usuario.create({
      data: { nome: 'Caio Souza', email: `caio-${conta}@teste.dev` },
    });
    anaId = ana.id;
    brunoId = bruno.id;
    await tx.papelUsuario.createMany({
      data: [
        { usuarioId: ana.id, papel: 'recepcao', unidadeId },
        { usuarioId: bruno.id, papel: 'profissional', unidadeId },
        { usuarioId: caio.id, papel: 'recepcao', unidadeId },
      ],
    });
  });
});

afterAll(async () => {
  await naMinhaConta((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('carteira de clientes (ADR 0040)', () => {
  it('desligada: ATENDENTE vai para a equipe, sem responsável', async () => {
    const tel = '5544999770001';
    await fala(tel, 'oi');
    expect(await fala(tel, 'ATENDENTE')).toContain('mande MENU');
    expect((await sessao(tel)).responsavelId).toBeNull();
  });

  it('cliente escolhe: pergunta com quem falar, "2" passa para o Bruno e avisa só ele', async () => {
    await dividir('cliente_escolhe');
    const tel = '5544999770002';
    await fala(tel, 'oi');
    const pergunta = await fala(tel, 'ATENDENTE');
    expect(pergunta).toContain('Com quem você quer falar?');
    expect(pergunta).toContain('1. Ana');
    expect(pergunta).toContain('2. Bruno');
    expect(pergunta).not.toContain('Caio');
    expect((await sessao(tel)).atendenteDesde).toBeNull();

    const passou = await fala(tel, '2');
    expect(passou).toContain('Vou te passar para Bruno');
    const s = await sessao(tel);
    expect(s.responsavelId).toBe(brunoId);
    expect(s.atendenteDesde).not.toBeNull();

    const avisos = await naMinhaConta((tx) =>
      tx.aviso.findMany({ where: { tipo: 'conversa_sua' }, select: { usuarioId: true } }),
    );
    expect(avisos.map((a) => a.usuarioId)).toEqual([brunoId]);
    const trocas = await naMinhaConta((tx) =>
      tx.botSessaoResponsavel.findMany({ where: { sessaoId: s.id } }),
    );
    expect(trocas).toMatchObject([{ deId: null, paraId: brunoId, origem: 'cliente_escolheu' }]);
  });

  it('cliente escolhe pelo nome; resposta que não serve duas vezes vai para a equipe', async () => {
    const porNome = '5544999770003';
    await fala(porNome, 'oi');
    await fala(porNome, 'ATENDENTE');
    await fala(porNome, 'ana');
    expect((await sessao(porNome)).responsavelId).toBe(anaId);

    const perdido = '5544999770004';
    await fala(perdido, 'oi');
    await fala(perdido, 'ATENDENTE');
    expect(await fala(perdido, 'qualquer um')).toContain('Não entendi');
    await fala(perdido, 'tanto faz');
    const s = await sessao(perdido);
    expect(s.atendenteDesde).not.toBeNull();
    expect(s.responsavelId).toBeNull();
  });

  it('rodízio: reparte entre quem atende, começando por quem recebeu há mais tempo', async () => {
    await dividir('rodizio');
    const um = '5544999770005';
    const dois = '5544999770006';
    await fala(um, 'oi');
    await fala(um, 'ATENDENTE');
    await fala(dois, 'oi');
    await fala(dois, 'ATENDENTE');
    const r1 = (await sessao(um)).responsavelId;
    const r2 = (await sessao(dois)).responsavelId;
    expect(new Set([r1, r2])).toEqual(new Set([anaId, brunoId]));
  });

  it('quem volta cai com a mesma pessoa, sem perguntar de novo', async () => {
    await dividir('cliente_escolhe');
    const tel = '5544999770002';
    // Bruno devolve ao bot; dias depois o cliente pede a equipe de novo.
    await naMinhaConta((tx) =>
      tx.botSessao.update({
        where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone: tel } },
        data: {
          atendenteDesde: null,
          sessao: { caminho: [], ultimaEm: agora.toISOString(), comAtendente: false },
        },
      }),
    );
    const depois = new Date(agora.getTime() + 3 * 86_400_000);
    await fala(tel, 'oi', depois);
    const r = await fala(tel, 'ATENDENTE', depois);
    expect(r).not.toContain('Com quem você quer falar?');
    const s = await sessao(tel);
    expect(s.responsavelId).toBe(brunoId);
    expect(s.atendenteDesde).not.toBeNull();
  });
});
