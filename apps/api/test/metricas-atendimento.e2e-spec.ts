// Números do atendimento (o agente de WhatsApp como produto, 18/12/2026): só dono e gestor, só a
// própria conta, e o período limitado a três meses.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import { dataLocal, type MetricasAtendimentoNaTela } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
let prisma: PrismaClient;
// Desde uma hora atrás: o teste não falha logo depois da meia-noite.
const desde = dataLocal(new Date(Date.now() - 3_600_000));
const hoje = dataLocal(new Date());

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  prisma = criarPrisma();
  const agora = Date.now();
  await naConta(prisma, a.contaId, async (tx) => {
    const dono = await tx.usuario.findFirstOrThrow({ where: { email: a.emails.dono } });
    const s = await tx.botSessao.create({
      data: {
        unidadeId: a.unidadeA,
        telefone: '5511900000001',
        sessao: { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: true },
      },
    });
    const base = { unidadeId: a.unidadeA, status: 'recebida' as const };
    await tx.mensagem.createMany({
      data: [
        {
          ...base,
          telefone: '5511900000001',
          direcao: 'entrada',
          texto: 'oi',
          criadoEm: new Date(agora - 30 * 60_000),
        },
        {
          ...base,
          telefone: '5511900000002',
          direcao: 'entrada',
          texto: 'preço?',
          criadoEm: new Date(agora - 20 * 60_000),
        },
        {
          ...base,
          status: 'enviada',
          telefone: '5511900000001',
          direcao: 'saida',
          texto: 'Olá, sou a equipe',
          autorId: dono.id,
          criadoEm: new Date(agora - 25 * 60_000),
        },
      ],
    });
    await tx.botSessaoEvento.create({
      data: {
        unidadeId: a.unidadeA,
        sessaoId: s.id,
        de: 'bot',
        para: 'aguardando',
        origem: 'cliente_pediu',
        criadoEm: new Date(agora - 30 * 60_000),
      },
    });
  });
});

afterAll(async () => {
  await prisma.$disconnect();
  await app.close();
});

describe('métricas do atendimento', () => {
  it('dono vê conversas, novos, o que o bot resolveu e quem respondeu', async () => {
    const dono = await como(app, a.emails.dono);
    const r = (
      await dono
        .get(`/conversas/metricas?de=${desde}&ate=${hoje}&unidadeId=${a.unidadeA}`)
        .expect(200)
    ).body as MetricasAtendimentoNaTela;
    expect(r).toMatchObject({
      conversas: 2,
      novos: 2,
      pediramEquipe: 1,
      resolvidasPeloBot: 1,
      semResposta: 0,
      primeiraRespostaMin: 5,
    });
    expect(r.porPessoa).toMatchObject([{ conversas: 1, mensagens: 1, primeiras: 1 }]);
    expect(r.porPessoa[0]!.nome).toBeTruthy();
  });

  it('recepção e profissional não veem; outra conta vê só a dela', async () => {
    const recepcao = await como(app, a.emails.recepcao);
    await recepcao.get(`/conversas/metricas?de=${hoje}&ate=${hoje}`).expect(403);
    const barbeiro = await como(app, a.emails.barbeiro);
    await barbeiro.get(`/conversas/metricas?de=${hoje}&ate=${hoje}`).expect(403);
    const outro = await como(app, b.emails.dono);
    const r = (await outro.get(`/conversas/metricas?de=${hoje}&ate=${hoje}`).expect(200))
      .body as MetricasAtendimentoNaTela;
    expect(r.conversas).toBe(0);
  });

  it('período de mais de três meses é recusado', async () => {
    const dono = await como(app, a.emails.dono);
    const r = await dono.get('/conversas/metricas?de=2026-01-01&ate=2026-12-01').expect(400);
    expect(JSON.stringify(r.body)).toContain('três meses');
  });
});
