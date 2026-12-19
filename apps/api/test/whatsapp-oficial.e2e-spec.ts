// API oficial do WhatsApp (ADR 0038): ligar a unidade, receber os avisos da Meta e voltar ao QR Code.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, instanciaDaUnidade, naConta, type PrismaClient } from '@pente-fino/db';
import {
  FILA_WHATSAPP_ENTRADA,
  TIPOS_MODELO,
  type ConexaoBot,
  type EstadoBot,
  type EstadoNumeroWhatsapp,
  type NumerosDaUnidade,
} from '@pente-fino/shared';
import type { ProvedorFalso, WhatsappOficialFalso } from '@pente-fino/whatsapp';
import { Queue } from 'bullmq';
import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHmac,
  publicEncrypt,
  randomBytes,
} from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { CONFIGURACAO, type Configuracao } from '../src/config/configuracao.js';
import { PROVEDOR_WHATSAPP, WHATSAPP_OFICIAL } from '../src/whatsapp/provedor.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let outroDono: Cliente;
let meta: WhatsappOficialFalso;
let fila: Queue;
let prisma: PrismaClient;

const sufixo = String(Date.now()).slice(-8);
const NUMERO = `55119${sufixo}`;
const TELEFONE_ID = `9${NUMERO}`;
const WABA = `7${NUMERO}`;
const CLIENTE = `55118${sufixo}`;
const instancia = `wa-${TELEFONE_ID}`;
const corpo = { codigo: `codigo-${NUMERO}`, wabaId: WABA };

const avisar = (value: object, field = 'messages', segredo = process.env.WHATSAPP_APP_SECRET!) => {
  const texto = JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ id: WABA, changes: [{ field, value }] }],
  });
  return request(app.getHttpServer())
    .post('/webhooks/whatsapp-oficial')
    .set('content-type', 'application/json')
    .set(
      'x-hub-signature-256',
      `sha256=${createHmac('sha256', segredo).update(texto).digest('hex')}`,
    )
    .send(texto);
};
const doNumero = (v: object) => ({ metadata: { phone_number_id: TELEFONE_ID }, ...v });
const linha = () =>
  naConta(prisma, a.contaId, (tx) =>
    tx.whatsappOficial.findFirst({ where: { conexao: { unidadePrincipalId: a.unidadeA } } }),
  );

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  outroDono = await como(app, b.emails.dono);
  meta = app.get(WHATSAPP_OFICIAL);
  fila = new Queue(FILA_WHATSAPP_ENTRADA, { connection: { url: process.env.REDIS_URL! } });
  prisma = criarPrisma();
});

afterAll(async () => {
  const jobs = await fila.getJobs(['waiting', 'delayed', 'completed', 'failed']);
  await Promise.all(jobs.filter((j) => j.data?.instancia === instancia).map((j) => j.remove()));
  await fila.close();
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('conectar', () => {
  it('só o dono liga: a Meta cobra no cartão dele', async () => {
    await gestor.post(`/bot/conexao/${a.unidadeA}/oficial`, corpo).expect(403);
    expect(await linha()).toBeNull();
  });

  it('código vencido ou recusado não grava nada', async () => {
    const r = await dono
      .post(`/bot/conexao/${a.unidadeA}/oficial`, { ...corpo, codigo: 'vencido' })
      .expect(409);
    expect(JSON.stringify(r.body)).toContain('aceite as permissões');
    expect(await linha()).toBeNull();
  });

  it('liga o número, assina os avisos, envia os modelos e encerra o QR Code', async () => {
    await dono.post(`/bot/conexao/${a.unidadeA}`).expect(200);
    const qr: ProvedorFalso = app.get(PROVEDOR_WHATSAPP);
    const encerrar = vi.spyOn(qr, 'desconectar');
    const r = await dono.post(`/bot/conexao/${a.unidadeA}/oficial`, corpo).expect(200);
    const c = r.body as ConexaoBot;
    expect(c).toMatchObject({ status: 'conectado', tipo: 'oficial', numero: NUMERO, qr: null });
    expect(c.oficial?.modelos).toHaveLength(TIPOS_MODELO.length);
    expect(c.oficial?.modelos.every((m) => m.situacao === 'aprovado')).toBe(true);
    expect(c.oficial?.gasto.centavos).toBe(0);
    expect(encerrar).toHaveBeenCalledWith(instanciaDaUnidade(a.unidadeA));
    expect(meta.assinados.has(WABA)).toBe(true);
  });

  it('o acesso fica cifrado e nunca volta para a tela nem para a auditoria', async () => {
    const token = `token-${NUMERO}`;
    const l = await linha();
    expect(l?.tokenCifrado).toBeTruthy();
    expect(l?.tokenCifrado).not.toContain(token);
    const tela = await dono.get(`/bot/conexao/${a.unidadeA}`).expect(200);
    expect(JSON.stringify(tela.body)).not.toContain(token);
    expect(JSON.stringify(tela.body)).not.toContain(l!.tokenCifrado);
    const auditoria = await naConta(prisma, a.contaId, (tx) =>
      tx.auditoria.findMany({ where: { entidade: 'bot_conexao' } }),
    );
    expect(auditoria.some((x) => x.acao === 'conectar_oficial')).toBe(true);
    expect(JSON.stringify(auditoria)).not.toContain(token);
    expect(JSON.stringify(auditoria)).not.toContain(corpo.codigo);
  });

  it('com a API oficial ligada, o QR Code pede para desconectar antes', async () => {
    await dono.post(`/bot/conexao/${a.unidadeA}`).expect(409);
    const e = (await dono.get('/bot').expect(200)).body as EstadoBot;
    expect(e.janelaOficial).toMatchObject({ teste: true });
    expect(e.unidades.find((u) => u.id === a.unidadeA)?.conexao?.tipo).toBe('oficial');
  });

  it('o mesmo número não liga em outra conta', async () => {
    await outroDono.post(`/bot/conexao/${b.unidadeA}/oficial`, corpo).expect(409);
    const r = await outroDono.get(`/bot/conexao/${b.unidadeA}`).expect(200);
    expect(r.body.status).toBe('desconectado');
  });

  it('número fora do celular (chip novo ou o digital da Meta) é registrado, sempre com o mesmo PIN', async () => {
    const novo = `55117${sufixo}`;
    const telefoneId = `9${novo}`;
    const ligar = () =>
      outroDono.post(`/bot/conexao/${b.unidadeA}/oficial`, {
        codigo: `codigo-novo-${novo}`,
        wabaId: `7${novo}`,
      });
    const desligar = () => outroDono.delete(`/bot/conexao/${b.unidadeA}`).expect(200);
    await ligar().expect(200);
    const pin = meta.registrados.get(telefoneId)!;
    expect(pin).toMatch(/^\d{6}$/);
    await desligar();
    // Fora da nuvem de novo: registra com o mesmo PIN, que a Meta guardou como senha do número.
    meta.naNuvem.delete(telefoneId);
    await ligar().expect(200);
    expect(meta.registrados.get(telefoneId)).toBe(pin);
    await desligar();
    // Senha de duas etapas posta por outra pessoa: o dono sabe o que fazer.
    meta.naNuvem.delete(telefoneId);
    meta.registrados.set(telefoneId, '000000');
    const r = await ligar().expect(409);
    expect(r.body.erro.mensagem).toMatch(/Verificação em duas etapas/);
  });

  it('piloto: quem não está na lista não vê nem liga', async () => {
    const config: Configuracao = app.get(CONFIGURACAO);
    const antes = config.whatsappOficial.liberado;
    try {
      config.whatsappOficial.liberado = [a.emails.dono.toLowerCase()];
      expect((await outroDono.get('/bot').expect(200)).body.janelaOficial).toBeNull();
      expect((await dono.get('/bot').expect(200)).body.janelaOficial).not.toBeNull();
      await outroDono
        .post(`/bot/conexao/${b.unidadeA}/oficial`, {
          codigo: 'codigo-5511900000001',
          wabaId: '123456',
        })
        .expect(403);
    } finally {
      config.whatsappOficial.liberado = antes;
    }
  });
});

describe('tela de agendamento (ADR 0039)', () => {
  const ligar = (ligada: boolean, quem = dono) =>
    quem.put(`/bot/conexao/${a.unidadeA}/tela`, { ligada });
  /** Faz o papel do WhatsApp do cliente: cifra o pedido e abre a resposta. */
  const pedir = async (pedido: object, segredo = process.env.WHATSAPP_APP_SECRET!) => {
    const chave = randomBytes(16);
    const iv = randomBytes(16);
    const c = createCipheriv('aes-128-gcm', chave, iv);
    const dados = Buffer.concat([c.update(JSON.stringify(pedido)), c.final(), c.getAuthTag()]);
    const texto = JSON.stringify({
      encrypted_flow_data: dados.toString('base64'),
      encrypted_aes_key: publicEncrypt(
        {
          key: meta.chaves.get(TELEFONE_ID)!,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        chave,
      ).toString('base64'),
      initial_vector: iv.toString('base64'),
    });
    const r = await request(app.getHttpServer())
      .post(`/webhooks/whatsapp-tela/${TELEFONE_ID}`)
      .set('content-type', 'application/json')
      .set(
        'x-hub-signature-256',
        `sha256=${createHmac('sha256', segredo).update(texto).digest('hex')}`,
      )
      .send(texto);
    const abrir = () => {
      const b = Buffer.from(r.text, 'base64');
      const d = createDecipheriv('aes-128-gcm', chave, Buffer.from(iv.map((x) => x ^ 0xff)));
      d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString());
    };
    return { status: r.status, corpo: r.body, abrir };
  };

  it('só o dono liga; a chave fica cifrada e fora da tela', async () => {
    await ligar(true, gestor).expect(403);
    const r = (await ligar(true).expect(200)).body as ConexaoBot;
    expect(r.oficial?.tela).toEqual({ ligada: true, problema: null, disponivel: true });
    expect(JSON.stringify(r)).not.toContain('PRIVATE');
    const l = await linha();
    expect(l?.telaFlowId).toBe(`tela-${TELEFONE_ID}`);
    expect(l?.telaChaveCifrada).not.toContain('PRIVATE');
  });

  it('empresa sem verificação: mostra o limite e não oferece a tela', async () => {
    const antes = meta.saudeFalsa;
    meta.saudeFalsa = { empresaVerificada: false, limite: 250, qualidade: 'media' };
    await naConta(prisma, a.contaId, (tx) =>
      tx.whatsappOficial.updateMany({ where: { unidadeId: a.unidadeA }, data: { saudeEm: null } }),
    );
    const r = (await dono.get(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot;
    expect(r.oficial?.saude).toEqual(meta.saudeFalsa);
    expect(r.oficial?.tela?.disponivel).toBe(false);
    meta.saudeFalsa = antes;
    await naConta(prisma, a.contaId, (tx) =>
      tx.whatsappOficial.updateMany({ where: { unidadeId: a.unidadeA }, data: { saudeEm: null } }),
    );
  });

  it('confere a assinatura e a cifra, e responde à conferência da Meta', async () => {
    expect((await pedir({ action: 'ping' }, 'outro-segredo-qualquer')).status).toBe(432);
    const r = await pedir({ version: '3.0', action: 'ping' });
    expect(r.status).toBe(200);
    expect(r.abrir()).toEqual({ data: { status: 'active' } });
    const texto =
      '{"encrypted_flow_data":"eA==","encrypted_aes_key":"eA==","initial_vector":"eA=="}';
    const assinatura = createHmac('sha256', process.env.WHATSAPP_APP_SECRET!).update(texto);
    await request(app.getHttpServer())
      .post(`/webhooks/whatsapp-tela/${TELEFONE_ID}`)
      .set('content-type', 'application/json')
      .set('x-hub-signature-256', `sha256=${assinatura.digest('hex')}`)
      .send(texto)
      .expect(421);
  });

  it('abre a tela pelo código do botão; sem ele, diz que não vale mais', async () => {
    const fora = await pedir({ action: 'INIT', flow_token: 'inventado' });
    expect(fora.status).toBe(427);
    expect(fora.corpo.error_msg).toContain('AGENDAR');
    const codigo = `codigo-${sufixo}`;
    await naConta(prisma, a.contaId, (tx) =>
      tx.telaAgendamento.create({
        data: {
          unidadeId: a.unidadeA,
          telefone: CLIENTE,
          codigo,
          agenda: { passo: 'servico', servicoIds: [], opcoes: [], pagina: 0, erros: 0 },
          venceEm: new Date(Date.now() + 3_600_000),
        },
      }),
    );
    const r = await pedir({ action: 'INIT', flow_token: codigo });
    expect(r.status).toBe(200);
    expect(r.abrir()).toMatchObject({ screen: 'SERVICOS' });
    const erro = await pedir({ action: 'data_exchange', flow_token: codigo, data: { error: 'x' } });
    expect(erro.abrir()).toEqual({ data: { acknowledged: true } });
  });

  it('suspensa pela Meta aparece para o dono; desligar funciona na hora', async () => {
    await avisar(
      { event: 'FLOW_STATUS_CHANGE', flow_id: `tela-${TELEFONE_ID}`, new_status: 'BLOCKED' },
      'flows',
    ).expect(200);
    const r = (await dono.get(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot;
    expect(r.oficial?.tela?.problema).toContain('suspendeu');
    const d = (await ligar(false).expect(200)).body as ConexaoBot;
    expect(d.oficial?.tela?.ligada).toBe(false);
  });
});

describe('número a mais pela API oficial (ADR 0042)', () => {
  const NUMERO2 = `55117${sufixo}`;
  let id = '';
  const rota = () => `/bot/numeros/${a.unidadeA}/${id}`;

  it('o dono liga o número a mais na mesma conta da Meta, sem mexer no principal', async () => {
    const lista = (await dono.post(`/bot/numeros/${a.unidadeA}`, { nome: 'Vendas' }).expect(201))
      .body as NumerosDaUnidade;
    id = lista.numeros.find((n) => !n.principal)!.id;
    const pedido = { codigo: `codigo-${NUMERO2}`, wabaId: WABA };
    await gestor.post(`${rota()}/oficial`, pedido).expect(403);
    const r = (await dono.post(`${rota()}/oficial`, pedido).expect(200))
      .body as EstadoNumeroWhatsapp;
    expect(r).toMatchObject({ tipo: 'oficial', status: 'conectado', numero: NUMERO2, qr: null });
    expect(r.oficial?.modelos).toHaveLength(TIPOS_MODELO.length);
    // A tela de agendamento é só do principal.
    expect(r.oficial?.tela).toBeNull();
    expect((await linha())?.telefoneId).toBe(TELEFONE_ID);
    expect(JSON.stringify(r)).not.toContain(`token-${NUMERO2}`);
    // A Meta disse que a empresa não é verificada: a lista avisa do limite de números.
    const ler = async () =>
      ((await dono.get(`/bot/numeros/${a.unidadeA}`).expect(200)).body as NumerosDaUnidade)
        .metaSemVerificacao;
    expect(await ler()).toBe(false);
    await naConta(prisma, a.contaId, (tx) =>
      tx.whatsappOficial.updateMany({
        where: { unidadeId: a.unidadeA },
        data: { saude: { empresaVerificada: false, limite: 250, qualidade: 'alta' } },
      }),
    );
    expect(await ler()).toBe(true);
  });

  it('o mesmo número da Meta não liga em dois números da unidade', async () => {
    const outro = (await dono.post(`/bot/numeros/${a.unidadeA}`, { nome: 'Suporte' }).expect(201))
      .body as NumerosDaUnidade;
    const outroId = outro.numeros.find((n) => !n.principal && n.id !== id)!.id;
    await dono.post(`/bot/numeros/${a.unidadeA}/${outroId}/oficial`, corpo).expect(409);
    await dono.delete(`/bot/numeros/${a.unidadeA}/${outroId}`).expect(200);
  });

  it('com a API oficial, o QR Code pede para voltar antes; voltar mantém os avisos do principal', async () => {
    await dono.post(`${rota()}/conectar`).expect(409);
    const r = (await gestor.delete(`${rota()}/oficial`).expect(200)).body as EstadoNumeroWhatsapp;
    expect(r).toMatchObject({ tipo: 'qr', status: 'desconectado', numero: null, oficial: null });
    expect(meta.assinados.has(WABA)).toBe(true);
    await dono.delete(`/bot/numeros/${a.unidadeA}/${id}`).expect(200);
  });
});

describe('avisos da Meta', () => {
  it('verificação: só com o token certo', async () => {
    const pedir = (t: string) =>
      request(app.getHttpServer()).get('/webhooks/whatsapp-oficial').query({
        'hub.mode': 'subscribe',
        'hub.verify_token': t,
        'hub.challenge': '12345',
      });
    const certo = await pedir(process.env.WHATSAPP_OFICIAL_WEBHOOK_TOKEN!).expect(200);
    expect(certo.text).toBe('12345');
    await pedir('errado').expect(403);
  });

  it('assinatura errada é recusada', async () => {
    await avisar(doNumero({}), 'messages', 'outro-segredo-qualquer').expect(401);
  });

  it('mensagem e toque no botão vão para a fila do bot, uma vez só', async () => {
    const v = doNumero({
      contacts: [{ wa_id: CLIENTE, profile: { name: 'Cliente' } }],
      messages: [
        {
          id: `wamid.${sufixo}`,
          from: CLIENTE,
          timestamp: String(Math.floor(Date.now() / 1000)),
          type: 'interactive',
          interactive: { type: 'button_reply', button_reply: { id: '1', title: 'Agendar' } },
        },
      ],
    });
    await avisar(v).expect(200);
    await avisar(v).expect(200);
    const jobs = (
      await fila.getJobs(['waiting', 'delayed', 'completed', 'failed', 'active'])
    ).filter((j) => j.data?.instancia === instancia);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.data).toMatchObject({ tipo: 'mensagem', telefone: CLIENTE, texto: '1' });
    expect((await linha())?.ultimoWebhookEm).not.toBeNull();
  });

  it('mensagem não entregue por falta de cartão aparece para o dono', async () => {
    await naConta(prisma, a.contaId, (tx) =>
      tx.mensagem.create({
        data: {
          unidadeId: a.unidadeA,
          telefone: CLIENTE,
          direcao: 'saida',
          texto: 'Lembrete',
          status: 'enviada',
          enviadaEm: new Date(),
          idExterno: `saiu.${sufixo}`,
          tarifa: 'aviso',
        },
      }),
    );
    const gasto = async () =>
      ((await dono.get(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot).oficial!;
    expect((await gasto()).gasto.avisos).toBe(1);
    await avisar(
      doNumero({
        statuses: [{ id: `saiu.${sufixo}`, status: 'failed', errors: [{ code: 131042 }] }],
      }),
    ).expect(200);
    const depois = await gasto();
    expect(depois.problema).toContain('cartão');
    expect(depois.gasto.avisos).toBe(0);
  });

  it('cliente que esconde o número vira um aviso por dia', async () => {
    const v = doNumero({
      contacts: [{ user_id: 'BR.1' }],
      messages: [{ id: 'wamid.x', from_user_id: 'BR.1', type: 'text', text: { body: 'oi' } }],
    });
    await avisar(v).expect(200);
    await avisar(v).expect(200);
    const avisos = await naConta(prisma, a.contaId, (tx) =>
      tx.aviso.findMany({ where: { chave: { startsWith: `sem_numero:${a.unidadeA}` } } }),
    );
    expect(avisos.length).toBeGreaterThan(0);
    expect(new Set(avisos.map((x) => x.usuarioId)).size).toBe(avisos.length);
  });

  it('a Meta tirou o acesso: aparece como queda, e a outra conta não é afetada', async () => {
    await avisar(
      { event: 'PARTNER_REMOVED', waba_info: { waba_id: WABA } },
      'account_update',
    ).expect(200);
    const r = (await dono.get(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot;
    expect(r).toMatchObject({ status: 'desconectado', tipo: 'oficial' });
    expect(r.caiuEm).not.toBeNull();
  });
});

describe('voltar ao QR Code', () => {
  it('apaga o acesso, para os avisos da Meta e libera o número', async () => {
    const r = (await dono.delete(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot;
    expect(r).toMatchObject({ status: 'desconectado', tipo: 'qr', numero: null, caiuEm: null });
    expect(await linha()).toBeNull();
    expect(meta.assinados.has(WABA)).toBe(false);
    const qr = (await dono.post(`/bot/conexao/${a.unidadeA}`).expect(200)).body as ConexaoBot;
    expect(qr.status).toBe('aguardando_qr');
    await outroDono.post(`/bot/conexao/${b.unidadeA}/oficial`, corpo).expect(200);
  });
});
