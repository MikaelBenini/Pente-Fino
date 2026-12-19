// Agendar numa tela dentro do WhatsApp (ADR 0039), do botão ao horário marcado.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { TEXTO_TELA_AGENDAMENTO, type ItemDaTela } from '@pente-fino/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apagarConversasVencidas,
  atenderMensagem,
  criarAgendamentoNoBanco,
  criarPrisma,
  naConta,
  prepararEnvio,
  registrarSituacaoDaTela,
  responderNaTela,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
const outra = randomUUID();
const marca = `${Date.now()}`;
const instancia = `wa-${marca}`;
let unidadeId = '';
let rafael = '';
let ana = '';
let corte = '';
let vez = 0;
let telefone = '';
// Terça, 01/12/2026, 09:00 em São Paulo.
const agora = new Date('2026-12-01T12:00:00Z');
const minha = <T>(f: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, f);

async function fala(texto: string, d: { tela?: string; quando?: Date } = {}) {
  const quando = d.quando ?? agora;
  const r = await atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia,
      idExterno: randomUUID(),
      telefone,
      nome: 'Cliente Zap',
      texto,
      recebidaEm: quando.toISOString(),
      ...(d.tela ? { tela: d.tela } : {}),
    },
    { appUrl: 'http://app.teste', agora: quando },
  );
  if (r.tipo !== 'respondida') throw new Error(r.tipo);
  const ms = await minha((tx) => tx.mensagem.findMany({ where: { id: { in: r.saidas } } }));
  return { ...r, textos: r.saidas.map((id) => ms.find((m) => m.id === id)!.texto) };
}
/** Pede para agendar e devolve o código que foi no botão. */
async function abrir() {
  await fala('oi');
  const r = await fala('AGENDAR');
  expect(r.textos).toContain(TEXTO_TELA_AGENDAMENTO);
  const t = await minha((tx) =>
    tx.telaAgendamento.findFirstOrThrow({ where: { mensagemId: { in: r.saidas } } }),
  );
  return { codigo: t.codigo, mensagemId: t.mensagemId! };
}
const passo = (codigo: string, screen: string | null, data: object = {}, quando = agora) =>
  minha((tx) =>
    responderNaTela(
      tx,
      unidadeId,
      {
        action: screen ? 'data_exchange' : 'INIT',
        screen,
        data: data as Record<string, unknown>,
        codigo,
      },
      quando,
    ),
  );
type Tela = { screen: string; data: Record<string, unknown> };
const tela = async (...a: Parameters<typeof passo>) => (await passo(...a)) as Tela;
const itens = (t: Tela, nome: string) => t.data[nome] as ItemDaTela[];
const marcados = () =>
  minha((tx) =>
    tx.agendamento.findMany({
      where: { cliente: { telefone } },
      include: { comanda: { include: { itens: true } } },
    }),
  );
/** Vai até a tela de confirmar com a Ana, no primeiro dia e na hora pedida. */
async function ateConfirmar(codigo: string, hora = '10:00') {
  await passo(codigo, 'SERVICOS', { servicos_0: [corte] });
  const dias = await tela(codigo, 'PROFISSIONAL', { profissional: ana });
  const horarios = await tela(codigo, 'DIA', { dia: itens(dias, 'dias')[0]!.id });
  const h = itens(horarios, 'horarios').find((x) => x.title === hora)!;
  return { h: h.id, t: await tela(codigo, 'HORARIO', { horario: h.id }) };
}

beforeAll(async () => {
  prisma = criarPrisma();
  await naConta(prisma, outra, (tx) =>
    tx.conta.create({ data: { id: outra, nome: 'Outra', status: 'ativa', plano: 'pro' } }),
  );
  await minha(async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Navalha', status: 'ativa', plano: 'pro' },
    });
    const u = await tx.unidade.create({
      data: {
        nome: 'Centro',
        diasTrabalho: [0, 1, 2, 3, 4, 5, 6],
        agendamentoPublico: true,
        slug: `tela-${conta.slice(0, 8)}`,
        regrasAgendamento: { antecedenciaMin: 0 },
      },
    });
    unidadeId = u.id;
    const conexao = await tx.botConexao.create({
      data: { unidadeId, instancia, provedor: 'oficial', status: 'conectado' },
    });
    await tx.whatsappOficial.create({
      data: {
        unidadeId,
        conexaoId: conexao.id,
        telefoneId: marca,
        wabaId: `waba-${marca}`,
        tokenCifrado: 'cifrado',
        telaLigada: true,
        telaFlowId: 'flow-1',
        criadoEm: new Date('2026-11-01T12:00:00Z'),
      },
    });
    const ids: string[] = [];
    for (const nome of ['Ana Lima', 'Rafael Moura']) {
      const usuario = await tx.usuario.create({
        data: { nome, email: `${randomUUID()}@teste.dev` },
      });
      const p = await tx.profissional.create({
        data: { usuarioId: usuario.id, unidadeId, dataEntrada: new Date('2026-01-01') },
      });
      ids.push(p.id);
      await tx.horarioProfissional.createMany({
        data: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
          profissionalId: p.id,
          diaSemana,
          inicioMin: 9 * 60,
          fimMin: 12 * 60,
        })),
      });
    }
    [ana, rafael] = ids as [string, string];
    for (const [nome, valor] of [
      ['Corte', 4500],
      ['Barba', 3500],
    ] as const) {
      const s = await tx.servico.create({
        data: { nome, duracaoMin: 30, unidadeIds: [unidadeId] },
      });
      if (nome === 'Corte') corte = s.id;
      await tx.precoServico.create({
        data: { servicoId: s.id, unidadeId, valor, vigenciaInicio: new Date('2026-01-01') },
      });
    }
  });
});
beforeEach(async () => {
  telefone = `55119${String(Number(marca.slice(-8)) + ++vez)
    .padStart(8, '0')
    .slice(-8)}`;
  await minha((tx) => tx.agendamento.deleteMany({}));
});
afterAll(async () => {
  for (const id of [conta, outra])
    await naConta(prisma, id, (tx) => tx.conta.deleteMany({ where: { id } }));
  await prisma.$disconnect();
});

describe('agendar pela tela', () => {
  it('do botão ao horário marcado, com as regras da conversa', async () => {
    const { codigo, mensagemId } = await abrir();
    const envio = await prepararEnvio(prisma, conta, mensagemId, agora);
    expect(envio).toMatchObject({
      tipo: 'enviar',
      oficial: { tela: { flowId: 'flow-1', codigo }, toque: null, tarifa: 'resposta' },
    });

    const inicio = await tela(codigo, null);
    expect(inicio.screen).toBe('SERVICOS');
    expect(itens(inicio, 'servicos_0').map((s) => s.title)).toEqual(['Barba', 'Corte']);
    expect((await tela(codigo, 'SERVICOS', {})).data.error_message).toContain('Escolha');

    const todos = itens(inicio, 'servicos_0').map((s) => s.id);
    const quem = await tela(codigo, 'SERVICOS', { servicos_0: todos });
    expect(itens(quem, 'profissionais').map((p) => p.title)).toEqual([
      'Sem preferência',
      'Ana',
      'Rafael',
    ]);
    const dias = await tela(codigo, 'PROFISSIONAL', { profissional: rafael });
    expect(dias.screen).toBe('DIA');
    expect(itens(dias, 'dias')[0]!.title).toBe('Hoje (ter, 01/12)');
    const horarios = await tela(codigo, 'DIA', { dia: '2026-12-01' });
    const dez = itens(horarios, 'horarios').find((h) => h.title === '10:00')!;
    const conferir = await tela(codigo, 'HORARIO', { horario: dez.id });
    expect(conferir).toMatchObject({
      screen: 'CONFIRMAR',
      data: { servicos: 'Barba + Corte', profissional: 'Com Rafael' },
    });
    expect(conferir.data.total).toMatch(/80,00/);
    expect(conferir.data.quando).toContain('10:00');
    // Nada é marcado antes da confirmação chegar na conversa.
    expect(await passo(codigo, 'CONFIRMAR', { confirmar: 'sim' })).toEqual({ fim: true });
    expect(await marcados()).toHaveLength(0);
    // O WhatsApp repete o pedido quando a resposta se perde.
    expect(await passo(codigo, 'CONFIRMAR')).toEqual({ fim: true });

    const r = await fala('Escolheu o horário pela tela', { tela: codigo });
    expect(r.textos[0]).toContain('Pronto, horário marcado! ✅');
    expect(r).toMatchObject({ acao: 'agendar', agendamento: { inicio: dez.id } });
    const [ag] = await marcados();
    expect(ag).toMatchObject({ profissionalId: rafael, origem: 'bot' });
    expect(ag!.comanda?.itens).toHaveLength(2);
    // A mesma tela não abre de novo, e a confirmação repetida não marca outro.
    expect(await passo(codigo, null)).toHaveProperty('vencida');
    await fala('Escolheu o horário pela tela', { tela: codigo });
    expect(await marcados()).toHaveLength(1);
  });

  it('horário ocupado no meio do caminho: avisa na tela; no último instante, na conversa', async () => {
    const ocupar = (inicio: string) =>
      minha(async (tx) => {
        const c = await tx.cliente.create({
          data: { nome: 'Outro', telefone: `55118${String(Date.now()).slice(-8)}` },
        });
        await criarAgendamentoNoBanco(tx, {
          unidadeId,
          profissionalId: ana,
          clienteId: c.id,
          inicio: new Date(inicio),
          servicoIds: [corte],
          origem: 'balcao',
          criadoPorId: null,
        });
      });
    const { codigo } = await abrir();
    const { h, t } = await ateConfirmar(codigo, '10:00');
    expect(t.screen).toBe('CONFIRMAR');
    await ocupar(h);
    const r = await tela(codigo, 'CONFIRMAR', { confirmar: 'sim' });
    expect(r.screen).toBe('CONFIRMAR');
    expect(r.data.error_message).toContain('ocupado');

    // Voltou para a lista antiga e tocou no mesmo horário: a lista nova, sem ele.
    const lista = await tela(codigo, 'HORARIO', { horario: h });
    expect(lista.screen).toBe('HORARIO');
    expect(itens(lista, 'horarios').some((x) => x.id === h)).toBe(false);

    const onze = itens(lista, 'horarios').find((x) => x.title === '11:00')!;
    await passo(codigo, 'HORARIO', { horario: onze.id });
    expect(await passo(codigo, 'CONFIRMAR')).toEqual({ fim: true });
    await ocupar(onze.id);
    const fim = await fala('Escolheu o horário pela tela', { tela: codigo });
    expect(fim.textos.join('\n')).toContain('acabou de ser ocupado');
    expect(await marcados()).toHaveLength(0);
  });

  it('com a equipe na conversa, marca e não faz perguntas', async () => {
    const { codigo } = await abrir();
    await ateConfirmar(codigo);
    await passo(codigo, 'CONFIRMAR');
    await fala('ATENDENTE');
    const r = await fala('Escolheu o horário pela tela', { tela: codigo });
    expect(r.textos).toHaveLength(1);
    expect(r.textos[0]).toContain('horário marcado');
    const s = await minha((tx) => tx.botSessao.findFirstOrThrow({ where: { telefone } }));
    expect(s.sessao).toMatchObject({ comAtendente: true });
    expect(s.sessao).not.toHaveProperty('agenda');
  });

  it('perguntas do dono: aparecem na tela, e a obrigatória é cobrada', async () => {
    const perguntas = (onde: string) => ({
      onde,
      abertura: '',
      perguntas: [
        { id: 'como', texto: 'Como você gosta?', tipo: 'opcoes', opcoes: ['Curto', 'Longo'] },
      ],
    });
    const gravar = (v: object) =>
      minha((tx) => tx.conta.update({ where: { id: conta }, data: { perguntasAgendamento: v } }));
    await gravar(perguntas('ambos'));
    try {
      const { codigo } = await abrir();
      const { t } = await ateConfirmar(codigo);
      expect(t).toMatchObject({
        screen: 'PERGUNTAS',
        data: { p0: 'Como você gosta?', uma_0: true },
      });
      const falta = await tela(codigo, 'PERGUNTAS', {});
      expect(falta.data.error_message).toContain('Responda');
      expect((await tela(codigo, 'PERGUNTAS', { uma_0: '1' })).screen).toBe('CONFIRMAR');
      await passo(codigo, 'CONFIRMAR');
      await fala('Escolheu o horário pela tela', { tela: codigo });
      const [ag] = await marcados();
      expect(JSON.stringify(ag!.respostas)).toContain('Longo');

      // "Só no link": a tela não pode mostrar as perguntas.
      await gravar(perguntas('link'));
      telefone = `${telefone.slice(0, -1)}${(Number(telefone.slice(-1)) + 5) % 10}`;
      await fala('oi');
      expect((await fala('AGENDAR')).textos).not.toContain(TEXTO_TELA_AGENDAMENTO);
    } finally {
      await gravar({});
    }
  });
});

describe('quando a tela não entra', () => {
  it('AGENDAR POR AQUI e pedido em frase seguem pela conversa', async () => {
    await fala('oi');
    expect((await fala('AGENDAR POR AQUI')).textos.join()).toContain('Qual serviço você quer?');
    await fala('menu');
    const frase = await fala('quero corte amanhã às 10h');
    expect(frase.textos).not.toContain(TEXTO_TELA_AGENDAMENTO);
  });

  it('desligada, ou suspensa pela Meta: conversa de sempre, sem perder a escolha do dono', async () => {
    const situacao = (s: string) =>
      registrarSituacaoDaTela(prisma, { wabaId: `waba-${marca}`, flowId: 'flow-1', situacao: s });
    await situacao('BLOCKED');
    await fala('oi');
    expect((await fala('AGENDAR')).textos).not.toContain(TEXTO_TELA_AGENDAMENTO);
    await situacao('PUBLISHED');
    await fala('menu');
    expect((await fala('AGENDAR')).textos).toContain(TEXTO_TELA_AGENDAMENTO);
    const ligar = (telaLigada: boolean) =>
      minha((tx) => tx.whatsappOficial.updateMany({ data: { telaLigada } }));
    await ligar(false);
    await fala('menu');
    expect((await fala('AGENDAR')).textos).not.toContain(TEXTO_TELA_AGENDAMENTO);
    await ligar(true);
  });

  it('vence em 24 horas, não vale em outra unidade nem passo pulado, e a limpeza apaga', async () => {
    const { codigo } = await abrir();
    const amanha = new Date(agora.getTime() + 25 * 3_600_000);
    expect(await passo(codigo, 'CONFIRMAR')).toHaveProperty('vencida');
    expect(await passo(codigo, null, {}, amanha)).toHaveProperty('vencida');
    const pedido = { action: 'INIT', screen: null, data: {}, codigo };
    expect(
      await naConta(prisma, outra, (tx) => responderNaTela(tx, unidadeId, pedido, agora)),
    ).toHaveProperty('vencida');
    expect(await minha((tx) => responderNaTela(tx, randomUUID(), pedido, agora))).toHaveProperty(
      'vencida',
    );
    await apagarConversasVencidas(prisma, conta, { agora: amanha });
    expect(await minha((tx) => tx.telaAgendamento.count())).toBe(0);
  });
});
