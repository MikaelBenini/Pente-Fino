// Vários números de WhatsApp na unidade (ADR 0042): pôr, conectar pelo QR, renomear, tirar e a
// cobrança de cada número a mais.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import {
  instanciaAdicional,
  type EstadoNumeroWhatsapp,
  type ListaConversas,
  type NumerosDaUnidade,
} from '@pente-fino/shared';
import type { ProvedorFalso } from '@pente-fino/whatsapp';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { PROVEDOR_COBRANCA, type ProvedorCobrancaFalso } from '../src/cobranca/provedor.js';
import { PROVEDOR_WHATSAPP } from '../src/whatsapp/provedor.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let barbeiro: Cliente;
let intruso: Cliente;
let provedor: ProvedorFalso;
let prisma: PrismaClient;

const lista = async (quem: Cliente = dono) =>
  (await quem.get(`/bot/numeros/${a.unidadeA}`).expect(200)).body as NumerosDaUnidade;

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  barbeiro = await como(app, a.emails.barbeiro);
  intruso = await como(app, b.emails.dono);
  provedor = app.get(PROVEDOR_WHATSAPP);
  prisma = criarPrisma();
});

afterAll(async () => {
  await prisma.$disconnect();
  await a.remover();
  await b.remover();
  await app.close();
});

describe('números a mais na unidade', () => {
  it('sem o principal, não dá para pôr outro número', async () => {
    const l = await lista();
    expect(l.numeros).toEqual([]);
    expect(l.bloqueio).toMatch(/principal/);
    await dono.post(`/bot/numeros/${a.unidadeA}`).send({ nome: 'Vendas' }).expect(409);
  });

  it('com o principal, o dono põe um número com nome e a assinatura soma o preço', async () => {
    await dono.post(`/bot/conexao/${a.unidadeA}`).expect(200);
    const antes = await lista();
    expect(antes.numeros).toMatchObject([{ nome: 'Principal', principal: true }]);
    expect(antes).toMatchObject({ bloqueio: null, maximo: 5, precoCada: 1000, ciclo: 'mensal' });

    const cobranca = app.get<ProvedorCobrancaFalso>(PROVEDOR_COBRANCA);
    const espiao = vi.spyOn(cobranca, 'atualizarAssinatura');
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({
        where: { id: a.contaId },
        data: { asaasAssinaturaId: `sub_num_${a.contaId}` },
      }),
    );
    try {
      const semNumero = (await dono.get('/conta/assinatura').expect(200)).body.precoPorMes;
      // Só o dono: muda a assinatura.
      await gestor.post(`/bot/numeros/${a.unidadeA}`).send({ nome: 'Vendas' }).expect(403);
      await dono.post(`/bot/numeros/${a.unidadeA}`).send({ nome: ' ' }).expect(400);
      const r = await dono.post(`/bot/numeros/${a.unidadeA}`).send({ nome: 'Vendas' }).expect(201);
      const l = r.body as NumerosDaUnidade;
      expect(l.numeros.map((n) => [n.nome, n.principal, n.status])).toEqual([
        ['Principal', true, 'aguardando_qr'],
        ['Vendas', false, 'desconectado'],
      ]);

      const cobrado = espiao.mock.calls.at(-1)![1];
      expect(cobrado.descricao).toContain('+ 1 número de WhatsApp');
      const assinatura = (await dono.get('/conta/assinatura').expect(200)).body;
      expect(assinatura.numerosAdicionais).toEqual({ quantos: 1, precoCada: 1000 });
      expect(assinatura.precoPorMes).toBe(semNumero + 1000);
      expect(cobrado.valor).toBe(assinatura.precoPorMes);
    } finally {
      espiao.mockRestore();
      await naConta(prisma, a.contaId, (tx) =>
        tx.conta.update({ where: { id: a.contaId }, data: { asaasAssinaturaId: null } }),
      );
    }
  });

  it('o número a mais conecta pelo próprio QR Code, numa instância só dele', async () => {
    const vendas = (await lista()).numeros.find((n) => !n.principal)!;
    const qr = (await gestor.post(`/bot/numeros/${a.unidadeA}/${vendas.id}/conectar`).expect(200))
      .body as EstadoNumeroWhatsapp;
    expect(qr).toMatchObject({ status: 'aguardando_qr', teste: true });
    expect(qr.qr).toMatch(/^data:image\//);

    provedor.simularLeitura(instanciaAdicional(vendas.id), '5511911112222');
    const ligado = (await gestor.get(`/bot/numeros/${a.unidadeA}/${vendas.id}`).expect(200))
      .body as EstadoNumeroWhatsapp;
    expect(ligado).toMatchObject({ status: 'conectado', numero: '5511911112222', qr: null });
    // O principal segue como estava.
    expect((await lista()).numeros[0]).toMatchObject({ principal: true, status: 'aguardando_qr' });
  });

  it('a gestão renomeia qualquer número; o principal não sai por aqui', async () => {
    const [principal, vendas] = (await lista()).numeros;
    await gestor
      .put(`/bot/numeros/${a.unidadeA}/${vendas!.id}`)
      .send({ nome: 'Comercial' })
      .expect(200);
    await gestor
      .put(`/bot/numeros/${a.unidadeA}/${principal!.id}`)
      .send({ nome: 'Recepção' })
      .expect(200);
    expect((await lista()).numeros.map((n) => n.nome)).toEqual(['Recepção', 'Comercial']);
    await dono.delete(`/bot/numeros/${a.unidadeA}/${principal!.id}`).expect(409);
    await dono.post(`/bot/numeros/${a.unidadeA}/${principal!.id}/conectar`).expect(409);
  });

  it('quem não é da gestão ou é de outra conta não vê nem mexe', async () => {
    const vendas = (await lista()).numeros.find((n) => !n.principal)!;
    await barbeiro.get(`/bot/numeros/${a.unidadeA}`).expect(403);
    // De outra conta, a unidade nem existe.
    await intruso.get(`/bot/numeros/${a.unidadeA}`).expect(404);
    await intruso.delete(`/bot/numeros/${a.unidadeA}/${vendas.id}`).expect(404);
    await gestor.delete(`/bot/numeros/${a.unidadeA}/${vendas.id}`).expect(403);
  });

  it('até 5 números por unidade, contando o principal', async () => {
    for (const nome of ['Dois', 'Três', 'Quatro'])
      await dono.post(`/bot/numeros/${a.unidadeA}`).send({ nome }).expect(201);
    const cheia = await lista();
    expect(cheia.numeros).toHaveLength(5);
    expect(cheia.bloqueio).toMatch(/até 5/);
    await dono.post(`/bot/numeros/${a.unidadeA}`).send({ nome: 'Seis' }).expect(409);
  });

  it('tirar o número desconecta, apaga e sai da assinatura', async () => {
    const antes = await lista();
    const comercial = antes.numeros.find((n) => n.nome === 'Comercial')!;
    const depois = (await dono.delete(`/bot/numeros/${a.unidadeA}/${comercial.id}`).expect(200))
      .body as NumerosDaUnidade;
    expect(depois.numeros.map((n) => n.nome)).not.toContain('Comercial');
    expect(await provedor.estado(instanciaAdicional(comercial.id))).toMatchObject({
      status: 'desconectado',
    });
    const assinatura = (await dono.get('/conta/assinatura').expect(200)).body;
    expect(assinatura.numerosAdicionais.quantos).toBe(3);
  });
});

describe('Conversas por número', () => {
  it('cada conversa diz o número dela, e o filtro mostra só as de um número', async () => {
    const dois = (await lista()).numeros.find((n) => n.nome === 'Dois')!;
    const sufixo = String(Date.now()).slice(-8);
    const [pelaPrincipal, pelaDois] = [`55119${sufixo}`, `55118${sufixo}`];
    await naConta(prisma, a.contaId, async (tx) => {
      await tx.botSessao.create({
        data: { unidadeId: a.unidadeA, linha: '', telefone: pelaPrincipal, sessao: {} },
      });
      await tx.botSessao.create({
        data: { unidadeId: a.unidadeA, linha: dois.id, telefone: pelaDois, sessao: {} },
      });
    });
    const todas = (await gestor.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200))
      .body as ListaConversas;
    expect(todas.numeros?.[0]).toMatchObject({ principal: true });
    expect(todas.numeros?.map((n) => n.nome)).toContain('Dois');
    expect(todas.conversas.find((c) => c.telefone === pelaDois)?.numero).toEqual({
      id: dois.id,
      nome: 'Dois',
    });
    expect(todas.conversas.find((c) => c.telefone === pelaPrincipal)?.numero).toMatchObject({
      nome: todas.numeros?.[0]?.nome,
    });

    const soDois = (
      await gestor.get(`/conversas?unidadeId=${a.unidadeA}&numero=${dois.id}`).expect(200)
    ).body as ListaConversas;
    expect(soDois.conversas.map((c) => c.telefone)).toEqual([pelaDois]);
    // O número de outra conta não existe para ela.
    await intruso.get(`/conversas?numero=${dois.id}`).expect(404);
  });
});
