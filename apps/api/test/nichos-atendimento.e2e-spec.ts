// Nichos do Bot de WhatsApp (18/12/2026): "Atendimento com recepção" e "Atendimento de vendas"
// são a Licença Atendimento já montada. A recepção nasce com a Agenda, sem cobrança; o de vendas,
// com a divisão das conversas em rodízio e o menu de orçamento. O tipo fica fixo no primeiro acesso.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import type { Sessao } from '@pente-fino/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let cenario: Cenario;
let prisma: PrismaClient;
const contas: string[] = [];
const http = () => request(app.getHttpServer());
const comToken = (token: string) => {
  const auth = { authorization: `Bearer ${token}` };
  return {
    get: (url: string) => http().get(url).set(auth),
    put: (url: string, corpo: object) => http().put(url).set(auth).send(corpo),
  };
};

beforeAll(async () => {
  app = await criarApp();
  cenario = await criarCenario();
  prisma = criarPrisma();
});

afterAll(async () => {
  for (const id of contas) await naConta(prisma, id, (tx) => tx.conta.delete({ where: { id } }));
  await prisma.$disconnect();
  await cenario.remover();
  await app.close();
});

async function abrir(nome: string, segmento: string) {
  const dono = await como(app, cenario.emails.dono);
  const r = (
    await dono
      .post('/conta/outro-negocio', { nome, licenca: 'atendimento', segmento, plano: 'agenda' })
      .expect(201)
  ).body as Sessao;
  contas.push(r.usuario.contaId);
  return { sessao: r, api: comToken(r.accessToken) };
}

const contaDe = (id: string) =>
  naConta(prisma, id, (tx) =>
    tx.conta.findFirstOrThrow({
      select: { segmento: true, agendaContratada: true, agendaCortesia: true, carteira: true },
    }),
  );

const rotulosDoMenu = (id: string) =>
  naConta(prisma, id, async (tx) => {
    const m = await tx.botMenu.findFirstOrThrow({ where: { unidadeId: null } });
    return (m.menu as { menu: { opcoes: { rotulo: string }[] } }).menu.opcoes.map((o) => o.rotulo);
  });

describe('nichos do Bot de WhatsApp', () => {
  it('recepção nasce com a Agenda, sem cobrar por ela; vendas nasce com o rodízio', async () => {
    const recepcao = await abrir('Clínica Sorriso', 'consultorio');
    const vendas = await abrir('Auto Center Lima', 'vendas');
    expect(recepcao.sessao.usuario).toMatchObject({ licenca: 'atendimento', agenda: true });
    expect(vendas.sessao.usuario).toMatchObject({ licenca: 'atendimento', agenda: false });

    expect(await contaDe(recepcao.sessao.usuario.contaId)).toMatchObject({
      segmento: 'consultorio',
      agendaContratada: true,
      agendaCortesia: false,
    });
    expect(await contaDe(vendas.sessao.usuario.contaId)).toMatchObject({
      segmento: 'vendas',
      agendaContratada: false,
      carteira: { ligada: true, novos: 'rodizio' },
    });

    // O mesmo preço: a Agenda da recepção não entra no valor.
    const precoRecepcao = (await recepcao.api.get('/conta/assinatura').expect(200)).body
      .precoPorMes as number;
    const precoVendas = (await vendas.api.get('/conta/assinatura').expect(200)).body
      .precoPorMes as number;
    expect(precoRecepcao).toBe(precoVendas);

    // O bot de fábrica: marcar horário na recepção; orçamento e vendedor em vendas.
    expect((await rotulosDoMenu(recepcao.sessao.usuario.contaId))[0]).toMatch(/agendar|marcar/i);
    expect(await rotulosDoMenu(vendas.sessao.usuario.contaId)).toEqual([
      'Pedir um orçamento',
      'Produtos e preços',
      'Endereço e horário',
      'Falar com um vendedor',
    ]);
  });

  it('no primeiro acesso, o nicho não troca de tipo de negócio', async () => {
    const vendas = await abrir('Imobiliária Casa Boa', 'vendas');
    const estado = (await vendas.api.get('/configuracao/estado').expect(200)).body as {
      segmentosDaLicenca: string[];
    };
    expect(estado.segmentosDaLicenca).toEqual(['vendas']);
    await vendas.api.put('/configuracao/segmento', { segmento: 'salao' }).expect(400);
  });
});
