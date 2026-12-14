// Agenda Google (ADR 0030): cada pessoa conecta a própria conta, o login só vale para quem
// começou, e o bloqueio que veio do Google não sai pela tela.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta } from '@pente-fino/db';
import type { EstadoAgendaGoogle } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let barbeiro: Cliente;
let outro: Cliente;
let recepcao: Cliente;
const prof: string[] = [];
const prisma = criarPrisma();
const ROTA = '/me/agenda-google';

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  b = await criarCenario();
  for (const c of [a, b])
    await naConta(prisma, c.contaId, async (tx) => {
      const u = await tx.usuario.findFirstOrThrow({ where: { email: c.emails.barbeiro } });
      const p =
        (await tx.profissional.findFirst({ where: { usuarioId: u.id } })) ??
        (await tx.profissional.create({
          data: {
            usuarioId: u.id,
            unidadeId: c.unidadeA,
            dataEntrada: new Date(),
          },
        }));
      prof.push(p.id);
    });
  barbeiro = await como(app, a.emails.barbeiro);
  recepcao = await como(app, a.emails.recepcao);
  outro = await como(app, b.emails.barbeiro);
});
afterAll(async () => {
  await a.remover();
  await b.remover();
  await prisma.$disconnect();
  await app.close();
});

const comecar = async (c = barbeiro) => {
  const u = new URL(((await c.post(`${ROTA}/entrar`).expect(200)).body as { url: string }).url);
  expect(u.pathname).toBe('/perfil/google');
  return u.searchParams.get('state')!;
};
const voltar = (codigo: string, estado: string, c = barbeiro) =>
  c.post(`${ROTA}/retorno`, { codigo, estado });
const estado = async (c = barbeiro) => (await c.get(ROTA).expect(200)).body as EstadoAgendaGoogle;

describe('conectar', () => {
  it('é para quem está na agenda: a recepção não vê a opção nem começa', async () => {
    expect(await estado(recepcao)).toEqual({ disponivel: false, conectada: null });
    await recepcao.post(`${ROTA}/entrar`).expect(400);
    expect(await estado()).toEqual({ disponivel: true, conectada: null });
  });

  it('login de outra pessoa, mexido, recusado ou sem a permissão da agenda: não conecta', async () => {
    const e = await comecar();
    await voltar('google', e, outro).expect(400);
    await voltar('google', `${e.startsWith('A') ? 'B' : 'A'}${e.slice(1)}`).expect(400);
    await voltar('inventado', e).expect(400);
    await voltar('sem-agenda', e).expect(400);
    expect((await estado()).conectada).toBeNull();
    expect((await estado(outro)).conectada).toBeNull();
  });

  it('sem a permissão dos períodos ocupados: conecta, mas não deixa ligar', async () => {
    await voltar('sem-ocupado', await comecar()).expect(200);
    expect((await estado()).conectada).toMatchObject({ status: 'conectado', podeOcupar: false });
    await barbeiro.put(ROTA, { ocupar: true }).expect(409);
  });

  it('conecta, guarda o acesso cifrado e nunca o devolve', async () => {
    const r = await voltar('google', await comecar()).expect(200);
    expect(r.body).toMatchObject({ conectada: { podeOcupar: true, ocupar: false } });
    expect(r.text).not.toContain('renovacao');
    const [linha, ...mais] = await naConta(prisma, a.contaId, (tx) => tx.agendaGoogle.findMany());
    expect(mais).toHaveLength(0);
    expect(linha!.tokenCifrado).not.toContain('renovacao');
    const auditoria = await naConta(prisma, a.contaId, (tx) =>
      tx.auditoria.findMany({ where: { entidade: 'agenda_google' } }),
    );
    expect(auditoria.length).toBeGreaterThan(0);
    expect(JSON.stringify(auditoria)).not.toContain(linha!.tokenCifrado);
    expect((await estado(outro)).conectada).toBeNull();
  });
});

describe('compromissos do Google na agenda daqui', () => {
  const bloquear = (doGoogle: boolean) =>
    naConta(prisma, a.contaId, (tx) =>
      tx.bloqueioAgenda.create({
        data: {
          profissionalId: prof[0]!,
          inicio: new Date(Date.now() + 86_400_000),
          fim: new Date(Date.now() + 90_000_000),
          motivo: doGoogle ? 'Compromisso no Google' : 'Médico',
          doGoogle,
        },
      }),
    );
  const motivos = async () =>
    (await naConta(prisma, a.contaId, (tx) => tx.bloqueioAgenda.findMany())).map((x) => x.motivo);

  it('não saem pela tela; desligar tira todos e deixa os feitos à mão', async () => {
    await barbeiro.put(ROTA, { ocupar: true }).expect(200);
    const doGoogle = await bloquear(true);
    await bloquear(false);
    const gestor = await como(app, a.emails.gestor);
    await gestor.delete(`/profissionais/${prof[0]}/bloqueios/${doGoogle.id}`).expect(404);
    expect(await motivos()).toHaveLength(2);
    await barbeiro.put(ROTA, { ocupar: false }).expect(200);
    expect(await motivos()).toEqual(['Médico']);
  });

  it('desconectar apaga o acesso e os bloqueios que vieram de lá', async () => {
    await barbeiro.put(ROTA, { ocupar: true }).expect(200);
    await bloquear(true);
    const r = await barbeiro.delete(ROTA).expect(200);
    expect(r.body).toEqual({ disponivel: true, conectada: null });
    expect(await motivos()).toEqual(['Médico']);
    expect(await naConta(prisma, a.contaId, (tx) => tx.agendaGoogle.count())).toBe(0);
    await barbeiro.put(ROTA, { ocupar: true }).expect(404);
  });
});
