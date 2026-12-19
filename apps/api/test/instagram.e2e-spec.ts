// ADR 0026, parte 1: conexão do Instagram pelo token e o webhook do aplicativo na Meta.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import { CABECALHO_ASSINATURA_META, type ProvedorInstagramFalso } from '@pente-fino/instagram';
import type {
  EstadoBot,
  EstadoInstagram,
  ListaConversas,
  RespostaSimulacao,
} from '@pente-fino/shared';
import { LINHA_PRINCIPAL } from '@pente-fino/shared';
import { createHmac, randomInt } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PROVEDOR_COBRANCA, type ProvedorCobrancaFalso } from '../src/cobranca/provedor.js';
import { PROVEDOR_INSTAGRAM } from '../src/instagram/provedor.js';
import { PlanoGuard } from '../src/assinatura/plano.guard.js';
import { Filas } from '../src/filas/filas.module.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let intruso: Cliente;
let provedor: ProvedorInstagramFalso;
let prisma: PrismaClient;
// Id único por execução: o índice de ig_usuario_id vale para o banco inteiro.
const ig = String(randomInt(1e9, 9e9));
const token = (id = ig, usuario = 'studio.centro') => `token-${id}-${usuario}`;

const assinar = (corpo: string, segredo = process.env.INSTAGRAM_APP_SECRET!) =>
  `sha256=${createHmac('sha256', segredo).update(corpo).digest('hex')}`;
const webhook = (corpo: object, assinatura?: string | null) => {
  const texto = JSON.stringify(corpo);
  const r = request(app.getHttpServer())
    .post('/webhooks/instagram')
    .set('content-type', 'application/json');
  const a = assinatura === undefined ? assinar(texto) : assinatura;
  if (a) r.set(CABECALHO_ASSINATURA_META, a);
  return r.send(texto);
};
const aviso = (id = ig) => ({
  object: 'instagram',
  entry: [
    {
      id,
      time: Date.now(),
      messaging: [
        {
          sender: { id: '900' },
          recipient: { id },
          timestamp: Date.now(),
          message: { mid: 'm1', text: 'oi' },
        },
      ],
    },
  ],
});

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  intruso = await como(app, b.emails.dono);
  provedor = app.get(PROVEDOR_INSTAGRAM);
  prisma = criarPrisma();
});

afterAll(async () => {
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('verificar e salvar (GET)', () => {
  const verificar = (t: string) =>
    request(app.getHttpServer())
      .get('/webhooks/instagram')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '1158201444' });

  it('devolve o desafio em texto quando o token de verificação confere', async () => {
    const r = await verificar(process.env.INSTAGRAM_WEBHOOK_TOKEN!).expect(200);
    expect(r.text).toBe('1158201444');
    expect(r.headers['content-type']).toContain('text/plain');
  });

  it('token errado: 403', async () => {
    await verificar('outro-token-qualquer').expect(403);
  });
});

describe('conexão pelo token', () => {
  it('a tela mostra a URL do webhook e as unidades sem Instagram', async () => {
    const r = await dono.get('/instagram').expect(200);
    const e = r.body as EstadoInstagram;
    expect(e.webhook).toEqual({
      url: expect.stringMatching(/\/webhooks\/instagram$/),
      pronto: true,
    });
    expect(e.unidades.find((u) => u.unidadeId === a.unidadeA)?.conectada).toBeNull();
  });

  it('só o dono vê e conecta', async () => {
    await gestor.get('/instagram').expect(403);
    await gestor.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(403);
  });

  it('token que a Meta recusa: 400 com a explicação', async () => {
    const r = await dono
      .put(`/instagram/${a.unidadeA}`)
      .send({ token: 'um-token-que-nao-vale-nada-123' })
      .expect(400);
    expect(JSON.stringify(r.body)).toContain('não aceitou');
  });

  it('conecta, guarda o token cifrado e assina o webhook', async () => {
    const r = await dono.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(200);
    const u = (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA);
    expect(u?.conectada).toMatchObject({ usuario: 'studio.centro', status: 'conectado' });
    expect(JSON.stringify(r.body)).not.toContain(token());
    expect(provedor.assinados).toContain(ig);
    const linha = await naConta(prisma, a.contaId, (tx) =>
      tx.instagramConexao.findUniqueOrThrow({ where: { unidadeId: a.unidadeA } }),
    );
    expect(linha.tokenCifrado).not.toContain(token());
    expect(linha.botModo).toBe('desligado');
  });

  it('a mesma conta do Instagram em outro negócio: 409', async () => {
    await intruso.put(`/instagram/${b.unidadeA}`).send({ token: token() }).expect(409);
  });
});

describe('avisos da Meta (POST)', () => {
  it('sem assinatura ou com assinatura errada: 401', async () => {
    await webhook(aviso(), null).expect(401);
    await webhook(aviso(), assinar('{}', 'outro-segredo-qualquer')).expect(401);
  });

  it('assinado: marca o último aviso na conta conectada; conta desconhecida é ignorada', async () => {
    await webhook(aviso()).expect(200);
    await webhook(aviso('123')).expect(200);
    const r = await dono.get('/instagram').expect(200);
    const u = (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA);
    expect(u?.conectada?.ultimoWebhookEm).toEqual(expect.any(String));
  });

  it('desconectar apaga a conexão', async () => {
    await dono.delete(`/instagram/${a.unidadeA}`).expect(200);
    const r = await dono.get('/instagram').expect(200);
    expect(
      (r.body as EstadoInstagram).unidades.find((x) => x.unidadeId === a.unidadeA)?.conectada,
    ).toBeNull();
    await dono.delete(`/instagram/${a.unidadeA}`).expect(404);
  });
});

describe('adicional na assinatura (R$ 10,00 por conta, incluído no Pro e no Premium)', () => {
  it('Premium: a tela diz que vem no plano e conectar não mexe na assinatura', async () => {
    const r = await dono.get('/instagram').expect(200);
    expect((r.body as EstadoInstagram).preco).toEqual({ incluso: true, porConta: 0 });
  });

  it('Básico com assinatura: conectar soma R$ 10,00 e desconectar tira', async () => {
    const cobranca = app.get<ProvedorCobrancaFalso>(PROVEDOR_COBRANCA);
    const espiao = vi.spyOn(cobranca, 'atualizarAssinatura');
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({
        where: { id: a.contaId },
        data: { plano: 'basico', ciclo: 'mensal', asaasAssinaturaId: `sub_ig_${ig}` },
      }),
    );
    try {
      const estado = await dono.get('/instagram').expect(200);
      expect((estado.body as EstadoInstagram).preco).toEqual({ incluso: false, porConta: 1000 });
      const semInstagram = (await dono.get('/conta/assinatura').expect(200)).body.precoPorMes;

      await dono.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(200);
      const ligado = espiao.mock.calls.at(-1)![1];
      expect(ligado.descricao).toContain('+ Instagram');
      const assinatura = (await dono.get('/conta/assinatura').expect(200)).body;
      expect(assinatura.instagram).toEqual({ contas: 1, incluso: false });
      expect(assinatura.precoPorMes).toBe(semInstagram + 1000);
      expect(ligado.valor).toBe(assinatura.precoPorMes);

      await dono.delete(`/instagram/${a.unidadeA}`).expect(200);
      const desligado = espiao.mock.calls.at(-1)![1];
      expect(desligado.valor).toBe(semInstagram);
      expect(desligado.descricao).not.toContain('Instagram');
    } finally {
      espiao.mockRestore();
      await naConta(prisma, a.contaId, (tx) =>
        tx.conta.update({
          where: { id: a.contaId },
          data: { plano: 'premium', asaasAssinaturaId: null },
        }),
      );
    }
  });
});

describe('Direct em Conversas (I2)', () => {
  const contato = String(randomInt(1e9, 9e9));
  const velho = String(randomInt(1e9, 9e9));
  const entrada = (quem: string, horasAtras = 0) =>
    naConta(prisma, a.contaId, async (tx) => {
      await tx.mensagem.create({
        data: {
          unidadeId: a.unidadeA,
          telefone: `ig:${quem}`,
          canal: 'instagram',
          direcao: 'entrada',
          texto: 'Oi, tem horário?',
          status: 'recebida',
          idExterno: `mid.${quem}.${Date.now()}`,
          enviadaEm: new Date(Date.now() - horasAtras * 3_600_000),
        },
      });
      return tx.botSessao.upsert({
        where: {
          unidadeId_linha_telefone: {
            linha: LINHA_PRINCIPAL,
            unidadeId: a.unidadeA,
            telefone: `ig:${quem}`,
          },
        },
        create: {
          unidadeId: a.unidadeA,
          telefone: `ig:${quem}`,
          canal: 'instagram',
          contatoNome: `cliente.${quem}`,
          sessao: {},
          atendenteDesde: new Date(),
        },
        update: {},
      });
    });
  let sessaoId = '';

  beforeAll(async () => {
    await dono.put(`/instagram/${a.unidadeA}`).send({ token: token() }).expect(200);
    sessaoId = (await entrada(contato)).id;
  });

  it('o webhook põe o Direct na fila de entrada (o worker grava)', async () => {
    const filas = app.get(Filas);
    const antes = await filas.instagramEntrada.getJobCounts('waiting', 'active', 'completed');
    await webhook(aviso()).expect(200);
    const depois = await filas.instagramEntrada.getJobCounts('waiting', 'active', 'completed');
    const soma = (c: Record<string, number>) => Object.values(c).reduce((x, y) => x + y, 0);
    expect(soma(depois)).toBeGreaterThan(soma(antes));
  });

  it('a conversa aparece com o canal, o @usuario e a janela aberta', async () => {
    const r = await dono.get('/conversas').query({ unidadeId: a.unidadeA }).expect(200);
    const c = (r.body as ListaConversas).conversas.find((x) => x.id === sessaoId);
    expect(c).toMatchObject({
      canal: 'instagram',
      contatoNome: `cliente.${contato}`,
      conectado: true,
      instagram: { podeResponder: true, motivo: null, botModo: 'desligado' },
    });
    expect((r.body as ListaConversas).instagram).toBe(true);
  });

  it('responder pelo painel grava a saída do Instagram e põe na fila de envio', async () => {
    const r = await dono
      .post(`/conversas/${sessaoId}/responder`)
      .send({ texto: 'Tem sim, sábado às 10h!' })
      .expect(201);
    const m = await naConta(prisma, a.contaId, (tx) =>
      tx.mensagem.findUniqueOrThrow({ where: { id: r.body.id } }),
    );
    expect(m).toMatchObject({ canal: 'instagram', status: 'pendente', telefone: `ig:${contato}` });
    expect(await app.get(Filas).instagramSaida.getJob(`ig_${m.id}`)).toBeTruthy();
  });

  it('devolver ao bot: só com o bot ligado no Instagram, e sem mandar mensagem', async () => {
    const r = await dono.post(`/conversas/${sessaoId}/devolver`).send({}).expect(409);
    expect(JSON.stringify(r.body)).toContain('desligado no Instagram');
    const ligar = (botModo: string) =>
      naConta(prisma, a.contaId, (tx) =>
        tx.instagramConexao.update({ where: { unidadeId: a.unidadeA }, data: { botModo } }),
      );
    const saidas = () =>
      naConta(prisma, a.contaId, (tx) =>
        tx.mensagem.count({ where: { telefone: `ig:${contato}`, direcao: 'saida' } }),
      );
    await ligar('sempre');
    try {
      const antes = await saidas();
      const d = await dono.post(`/conversas/${sessaoId}/devolver`).send({}).expect(200);
      expect(d.body).toEqual({ ok: true, situacao: 'bot' });
      expect(await saidas()).toBe(antes);
      const lista = await dono.get('/conversas').query({ unidadeId: a.unidadeA }).expect(200);
      const c = (lista.body as ListaConversas).conversas.find((x) => x.id === sessaoId);
      expect(c).toMatchObject({ situacao: 'bot', instagram: { botModo: 'sempre' } });
    } finally {
      await ligar('desligado');
    }
  });

  it('passou de 24 horas: a regra da Meta recusa (409) e a tela sabe por quê', async () => {
    const s = await entrada(velho, 25);
    const r = await dono
      .post(`/conversas/${s.id}/responder`)
      .send({ texto: 'Desculpe a demora' })
      .expect(409);
    expect(JSON.stringify(r.body)).toContain('24 horas');
    const lista = await dono.get('/conversas').query({ unidadeId: a.unidadeA }).expect(200);
    const c = (lista.body as ListaConversas).conversas.find((x) => x.id === s.id);
    expect(c?.instagram?.podeResponder).toBe(false);
  });

  it('vincular a um cliente novo: a conversa e as mensagens passam a ser dele', async () => {
    await dono
      .post(`/conversas/${sessaoId}/vincular`)
      .send({ clienteNovo: { nome: 'Cliente do Direct' } })
      .expect(200);
    const s = await naConta(prisma, a.contaId, (tx) =>
      tx.botSessao.findUniqueOrThrow({ where: { id: sessaoId }, include: { cliente: true } }),
    );
    expect(s.cliente?.nome).toBe('Cliente do Direct');
    const soltas = await naConta(prisma, a.contaId, (tx) =>
      tx.mensagem.count({ where: { telefone: `ig:${contato}`, clienteId: null } }),
    );
    expect(soltas).toBe(0);
  });

  it('plano sem o bot (Básico): o Direct responde; mandar no WhatsApp continua do bot', async () => {
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({ where: { id: a.contaId }, data: { plano: 'basico' } }),
    );
    try {
      // O plano fica guardado 15 s no guard: limpa para valer na hora.
      app.get(PlanoGuard).esquecer(a.contaId);
      await dono
        .post(`/conversas/${sessaoId}/responder`)
        .send({ texto: 'Confirmado!' })
        .expect(201);
      const s = await naConta(prisma, a.contaId, (tx) =>
        tx.botSessao.findUniqueOrThrow({ where: { id: sessaoId } }),
      );
      await dono
        .post(`/conversas/cliente/${s.clienteId}`)
        .send({ texto: 'Oi pelo WhatsApp' })
        .expect(403);
    } finally {
      await naConta(prisma, a.contaId, (tx) =>
        tx.conta.update({ where: { id: a.contaId }, data: { plano: 'premium' } }),
      );
      app.get(PlanoGuard).esquecer(a.contaId);
    }
  });
});

describe('bot no Instagram (I3)', () => {
  it('a tela Bot mostra a conta conectada com o bot desligado por padrão', async () => {
    const r = await dono.get('/bot').expect(200);
    const u = (r.body as EstadoBot).unidades.find((x) => x.id === a.unidadeA)!;
    expect(u.instagram).toMatchObject({ usuario: 'studio.centro', botModo: 'desligado' });
  });

  it('só o dono escolhe quando o bot responde no Instagram; modo inválido: 400', async () => {
    await gestor.put(`/bot/instagram/${a.unidadeA}`).send({ modo: 'sempre' }).expect(403);
    await dono.put(`/bot/instagram/${a.unidadeA}`).send({ modo: 'as_vezes' }).expect(400);
    await dono.put(`/bot/instagram/${a.unidadeA}`).send({ modo: 'sempre' }).expect(200);
    const c = await naConta(prisma, a.contaId, (tx) =>
      tx.instagramConexao.findUniqueOrThrow({ where: { unidadeId: a.unidadeA } }),
    );
    expect(c.botModo).toBe('sempre');
  });

  it('unidade sem Instagram conectado: 404', async () => {
    await dono.put(`/bot/instagram/${a.unidadeB}`).send({ modo: 'sempre' }).expect(404);
  });

  it('simulador "como no Instagram": sem o convite de avisos', async () => {
    const corpo = { unidadeId: a.unidadeA, entrada: 'oi', sessao: null, cliente: null };
    const whats = await dono.post('/bot/simular').send(corpo).expect(200);
    const insta = await dono
      .post('/bot/simular')
      .send({ ...corpo, canal: 'instagram' })
      .expect(200);
    const texto = (r: { body: RespostaSimulacao }) => r.body.respostas.join('\n');
    expect(texto(insta)).not.toMatch(/SAIR/);
    expect(insta.body.anexos).toBeUndefined();
    expect(texto(whats).length).toBeGreaterThan(0);
  });

  it('PDF do menu por link: só <id>.pdf; o resto é 404', async () => {
    await request(app.getHttpServer()).get('/publico/arquivos/..%2F.env').expect(404);
    await request(app.getHttpServer())
      .get('/publico/arquivos/0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b.pdf')
      .expect(404);
  });
});

describe('aba Instagram: onde o Direct aparece', () => {
  const contato = String(randomInt(1e9, 9e9));
  beforeAll(async () => {
    await naConta(prisma, a.contaId, (tx) =>
      tx.botSessao.create({
        data: {
          unidadeId: a.unidadeA,
          telefone: `ig:${contato}`,
          canal: 'instagram',
          sessao: {},
          atendenteDesde: new Date(),
        },
      }),
    );
  });
  const temDirect = (l: ListaConversas) => l.conversas.some((c) => c.canal === 'instagram');

  it('padrão: o Direct aparece em Conversas e na aba Instagram', async () => {
    const conversas = (await dono.get('/conversas').expect(200)).body as ListaConversas;
    expect(temDirect(conversas)).toBe(true);
    const aba = (await dono.get('/conversas?canal=instagram').expect(200)).body as ListaConversas;
    expect(aba.conversas.every((c) => c.canal === 'instagram')).toBe(true);
    expect(temDirect(aba)).toBe(true);
  });

  it('só o dono escolhe; "só na aba Instagram" tira o Direct de Conversas e da contagem', async () => {
    await gestor.put('/instagram/direct').send({ lugar: 'instagram' }).expect(403);
    await dono.put('/instagram/direct').send({ lugar: 'em_todo_lugar' }).expect(400);
    const r = await dono.put('/instagram/direct').send({ lugar: 'instagram' }).expect(200);
    expect((r.body as EstadoInstagram).directEm).toBe('instagram');
    try {
      const conversas = (await dono.get('/conversas').expect(200)).body as ListaConversas;
      expect(temDirect(conversas)).toBe(false);
      expect(conversas.instagram).toBe(false);
      const aba = (await dono.get('/conversas?canal=instagram').expect(200)).body as ListaConversas;
      expect(temDirect(aba)).toBe(true);
      expect(aba.aguardando).toBeGreaterThan(0);
      const s = await dono.get('/conta/situacao').expect(200);
      expect(s.body).toMatchObject({ instagram: true, directEm: 'instagram' });
    } finally {
      await dono.put('/instagram/direct').send({ lugar: 'conversas' }).expect(200);
    }
  });
});

describe('fluxo do bot no Instagram: o do WhatsApp ou um próprio', () => {
  const fluxo = (f: string) => dono.put('/instagram/fluxo').send({ fluxo: f });
  const bot = async (q = '') => (await dono.get(`/bot${q}`).expect(200)).body as EstadoBot;

  it('padrão: usa o do WhatsApp; só o dono muda; opção inválida: 400', async () => {
    const r = await dono.get('/instagram').expect(200);
    expect(r.body).toMatchObject({ fluxo: 'whatsapp', fluxoPublicado: false });
    await gestor.put('/instagram/fluxo').send({ fluxo: 'proprio' }).expect(403);
    await fluxo('outro').expect(400);
  });

  it('"criar um diferente" começa como cópia e se edita sem mexer no do WhatsApp', async () => {
    const whats = await bot();
    const r = await fluxo('proprio').expect(200);
    expect(r.body).toMatchObject({ fluxo: 'proprio', fluxoPublicado: true });
    const copia = await bot('?canal=instagram');
    expect(copia.publicado.menu).toEqual(whats.publicado.menu);
    expect(copia).toMatchObject({ fluxoInstagram: 'proprio', escopo: { canal: 'instagram' } });

    const menu = structuredClone(copia.publicado.menu);
    menu.menu.texto = 'Menu só do Direct';
    await dono.put('/bot/menu?canal=instagram').send(menu).expect(200);
    expect((await bot()).rascunho).toBeNull();
    await dono.post('/bot/menu/publicar?canal=instagram').expect(204);
    expect((await bot('?canal=instagram')).publicado.menu.menu.texto).toBe('Menu só do Direct');
    expect((await bot()).publicado.menu).toEqual(whats.publicado.menu);

    // O simulador "como no Instagram" usa o fluxo do Instagram.
    const corpo = { unidadeId: a.unidadeA, entrada: 'oi', sessao: null, cliente: null };
    const teste = (canal: string) =>
      dono
        .post('/bot/simular')
        .send({ ...corpo, canal })
        .expect(200)
        .then((x) => x.body as RespostaSimulacao);
    expect((await teste('instagram')).diagnostico.deQuem).toBe('instagram');
    expect((await teste('whatsapp')).diagnostico.deQuem).not.toBe('instagram');
  });

  it('é um fluxo só para a conta: com unidade, 400', async () => {
    await dono.get(`/bot?canal=instagram&unidadeId=${a.unidadeA}`).expect(400);
  });

  it('voltar ao do WhatsApp guarda o fluxo do Instagram', async () => {
    await fluxo('whatsapp').expect(200);
    await fluxo('proprio').expect(200);
    expect((await bot('?canal=instagram')).publicado.menu.menu.texto).toBe('Menu só do Direct');
    await fluxo('whatsapp').expect(200);
  });
});
