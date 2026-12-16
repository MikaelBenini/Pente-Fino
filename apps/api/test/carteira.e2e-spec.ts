// Carteira de clientes (ADR 0040): cada pessoa da equipe com as suas conversas.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import type { CarteiraNaTela, ListaConversas, TrocaDeResponsavel } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let prisma: PrismaClient;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let recepcao: Cliente;
let barbeiro: Cliente;
const ids: Record<'dono' | 'gestor' | 'recepcao' | 'barbeiro', string> = {
  dono: '',
  gestor: '',
  recepcao: '',
  barbeiro: '',
};
let doBarbeiro = '';
let semResponsavel = '';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  prisma = criarPrisma();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  recepcao = await como(app, a.emails.recepcao);
  barbeiro = await como(app, a.emails.barbeiro);
  const usuarios = (await dono.get('/usuarios').expect(200)).body as {
    id: string;
    email: string;
  }[];
  for (const k of Object.keys(ids) as (keyof typeof ids)[])
    ids[k] = usuarios.find((u) => u.email === a.emails[k])!.id;
  [doBarbeiro, semResponsavel] = await naConta(prisma, a.contaId, async (tx) => {
    const sessao = { caminho: [], ultimaEm: new Date().toISOString(), comAtendente: true };
    const c = await tx.cliente.create({
      data: { nome: 'Cliente do Barbeiro', telefone: '5511900010001' },
    });
    const s1 = await tx.botSessao.create({
      data: {
        unidadeId: a.unidadeA,
        telefone: '5511900010001',
        clienteId: c.id,
        sessao,
        atendenteDesde: new Date(),
        responsavelId: ids.barbeiro,
      },
    });
    const s2 = await tx.botSessao.create({
      data: {
        unidadeId: a.unidadeA,
        telefone: '5511900010002',
        sessao,
        atendenteDesde: new Date(),
      },
    });
    return [s1.id, s2.id];
  });
});

afterAll(async () => {
  await a.remover();
  await prisma.$disconnect();
  await app.close();
});

const lista = async (quem: Cliente) =>
  ((await quem.get(`/conversas?unidadeId=${a.unidadeA}`).expect(200)).body as ListaConversas)
    .conversas;

describe('carteira de clientes', () => {
  it('desligada, nada muda: o profissional não abre Conversas e a recepção vê todas', async () => {
    await barbeiro.get('/conversas').expect(403);
    expect((await lista(recepcao)).map((c) => c.id).sort()).toEqual(
      [doBarbeiro, semResponsavel].sort(),
    );
  });

  it('só o dono liga e marca quem atende; o gestor vê a configuração', async () => {
    await gestor.put('/conversas/carteira', { ligada: true, novos: 'distribuir' }).expect(403);
    await dono.put('/conversas/carteira', { ligada: true, novos: 'rodizio' }).expect(200);
    await dono.put(`/conversas/carteira/pessoas/${ids.barbeiro}`, { atende: true }).expect(200);
    const tela = (await dono.put(`/conversas/carteira/pessoas/${ids.recepcao}`, { atende: true }))
      .body as CarteiraNaTela;
    expect(tela.carteira).toEqual({ ligada: true, novos: 'rodizio' });
    expect(tela.pessoas.find((p) => p.id === ids.barbeiro)).toMatchObject({
      atende: true,
      clientes: 0,
    });
    await gestor.get('/conversas/carteira').expect(200);
  });

  it('ligada: cada um vê as suas; dono e gestor veem todas, com o responsável', async () => {
    expect((await lista(barbeiro)).map((c) => c.id)).toEqual([doBarbeiro]);
    expect(await lista(recepcao)).toEqual([]);
    const todas = await lista(dono);
    expect(todas).toHaveLength(2);
    expect(todas.find((c) => c.id === doBarbeiro)!.responsavel).toMatchObject({
      id: ids.barbeiro,
    });
    expect(todas.find((c) => c.id === semResponsavel)!.responsavel).toBeNull();
    const r = (await gestor.get(`/conversas?unidadeId=${a.unidadeA}`)).body as ListaConversas;
    expect(r.carteira).toMatchObject({ ligada: true, veTodas: true });
    // Conversa de outra pessoa não abre.
    await recepcao.get(`/conversas/${doBarbeiro}/mensagens`).expect(403);
    await barbeiro.get(`/conversas/${doBarbeiro}/mensagens`).expect(200);
  });

  it('passar: a gestão passa qualquer uma; quem atende passa só as suas', async () => {
    await recepcao
      .post(`/conversas/${semResponsavel}/responsavel`, { usuarioId: ids.recepcao })
      .expect(403);
    await gestor
      .post(`/conversas/${semResponsavel}/responsavel`, { usuarioId: ids.gestor })
      .expect(409); // o gestor não está marcado para atender
    await gestor
      .post(`/conversas/${semResponsavel}/responsavel`, { usuarioId: ids.recepcao })
      .expect(200);
    expect((await lista(recepcao)).map((c) => c.id)).toEqual([semResponsavel]);
    await barbeiro
      .post(`/conversas/${doBarbeiro}/responsavel`, { usuarioId: ids.recepcao })
      .expect(200);
    expect(await lista(barbeiro)).toEqual([]);
    const trocas = (await dono.get(`/conversas/${doBarbeiro}/responsaveis`).expect(200))
      .body as TrocaDeResponsavel[];
    expect(trocas[0]).toMatchObject({ para: expect.any(String), origem: 'painel' });
    // O cliente vai junto para a carteira da recepção.
    const cliente = await naConta(prisma, a.contaId, (tx) =>
      tx.cliente.findFirstOrThrow({ where: { telefone: '5511900010001' } }),
    );
    expect(cliente.responsavelId).toBe(ids.recepcao);
  });

  it('desligar volta tudo como era', async () => {
    await dono.put('/conversas/carteira', { ligada: false, novos: 'rodizio' }).expect(200);
    await barbeiro.get('/conversas').expect(403);
    expect(await lista(recepcao)).toHaveLength(2);
  });
});
