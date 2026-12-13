// Duas contas, um login (ADR 0015, 27/11/2026): o dono abre outro negócio com o mesmo e-mail e a
// mesma senha, troca pelo menu, cada negócio fica isolado e a senha vale nos dois.
import type { INestApplication } from '@nestjs/common';
import { contasDaPlataforma, criarPrisma, naConta } from '@pente-fino/db';
import type { RespostaEntrarAdmin, Sessao } from '@pente-fino/shared';
import { hash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { codigoDoPasso, passoDe } from '../src/admin/totp.js';
import { como, criarApp, criarCenario, SENHA, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let cenario: Cenario;
let novaContaId = '';
const http = () => request(app.getHttpServer());
const comToken = (token: string) => ({
  get: (url: string) =>
    http()
      .get(url)
      .set({ authorization: `Bearer ${token}` }),
  post: (url: string, corpo?: object) =>
    http()
      .post(url)
      .set({ authorization: `Bearer ${token}` })
      .send(corpo ?? {}),
});

beforeAll(async () => {
  app = await criarApp();
  cenario = await criarCenario();
});

afterAll(async () => {
  if (novaContaId) {
    const prisma = criarPrisma();
    await naConta(prisma, novaContaId, (tx) => tx.conta.delete({ where: { id: novaContaId } }));
    await prisma.$disconnect();
  }
  await cenario.remover();
  await app.close();
});

describe('duas contas, um login', () => {
  it('só o dono abre outro negócio; a conta nova nasce em teste, com 20% e a licença escolhida', async () => {
    const gestor = await como(app, cenario.emails.gestor);
    await gestor.post('/conta/outro-negocio', { nome: 'Invasão', licenca: 'estetica' }).expect(403);
    const dono = await como(app, cenario.emails.dono);
    await dono
      .post('/conta/outro-negocio', { nome: 'Fitness', licenca: 'fitness', plano: 'pro' })
      .expect(400);
    const r = (
      await dono
        .post('/conta/outro-negocio', {
          nome: 'Clínica Bela',
          licenca: 'estetica',
          plano: 'basico',
        })
        .expect(201)
    ).body as Sessao;
    novaContaId = r.usuario.contaId;
    expect(novaContaId).not.toBe(cenario.contaId);
    expect(r.usuario).toMatchObject({
      email: cenario.emails.dono,
      licenca: 'estetica',
      segmento: 'estetica',
    });
    expect(r.usuario.outrasContas).toContainEqual(
      expect.objectContaining({ contaId: cenario.contaId }),
    );
    const nova = comToken(r.accessToken);
    expect((await nova.get('/conta/assinatura').expect(200)).body).toMatchObject({
      licenca: 'estetica',
      precoPorMes: 7192, // R$ 89,90 com 20%
    });
    // Administração (pedido do dono em 04/12/2026): os dois negócios do mesmo dono ficam juntos.
    const plataforma = criarPrisma(process.env.DATABASE_PLATAFORMA_URL);
    const linhas = await contasDaPlataforma(plataforma);
    await plataforma.$disconnect();
    const daPrimeira = linhas.find((l) => l.id === cenario.contaId)!;
    const daNova = linhas.find((l) => l.id === novaContaId)!;
    expect(daPrimeira.grupo_id).toBe(cenario.contaId);
    expect(daNova.grupo_id).toBe(cenario.contaId);
    // Isolada: a conta nova não vê nada da outra.
    const clientes = (await nova.get('/clientes').expect(200)).body;
    expect(Array.isArray(clientes) ? clientes : clientes.itens).toEqual([]);
    // A sessão da conta de antes já lista o negócio novo.
    expect((await dono.get('/auth/eu').expect(200)).body.outrasContas).toContainEqual(
      // Com o produto e o plano, para distinguir negócios com o mesmo nome (04/12/2026).
      expect.objectContaining({
        contaId: novaContaId,
        nome: 'Clínica Bela',
        licenca: 'estetica',
        segmento: 'estetica',
        plano: 'basico',
      }),
    );
  });

  it('o login entra no negócio pedido (o último do aparelho); sem pedido, no mais antigo', async () => {
    const naNova = await http()
      .post('/auth/login')
      .send({ email: cenario.emails.dono, senha: SENHA, contaId: novaContaId })
      .expect(200);
    expect(naNova.body.usuario.contaId).toBe(novaContaId);
    const semPedido = await http()
      .post('/auth/login')
      .send({ email: cenario.emails.dono, senha: SENHA })
      .expect(200);
    expect(semPedido.body.usuario.contaId).toBe(cenario.contaId);
    await http()
      .post('/auth/login')
      .send({ email: cenario.emails.dono, senha: 'senha-errada-123' })
      .expect(401);
  });

  it('troca de negócio sem senha; nunca para um negócio de outro e-mail', async () => {
    const dono = await como(app, cenario.emails.dono);
    const r = (await dono.post('/auth/trocar-conta', { contaId: novaContaId }).expect(200))
      .body as Sessao;
    expect(r.usuario.contaId).toBe(novaContaId);
    await dono.post('/auth/trocar-conta', { contaId: cenario.contaId }).expect(409);
    await dono.post('/auth/trocar-conta', { contaId: randomUUID() }).expect(404);
    const gestor = await como(app, cenario.emails.gestor);
    await gestor.post('/auth/trocar-conta', { contaId: novaContaId }).expect(404);
  });

  it('o Início mostra os negócios lado a lado (só para o dono) e a sessão traz o nome do atual', async () => {
    const dono = await como(app, cenario.emails.dono);
    const eu = (await dono.get('/auth/eu').expect(200)).body;
    expect(eu.nomeConta).toBeTruthy();
    const negocios = (await dono.get('/resumo/negocios').expect(200)).body as {
      contaId: string;
      atual: boolean;
      faturamentoMes: number | null;
      agendamentosHoje: number;
    }[];
    expect(negocios.map((n) => n.contaId).sort()).toEqual([cenario.contaId, novaContaId].sort());
    expect(negocios.find((n) => n.contaId === cenario.contaId)?.atual).toBe(true);
    const nova = negocios.find((n) => n.contaId === novaContaId)!;
    expect(nova).toMatchObject({ atual: false, faturamentoMes: 0, agendamentosHoje: 0 });
    const gestor = await como(app, cenario.emails.gestor);
    await gestor.get('/resumo/negocios').expect(403);
  });

  // Pedido do dono em 13/12/2026: marcar uma a uma não fazia sentido.
  it('conta interna: vale para todos os negócios do mesmo dono, e o próximo já nasce interno', async () => {
    const plataforma = criarPrisma(process.env.DATABASE_PLATAFORMA_URL);
    const prisma = criarPrisma();
    const vizinha = await criarCenario();
    const quem = {
      email: `interna-${randomUUID().slice(0, 8)}@pentefino.dev`,
      senha: 'senha-admin-123',
    };
    let terceira = '';
    const internas = async () =>
      new Map((await contasDaPlataforma(plataforma)).map((c) => [c.id, c.interna]));
    try {
      await plataforma.usuarioPlataforma.create({
        data: { email: quem.email, nome: 'Ana', papel: 'admin', senhaHash: await hash(quem.senha) },
      });
      const entrar = async (corpo: object) =>
        (await http().post('/admin/auth/entrar').send(corpo).expect(200))
          .body as RespostaEntrarAdmin;
      const r1 = await entrar(quem);
      if (r1.etapa !== 'configurar') throw new Error('esperava configurar');
      const r2 = await entrar({ ...quem, codigo: codigoDoPasso(r1.segredo, passoDe(new Date())) });
      if (r2.etapa !== 'pronto') throw new Error('esperava pronto');
      const marcar = (corpo: object) =>
        http()
          .put(`/admin/contas/${novaContaId}/interna`)
          .set({ authorization: `Bearer ${r2.token}` })
          .send({ motivo: 'Conta da própria equipe', ...corpo })
          .expect(204);

      // Sem pedir, só a conta aberta muda.
      await marcar({ interna: true });
      let agora = await internas();
      expect([agora.get(novaContaId), agora.get(cenario.contaId)]).toEqual([true, false]);

      await marcar({ interna: true, mesmoDono: true });
      agora = await internas();
      expect([agora.get(novaContaId), agora.get(cenario.contaId)]).toEqual([true, true]);
      expect(agora.get(vizinha.contaId)).toBe(false);

      const dono = await como(app, cenario.emails.dono);
      const s = (
        await dono
          .post('/conta/outro-negocio', { nome: 'Terceiro', licenca: 'estetica', plano: 'basico' })
          .expect(201)
      ).body as Sessao;
      terceira = s.usuario.contaId;
      expect((await internas()).get(terceira)).toBe(true);

      await marcar({ interna: false, mesmoDono: true });
      agora = await internas();
      expect([novaContaId, cenario.contaId, terceira].map((id) => agora.get(id))).toEqual([
        false,
        false,
        false,
      ]);
    } finally {
      if (terceira)
        await naConta(prisma, terceira, (tx) => tx.conta.delete({ where: { id: terceira } }));
      await plataforma.usuarioPlataforma.updateMany({
        where: { email: quem.email },
        data: { ativo: false },
      });
      await vizinha.remover();
      await prisma.$disconnect();
      await plataforma.$disconnect();
    }
  });

  it('trocar a senha num negócio vale no outro', async () => {
    const dono = await como(app, cenario.emails.dono);
    const nova = 'senha-nova-do-dono-9';
    await dono.post('/auth/trocar-senha', { senhaAtual: SENHA, novaSenha: nova }).expect(200);
    const r = await http()
      .post('/auth/login')
      .send({ email: cenario.emails.dono, senha: nova, contaId: novaContaId })
      .expect(200);
    expect(r.body.usuario.contaId).toBe(novaContaId);
    // Volta a senha de teste, para o resto do cenário.
    await comToken(r.body.accessToken)
      .post('/auth/trocar-senha', { senhaAtual: nova, novaSenha: SENHA })
      .expect(200);
    await http().post('/auth/login').send({ email: cenario.emails.dono, senha: SENHA }).expect(200);
  });
});
