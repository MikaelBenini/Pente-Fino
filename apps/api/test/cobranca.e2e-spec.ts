// Etapa 10.1: assinar pelo Asaas (provedor falso), conferir o pagamento e o webhook.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import {
  dataLocal,
  type AssinaturaDetalhe,
  type EstadoAssinatura,
  type PreviaTrocaPlano,
} from '@pente-fino/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AssinaturaGuard } from '../src/assinatura/assinatura.guard.js';
import { PROVEDOR_COBRANCA, type ProvedorCobrancaFalso } from '../src/cobranca/provedor.js';
import { como, criarApp, criarCenario, noAsaas, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let prisma: PrismaClient;
let provedor: ProvedorCobrancaFalso;
const TOKEN = process.env.ASAAS_WEBHOOK_TOKEN!;
const hoje = dataLocal(new Date());

const conta = () =>
  naConta(prisma, a.contaId, (tx) => tx.conta.findUniqueOrThrow({ where: { id: a.contaId } }));
const situacao = async () =>
  (await dono.get('/conta/situacao').expect(200)).body as EstadoAssinatura;
const webhook = (corpo: object, token: string | null = TOKEN, registrar = true) => {
  if (registrar) noAsaas(provedor, corpo);
  const r = request(app.getHttpServer()).post('/webhooks/asaas');
  if (token) r.set('asaas-access-token', token);
  return r.send(corpo);
};

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  prisma = criarPrisma();
  provedor = app.get(PROVEDOR_COBRANCA);
  // Teste grátis terminado: a conta está só para consulta, mas assinar tem que funcionar.
  await naConta(prisma, a.contaId, (tx) =>
    tx.conta.update({
      where: { id: a.contaId },
      data: { status: 'teste', testeAte: new Date(Date.now() - 86_400_000) },
    }),
  );
  app.get(AssinaturaGuard).esquecer(a.contaId);
});

afterAll(async () => {
  await prisma.$disconnect();
  await a.remover();
  await app.close();
});

describe('assinar e pagar', () => {
  it('confere CPF/CNPJ, papel e o limite do plano', async () => {
    await dono
      .post('/conta/assinatura', { plano: 'pro', ciclo: 'mensal', documento: '111.111.111-11' })
      .expect(400);
    await gestor
      .post('/conta/assinatura', { plano: 'pro', ciclo: 'mensal', documento: '52998224725' })
      .expect(403);
    // A conta tem 2 unidades: o Básico (1 unidade) não serve.
    const r = await dono
      .post('/conta/assinatura', { plano: 'basico', ciclo: 'mensal', documento: '52998224725' })
      .expect(400);
    expect(r.body.erro.mensagem).toMatch(/Escolha um plano maior/);
  });

  it('assina mesmo bloqueada: cria no Asaas e devolve a página de pagamento', async () => {
    expect((await situacao()).somenteLeitura).toBe(true);
    const r = await dono
      .post('/conta/assinatura', {
        plano: 'premium',
        ciclo: 'mensal',
        documento: '529.982.247-25',
      })
      .expect(201);
    expect(r.body.linkPagamento).toMatch(/^https:\/\/sandbox\.asaas\.com\/i\//);
    const c = await conta();
    expect(c).toMatchObject({ plano: 'premium', ciclo: 'mensal', documento: '52998224725' });
    expect(c.asaasAssinaturaId).toBeTruthy();
    const d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d).toMatchObject({
      cobrancaAutomatica: true,
      pendente: { status: 'aberta', valor: 24990 + 9990, vencimento: hoje },
    });
    // Ainda não pagou: segue só para consulta, e não dá para assinar duas vezes.
    expect((await situacao()).somenteLeitura).toBe(true);
    await dono
      .post('/conta/assinatura', { plano: 'pro', ciclo: 'mensal', documento: '52998224725' })
      .expect(409);
  });

  it('"Já paguei, conferir": pagou no Asaas → em dia e grava na hora', async () => {
    provedor.pagar((await conta()).asaasAssinaturaId!, 'PIX');
    const d = (await dono.post('/conta/assinatura/conferir').expect(200)).body as AssinaturaDetalhe;
    expect(d.faturas[0]).toMatchObject({ status: 'paga', forma: 'pix' });
    expect(d.estado).toMatchObject({ situacao: 'ativa', somenteLeitura: false });
    expect((await conta()).status).toBe('ativa');
    await dono.post('/clientes', { nome: 'Cliente Depois de Assinar' }).expect(201);
  });
});

describe('webhook do Asaas', () => {
  const pagamento = async (extra: object) => {
    const c = await conta();
    return {
      id: 'pay_mes_2',
      customer: c.asaasClienteId,
      subscription: c.asaasAssinaturaId,
      status: 'PENDING',
      value: 349.8,
      dueDate: hoje,
      invoiceUrl: 'https://sandbox.asaas.com/i/pay_mes_2',
      billingType: 'CREDIT_CARD',
      ...extra,
    };
  };

  it('sem o token certo: 401; cliente que não é de nenhuma conta: ignorado', async () => {
    await webhook({ event: 'PAYMENT_CREATED', payment: await pagamento({}) }, null).expect(401);
    await webhook(
      { event: 'PAYMENT_CREATED', payment: await pagamento({}) },
      'x'.repeat(28),
    ).expect(401);
    // Token com espaço ou quebra de linha sobrando (colado do .env ou do painel): vale.
    await webhook(
      { event: 'PAYMENT_CREATED', payment: { ...(await pagamento({})), customer: 'cus_x' } },
      `${TOKEN} `,
    ).expect(200);
    // Aviso da chave de API (o "Webhook para chaves de API" do Asaas), com o token: aceito.
    expect(
      (
        await webhook(
          { event: 'ACCESS_TOKEN_DELETED', accessToken: { id: 'x', name: 'Pentefino' } },
          TOKEN,
          false,
        ).expect(200)
      ).body,
    ).toMatchObject({ ok: true, resultado: 'chave_api' });
    const r = await webhook({
      event: 'PAYMENT_CREATED',
      payment: { ...(await pagamento({})), customer: 'cus_de_ninguem' },
    }).expect(200);
    expect(r.body.resultado).toBe('ignorado');
  });

  it('token certo não basta: vale a cobrança que está no Asaas, não o corpo recebido', async () => {
    // Cobrança que não existe no Asaas: ignorada, mesmo dizendo que foi paga.
    const inventada = await webhook(
      {
        event: 'PAYMENT_RECEIVED',
        payment: await pagamento({ id: 'pay_inventado', status: 'RECEIVED', paymentDate: hoje }),
      },
      TOKEN,
      false,
    ).expect(200);
    expect(inventada.body.resultado).toBe('ignorado');
    // No Asaas está pendente; o corpo diz paga e com outro valor: fica pendente, com o valor de lá.
    noAsaas(provedor, { payment: await pagamento({}) });
    await webhook(
      {
        event: 'PAYMENT_RECEIVED',
        payment: await pagamento({ status: 'RECEIVED', paymentDate: hoje, value: 1 }),
      },
      TOKEN,
      false,
    ).expect(200);
    const d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d.pendente).toMatchObject({ valor: 34980 });
    expect(d.pendente?.status).not.toBe('paga');
  });

  it('cobrança nova → recusada com o motivo → paga, sem duplicar a fatura', async () => {
    await webhook({ event: 'PAYMENT_CREATED', payment: await pagamento({}) }).expect(200);
    await webhook({
      event: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED',
      payment: await pagamento({}),
    }).expect(200);
    let d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d.pendente).toMatchObject({
      status: 'recusada',
      motivoRecusa: 'Cartão recusado pelo banco.',
    });
    // "Conferir" não apaga a recusa (no Asaas a cobrança segue pendente).
    await dono.post('/conta/assinatura/conferir').expect(200);
    expect(
      ((await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe).pendente,
    ).toMatchObject({ status: 'recusada' });

    await webhook({
      event: 'PAYMENT_RECEIVED',
      payment: await pagamento({ status: 'RECEIVED', paymentDate: hoje }),
    }).expect(200);
    d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d.pendente).toBeNull();
    expect(d.faturas.filter((f) => f.status === 'paga')).toHaveLength(2);
    expect(d.faturas).toHaveLength(2);
  });

  it('aviso atrasado ou repetido não tira a fatura de paga; estorno tira', async () => {
    await webhook({ event: 'PAYMENT_CREATED', payment: await pagamento({}) }).expect(200);
    await webhook({
      event: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED',
      payment: await pagamento({}),
    }).expect(200);
    let d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d.faturas.find((f) => f.status !== 'paga')).toBeUndefined();

    await webhook({
      event: 'PAYMENT_REFUNDED',
      payment: await pagamento({ status: 'REFUNDED' }),
    }).expect(200);
    d = (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
    expect(d.faturas.map((f) => f.status).sort()).toEqual(['cancelada', 'paga']);
  });
});

describe('troca de plano pelo dono', () => {
  it('descer confere os limites; trocar vale na hora e muda o valor das cobranças em aberto', async () => {
    const assinatura = (await conta()).asaasAssinaturaId!;
    // Uma cobrança ainda em aberto no Asaas: deve passar a ter o valor do plano novo.
    provedor.assinaturas.get(assinatura)!.push({
      id: 'pay_falso_aberta',
      status: 'PENDING',
      valor: 24990 + 9990,
      vencimento: hoje,
      link: null,
      forma: null,
      pagaEm: null,
    });
    const previa = (await dono.get('/conta/plano/previa?plano=pro').expect(200))
      .body as PreviaTrocaPlano;
    expect(previa).toMatchObject({ de: 'premium', para: 'pro', sobe: false });
    expect(previa.bloqueios[0]).toMatch(/^O plano Pro vai até 1 unidade; a conta tem 2 ativas/);
    expect(previa.perdas).toContain('Várias unidades e painel da rede');
    await gestor.put('/conta/plano', { plano: 'pro' }).expect(403);
    const recusa = await dono.put('/conta/plano', { plano: 'pro' }).expect(400);
    expect(recusa.body.erro.codigo).toBe('limite_plano');

    await naConta(prisma, a.contaId, (tx) =>
      tx.unidade.update({ where: { id: a.unidadeB }, data: { ativa: false } }),
    );
    await dono.put('/conta/plano', { plano: 'pro' }).expect(200);
    expect((await conta()).plano).toBe('pro');
    expect(
      provedor.assinaturas.get(assinatura)!.find((c) => c.id === 'pay_falso_aberta')!.valor,
    ).toBe(14990);
    // Vale na hora: o painel da rede (Premium) já fecha.
    await dono.get(`/rede?de=${hoje}&ate=${hoje}`).expect(403);
    await dono.put('/conta/plano', { plano: 'pro' }).expect(409);

    // Subir de volta: sem bloqueio, libera na hora.
    await dono.put('/conta/plano', { plano: 'premium' }).expect(200);
    await dono.get(`/rede?de=${hoje}&ate=${hoje}`).expect(200);
  });
});

// ADR 0037: o dono cancela, usa até o fim do período pago e pode desfazer.
describe('cancelar a assinatura e desfazer', () => {
  const cancelar = (motivo = 'caro') => dono.post('/conta/assinatura/cancelar', { motivo });
  const detalhe = async () =>
    (await dono.get('/conta/assinatura').expect(200)).body as AssinaturaDetalhe;
  const emDia = async () => {
    const c = await conta();
    expect(c.status).toBe('ativa');
    return c;
  };

  it('só o dono, e com motivo', async () => {
    await gestor.post('/conta/assinatura/cancelar', { motivo: 'caro' }).expect(403);
    await cancelar('nenhum').expect(400);
  });

  it('cancela: para no Asaas, usa até o fim do período pago e não troca de plano', async () => {
    const antes = await emDia();
    const ate = (await detalhe()).cancelamento.plano;
    expect(ate).toMatchObject({ pode: true, tipo: 'agendado' });
    const d = (await cancelar().expect(200)).body as AssinaturaDetalhe;
    expect(provedor.canceladas.has(antes.asaasAssinaturaId!)).toBe(true);
    expect(d).toMatchObject({ cobrancaAutomatica: false, pendente: null });
    expect(d.cancelamento.marcadoPara).toBe(ate.pode ? ate.ate : '');
    expect(d.estado).toMatchObject({ situacao: 'ativa', somenteLeitura: false });
    expect((await conta()).motivoCancelamento).toBe('Está caro para mim');
    // Continua lançando; cancelar de novo, assinar ou trocar de plano, não.
    await dono.post('/clientes', { nome: 'Cliente Até o Fim' }).expect(201);
    await cancelar().expect(409);
    await dono
      .post('/conta/assinatura', { plano: 'premium', ciclo: 'mensal', documento: '52998224725' })
      .expect(409);
    await dono.put('/conta/plano', { plano: 'pro' }).expect(409);
  });

  it('desfaz: assinatura nova no Asaas com o mesmo preço, a partir do dia seguinte', async () => {
    const marcado = (await detalhe()).cancelamento.marcadoPara!;
    const preco = (await detalhe()).precoPorMes;
    const d = (await dono.post('/conta/assinatura/desfazer-cancelamento').expect(200))
      .body as AssinaturaDetalhe;
    expect(d).toMatchObject({ cobrancaAutomatica: true, cancelamento: { marcadoPara: null } });
    const seguinte = new Date(Date.parse(`${marcado}T12:00:00Z`) + 86_400_000);
    expect(d.pendente).toMatchObject({
      vencimento: seguinte.toISOString().slice(0, 10),
      valor: d.ciclo === 'anual' ? preco * 12 : preco,
    });
    await dono.post('/conta/assinatura/desfazer-cancelamento').expect(409);
  });

  it('passou o último dia: só consulta; assinar e pagar de novo volta a usar', async () => {
    await cancelar('uso_pouco').expect(200);
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({
        where: { id: a.contaId },
        data: { cancelaEm: new Date(Date.now() - 2 * 86_400_000) },
      }),
    );
    app.get(AssinaturaGuard).esquecer(a.contaId);
    expect(await situacao()).toMatchObject({ situacao: 'cancelada', somenteLeitura: true });
    await dono.post('/clientes', { nome: 'Cliente Depois do Fim' }).expect(402);
    await dono.post('/conta/assinatura/desfazer-cancelamento').expect(409);
    await dono
      .post('/conta/assinatura', { plano: 'premium', ciclo: 'mensal', documento: '52998224725' })
      .expect(201);
    // Assinou e ainda não pagou: segue só para consulta.
    expect((await situacao()).somenteLeitura).toBe(true);
    provedor.pagar((await conta()).asaasAssinaturaId!, 'PIX');
    await dono.post('/conta/assinatura/conferir').expect(200);
    expect(await emDia()).toMatchObject({
      cancelaEm: null,
      canceladaEm: null,
      motivoCancelamento: null,
    });
    await dono.post('/clientes', { nome: 'Cliente da Volta' }).expect(201);
  });
});
