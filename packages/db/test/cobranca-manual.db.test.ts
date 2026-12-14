// Cobrança manual: a rotina cria a próxima cobrança em aberto e avisa o dono; o pagamento
// registrado pela administração quita essa cobrança em vez de criar outra.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  contasParaAvisosDaAssinatura,
  criarPrisma,
  naConta,
  registrarPagamentoManual,
  rotinaAvisosDaAssinatura,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let app: PrismaClient;
let plataforma: PrismaClient;
const conta = randomUUID();
const contaAsaas = randomUUID();
const agora = new Date('2026-11-28T12:00:00Z');
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

beforeAll(async () => {
  app = criarPrisma();
  plataforma = criarPrisma(process.env.DATABASE_PLATAFORMA_URL);
  await naConta(app, conta, async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Barbearia Manual', status: 'ativa', plano: 'pro', ciclo: 'mensal' },
    });
    await tx.unidade.create({ data: { nome: 'Centro' } });
    const dono = await tx.usuario.create({
      data: { nome: 'Dora Dona', email: `dora-${conta.slice(0, 8)}@teste.dev` },
    });
    await tx.papelUsuario.create({ data: { usuarioId: dono.id, papel: 'dono' } });
    await tx.faturaAssinatura.create({
      data: {
        plano: 'pro',
        ciclo: 'mensal',
        valor: 14990,
        vencimento: d('2026-11-05'),
        periodoInicio: d('2026-11-05'),
        periodoFim: d('2026-12-04'),
        status: 'paga',
        origem: 'manual',
        forma: 'pix',
        pagaEm: d('2026-11-05'),
      },
    });
  });
  await naConta(app, contaAsaas, (tx) =>
    tx.conta.create({
      data: {
        id: contaAsaas,
        nome: 'Barbearia Asaas',
        status: 'ativa',
        asaasAssinaturaId: `sub_${contaAsaas}`,
      },
    }),
  );
});

afterAll(async () => {
  for (const id of [conta, contaAsaas])
    await naConta(app, id, (tx) => tx.conta.deleteMany({ where: { id } }));
  await app.$disconnect();
  await plataforma.$disconnect();
});

describe('cobrança manual', () => {
  it('a rotina enxerga as contas em teste ou ativas', async () => {
    const contas = await contasParaAvisosDaAssinatura(app);
    expect(contas).toContain(conta);
    expect(contas).toContain(contaAsaas);
  });

  it('7 dias antes cria a cobrança e avisa o dono; não repete', async () => {
    const avisos = await rotinaAvisosDaAssinatura(app, conta, { agora, modelos: {} });
    expect(avisos).toEqual([
      expect.objectContaining({
        para: `dora-${conta.slice(0, 8)}@teste.dev`,
        assunto: 'Lembrete: sua mensalidade vence em 05/12/2026 (Barbearia Manual)',
      }),
    ]);
    expect(await rotinaAvisosDaAssinatura(app, conta, { agora, modelos: {} })).toEqual([]);
    const abertas = await naConta(app, conta, (tx) =>
      tx.faturaAssinatura.findMany({ where: { status: 'aberta' } }),
    );
    expect(abertas).toHaveLength(1);
    expect(abertas[0]).toMatchObject({ valor: 14990, origem: 'manual' });
    expect(abertas[0]!.vencimento.toISOString().slice(0, 10)).toBe('2026-12-05');
  });

  it('o pagamento manual quita a cobrança em aberto (não cria outra)', async () => {
    await registrarPagamentoManual(plataforma, {
      contaId: conta,
      valor: 14990,
      forma: 'dinheiro',
      pagaEm: new Date('2026-12-03T15:00:00Z'),
      inicio: '2026-12-05',
      fim: '2027-01-04',
      recebidoPorId: randomUUID(),
      comprovante: 'Recibo 12',
    });
    const faturas = await naConta(app, conta, (tx) =>
      tx.faturaAssinatura.findMany({ orderBy: { vencimento: 'asc' } }),
    );
    expect(faturas.map((f) => f.status)).toEqual(['paga', 'paga']);
    expect(faturas[1]).toMatchObject({ forma: 'dinheiro', comprovante: 'Recibo 12' });
  });
});

describe('avisos da assinatura', () => {
  const emTeste = randomUUID();
  afterAll(async () => {
    await naConta(app, emTeste, (tx) => tx.conta.deleteMany({ where: { id: emTeste } }));
  });

  it('fim do teste: só no dia em que faltam 3 dias, com o texto personalizado', async () => {
    await naConta(app, emTeste, async (tx) => {
      await tx.conta.create({
        data: {
          id: emTeste,
          nome: 'Barbearia Testando',
          status: 'teste',
          testeAte: new Date('2026-12-04T15:00:00Z'),
        },
      });
      const dono = await tx.usuario.create({
        data: { nome: 'Teo Teste', email: `teo-${emTeste.slice(0, 8)}@teste.dev` },
      });
      await tx.papelUsuario.create({ data: { usuarioId: dono.id, papel: 'dono' } });
    });
    const modelos = {
      fim_teste: {
        assunto: 'Faltam {{dias}} dias, {{nome}}',
        corpo: 'O teste da {{conta}} acaba em {{data}}.',
        botao: 'Ver planos',
      },
    };
    expect(
      await rotinaAvisosDaAssinatura(app, emTeste, {
        agora: new Date('2026-11-30T12:00:00Z'),
        modelos,
      }),
    ).toEqual([]);
    const [aviso] = await rotinaAvisosDaAssinatura(app, emTeste, {
      agora: new Date('2026-12-01T12:00:00Z'),
      appUrl: 'https://app',
      modelos,
    });
    expect(aviso).toMatchObject({ assunto: 'Faltam 3 dias, Teo' });
    expect(aviso!.texto).toContain('O teste da Barbearia Testando acaba em 04/12/2026.');
    expect(aviso!.texto).toContain('Ver planos: https://app/configuracoes?aba=assinatura');
  });

  it('teste vencido: no dia seguinte, avisa que a conta parou e o bot também', async () => {
    expect(
      await rotinaAvisosDaAssinatura(app, emTeste, { agora: new Date('2026-12-04T12:00:00Z') }),
    ).toEqual([]);
    const avisos = await rotinaAvisosDaAssinatura(app, emTeste, {
      agora: new Date('2026-12-05T12:00:00Z'),
    });
    expect(avisos.map((a) => a.assunto)).toEqual([
      'Barbearia Testando está só para consulta: o bot do WhatsApp parou',
    ]);
    expect(avisos[0]!.texto).toContain('O teste grátis terminou ontem');
    expect(
      await rotinaAvisosDaAssinatura(app, emTeste, { agora: new Date('2026-12-06T12:00:00Z') }),
    ).toEqual([]);
  });

  it('cobrança vencida: no dia seguinte ao vencimento, para a conta automática também', async () => {
    await naConta(app, contaAsaas, async (tx) => {
      const dono = await tx.usuario.create({
        data: { nome: 'Ana Asaas', email: `ana-${contaAsaas.slice(0, 8)}@teste.dev` },
      });
      await tx.papelUsuario.create({ data: { usuarioId: dono.id, papel: 'dono' } });
      await tx.faturaAssinatura.create({
        data: {
          plano: 'pro',
          ciclo: 'mensal',
          valor: 14990,
          vencimento: d('2026-12-10'),
          periodoInicio: d('2026-12-10'),
          periodoFim: d('2027-01-09'),
          status: 'aberta',
        },
      });
    });
    expect(
      await rotinaAvisosDaAssinatura(app, contaAsaas, { agora: new Date('2026-12-10T15:00:00Z') }),
    ).toEqual([]);
    const avisos = await rotinaAvisosDaAssinatura(app, contaAsaas, {
      agora: new Date('2026-12-11T15:00:00Z'),
    });
    expect(avisos.map((a) => a.assunto)).toEqual([
      'Mensalidade em aberto desde 10/12/2026 (Barbearia Asaas)',
    ]);
  });

  it('fatura vencida passou da tolerância: avisa uma vez que a conta parou', async () => {
    // Mesma fatura do teste anterior (vencida em 10/12): só consulta a partir de 16/12.
    expect(
      await rotinaAvisosDaAssinatura(app, contaAsaas, { agora: new Date('2026-12-15T15:00:00Z') }),
    ).toEqual([]);
    const avisos = await rotinaAvisosDaAssinatura(app, contaAsaas, {
      agora: new Date('2026-12-16T15:00:00Z'),
    });
    expect(avisos.map((a) => a.assunto)).toEqual([
      'Barbearia Asaas está só para consulta: o bot do WhatsApp parou',
    ]);
    expect(avisos[0]!.texto).toContain('venceu em 10/12/2026');
    expect(
      await rotinaAvisosDaAssinatura(app, contaAsaas, { agora: new Date('2026-12-17T15:00:00Z') }),
    ).toEqual([]);
  });

  it('cancelada pelo dono: nada até o último dia; no seguinte vira cancelada e avisa', async () => {
    const em = (x: string) =>
      rotinaAvisosDaAssinatura(app, contaAsaas, { agora: new Date(`${x}T12:00:00Z`), modelos: {} });
    await naConta(app, contaAsaas, async (tx) => {
      await tx.conta.update({
        where: { id: contaAsaas },
        data: { asaasAssinaturaId: null, cancelaEm: d('2026-12-10') },
      });
      const dono = await tx.usuario.create({
        data: { nome: 'Caio Dono', email: `caio-${contaAsaas.slice(0, 8)}@teste.dev` },
      });
      await tx.papelUsuario.create({ data: { usuarioId: dono.id, papel: 'dono' } });
    });
    const lida = () => naConta(app, contaAsaas, (tx) => tx.conta.findFirstOrThrow());
    expect(await em('2026-12-10')).toEqual([]);
    expect((await lida()).status).toBe('ativa');
    expect(await em('2026-12-11')).toEqual([
      expect.objectContaining({ assunto: 'Barbearia Asaas está só para consulta' }),
    ]);
    expect(await lida()).toMatchObject({ status: 'cancelada', cancelaEm: null });
    expect((await lida()).canceladaEm).not.toBeNull();
    expect(await em('2026-12-12')).toEqual([]);
  });
});
