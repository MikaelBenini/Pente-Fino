// Instagram adicional (ADR 0026), I2 e I3: o Direct na tela Conversas. Com o bot desligado, o que
// chega espera a equipe; ligado, o bot responde (sempre ou fora do horário). O eco do aplicativo
// do Instagram é resposta "pelo celular"; a resposta só sai dentro da regra da Meta (24 horas da
// última mensagem do cliente), conferida de novo na hora do envio.
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  criarPrisma,
  gravarDirectRecebido,
  naConta,
  prepararEnvioDirect,
  registrarEnvioDirect,
  type PrismaClient,
  lerMenu,
  menuPublicado,
} from '../src/index.js';
import { partirTextoInstagram, LINHA_PRINCIPAL } from '@pente-fino/shared';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
let unidadeId = '';
let recepcaoId = '';
const ig = String(randomInt(1e9, 9e9));
const agora = new Date();
let seq = 0;
const mensagem = (contato: string, texto: string, o: { eco?: boolean; em?: Date } = {}) => ({
  contato,
  idExterno: `mid.${ig}.${++seq}`,
  texto,
  conteudo: 'texto' as const,
  eco: o.eco ?? false,
  recebidaEm: (o.em ?? agora).toISOString(),
});
const chega = (...mensagens: ReturnType<typeof mensagem>[]) =>
  gravarDirectRecebido(
    prisma,
    { contaId: conta, unidadeId, mensagens },
    { appUrl: 'https://app.teste', agora },
  );
const naMinhaConta = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const sessao = (contato: string) =>
  naMinhaConta((tx) =>
    tx.botSessao.findUniqueOrThrow({
      where: {
        unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone: `ig:${contato}` },
      },
    }),
  );
const resposta = (contato: string, texto: string) =>
  naMinhaConta((tx) =>
    tx.mensagem.create({
      data: {
        unidadeId,
        telefone: `ig:${contato}`,
        canal: 'instagram',
        direcao: 'saida',
        texto,
        status: 'pendente',
        autorId: recepcaoId,
      },
    }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinhaConta(async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Studio Direct', status: 'ativa', plano: 'basico' },
    });
    const u = await tx.unidade.create({ data: { nome: 'Centro' } });
    unidadeId = u.id;
    const r = await tx.usuario.create({
      data: { nome: 'Rita Recepção', email: `rita.${conta}@teste.dev`, senhaHash: 'x' },
    });
    recepcaoId = r.id;
    await tx.instagramConexao.create({
      data: { unidadeId, igUsuarioId: ig, usuario: 'studio', tokenCifrado: 'cifrado' },
    });
  });
});

afterAll(async () => {
  await naMinhaConta((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('Direct que chega', () => {
  it('grava a mensagem, cria a conversa do Instagram e põe para a equipe', async () => {
    const r = await chega(mensagem('111', 'Oi, tem horário sábado?'));
    expect(r).toEqual({
      novas: 1,
      repetidas: 0,
      semNome: [{ sessaoId: expect.any(String), contato: '111' }],
      saidas: [],
      paraIa: [],
    });
    const s = await sessao('111');
    expect(s).toMatchObject({ canal: 'instagram', atendenteDesde: agora });
    const eventos = await naMinhaConta((tx) =>
      tx.botSessaoEvento.findMany({ where: { sessaoId: s.id } }),
    );
    expect(eventos.map((e) => e.origem)).toContain('instagram_cliente');
  });

  it('a mesma mensagem duas vezes entra uma vez só', async () => {
    const m = mensagem('222', 'Quanto é o corte?');
    await chega(m);
    expect((await chega(m)).novas).toBe(0);
    const total = await naMinhaConta((tx) =>
      tx.mensagem.count({ where: { unidadeId, telefone: 'ig:222' } }),
    );
    expect(total).toBe(1);
  });

  it('o eco do aplicativo do Instagram é resposta da equipe pelo celular', async () => {
    await chega(mensagem('111', 'Tem às 10h!', { eco: true }));
    const s = await sessao('111');
    expect(s.atendenteDesde).toBeNull();
    expect((s.sessao as { comAtendente?: boolean }).comAtendente).toBe(true);
    const eco = await naMinhaConta((tx) =>
      tx.mensagem.findFirstOrThrow({ where: { unidadeId, telefone: 'ig:111', direcao: 'saida' } }),
    );
    expect(eco).toMatchObject({ peloCelular: true, status: 'enviada', canal: 'instagram' });
  });

  it('o eco do que o painel mandou não vira mensagem repetida', async () => {
    await resposta('222', 'R$ 50,00');
    await chega(mensagem('222', 'R$ 50,00', { eco: true }));
    const saidas = await naMinhaConta((tx) =>
      tx.mensagem.count({ where: { unidadeId, telefone: 'ig:222', direcao: 'saida' } }),
    );
    expect(saidas).toBe(1);
  });

  it('o eco vem com outro id e em partes: não vira resposta da equipe nem repete', async () => {
    await chega(mensagem('223', 'Oi'));
    const longa = await resposta('223', `${'palavra '.repeat(200)}fim`);
    await registrarEnvioDirect(prisma, conta, longa.id, { idExterno: `envio.${ig}` }, agora);
    await chega(...partirTextoInstagram(longa.texto).map((t) => mensagem('223', t, { eco: true })));
    const saidas = await naMinhaConta((tx) =>
      tx.mensagem.count({ where: { unidadeId, telefone: 'ig:223', direcao: 'saida' } }),
    );
    expect(saidas).toBe(1);
    expect((await sessao('223')).sessao).toMatchObject({ comAtendente: false });
  });

  it('a conta começa a conversa pelo aplicativo: entra em Conversas, com a equipe', async () => {
    await naMinhaConta((tx) =>
      tx.instagramConexao.update({ where: { unidadeId }, data: { botModo: 'sempre' } }),
    );
    try {
      await chega(mensagem('224', 'Oi! Vi que você tem uma barbearia.', { eco: true }));
      const s = await sessao('224');
      expect(s).toMatchObject({ canal: 'instagram', atendenteDesde: null });
      expect(s.sessao).toMatchObject({ comAtendente: true });
      // A resposta da pessoa também aparece, o bot fica quieto e o @usuario é buscado agora.
      const r = await chega(mensagem('224', 'Oi, me conta mais'));
      expect(r).toMatchObject({ novas: 1, saidas: [] });
      expect(r.semNome).toEqual([{ sessaoId: s.id, contato: '224' }]);
      const conversa = await naMinhaConta((tx) =>
        tx.mensagem.findMany({
          where: { unidadeId, telefone: 'ig:224' },
          orderBy: { criadoEm: 'asc' },
          select: { direcao: true, peloCelular: true },
        }),
      );
      expect(conversa).toEqual([
        { direcao: 'saida', peloCelular: true },
        { direcao: 'entrada', peloCelular: false },
      ]);
    } finally {
      await naMinhaConta((tx) =>
        tx.instagramConexao.update({ where: { unidadeId }, data: { botModo: 'desligado' } }),
      );
    }
  });
});

describe('resposta da equipe pelo painel', () => {
  it('dentro das 24 horas: sai sem marca, em partes de até 1.000 bytes', async () => {
    const m = await resposta('111', `${'palavra '.repeat(200)}fim`);
    const p = await prepararEnvioDirect(prisma, conta, m.id, agora);
    expect(p.tipo).toBe('enviar');
    if (p.tipo !== 'enviar') return;
    expect(p).toMatchObject({ contaIg: ig, contato: '111' });
    expect(p.autorizacao.tag).toBeNull();
    expect(p.partes.length).toBe(2);
    await registrarEnvioDirect(prisma, conta, m.id, { idExterno: 'mid.enviada' }, agora);
    const gravada = await naMinhaConta((tx) =>
      tx.mensagem.findUniqueOrThrow({ where: { id: m.id } }),
    );
    expect(gravada).toMatchObject({ status: 'enviada', idExterno: 'mid.enviada' });
  });

  it('depois de 24 horas: não sai e fica descartada com o motivo da Meta', async () => {
    await chega(mensagem('333', 'Oi', { em: new Date(agora.getTime() - 25 * 3_600_000) }));
    const m = await resposta('333', 'Desculpe a demora!');
    const p = await prepararEnvioDirect(prisma, conta, m.id, agora);
    expect(p).toEqual({ tipo: 'sem_envio', motivo: 'sem_permissao_humano' });
    const gravada = await naMinhaConta((tx) =>
      tx.mensagem.findUniqueOrThrow({ where: { id: m.id } }),
    );
    expect(gravada.status).toBe('descartada');
    expect(gravada.erro).toMatch(/^instagram: .*24 horas/);
  });

  it('ninguém escreve primeiro: contato que nunca mandou mensagem não recebe', async () => {
    const m = await resposta('444', 'Promoção!');
    expect(await prepararEnvioDirect(prisma, conta, m.id, agora)).toEqual({
      tipo: 'sem_envio',
      motivo: 'sem_mensagem_do_cliente',
    });
  });

  it('o banco recusa contato do Instagram sem o prefixo (não mistura com telefone)', async () => {
    await expect(
      naMinhaConta((tx) =>
        tx.mensagem.create({
          data: {
            unidadeId,
            telefone: '5511999990000',
            canal: 'instagram',
            direcao: 'entrada',
            texto: 'x',
            status: 'recebida',
          },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('bot no Instagram (I3)', () => {
  const modo = (botModo: string) =>
    naMinhaConta((tx) => tx.instagramConexao.update({ where: { unidadeId }, data: { botModo } }));
  const saidasDe = (contato: string) =>
    naMinhaConta((tx) =>
      tx.mensagem.findMany({
        where: { unidadeId, telefone: `ig:${contato}`, direcao: 'saida' },
        orderBy: { criadoEm: 'asc' },
      }),
    );

  it('sem as Automações no plano, o bot ligado não responde: a conversa espera a equipe', async () => {
    await modo('sempre');
    const r = await chega(mensagem('601', 'Oi'));
    expect(r.saidas).toEqual([]);
    expect((await sessao('601')).atendenteDesde).toEqual(agora);
  });

  it('"Sim, sempre": o bot responde no Direct e a conversa fica com o bot', async () => {
    await naMinhaConta((tx) => tx.conta.update({ where: { id: conta }, data: { plano: 'pro' } }));
    const r = await chega(mensagem('602', 'Oi'));
    expect(r.saidas.length).toBeGreaterThan(0);
    const saidas = await saidasDe('602');
    expect(saidas.map((m) => m.id)).toEqual(r.saidas);
    expect(saidas.every((m) => m.canal === 'instagram' && m.status === 'pendente')).toBe(true);
    // Sem o convite para receber avisos (no Instagram não há lembrete).
    expect(saidas.some((m) => /SAIR/.test(m.texto))).toBe(false);
    const s = await sessao('602');
    expect(s.atendenteDesde).toBeNull();
    expect(s.canal).toBe('instagram');
  });

  it('pedir atendente no Direct põe a conversa em "aguardando"', async () => {
    await chega(mensagem('602', 'atendente'));
    const s = await sessao('602');
    expect(s.atendenteDesde).toEqual(agora);
    expect((s.sessao as { comAtendente?: boolean }).comAtendente).toBe(true);
  });

  it('a resposta do bot passa pela regra da Meta na hora do envio (quem: bot)', async () => {
    const [primeira] = await saidasDe('602');
    const p = await prepararEnvioDirect(prisma, conta, primeira!.id, agora);
    expect(p.tipo).toBe('enviar');
    if (p.tipo === 'enviar') expect(p.autorizacao.tag).toBeNull();
  });

  it('"Só fora do horário": com a unidade aberta, quem responde é a equipe', async () => {
    // Sem horário cadastrado, a unidade conta como aberta (o bot não diz que está fechado).
    await modo('fora_do_horario');
    const r = await chega(mensagem('603', 'Oi'));
    expect(r.saidas).toEqual([]);
    expect((await sessao('603')).atendenteDesde).toEqual(agora);
  });

  it('fluxo próprio: o Direct usa o menu do Instagram; o WhatsApp não muda', async () => {
    await modo('sempre');
    const doWhats = await naMinhaConta((tx) => menuPublicado(tx, unidadeId));
    const menu = structuredClone(lerMenu(doWhats.menu));
    menu.menu.texto = 'Oi! Este é o menu do Direct.';
    const fluxo = (instagramFluxo: string) =>
      naMinhaConta((tx) => tx.conta.update({ where: { id: conta }, data: { instagramFluxo } }));
    const textos = async (contato: string) =>
      (await saidasDe(contato)).map((m) => m.texto).join('\n');
    // Escolheu criar e ainda não publicou: segue com o do WhatsApp, nunca mudo.
    await fluxo('proprio');
    const semPublicar = await naMinhaConta((tx) => menuPublicado(tx, unidadeId, 'instagram'));
    expect(semPublicar.id).toBe(doWhats.id);
    await naMinhaConta((tx) =>
      tx.botMenu.create({
        data: { canal: 'instagram', status: 'publicado', menu: menu as object },
      }),
    );
    await chega(mensagem('605', 'Oi'));
    expect(await textos('605')).toContain('menu do Direct');
    expect((await naMinhaConta((tx) => menuPublicado(tx, unidadeId))).id).toBe(doWhats.id);
    // Voltou a usar o do WhatsApp: o fluxo do Instagram fica guardado, sem uso.
    await fluxo('whatsapp');
    await chega(mensagem('606', 'Oi'));
    expect(await textos('606')).not.toContain('menu do Direct');
  });

  it('o fluxo do Instagram é da conta: o banco recusa um por unidade', async () => {
    await expect(
      naMinhaConta((tx) =>
        tx.botMenu.create({
          data: { canal: 'instagram', status: 'rascunho', menu: {}, unidadeId },
        }),
      ),
    ).rejects.toThrow();
  });

  it('desligado (padrão): volta a esperar a equipe', async () => {
    await modo('desligado');
    const r = await chega(mensagem('604', 'Oi'));
    expect(r.saidas).toEqual([]);
  });
});
