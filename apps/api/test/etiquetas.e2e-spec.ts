// Etiquetas de cliente (ADR 0028): cadastro, quem pode, o bot só para uma etiqueta e o fluxo dela.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import type {
  ClienteDetalhe,
  ClienteResumo,
  EstadoBot,
  EtiquetaDetalhe,
  EtiquetasWhatsapp,
  ListaConversas,
  RespostaSimulacao,
} from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let prisma: PrismaClient;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let barbeiro: Cliente;
let intruso: Cliente;
let vip = '';
let clienteId = '';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  const b = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  barbeiro = await como(app, a.emails.barbeiro);
  intruso = await como(app, b.emails.dono);
  prisma = criarPrisma();
  clienteId = await naConta(
    prisma,
    a.contaId,
    async (tx) => (await tx.cliente.create({ data: { nome: 'Ana Etiqueta' } })).id,
  );
});
afterAll(async () => {
  await prisma.$disconnect();
  await app.close();
});

const lista = async () => (await dono.get('/etiquetas').expect(200)).body as EtiquetaDetalhe[];

describe('cadastro e uso nos clientes', () => {
  it('recepção cria e põe no cliente; nome repetido é recusado; barbeiro não mexe', async () => {
    const r = await recepcao.post('/etiquetas', { nome: ' VIP ' }).expect(201);
    vip = r.body.id;
    expect(r.body.nome).toBe('VIP');
    await recepcao.post('/etiquetas', { nome: 'vip' }).expect(409);
    await barbeiro.post('/etiquetas', { nome: 'Outra' }).expect(403);
    await recepcao.put(`/clientes/${clienteId}/etiquetas`, { etiquetaIds: [vip] }).expect(200);
    const c = (await recepcao.get(`/clientes/${clienteId}`).expect(200)).body as ClienteDetalhe;
    expect(c.etiquetas).toEqual([{ id: vip, nome: 'VIP' }]);
    expect(await lista()).toEqual([
      { id: vip, nome: 'VIP', clientes: 1, unidades: [], unidadesExceto: [], temFluxo: false },
    ]);
  });

  it('a lista de clientes filtra pela etiqueta', async () => {
    const r = await dono.get(`/clientes?etiquetaId=${vip}`).expect(200);
    expect((r.body as ClienteResumo[]).map((c) => c.nome)).toEqual(['Ana Etiqueta']);
  });

  it('outra conta não vê nem usa', async () => {
    expect((await intruso.get('/etiquetas').expect(200)).body).toEqual([]);
    await intruso.put(`/clientes/${clienteId}/etiquetas`, { etiquetaIds: [] }).expect(404);
    await intruso.delete(`/etiquetas/${vip}`).expect(404);
    await intruso.get(`/bot?etiquetaId=${vip}`).expect(404);
  });
});

describe('a quem o bot responde', () => {
  it('só o dono escolhe; em uso, a etiqueta não é apagada', async () => {
    const rota = `/bot/quem-responde/${a.unidadeA}`;
    await recepcao.put(rota, { etiquetaId: vip }).expect(403);
    await dono.put(rota, { etiquetaId: vip }).expect(204);
    const e = (await dono.get('/bot').expect(200)).body as EstadoBot;
    expect(e.unidades.find((u) => u.id === a.unidadeA)?.soEtiqueta).toEqual({
      id: vip,
      nome: 'VIP',
    });
    const r = await dono.delete(`/etiquetas/${vip}`).expect(409);
    expect(JSON.stringify(r.body)).toContain('A escolha de quem o bot responde');
  });

  it('contato sem cadastro em Conversas: um toque cadastra, põe a etiqueta e libera o bot', async () => {
    const telefone = '5511966660077';
    const id = await naConta(
      prisma,
      a.contaId,
      async (tx) =>
        (
          await tx.botSessao.create({
            data: {
              unidadeId: a.unidadeA,
              telefone,
              contatoNome: 'João do Zap',
              sessao: { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: false },
            },
          })
        ).id,
    );
    const conversa = async () =>
      ((await recepcao.get('/conversas').expect(200)).body as ListaConversas).conversas.find(
        (c) => c.id === id,
      );
    expect(await conversa()).toMatchObject({
      clienteId: null,
      contatoNome: 'João do Zap',
      semEtiqueta: { id: vip, nome: 'VIP' },
    });
    await recepcao.post(`/conversas/${id}/etiquetar`, {}).expect(200);
    expect(await conversa()).toMatchObject({ cliente: 'João do Zap', semEtiqueta: null });
  });

  it('"Todos" libera de novo, e aí não falta etiqueta', async () => {
    await dono.put(`/bot/quem-responde/${a.unidadeA}`, { etiquetaId: null }).expect(204);
    const c = ((await dono.get('/conversas').expect(200)).body as ListaConversas).conversas[0]!;
    expect(c.semEtiqueta).toBeNull();
    await dono.post(`/conversas/${c.id}/etiquetar`, {}).expect(409);
  });
});

describe('todos, menos quem tem a etiqueta (ADR 0029)', () => {
  const rota = () => `/bot/quem-responde/${a.unidadeA}`;
  it('marcar como pessoal apaga a conversa, some de Conversas e fica na auditoria', async () => {
    await dono.put(rota(), { etiquetaId: vip, modo: 'exceto' }).expect(204);
    expect((await lista())[0]).toMatchObject({ unidades: [], unidadesExceto: ['Unidade A'] });
    const telefone = '5511966660088';
    const id = await naConta(prisma, a.contaId, async (tx) => {
      await tx.mensagem.create({
        data: {
          unidadeId: a.unidadeA,
          telefone,
          direcao: 'entrada',
          texto: 'Vem almoçar?',
          status: 'recebida',
        },
      });
      const s = await tx.botSessao.create({
        data: {
          unidadeId: a.unidadeA,
          telefone,
          contatoNome: 'Tia Lúcia',
          sessao: { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: false },
        },
      });
      return s.id;
    });
    const conversas = async () =>
      ((await recepcao.get('/conversas').expect(200)).body as ListaConversas).conversas;
    expect((await conversas()).find((c) => c.id === id)).toMatchObject({
      semEtiqueta: null,
      etiquetaPessoal: { id: vip, nome: 'VIP' },
    });
    await recepcao.post(`/conversas/${id}/etiquetar`, {}).expect(200);
    expect((await conversas()).some((c) => c.id === id)).toBe(false);
    const ficou = await naConta(prisma, a.contaId, async (tx) => ({
      mensagens: await tx.mensagem.count({ where: { telefone } }),
      sessoes: await tx.botSessao.count({ where: { telefone } }),
      marcado: await tx.clienteEtiqueta.count({
        where: { etiquetaId: vip, cliente: { telefone } },
      }),
      auditoria: await tx.auditoria.findMany({ where: { acao: 'contato_pessoal' } }),
    }));
    expect(ficou).toMatchObject({ mensagens: 0, sessoes: 0, marcado: 1 });
    expect(ficou.auditoria).toHaveLength(1);
    expect(JSON.stringify(ficou.auditoria)).not.toContain('almoçar');
    await dono.put(rota(), { etiquetaId: null }).expect(204);
  });

  it('prazo e cadastro: só o dono muda, só os prazos da lista', async () => {
    const r = `/bot/privacidade/${a.unidadeA}`;
    const estado = async () =>
      ((await dono.get('/bot').expect(200)).body as EstadoBot).unidades.find(
        (u) => u.id === a.unidadeA,
      )?.privacidade;
    expect(await estado()).toEqual({ dias: 90, salvarContatos: true });
    await recepcao.put(r, { dias: 7, salvarContatos: false }).expect(403);
    await dono.put(r, { dias: 15, salvarContatos: false }).expect(400);
    await intruso.put(r, { dias: 0, salvarContatos: false }).expect(404);
    await dono.put(r, { dias: 0, salvarContatos: false }).expect(204);
    expect(await estado()).toEqual({ dias: 0, salvarContatos: false });
    await dono.put(r, { dias: 90, salvarContatos: true }).expect(204);
  });
});

describe('fluxo da etiqueta', () => {
  const q = () => `?etiquetaId=${vip}`;
  it('começa igual ao comum; publicado, vale só para ela e o comum não muda', async () => {
    const antes = (await dono.get(`/bot${q()}`).expect(200)).body as EstadoBot;
    expect(antes.escopo).toMatchObject({ etiquetaId: vip, menuProprio: false });
    const menu = structuredClone(antes.publicado.menu);
    menu.menu.texto = 'Atendimento VIP:';
    await dono.put(`/bot/menu${q()}`, menu).expect(200);
    await dono.post(`/bot/menu/publicar${q()}`, {}).expect(204);
    const comum = (await dono.get('/bot').expect(200)).body as EstadoBot;
    expect(comum.publicado.menu.menu.texto).not.toBe('Atendimento VIP:');
    expect(comum.rascunho).toBeNull();
    const simular = async (extra: object) =>
      (
        await dono
          .post('/bot/simular', {
            unidadeId: a.unidadeA,
            entrada: 'oi',
            sessao: null,
            versao: 'publicado',
            ...extra,
          })
          .expect(200)
      ).body as RespostaSimulacao;
    const daVip = await simular({ etiquetaId: vip });
    expect(daVip.respostas.join('\n')).toContain('Atendimento VIP:');
    expect(daVip.diagnostico.deQuem).toBe('etiqueta');
    expect((await simular({})).respostas.join('\n')).not.toContain('Atendimento VIP:');
  });

  it('não junta com unidade nem Instagram; apagar o fluxo libera apagar a etiqueta', async () => {
    await dono.get(`/bot${q()}&unidadeId=${a.unidadeA}`).expect(400);
    await dono.get(`/bot${q()}&canal=instagram`).expect(400);
    await dono.delete(`/etiquetas/${vip}`).expect(409);
    await dono.delete(`/bot/menu/etiqueta/${vip}`).expect(204);
    await dono.delete(`/etiquetas/${vip}`).expect(204);
    expect(await lista()).toEqual([]);
    const c = (await dono.get(`/clientes/${clienteId}`).expect(200)).body as ClienteDetalhe;
    expect(c.etiquetas).toEqual([]);
  });
});

describe('etiquetas do WhatsApp Business (ADR 0032)', () => {
  const criar = (nome: string, labelId: string) =>
    naConta(
      prisma,
      a.contaId,
      async (tx) =>
        (
          await tx.etiquetaWhatsapp.create({
            data: { unidadeId: a.unidadeA, numero: '5511900000001', labelId, nome, contatos: 3 },
          })
        ).id,
    );
  const rota = () => `/bot/etiquetas-whatsapp/${a.unidadeA}`;

  it('só o dono liga; usa a etiqueta de mesmo nome ou cria; desligar não tira de ninguém', async () => {
    const igual = await dono.post('/etiquetas', { nome: 'Família' }).expect(201);
    const familia = await criar('Famlia', '1');
    const nova = await criar('Novo pedido', '2');
    await recepcao.get(rota()).expect(403);
    await intruso.put(`${rota()}/${nova}`, { ligada: true }).expect(404);
    await dono.put(`${rota()}/${familia}`, { ligada: true }).expect(204);
    await dono.put(`${rota()}/${nova}`, { ligada: true }).expect(204);
    const ler = async () => (await dono.get(rota()).expect(200)).body as EtiquetasWhatsapp;
    const r = await ler();
    expect(r.etiquetas.find((e) => e.id === familia)).toMatchObject({
      contatos: 3,
      etiqueta: { id: igual.body.id, nome: 'Família' },
    });
    const criada = r.etiquetas.find((e) => e.id === nova)!.etiqueta!;
    expect(criada.nome).toBe('Novo pedido');

    await naConta(prisma, a.contaId, (tx) =>
      tx.clienteEtiqueta.create({
        data: { clienteId, etiquetaId: criada.id, doWhatsappId: nova },
      }),
    );
    await dono.put(`${rota()}/${nova}`, { ligada: false }).expect(204);
    expect((await ler()).etiquetas.find((e) => e.id === nova)!.etiqueta).toBeNull();
    const c = (await dono.get(`/clientes/${clienteId}`).expect(200)).body as ClienteDetalhe;
    expect(c.etiquetas).toContainEqual(criada);
  });
});
