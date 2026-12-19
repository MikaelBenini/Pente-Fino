// WhatsApp pela API oficial (ADR 0038): em que formato cada mensagem sai, o toque nas listas e a
// separação por conta do acesso à Meta.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { usarModelo } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  conexoesDaWaba,
  criarPrisma,
  gastoNaMeta,
  gravarModelos,
  naConta,
  prepararEnvio,
  registrarEnvio,
  registrarFalhaDeEntrega,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const conta = randomUUID();
const outra = randomUUID();
const unidade = randomUUID();
const marca = `${Date.now()}`;
const waba = `waba-${marca}`;
const instancia = `wa-${marca}`;
const telefone = `55119${marca.slice(-8)}`;
// Meio-dia em São Paulo: fora do horário de silêncio.
const agora = new Date('2026-12-15T15:00:00Z');
const h = (n: number) => new Date(agora.getTime() - n * 3_600_000);
let prisma: PrismaClient;
let conexaoId = '';

const minha = <T>(f: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, f);
const saida = (d: object) =>
  minha((tx) =>
    tx.mensagem.create({
      data: {
        unidadeId: unidade,
        telefone,
        direcao: 'saida',
        status: 'pendente',
        texto: 'Oi',
        criadoEm: agora,
        ...d,
      },
    }),
  );
const ultimaEntrada = async (quando: Date) => {
  await minha((tx) => tx.mensagem.deleteMany({}));
  await minha((tx) =>
    tx.mensagem.create({
      data: {
        unidadeId: unidade,
        telefone,
        direcao: 'entrada',
        status: 'recebida',
        texto: 'oi',
        criadoEm: quando,
      },
    }),
  );
};
let equipes = 0;
const equipe = async () =>
  (
    await minha((tx) =>
      tx.usuario.create({
        data: { nome: 'R', email: `r${++equipes}-${marca}@t.dev`, senhaHash: 'x' },
      }),
    )
  ).id;
const preparar = (id: string) => prepararEnvio(prisma, conta, id, agora);
const lida = (id: string) => minha((tx) => tx.mensagem.findUniqueOrThrow({ where: { id } }));

beforeAll(async () => {
  prisma = criarPrisma();
  for (const id of [conta, outra])
    await naConta(prisma, id, (tx) =>
      tx.conta.create({ data: { id, nome: 'API oficial', status: 'ativa', plano: 'pro' } }),
    );
  await minha(async (tx) => {
    await tx.unidade.create({ data: { id: unidade, nome: 'Centro' } });
    const cx = await tx.botConexao.create({
      data: {
        unidadeId: unidade,
        provedor: 'oficial',
        instancia,
        numero: `55118${marca.slice(-8)}`,
        status: 'conectado',
        conectadoEm: h(48),
      },
    });
    conexaoId = cx.id;
    await tx.whatsappOficial.create({
      data: {
        unidadeId: unidade,
        conexaoId,
        telefoneId: marca,
        wabaId: waba,
        tokenCifrado: 'cifrado',
        criadoEm: h(48),
        modelos: {
          lembrete_primeiro: { situacao: 'aprovado', categoria: 'UTILITY' },
          retorno: { situacao: 'em_analise', categoria: 'MARKETING' },
        },
      },
    });
  });
});

afterAll(async () => {
  for (const id of [conta, outra])
    await naConta(prisma, id, (tx) => tx.conta.delete({ where: { id } }));
  await prisma.$disconnect();
});

const menu = 'Como posso ajudar?\n\n1. Agendar\n2. Preços';
const lembrete = usarModelo('lembrete_primeiro', [
  'Ana',
  'Centro',
  'Hoje',
  '14:00',
  'Rafa',
  'Corte',
]);

describe('formato do envio', () => {
  it('conversa aberta: o menu do bot vai em botões; equipe e IA, em texto', async () => {
    await ultimaEntrada(h(1));
    const bot = await preparar((await saida({ texto: menu })).id);
    expect(bot).toMatchObject({
      tipo: 'enviar',
      instancia,
      digitandoMs: 0,
      oficial: { telefoneId: marca, modelo: null, tarifa: 'resposta' },
    });
    expect(bot.tipo === 'enviar' && bot.oficial?.toque?.[0]?.tipo).toBe('botoes');
    const ia = await preparar((await saida({ texto: `${menu} (IA)`, deIa: true })).id);
    expect(ia.tipo === 'enviar' && ia.oficial?.toque).toBeNull();
  });

  it('fora das 24 horas: modelo aprovado sai; em análise ou sem modelo, não', async () => {
    await ultimaEntrada(h(30));
    const m = await saida({ automacao: 'lembrete', modelo: lembrete });
    expect(await preparar(m.id)).toMatchObject({
      tipo: 'enviar',
      proativa: true,
      oficial: { modelo: { tipo: 'lembrete_primeiro' }, toque: null, tarifa: 'aviso' },
    });
    // O histórico guarda o que o cliente recebeu.
    expect((await lida(m.id)).texto).toContain('Oi, Ana! Lembrete do seu horário na Centro');

    const r = await saida({ automacao: 'retorno', modelo: usarModelo('retorno', ['Ana', 'X']) });
    expect((await preparar(r.id)).tipo).toBe('pular');
    expect((await lida(r.id)).erro).toContain('em análise');
    const sem = await saida({ texto: 'Aviso solto' });
    expect((await preparar(sem.id)).tipo).toBe('pular');
    expect((await lida(sem.id)).status).toBe('descartada');
  });

  it('mensagem de antes de conectar à API não abre a janela', async () => {
    await minha((tx) =>
      tx.whatsappOficial.update({ where: { conexaoId }, data: { criadoEm: h(1) } }),
    );
    await ultimaEntrada(h(2));
    const m = await saida({ modelo: lembrete });
    expect(await preparar(m.id)).toMatchObject({ oficial: { modelo: { tipo: lembrete.tipo } } });
    await minha((tx) =>
      tx.whatsappOficial.update({ where: { conexaoId }, data: { criadoEm: h(48) } }),
    );
  });

  it('equipe fora das 24 horas, sem o aviso aprovado: não sai e explica', async () => {
    await ultimaEntrada(h(30));
    const m = await saida({ autorId: await equipe() });
    expect((await preparar(m.id)).tipo).toBe('pular');
    expect(await lida(m.id)).toMatchObject({ status: 'falhou' });
    expect((await lida(m.id)).erro).toContain('ainda não foi aprovado pela Meta');
  });

  it('equipe fora das 24 horas, com o aviso aprovado: espera, chama uma vez e sai na resposta', async () => {
    await minha((tx) =>
      tx.whatsappOficial.update({
        where: { conexaoId },
        data: {
          modelos: {
            lembrete_primeiro: { situacao: 'aprovado', categoria: 'UTILITY' },
            chamar_cliente: { situacao: 'aprovado', categoria: 'UTILITY' },
          },
        },
      }),
    );
    await ultimaEntrada(h(30));
    const autorId = await equipe();
    const primeira = await saida({ autorId, texto: 'Temos horário amanhã às 10h.' });
    const r = await preparar(primeira.id);
    expect(r.tipo).toBe('chamar');
    expect((await lida(primeira.id)).status).toBe('aguardando');
    const chamado = r.tipo === 'chamar' ? r.mensagemId : '';
    expect(await preparar(chamado)).toMatchObject({
      tipo: 'enviar',
      oficial: { modelo: { tipo: 'chamar_cliente' } },
    });
    expect((await lida(chamado)).texto).toBe(
      'Oi, tudo bem! A equipe da API oficial respondeu a sua mensagem. Toque no botão para ver a resposta.',
    );
    // A segunda espera junto, sem outro aviso.
    const segunda = await saida({
      autorId,
      texto: 'Pode ser?',
      criadoEm: new Date(agora.getTime() + 1),
    });
    expect((await preparar(segunda.id)).tipo).toBe('pular');
    expect((await lida(segunda.id)).status).toBe('aguardando');

    // O cliente toca no botão: as duas saem primeiro, na ordem em que foram escritas.
    const resposta = await atenderMensagem(
      prisma,
      {
        tipo: 'mensagem',
        instancia,
        idExterno: randomUUID(),
        telefone,
        nome: 'Ana',
        texto: 'Ver resposta',
        conteudo: 'texto',
        recebidaEm: agora.toISOString(),
      },
      { appUrl: 'https://x.dev', agora },
    );
    expect(resposta.tipo === 'respondida' && resposta.saidas.slice(0, 2)).toEqual([
      primeira.id,
      segunda.id,
    ]);
    expect((await lida(primeira.id)).status).toBe('pendente');
    // Agora dentro das 24 horas: sai como texto.
    expect(await preparar(primeira.id)).toMatchObject({
      tipo: 'enviar',
      oficial: { modelo: null },
    });
  });
});

describe('toque nas opções', () => {
  const tocar = (mensagemId: string, texto: string, rotulo: string) =>
    atenderMensagem(
      prisma,
      {
        tipo: 'mensagem',
        instancia,
        idExterno: randomUUID(),
        telefone,
        nome: 'Ana',
        texto,
        conteudo: 'texto',
        toque: { rotulo, mensagemId },
        recebidaEm: agora.toISOString(),
      },
      { appUrl: 'https://x.dev', agora },
    );
  const entradas = () =>
    minha((tx) =>
      tx.mensagem.findMany({ where: { direcao: 'entrada' }, orderBy: { criadoEm: 'desc' } }),
    );

  it('a conversa mostra o nome da opção, e o bot segue pelo número', async () => {
    await ultimaEntrada(h(1));
    const r = await tocar('desconhecida', '1', 'Agendar');
    expect(r.tipo).toBe('respondida');
    expect((await entradas()).map((m) => m.texto)).toContain('Agendar');
  });

  it('lista antiga: o número dela não responde à pergunta de agora', async () => {
    await ultimaEntrada(h(1));
    const velha = `velha-${marca}`;
    await saida({ texto: menu, status: 'enviada', idExterno: velha, criadoEm: h(0.9) });
    await saida({ texto: 'Qual dia?\n\n1. Hoje\n2. Amanhã', status: 'enviada', criadoEm: h(0.5) });
    const { toqueAntigo } = await import('../src/index.js');
    const e = (mensagemId: string, texto = '2') =>
      ({ tipo: 'mensagem', telefone, texto, toque: { rotulo: 'Preços', mensagemId } }) as never;
    expect(await minha((tx) => toqueAntigo(tx, unidade, e(velha)))).toBe(true);
    expect(await minha((tx) => toqueAntigo(tx, unidade, e(velha, 'SAIR')))).toBe(false);
    expect(await minha((tx) => toqueAntigo(tx, unidade, e('desconhecida')))).toBe(false);
  });
});

describe('conta da Meta', () => {
  it('conta o que saiu no mês; a que não foi entregue deixa de contar', async () => {
    await ultimaEntrada(h(1));
    const m = await saida({});
    await registrarEnvio(prisma, conta, m.id, { ok: true, idExterno: 'x1', tarifa: 'marketing' });
    const agoraReal = new Date();
    expect(await minha((tx) => gastoNaMeta(tx, unidade, '', agoraReal))).toEqual({
      respostas: 0,
      avisos: 0,
      marketing: 1,
      centavos: 32,
    });
    await registrarFalhaDeEntrega(prisma, {
      contaId: conta,
      unidadeId: unidade,
      conexaoId,
      idExterno: 'x1',
      erro: 'Cartão',
      problema: 'Cartão',
    });
    expect((await minha((tx) => gastoNaMeta(tx, unidade, '', agoraReal))).marketing).toBe(0);
    const linha = () =>
      minha((tx) => tx.whatsappOficial.findUniqueOrThrow({ where: { conexaoId } }));
    expect((await linha()).problema).toBe('Cartão');
    // O próximo envio certo tira o aviso.
    const n = await saida({});
    await registrarEnvio(prisma, conta, n.id, { ok: true, idExterno: 'x2', tarifa: 'resposta' });
    expect((await linha()).problema).toBeNull();
  });

  it('aviso da Meta acha a unidade pela WABA; outra conta não vê o acesso', async () => {
    expect((await conexoesDaWaba(prisma, waba)).map((c) => c.unidadeId)).toEqual([unidade]);
    expect(await conexoesDaWaba(prisma, 'outra-waba')).toEqual([]);
    expect(await naConta(prisma, outra, (tx) => tx.whatsappOficial.count())).toBe(0);
    await gravarModelos(
      prisma,
      { contaId: conta, wabaId: waba },
      { retorno: { situacao: 'aprovado', categoria: 'MARKETING' } },
    );
  });

  it('sem acesso: o número fica desconectado', async () => {
    const m = await saida({});
    await registrarEnvio(prisma, conta, m.id, {
      ok: false,
      erro: 'A Meta recusou o acesso.',
      problema: 'Conecte de novo',
      semAcesso: true,
    });
    expect(
      (
        await minha((tx) =>
          tx.botConexao.findUniqueOrThrow({ where: { unidadePrincipalId: unidade } }),
        )
      ).status,
    ).toBe('desconectado');
  });
});

describe('número a mais pela API oficial (ADR 0042)', () => {
  it('sai pelo acesso do número da conversa, com a janela de 24 horas dele', async () => {
    const adicional = await minha(async (tx) => {
      await tx.botConexao.update({
        where: { unidadePrincipalId: unidade },
        data: { status: 'conectado' },
      });
      const c = await tx.botConexao.create({
        data: {
          unidadeId: unidade,
          nome: 'Vendas',
          provedor: 'oficial',
          instancia: `${instancia}-2`,
          numero: `55117${marca.slice(-8)}`,
          status: 'conectado',
          conectadoEm: h(48),
        },
      });
      await tx.whatsappOficial.create({
        data: {
          unidadeId: unidade,
          conexaoId: c.id,
          telefoneId: `${marca}2`,
          wabaId: waba,
          tokenCifrado: 'cifrado',
          criadoEm: h(48),
        },
      });
      return c.id;
    });
    // O cliente escreveu há 1 hora só para o número a mais; para o principal, há 30 horas.
    await ultimaEntrada(h(30));
    await minha((tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: unidade,
          linha: adicional,
          telefone,
          direcao: 'entrada',
          status: 'recebida',
          texto: 'oi',
          criadoEm: h(1),
        },
      }),
    );
    const pelaVendas = await preparar((await saida({ linha: adicional, texto: 'Oi' })).id);
    expect(pelaVendas).toMatchObject({
      tipo: 'enviar',
      instancia: `${instancia}-2`,
      oficial: { telefoneId: `${marca}2`, modelo: null, tarifa: 'resposta' },
    });
    // No principal, a janela continua fechada: o texto solto não sai.
    const pelaPrincipal = await saida({ texto: 'Aviso solto' });
    expect((await preparar(pelaPrincipal.id)).tipo).toBe('pular');
    expect((await lida(pelaPrincipal.id)).status).toBe('descartada');
    // Os dois números estão na mesma conta da Meta: o aviso dela chega aos dois.
    expect((await conexoesDaWaba(prisma, waba)).map((c) => c.conexaoId).sort()).toEqual(
      [conexaoId, adicional].sort(),
    );
  });
});
