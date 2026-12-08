// Etapa 10.1: tela Conversas — quem pediu atendente, responder pelo painel e devolver ao bot.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, instanciaDaUnidade, naConta, type PrismaClient } from '@pente-fino/db';
import {
  FILA_WHATSAPP_ENTRADA,
  MENSAGENS_BOT_PADRAO,
  type EnvioParaCliente,
  type EstadoConversaRegistro,
  type ListaConversas,
  type MensagemDoCliente,
  type TrabalhoWhatsappEntrada,
} from '@pente-fino/shared';
import { Queue } from 'bullmq';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let barbeiro: Cliente;
let intruso: Cliente;
let prisma: PrismaClient;
let fila: Queue<TrabalhoWhatsappEntrada>;
let sessaoId = '';
const TELEFONE = '5511944441111';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  barbeiro = await como(app, a.emails.barbeiro);
  intruso = await como(app, b.emails.dono);
  prisma = criarPrisma();
  fila = new Queue(FILA_WHATSAPP_ENTRADA, { connection: { url: process.env.REDIS_URL! } });

  // Um cliente que pediu atendente, e outro só conversando com o bot.
  sessaoId = await naConta(prisma, a.contaId, async (tx) => {
    const c = await tx.cliente.create({ data: { nome: 'Lucas Zap', telefone: TELEFONE } });
    await tx.mensagem.createMany({
      data: [
        { texto: 'oi', direcao: 'entrada' as const, status: 'recebida' as const },
        { texto: '4', direcao: 'entrada' as const, status: 'recebida' as const },
      ].map((m, i) => ({
        ...m,
        unidadeId: a.unidadeA,
        clienteId: c.id,
        telefone: TELEFONE,
        criadoEm: new Date(Date.now() - 60_000 + i * 1000),
      })),
    });
    await tx.botSessao.create({
      data: {
        unidadeId: a.unidadeA,
        telefone: '5511955552222',
        sessao: { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: false },
      },
    });
    const s = await tx.botSessao.create({
      data: {
        unidadeId: a.unidadeA,
        telefone: TELEFONE,
        clienteId: c.id,
        sessao: { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: true },
        atendenteDesde: new Date(Date.now() - 5 * 60_000),
      },
    });
    return s.id;
  });
});

afterAll(async () => {
  const jobs = await fila.getJobs(['waiting', 'delayed', 'completed', 'failed']);
  await Promise.all(
    jobs
      .filter((j) => j.data?.tipo === 'enviar' && j.data.contaId === a.contaId)
      .map((j) => j.remove()),
  );
  await fila.close();
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('lista', () => {
  it('quem espera atendente vem primeiro, com a contagem para o aviso do menu', async () => {
    const r = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(r.aguardando).toBe(1);
    expect(r.conectado).toBe(false);
    expect(r.conversas).toHaveLength(2);
    expect(r.conversas[0]).toMatchObject({
      id: sessaoId,
      cliente: 'Lucas Zap',
      situacao: 'aguardando',
      ultimaMensagem: { texto: '4', direcao: 'entrada' },
    });
    // Painel A6: sem conexão, a conversa não diz "Bot respondendo".
    expect(r.conversas[1]).toMatchObject({ situacao: 'bot', conectado: false });
  });

  it('dono vê todas; barbeiro não entra; outra conta não enxerga nada', async () => {
    const r = (await dono.get('/conversas').expect(200)).body as ListaConversas;
    expect(r.aguardando).toBe(1);
    await barbeiro.get('/conversas').expect(403);
    const outra = (await intruso.get('/conversas').expect(200)).body as ListaConversas;
    expect(outra.conversas).toHaveLength(0);
    await intruso.get(`/conversas/${sessaoId}/mensagens`).expect(404);
    await recepcao.get(`/conversas?unidadeId=${a.unidadeB}`).expect(403);
  });

  it('mensagens da conversa em ordem', async () => {
    const ms = (await recepcao.get(`/conversas/${sessaoId}/mensagens`).expect(200))
      .body as MensagemDoCliente[];
    expect(ms.map((m) => m.texto)).toEqual(['oi', '4']);
  });
});

describe('quem é o cliente (08/12/2026)', () => {
  it('sem atendimento é novo; com comanda fechada de serviço conta, mostra o último e o próximo', async () => {
    const antes = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    const lucas = antes.conversas.find((c) => c.id === sessaoId)!;
    expect(lucas.historico).toMatchObject({ atendimentos: 0, ultimo: null, proximo: null });
    expect(lucas.historico.primeiraConversa).not.toBeNull();
    // Sem cliente cadastrado, o número também tem histórico (vazio).
    expect(antes.conversas.find((c) => c.id !== sessaoId)!.historico.atendimentos).toBe(0);

    const fechada = new Date(Date.now() - 3 * 86_400_000);
    const daqui2Dias = new Date(Date.now() + 2 * 86_400_000);
    await naConta(prisma, a.contaId, async (tx) => {
      const cliente = await tx.cliente.findFirstOrThrow({ where: { telefone: TELEFONE } });
      const usuario = await tx.usuario.findFirstOrThrow({ where: { email: a.emails.barbeiro } });
      const prof = await tx.profissional.create({
        data: { usuarioId: usuario.id, unidadeId: a.unidadeA, dataEntrada: new Date('2026-01-01') },
      });
      const servico = await tx.servico.create({
        data: { nome: 'Corte Conversa', duracaoMin: 30, unidadeIds: [a.unidadeA] },
      });
      const pomada = await tx.produto.create({
        data: { nome: 'Pomada Conversa', precoVenda: 3000, unidadeIds: [a.unidadeA] },
      });
      const base = { unidadeId: a.unidadeA, profissionalId: prof.id, clienteId: cliente.id };
      // Só comanda fechada com serviço conta: a de produto e a cancelada ficam de fora.
      await tx.comanda.create({
        data: {
          ...base,
          status: 'fechada',
          fechadaEm: fechada,
          itens: { create: [{ tipo: 'servico', servicoId: servico.id, precoUnitario: 4500 }] },
        },
      });
      await tx.comanda.create({
        data: {
          ...base,
          status: 'fechada',
          fechadaEm: new Date(),
          itens: { create: [{ tipo: 'produto', produtoId: pomada.id, precoUnitario: 3000 }] },
        },
      });
      await tx.comanda.create({
        data: {
          ...base,
          status: 'cancelada',
          itens: { create: [{ tipo: 'servico', servicoId: servico.id, precoUnitario: 4500 }] },
        },
      });
      await tx.agendamento.create({
        data: {
          ...base,
          inicio: daqui2Dias,
          fim: new Date(daqui2Dias.getTime() + 30 * 60_000),
        },
      });
    });
    const depois = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(depois.conversas.find((c) => c.id === sessaoId)!.historico).toMatchObject({
      atendimentos: 1,
      ultimo: { em: fechada.toISOString(), servicos: ['Corte Conversa'] },
      proximo: daqui2Dias.toISOString(),
    });
  });
});

describe('assumir', () => {
  it('assumir sem escrever: sai da espera, fica com a equipe; barbeiro não assume', async () => {
    await barbeiro.post(`/conversas/${sessaoId}/assumir`).expect(403);
    await recepcao.post(`/conversas/${sessaoId}/assumir`).expect(200);
    const lista = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(lista.aguardando).toBe(0);
    expect(lista.conversas.find((c) => c.id === sessaoId)?.situacao).toBe('atendimento');
    // Volta a esperar para os testes seguintes (o cliente escreveu de novo).
    await naConta(prisma, a.contaId, (tx) =>
      tx.botSessao.update({ where: { id: sessaoId }, data: { atendenteDesde: new Date() } }),
    );
  });
});

describe('responder e devolver', () => {
  it('sem WhatsApp conectado, a resposta não é aceita', async () => {
    const r = await recepcao
      .post(`/conversas/${sessaoId}/responder`, { texto: 'Olá!' })
      .expect(409);
    expect(r.body.erro.mensagem).toMatch(/desconectado/);
  });

  it('responder assume a conversa: sai da fila de espera e vai para o worker enviar', async () => {
    await naConta(prisma, a.contaId, (tx) =>
      tx.botConexao.create({
        data: {
          unidadeId: a.unidadeA,
          instancia: instanciaDaUnidade(a.unidadeA),
          status: 'conectado',
        },
      }),
    );
    await recepcao.post(`/conversas/${sessaoId}/responder`, { texto: '' }).expect(400);
    const r = await recepcao
      .post(`/conversas/${sessaoId}/responder`, { texto: 'Oi Lucas, aqui é a Ju!' })
      .expect(201);
    const lista = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(lista.aguardando).toBe(0);
    expect(lista.conversas.find((c) => c.id === sessaoId)).toMatchObject({
      situacao: 'atendimento',
      aguardandoDesde: null,
      ultimaMensagem: { texto: 'Oi Lucas, aqui é a Ju!', direcao: 'saida' },
      // Quem respondeu pelo painel aparece na lista (sugestão aprovada em 16/11/2026).
      equipe: { peloCelular: false, quem: expect.any(String) },
    });
    const job = await fila.getJob(`enviar_${r.body.id}`);
    expect(job?.data).toEqual({
      tipo: 'enviar',
      contaId: a.contaId,
      instancia: instanciaDaUnidade(a.unidadeA),
      mensagemIds: [r.body.id],
    });
    const m = await naConta(prisma, a.contaId, (tx) =>
      tx.mensagem.findUnique({ where: { id: r.body.id } }),
    );
    expect(m).toMatchObject({ direcao: 'saida', status: 'pendente', telefone: TELEFONE });
    // O tempo para a conversa parada voltar ao bot conta da resposta da equipe (revisão 08/12).
    const sessao = await naConta(prisma, a.contaId, (tx) =>
      tx.botSessao.findUniqueOrThrow({ where: { id: sessaoId } }),
    );
    const ultimaEm = Date.parse((sessao.sessao as { ultimaEm: string }).ultimaEm);
    expect(Date.now() - ultimaEm).toBeLessThan(60_000);
  });

  it('devolver ao bot manda o encerramento e o bot volta a responder', async () => {
    // A tela mostra o estado efetivamente gravado (testes de 19/11/2026).
    const dev = await recepcao.post(`/conversas/${sessaoId}/devolver`).expect(200);
    expect(dev.body).toEqual({ ok: true, situacao: 'bot' });
    const estados = (await recepcao.get(`/conversas/${sessaoId}/estados`).expect(200))
      .body as EstadoConversaRegistro[];
    expect(estados.at(-1)).toMatchObject({
      de: 'atendimento',
      para: 'bot',
      origem: 'painel_devolveu',
      origemTexto: 'Devolveu ao bot pelo painel',
      quem: expect.any(String),
    });
    expect(estados.map((e) => e.origem)).toContain('painel_respondeu');
    await barbeiro.get(`/conversas/${sessaoId}/estados`).expect(403);
    const lista = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(lista.conversas.find((c) => c.id === sessaoId)).toMatchObject({
      situacao: 'bot',
      conectado: true,
      ultimaMensagem: { texto: MENSAGENS_BOT_PADRAO.encerramento, direcao: 'saida' },
    });
    const s = await naConta(prisma, a.contaId, (tx) =>
      tx.botSessao.findUnique({ where: { id: sessaoId } }),
    );
    expect(s?.sessao).toMatchObject({ comAtendente: false });
  });
});

describe('mandar mensagem a um cliente pelo bot', () => {
  it('só para quem já escreveu: os outros recebem o motivo e a tela oferece o link', async () => {
    const novo = await naConta(prisma, a.contaId, (tx) =>
      tx.cliente.create({ data: { nome: 'Nunca Escreveu', telefone: '5511933330000' } }),
    );
    const r = (await recepcao.get(`/conversas/cliente/${novo.id}`).expect(200))
      .body as EnvioParaCliente;
    expect(r).toMatchObject({ podeBot: false, unidadeId: null });
    expect(r.motivo).toMatch(/ainda não escreveu/);
    await recepcao.post(`/conversas/cliente/${novo.id}`, { texto: 'Oi!' }).expect(409);
  });

  it('quem já conversou recebe pela unidade em que escreveu, e a conversa fica com a equipe', async () => {
    const clienteId = (await naConta(prisma, a.contaId, (tx) =>
      tx.cliente.findFirst({ where: { telefone: TELEFONE } }),
    ))!.id;
    const pode = (await dono.get(`/conversas/cliente/${clienteId}`).expect(200))
      .body as EnvioParaCliente;
    expect(pode).toMatchObject({ podeBot: true, unidadeId: a.unidadeA, unidade: 'Unidade A' });

    const r = await dono
      .post(`/conversas/cliente/${clienteId}`, { texto: 'Lucas, faz um tempo! Bora marcar?' })
      .expect(201);
    expect(r.body.conversaId).toBe(sessaoId);
    expect((await fila.getJob(`enviar_${r.body.id}`))?.data).toMatchObject({
      tipo: 'enviar',
      mensagemIds: [r.body.id],
    });
    const lista = (await recepcao.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(lista.conversas.find((c) => c.id === sessaoId)?.situacao).toBe('atendimento');

    await barbeiro.get(`/conversas/cliente/${clienteId}`).expect(403);
    await intruso.get(`/conversas/cliente/${clienteId}`).expect(404);
  });

  it('quem respondeu SAIR não recebe pelo bot', async () => {
    const clienteId = await naConta(prisma, a.contaId, async (tx) => {
      const c = await tx.cliente.findFirst({ where: { telefone: TELEFONE } });
      await tx.cliente.update({
        where: { id: c!.id },
        data: { consentimentoMsg: false, consentimentoEm: new Date() },
      });
      return c!.id;
    });
    const r = (await recepcao.get(`/conversas/cliente/${clienteId}`).expect(200))
      .body as EnvioParaCliente;
    expect(r.podeBot).toBe(false);
    expect(r.motivo).toMatch(/SAIR/);
  });
});
