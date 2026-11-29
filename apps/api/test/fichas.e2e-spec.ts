// Fase 1d (E1 e E5): ficha e anamnese com respostas cifradas, permissão e registro de leitura;
// fichas prontas por tipo de negócio e o link para o cliente responder sozinho.
import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, linkDaFichaDoAgendamento, naConta } from '@pente-fino/db';
import type { FichaAberta, FichaModeloDetalhe, FichaModeloEntrada } from '@pente-fino/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
let gestor: Cliente;
let clienteId = '';
let modeloId = '';
let fichaId = '';
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  gestor = await como(app, a.emails.gestor);
  clienteId = (
    await recepcao.post('/clientes', { nome: 'Cliente Ficha', telefone: '11977005001' }).expect(201)
  ).body.id;
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('ficha e anamnese', () => {
  it('só com a função ligada; o dono usa uma ficha pronta do tipo de negócio', async () => {
    await dono.put('/conta/funcoes', { funcoes: [] }).expect(200);
    expect((await dono.get('/fichas/prontas').expect(400)).body.erro.codigo).toBe(
      'funcao_desligada',
    );
    await dono.put('/conta/funcoes', { funcoes: ['anamnese'] }).expect(200);
    const prontas = (await dono.get('/fichas/prontas').expect(200)).body as FichaModeloEntrada[];
    expect(prontas.length).toBeGreaterThan(0);
    await recepcao.post('/fichas/modelos', prontas[0]).expect(403);
    // Primeira pergunta obrigatória (sim ou não), para conferir a recusa e o alerta.
    const modelo = {
      ...prontas[0]!,
      perguntas: prontas[0]!.perguntas.map((p, i) => (i === 0 ? { ...p, obrigatoria: true } : p)),
    };
    modeloId = (await dono.post('/fichas/modelos', modelo).expect(201)).body.id;
    const [m] = (await recepcao.get('/fichas/modelos').expect(200)).body as FichaModeloDetalhe[];
    expect(m).toMatchObject({ id: modeloId, ativo: true });
  });

  it('a recepção preenche; obrigatória sem resposta é recusada', async () => {
    const [m] = (await dono.get('/fichas/modelos').expect(200)).body as FichaModeloDetalhe[];
    await recepcao.post(`/fichas/cliente/${clienteId}`, { modeloId, respostas: {} }).expect(400);
    const respostas = Object.fromEntries(
      m!.perguntas.map((p) => [
        p.id,
        p.tipo === 'sim_nao' ? true : p.tipo === 'opcoes' ? p.opcoes![0]! : 'resposta teste',
      ]),
    );
    fichaId = (
      await recepcao.post(`/fichas/cliente/${clienteId}`, { modeloId, respostas }).expect(201)
    ).body.id;
  });

  it('no banco a resposta fica cifrada; abrir exige a permissão e fica registrado', async () => {
    const prisma = criarPrisma();
    const bruta = await naConta(prisma, a.contaId, (tx) =>
      tx.fichaCliente.findUniqueOrThrow({ where: { id: fichaId } }),
    );
    await prisma.$disconnect();
    expect(bruta.respostas).not.toContain('resposta teste');

    const lista = (await recepcao.get(`/fichas/cliente/${clienteId}`).expect(200)).body;
    expect(lista).toMatchObject({ podeVer: false, fichas: [{ id: fichaId }] });
    await recepcao.get(`/fichas/${fichaId}`).expect(403);

    const aberta = (await dono.get(`/fichas/${fichaId}`).expect(200)).body as FichaAberta;
    expect(Object.values(aberta.respostas)).toContain('resposta teste');
    expect(aberta.alertas.length).toBeGreaterThan(0);

    // O dono libera a recepção; agora ela abre.
    const usuarios = (await dono.get('/usuarios')).body as { id: string; email: string }[];
    const idRecepcao = usuarios.find((u) => u.email === a.emails.recepcao)!.id;
    await gestor.put(`/fichas/permissao/${idRecepcao}`, { veFichaClinica: true }).expect(403);
    await dono.put(`/fichas/permissao/${idRecepcao}`, { veFichaClinica: true }).expect(204);
    await recepcao.get(`/fichas/${fichaId}`).expect(200);

    const leituras = (await dono.get(`/fichas/leituras/cliente/${clienteId}`).expect(200)).body as {
      acao: string;
      quem: string;
    }[];
    expect(leituras.map((l) => l.acao)).toEqual(['ver', 'ver', 'preencher']);
    await recepcao.get(`/fichas/leituras/cliente/${clienteId}`).expect(403);
  });

  it('o cliente responde sozinho pelo link, uma vez só; link adulterado não abre', async () => {
    const { link } = (await recepcao.post('/fichas/link', { clienteId, modeloId }).expect(201))
      .body as { link: string };
    const token = link.split('/ficha?t=')[1]!;
    const ficha = (await http().get(`/publico/ficha/${token}`).expect(200)).body as {
      cliente: string;
      perguntas: { id: string; tipo: string; opcoes?: string[] }[];
    };
    expect(ficha.cliente).toBe('Cliente');
    const respostas = Object.fromEntries(
      ficha.perguntas.map((p) => [
        p.id,
        p.tipo === 'sim_nao' ? false : p.tipo === 'opcoes' ? p.opcoes![0]! : 'pelo link',
      ]),
    );
    await http().post(`/publico/ficha/${token}`).send({ respostas }).expect(201);
    await http().post(`/publico/ficha/${token}`).send({ respostas }).expect(404);
    await http().get(`/publico/ficha/${token}`).expect(404);
    const adulterado = token.slice(0, 5) + (token[5] === 'A' ? 'B' : 'A') + token.slice(6);
    await http().get(`/publico/ficha/${adulterado}`).expect(404);

    const lista = (await dono.get(`/fichas/cliente/${clienteId}`).expect(200)).body as {
      fichas: { preenchidaPor: string }[];
    };
    expect(lista.fichas[0]!.preenchidaPor).toBe('O cliente, pelo link');
  });

  it('termo de consentimento: sem o aceite não grava; aceito, guarda texto, hash e hora', async () => {
    const termo = 'Autorizo o procedimento. (Teste)';
    const comTermo = (
      await dono
        .post('/fichas/modelos', {
          nome: 'Ficha com termo',
          perguntas: [{ id: 'ok', texto: 'Tudo certo?', tipo: 'sim_nao', obrigatoria: false }],
          termo,
        })
        .expect(201)
    ).body.id as string;
    const corpo = { modeloId: comTermo, respostas: { ok: true } };
    await recepcao.post(`/fichas/cliente/${clienteId}`, corpo).expect(400);
    const id = (
      await recepcao
        .post(`/fichas/cliente/${clienteId}`, { ...corpo, aceitouTermo: true })
        .expect(201)
    ).body.id as string;
    const aberta = (await dono.get(`/fichas/${id}`).expect(200)).body as FichaAberta;
    expect(aberta.termo).toMatchObject({
      texto: termo,
      hash: createHash('sha256').update(termo).digest('hex'),
    });
    // Mudar o termo depois não muda o que já foi aceito.
    await dono
      .put(`/fichas/modelos/${comTermo}`, {
        nome: 'Ficha com termo',
        perguntas: [{ id: 'ok', texto: 'Tudo certo?', tipo: 'sim_nao', obrigatoria: false }],
        termo: 'Texto novo',
      })
      .expect(204);
    expect(((await dono.get(`/fichas/${id}`).expect(200)).body as FichaAberta).termo!.texto).toBe(
      termo,
    );
    // Fica fora da conta do resto do teste.
    await dono
      .put(`/fichas/modelos/${comTermo}`, {
        nome: 'Ficha com termo',
        perguntas: [{ id: 'ok', texto: 'Tudo certo?', tipo: 'sim_nao', obrigatoria: false }],
        ativo: false,
      })
      .expect(204);
  });

  it('o arquivo "Dados do cliente" leva as fichas, e a exportação fica registrada', async () => {
    const dados = (await dono.get(`/clientes/${clienteId}/dados`).expect(200)).body as {
      fichas: { respostas: { pergunta: string; resposta: string }[] }[];
    };
    expect(dados.fichas).toHaveLength(3);
    expect(dados.fichas[0]!.respostas.map((r) => r.resposta)).toContain('resposta teste');
    const leituras = (await dono.get(`/fichas/leituras/cliente/${clienteId}`).expect(200)).body as {
      acao: string;
    }[];
    expect(leituras.filter((l) => l.acao === 'exportar')).toHaveLength(3);
  });

  it('ao marcar: link da ficha só para quem não respondeu; o link aberto é reaproveitado', async () => {
    const novo = (
      await recepcao
        .post('/clientes', { nome: 'Cliente Novo', telefone: '11977005002' })
        .expect(201)
    ).body.id as string;
    const prisma = criarPrisma();
    const chave = Buffer.from(process.env.PLATAFORMA_CHAVE!, 'base64');
    const pedir = (id: string) =>
      naConta(prisma, a.contaId, (tx) =>
        linkDaFichaDoAgendamento(tx, {
          chave,
          appUrl: 'https://exemplo.dev',
          clienteId: id,
          servicoIds: [],
          agora: new Date(),
        }),
      );
    // Quem já respondeu a ficha não recebe de novo.
    expect(await pedir(clienteId)).toBeNull();
    const primeiro = await pedir(novo);
    expect(primeiro).toMatch(/^https:\/\/exemplo\.dev\/ficha\?t=/);
    expect(await pedir(novo)).toBe(primeiro);
    await prisma.$disconnect();
  });

  it('apagar os dados do cliente (LGPD) apaga as fichas', async () => {
    const r = (
      await dono
        .post(`/clientes/${clienteId}/anonimizar`, {
          confirmacao: 'Cliente Ficha',
          motivo: 'Pedido do cliente',
        })
        .expect(200)
    ).body as { fichas: number };
    expect(r.fichas).toBe(3);
    await dono.get(`/fichas/${fichaId}`).expect(404);
  });
});
