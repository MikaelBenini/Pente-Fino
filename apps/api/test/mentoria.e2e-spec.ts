// Fase 3 (F1 e F2): os dados de "Quanto cobrar?" saem certos da unidade (despesas dos últimos
// meses, horário da equipe, comissão típica e preço de tabela).
import type { INestApplication } from '@nestjs/common';
import { alertasDaMentoria, criarPrisma, naConta } from '@pente-fino/db';
import {
  analisarServico,
  custoPorAtendimentoDoPlano,
  dataLocal,
  type DadosMentoriaClube,
  type DadosMentoriaPrecos,
} from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let recepcao: Cliente;
let corte = '';
let prof = '';
const hoje = dataLocal(new Date());
const mesAntes = (n: number) => {
  const d = new Date(`${hoje.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return `${d.toISOString().slice(0, 7)}-01`;
};

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  gestor = await como(app, a.emails.gestor);
  recepcao = await como(app, a.emails.recepcao);
  corte = (
    await dono
      .post('/servicos', {
        nome: 'Corte',
        duracaoMin: 40,
        custoProduto: 300,
        ehExtra: false,
        pesoAtendimento: 1,
      })
      .expect(201)
  ).body.id;
  await dono
    .post('/precos', {
      vigenciaInicio: hoje,
      precos: [{ servicoId: corte, unidadeId: a.unidadeA, valor: 5000 }],
    })
    .expect(201);
  const usuarios = (await dono.get('/usuarios')).body as { id: string; email: string }[];
  prof = (
    await dono
      .post('/profissionais', {
        unidadeId: a.unidadeA,
        usuarioId: usuarios.find((u) => u.email === a.emails.barbeiro)!.id,
        dataEntrada: `${hoje.slice(0, 7)}-01`,
        comissaoServico: { percentualBp: 4000, valorFixo: null },
        comissaoProduto: { percentualBp: 1000, valorFixo: null },
      })
      .expect(201)
  ).body.id as string;
  const prisma = criarPrisma();
  await naConta(prisma, a.contaId, async (tx) => {
    // Segunda a sábado, 9h às 18h.
    await tx.horarioProfissional.createMany({
      data: [1, 2, 3, 4, 5, 6].map((d) => ({
        profissionalId: prof,
        diaSemana: d,
        inicioMin: 540,
        fimMin: 1080,
      })),
    });
    const fixa = await tx.categoriaDespesa.create({ data: { nome: 'Aluguel', grupo: 'fixa' } });
    const variavel = await tx.categoriaDespesa.create({
      data: { nome: 'Produtos', grupo: 'variavel' },
    });
    for (const [n, valor] of [
      [1, 400000],
      [2, 500000],
      [3, 600000],
    ] as const)
      await tx.despesa.create({
        data: {
          unidadeId: a.unidadeA,
          categoriaId: fixa.id,
          descricao: 'Aluguel',
          valor,
          competencia: new Date(`${mesAntes(n)}T00:00:00Z`),
        },
      });
    // Despesa da conta (sem unidade): metade para cada uma das duas unidades.
    await tx.despesa.create({
      data: {
        categoriaId: fixa.id,
        descricao: 'Contador',
        valor: 60000,
        competencia: new Date(`${mesAntes(1)}T00:00:00Z`),
      },
    });
    // Variável não entra no custo da hora.
    await tx.despesa.create({
      data: {
        unidadeId: a.unidadeA,
        categoriaId: variavel.id,
        descricao: 'Pomadas',
        valor: 999999,
        competencia: new Date(`${mesAntes(1)}T00:00:00Z`),
      },
    });
  });
  await prisma.$disconnect();
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('mentoria: quanto cobrar', () => {
  it('dono e gestor veem; a recepção não', async () => {
    await recepcao.get(`/mentoria/precos?unidadeId=${a.unidadeA}`).expect(403);
    await gestor.get(`/mentoria/precos?unidadeId=${a.unidadeA}`).expect(200);
  });

  it('custo da hora com 3 meses de despesas fixas e o horário da equipe', async () => {
    const d = (await dono.get(`/mentoria/precos?unidadeId=${a.unidadeA}`).expect(200))
      .body as DadosMentoriaPrecos;
    // (4.300 + 5.000 + 6.000) ÷ 3 = R$ 5.100 de despesas por mês (a variável não entra).
    expect(d.custoHora).toMatchObject({ despesasMes: 510000, mesesBase: 3, confianca: 'boa' });
    expect(d.custoHora.horasMes).toBeGreaterThan(0);
    expect(d.custoHora.porHora).toBe(Math.round((510000 * 60) / (d.custoHora.horasMes * 60)));
    expect(d.comissao).toEqual({ percentualBp: 4000 });
    const s = d.servicos.find((x) => x.id === corte)!;
    expect(s).toMatchObject({ preco: 5000, duracaoMin: 40, produto: 300, vendidos: 0 });
    const analise = analisarServico({
      preco: s.preco!,
      duracaoMin: s.duracaoMin,
      produto: s.produto,
      custoHora: d.custoHora.porHora,
      comissao: d.comissao,
      margemAlvoPct: 20,
    });
    expect(analise.comissao).toBe(2000);
  });

  it('meu clube dá lucro: plano com o uso real e o custo de cada atendimento', async () => {
    const plano = (
      await dono
        .post('/clube/itens', {
          unidadeId: a.unidadeA,
          tipo: 'assinatura',
          nome: 'Clube Corte',
          valor: 9990,
          limiteUsoMes: null,
          servicos: [{ servicoId: corte, quantidade: 4, comissaoValorFixo: null }],
        })
        .expect(201)
    ).body.id as string;
    const cliente = (
      await recepcao.post('/clientes', { nome: 'Assinante', telefone: '11977007001' }).expect(201)
    ).body.id as string;
    await recepcao
      .post('/clube/adesoes', { clienteId: cliente, itemClubeId: plano, inicio: hoje })
      .expect(201);
    await dono
      .post('/comandas', {
        unidadeId: a.unidadeA,
        profissionalId: prof,
        clienteId: cliente,
        servicoIds: [corte],
      })
      .expect(201);
    await recepcao.get(`/mentoria/clube?unidadeId=${a.unidadeA}`).expect(403);
    const d = (await dono.get(`/mentoria/clube?unidadeId=${a.unidadeA}`).expect(200))
      .body as DadosMentoriaClube;
    const p = d.planos.find((x) => x.id === plano)!;
    // 1 uso em 3 meses ÷ 3 ÷ 1 assinante = 0,3 por mês.
    expect(p).toMatchObject({ valor: 9990, ativos: 1, usoMedioMes: 0.3 });
    expect(p.servicos).toEqual([
      expect.objectContaining({ servicoId: corte, preco: 5000, usos: 1, comissaoValorFixo: null }),
    ]);
    expect(custoPorAtendimentoDoPlano(p.servicos, d.custoHora.porHora, d.comissao)).toBeGreaterThan(
      2000 + 300,
    );
  });

  it('alertas da segunda: serviço no prejuízo e despesa subindo, uma vez por mês', async () => {
    const barato = (
      await dono
        .post('/servicos', {
          nome: 'Barato',
          duracaoMin: 60,
          custoProduto: 300,
          ehExtra: false,
          pesoAtendimento: 1,
        })
        .expect(201)
    ).body.id as string;
    await dono
      .post('/precos', {
        vigenciaInicio: hoje,
        precos: [{ servicoId: barato, unidadeId: a.unidadeA, valor: 1000 }],
      })
      .expect(201);
    const prisma = criarPrisma();
    await naConta(prisma, a.contaId, async (tx) => {
      const energia = await tx.categoriaDespesa.create({
        data: { nome: 'Energia', grupo: 'variavel' },
      });
      for (const [n, valor] of [
        [3, 30000],
        [2, 34000],
        [1, 41000],
      ] as const)
        await tx.despesa.create({
          data: {
            unidadeId: a.unidadeA,
            categoriaId: energia.id,
            descricao: 'Luz',
            valor,
            competencia: new Date(`${mesAntes(n)}T00:00:00Z`),
          },
        });
    });
    const rodar = () =>
      naConta(prisma, a.contaId, (tx) => alertasDaMentoria(tx, a.contaId, a.unidadeA, new Date()));
    await rodar();
    await rodar();
    const avisos = await naConta(prisma, a.contaId, (tx) =>
      tx.aviso.findMany({ where: { tipo: 'mentoria' }, select: { titulo: true, usuarioId: true } }),
    );
    await prisma.$disconnect();
    const titulos = [...new Set(avisos.map((x) => x.titulo))];
    expect(titulos).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/no prejuízo$/),
        '"Energia" subiu 3 meses seguidos',
      ]),
    );
    // Dono e gestor (da unidade A) recebem; rodar de novo não repete.
    expect(avisos.length).toBe(titulos.length * 2);
  });
});
