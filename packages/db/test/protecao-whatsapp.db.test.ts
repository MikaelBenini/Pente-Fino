// Proteção dos números de WhatsApp (27/11/2026): as verificações do prepararEnvio para a mensagem
// automática (proativa, repetida, pausa por risco, limite do dia com aquecimento).
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  criarPrisma,
  instanciaDaUnidade,
  naConta,
  prepararEnvio,
  registrarEstadoConexao,
  rotinaDosAvisos,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
// Meio-dia em São Paulo: fora do horário de silêncio.
const agora = new Date('2026-11-27T15:00:00Z');
const antes = (min: number) => new Date(agora.getTime() - min * 60_000);
const naMinha = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

async function novaUnidade(conectadoEm: Date | null = antes(60 * 24 * 30)) {
  return naMinha(async (tx) => {
    const u = await tx.unidade.create({ data: { nome: `Unidade ${randomUUID().slice(0, 6)}` } });
    await tx.botConexao.create({
      data: {
        unidadeId: u.id,
        instancia: instanciaDaUnidade(u.id),
        status: 'conectado',
        numero: '5511900000000',
        conectadoEm,
      },
    });
    return u.id;
  });
}

const entrada = (unidadeId: string, telefone: string, texto: string, criadoEm: Date) =>
  naMinha((tx) =>
    tx.mensagem.create({
      data: { unidadeId, telefone, direcao: 'entrada', texto, status: 'recebida', criadoEm },
    }),
  );

const automatica = (unidadeId: string, telefone: string, texto: string) =>
  naMinha((tx) =>
    tx.mensagem.create({
      data: { unidadeId, telefone, direcao: 'saida', texto, status: 'pendente', criadoEm: agora },
    }),
  );

const situacao = (id: string) =>
  naMinha((tx) =>
    tx.mensagem.findUniqueOrThrow({ where: { id }, select: { status: true, erro: true } }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinha((tx) =>
    tx.conta.create({ data: { id: conta, nome: 'Proteção', status: 'ativa', plano: 'pro' } }),
  );
});

afterAll(async () => {
  await naMinha((tx) => tx.conta.delete({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('proteção dos números de WhatsApp', () => {
  it('proativa: automática para quem não escreveu em 24 h; vem com "digitando..."', async () => {
    const u = await novaUnidade();
    await entrada(u, '5511970000001', 'oi', antes(60 * 48));
    await entrada(u, '5511970000002', 'oi', antes(30));
    const lembrete = await automatica(u, '5511970000001', 'Lembrete do seu horário amanhã');
    const resposta = await automatica(u, '5511970000002', 'Já te mostro os horários');
    expect(await prepararEnvio(prisma, conta, lembrete.id, agora)).toMatchObject({
      tipo: 'enviar',
      proativa: true,
      digitandoMs: expect.any(Number),
    });
    expect(await prepararEnvio(prisma, conta, resposta.id, agora)).toMatchObject({
      tipo: 'enviar',
      proativa: false,
    });
  });

  it('o mesmo texto para o mesmo número em menos de 10 minutos é descartado', async () => {
    const u = await novaUnidade();
    await entrada(u, '5511970000003', 'oi', antes(5));
    await naMinha((tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511970000003',
          direcao: 'saida',
          texto: 'Seu horário foi confirmado',
          status: 'enviada',
          enviadaEm: antes(3),
        },
      }),
    );
    const repetida = await automatica(u, '5511970000003', 'Seu horário foi confirmado');
    expect(await prepararEnvio(prisma, conta, repetida.id, agora)).toEqual({ tipo: 'pular' });
    expect((await situacao(repetida.id)).erro).toContain('menos de 10 minutos');
  });

  it('o cliente escreveu de novo: a mesma resposta sai (pediu o menu duas vezes)', async () => {
    const u = await novaUnidade();
    await entrada(u, '5511970000013', 'menu', antes(6));
    await naMinha((tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511970000013',
          direcao: 'saida',
          texto: 'Como posso ajudar?',
          status: 'enviada',
          enviadaEm: antes(5),
        },
      }),
    );
    await entrada(u, '5511970000013', 'menu', antes(1));
    const deNovo = await automatica(u, '5511970000013', 'Como posso ajudar?');
    expect(await prepararEnvio(prisma, conta, deNovo.id, agora)).toMatchObject({
      tipo: 'enviar',
    });
  });

  it('número pausado segura a proativa até o fim da pausa; a resposta sai', async () => {
    const u = await novaUnidade();
    const ate = new Date(agora.getTime() + 2 * 3_600_000);
    await naMinha((tx) =>
      tx.botConexao.update({
        where: { unidadePrincipalId: u },
        data: { pausadoAte: ate, pausaMotivo: 'falhas' },
      }),
    );
    await entrada(u, '5511970000004', 'oi', antes(60 * 72));
    await entrada(u, '5511970000005', 'oi', antes(2));
    const lembrete = await automatica(u, '5511970000004', 'Lembrete do seu horário');
    const resposta = await automatica(u, '5511970000005', 'Escolha o serviço');
    expect(await prepararEnvio(prisma, conta, lembrete.id, agora)).toEqual({
      tipo: 'adiar',
      ate: ate.toISOString(),
    });
    expect(await prepararEnvio(prisma, conta, resposta.id, agora)).toMatchObject({
      tipo: 'enviar',
    });
  });

  it('aquecimento: número conectado hoje para nas 20 proativas do dia', async () => {
    const u = await novaUnidade(antes(60));
    await naMinha((tx) =>
      tx.mensagem.createMany({
        data: Array.from({ length: 20 }, (_, i) => ({
          unidadeId: u,
          telefone: `55119710000${String(i).padStart(2, '0')}`,
          direcao: 'saida' as const,
          texto: `Aviso ${i}`,
          status: 'enviada' as const,
          enviadaEm: antes(30),
          proativa: true,
        })),
      }),
    );
    await entrada(u, '5511970000006', 'oi', antes(60 * 50));
    const mais = await automatica(u, '5511970000006', 'Feliz aniversário!');
    // O dia seguinte às 9 h fica a mais de 12 h: a mensagem perde o sentido e é descartada.
    expect(await prepararEnvio(prisma, conta, mais.id, agora)).toEqual({ tipo: 'pular' });
    expect((await situacao(mais.id)).erro).toContain('Limite diário');
  });

  it('prioridade: retorno usa 70% do limite; lembrete do horário usa o limite todo', async () => {
    const u = await novaUnidade(antes(60));
    await naMinha((tx) =>
      tx.mensagem.createMany({
        data: Array.from({ length: 14 }, (_, i) => ({
          unidadeId: u,
          telefone: `55119730000${String(i).padStart(2, '0')}`,
          direcao: 'saida' as const,
          texto: `Aviso ${i}`,
          status: 'enviada' as const,
          enviadaEm: antes(30),
          proativa: true,
        })),
      }),
    );
    await entrada(u, '5511970000008', 'oi', antes(60 * 50));
    await entrada(u, '5511970000009', 'oi', antes(60 * 50));
    const retorno = await naMinha((tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511970000008',
          direcao: 'saida',
          texto: 'Faz tempo que você não vem',
          status: 'pendente',
          automacao: 'retorno',
          criadoEm: agora,
        },
      }),
    );
    const lembrete = await naMinha((tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511970000009',
          direcao: 'saida',
          texto: 'Lembrete do seu horário às 15h',
          status: 'pendente',
          automacao: 'lembrete',
          criadoEm: agora,
        },
      }),
    );
    expect(await prepararEnvio(prisma, conta, retorno.id, agora)).toEqual({ tipo: 'pular' });
    expect(await prepararEnvio(prisma, conta, lembrete.id, agora)).toMatchObject({
      tipo: 'enviar',
      proativa: true,
    });
  });

  it('muitos SAIR no dia pausam as proativas por 24 h', async () => {
    const u = await novaUnidade();
    for (let i = 0; i < 5; i++) await entrada(u, `551197200000${i}`, 'SAIR', antes(60 + i));
    await entrada(u, '5511970000007', 'oi', antes(60 * 50));
    const lembrete = await automatica(u, '5511970000007', 'Faz tempo que você não vem');
    expect(await prepararEnvio(prisma, conta, lembrete.id, agora)).toEqual({ tipo: 'pular' });
    const conexao = await naMinha((tx) =>
      tx.botConexao.findUniqueOrThrow({ where: { unidadePrincipalId: u } }),
    );
    expect(conexao.pausaMotivo).toBe('saidas');
    expect(conexao.pausadoAte?.toISOString()).toBe(
      new Date(agora.getTime() + 24 * 3_600_000).toISOString(),
    );
  });

  it('número novo conectado recomeça o aquecimento e sai da pausa do anterior', async () => {
    const u = await novaUnidade(antes(60 * 24 * 30));
    await naMinha(async (tx) => {
      await tx.botConexao.update({
        where: { unidadePrincipalId: u },
        data: { status: 'desconectado', pausadoAte: antes(-60), pausaMotivo: 'falhas' },
      });
      await registrarEstadoConexao(tx, u, { status: 'conectado', numero: '5511911112222' }, agora);
    });
    const c = await naMinha((tx) =>
      tx.botConexao.findUniqueOrThrow({ where: { unidadePrincipalId: u } }),
    );
    expect(c.conectadoEm?.toISOString()).toBe(agora.toISOString());
    expect(c.pausadoAte).toBeNull();
  });
});

describe('número exclusivo (relatório de produção, 30/11/2026)', () => {
  it('o número conectado num negócio não conecta em outro nem em outra unidade', async () => {
    const outra = randomUUID();
    // Celular de verdade (9 + 9xxxxxxx): sem o nono dígito ainda é reconhecido como celular.
    const numero = '551199' + String(Date.now()).slice(-7);
    const u = await novaUnidade();
    await naMinha((tx) => registrarEstadoConexao(tx, u, { status: 'conectado', numero }, agora));
    try {
      const v = await naConta(prisma, outra, async (tx) => {
        await tx.conta.create({
          data: { id: outra, nome: 'Outro negócio', status: 'ativa', plano: 'pro' },
        });
        const u2 = await tx.unidade.create({ data: { nome: 'Outra' } });
        await tx.botConexao.create({
          data: { unidadeId: u2.id, instancia: instanciaDaUnidade(u2.id), status: 'aguardando_qr' },
        });
        // Sem o nono dígito: a mesma pessoa.
        const semNono = numero.slice(0, 4) + numero.slice(5);
        return registrarEstadoConexao(tx, u2.id, { status: 'conectado', numero: semNono }, agora);
      });
      expect(v).toMatchObject({ numeroEmUso: true, status: 'desconectado' });
      // Na mesma conta, outra unidade também não.
      const u3 = await novaUnidade();
      const r = await naMinha(async (tx) => {
        await tx.botConexao.update({
          where: { unidadePrincipalId: u3 },
          data: { status: 'aguardando_qr', numero: null },
        });
        return registrarEstadoConexao(tx, u3, { status: 'conectado', numero }, agora);
      });
      expect(r?.numeroEmUso).toBe(true);
      // Reconectar a própria unidade continua valendo.
      const p = await naMinha((tx) =>
        registrarEstadoConexao(tx, u, { status: 'conectado', numero }, agora),
      );
      expect(p).toMatchObject({ numeroEmUso: false, status: 'conectado' });
    } finally {
      await naConta(prisma, outra, (tx) => tx.conta.deleteMany({ where: { id: outra } }));
    }
  });
});

describe('semana do número por e-mail (segunda às 9 h)', () => {
  it('sai para o dono na segunda às 9 h, com os números da semana; quem desligou não recebe', async () => {
    const u = await novaUnidade();
    const segunda9h = new Date('2026-11-30T09:05:00-03:00');
    await naMinha(async (tx) => {
      const dono = await tx.usuario.create({
        data: { nome: 'Carla Dona', email: `${randomUUID()}@teste.dev` },
      });
      const desligou = await tx.usuario.create({
        data: {
          nome: 'Outro Dono',
          email: `${randomUUID()}@teste.dev`,
          preferenciasAvisos: { semanaWhatsappPorEmail: false },
        },
      });
      await tx.papelUsuario.createMany({
        data: [
          { usuarioId: dono.id, papel: 'dono', unidadeId: null },
          { usuarioId: desligou.id, papel: 'dono', unidadeId: null },
        ],
      });
      await tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511974000001',
          direcao: 'saida',
          texto: 'Oi, Ana! Faz tempo',
          status: 'enviada',
          enviadaEm: new Date('2026-11-27T12:00:00-03:00'),
          proativa: true,
        },
      });
      await tx.mensagem.create({
        data: {
          unidadeId: u,
          telefone: '5511974000001',
          direcao: 'entrada',
          texto: 'Sair',
          status: 'recebida',
          criadoEm: new Date('2026-11-27T12:10:00-03:00'),
        },
      });
    });
    const r = await rotinaDosAvisos(prisma, conta, segunda9h, 'https://app');
    const { nome } = await naMinha((tx) => tx.unidade.findUniqueOrThrow({ where: { id: u } }));
    const daUnidade = r.emails.filter(
      (e) => e.assunto === `WhatsApp da ${nome}: a semana do número`,
    );
    const minha = daUnidade.filter((e) => e.texto.includes('Oi, Carla.'));
    expect(minha).toHaveLength(1);
    expect(minha[0]!.texto).toContain('Mensagens automáticas enviadas: 1');
    expect(minha[0]!.texto).toContain('Clientes que responderam SAIR: 1');
    expect(minha[0]!.texto).toContain('https://app/bot?aba=conexao');
    expect(daUnidade.some((e) => e.texto.includes('Oi, Outro.'))).toBe(false);
    // Fora da janela (terça), nada da semana.
    const terca = await rotinaDosAvisos(prisma, conta, new Date('2026-12-01T09:05:00-03:00'));
    expect(terca.emails.some((e) => e.assunto.includes('a semana do número'))).toBe(false);
  });

  it('abertura variada: a proativa sai com a saudação trocada e o histórico guarda o que saiu', async () => {
    const u = await novaUnidade();
    await entrada(u, '5511974000002', 'oi', antes(60 * 50));
    const textos = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const m = await automatica(u, `55119740001${i}`, `Oi, Bruno! Aviso número ${i}`);
      await entrada(u, `55119740001${i}`, 'oi', antes(60 * 50));
      const p = await prepararEnvio(prisma, conta, m.id, agora);
      if (p.tipo === 'enviar') {
        textos.add(p.texto.split('!')[0]!.split('?')[0]!);
        const gravada = await naMinha((tx) =>
          tx.mensagem.findUniqueOrThrow({ where: { id: m.id } }),
        );
        expect(gravada.texto).toBe(p.texto);
      }
    }
    expect(textos.size).toBeGreaterThan(1);
  });
});
