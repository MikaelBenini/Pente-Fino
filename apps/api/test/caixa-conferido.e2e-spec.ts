// Fase 2 (I4): fechar o caixa conferindo dinheiro, Pix e cartão; o que não bater vai no aviso.
import type { INestApplication } from '@nestjs/common';
import { dataLocal, type CaixaDia } from '@pente-fino/shared';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let recepcao: Cliente;
const hoje = dataLocal(new Date());

beforeAll(async () => {
  app = await criarApp();
  a = await criarCenario();
  dono = await como(app, a.emails.dono);
  recepcao = await como(app, a.emails.recepcao);
  const corte = (
    await dono
      .post('/servicos', {
        nome: 'Corte',
        duracaoMin: 30,
        custoProduto: 0,
        ehExtra: false,
        pesoAtendimento: 1,
      })
      .expect(201)
  ).body.id as string;
  await dono
    .post('/precos', {
      vigenciaInicio: hoje,
      precos: [{ servicoId: corte, unidadeId: a.unidadeA, valor: 5000 }],
    })
    .expect(201);
  const usuarios = (await dono.get('/usuarios')).body as { id: string; email: string }[];
  const prof = (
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
  // R$ 100 em Pix pelo lançamento rápido (o caixa de hoje já vem aberto no cenário).
  await recepcao
    .post('/comandas/rapido', {
      unidadeId: a.unidadeA,
      profissionalId: prof,
      forma: 'pix',
      itens: [{ servicoId: corte, quantidade: 2 }],
    })
    .expect(201);
});

afterAll(async () => {
  await a.remover();
  await app.close();
});

describe('caixa conferido', () => {
  it('a gaveta bate, o Pix não: guarda a conferência e avisa com a forma', async () => {
    const antes = (await recepcao.get(`/caixa?unidadeId=${a.unidadeA}&data=${hoje}`).expect(200))
      .body as CaixaDia;
    expect(antes.porForma.find((f) => f.forma === 'pix')?.total).toBe(10000);
    const fechado = (
      await recepcao
        .post('/caixa/fechar', {
          unidadeId: a.unidadeA,
          data: hoje,
          totalInformado: antes.dinheiroEsperado,
          conferencia: { pix: 9000 },
        })
        .expect(200)
    ).body as CaixaDia;
    expect(fechado).toMatchObject({ divergencia: 0, conferencia: { pix: 9000 } });
    const avisos = (await dono.get('/avisos').expect(200)).body as {
      avisos: { tipo: string; texto: string }[];
    };
    const aviso = avisos.avisos.find((x) => x.tipo === 'caixa_divergente');
    expect(aviso?.texto).toMatch(/a gaveta bateu\. Pix: faltam R\$\s10,00\./);
  });

  it('reabrir descarta a conferência', async () => {
    await dono
      .post('/caixa/reabrir', { unidadeId: a.unidadeA, data: hoje, motivo: 'Conferir de novo' })
      .expect(200);
    const c = (await dono.get(`/caixa?unidadeId=${a.unidadeA}&data=${hoje}`).expect(200))
      .body as CaixaDia;
    expect(c).toMatchObject({ situacao: 'aberto', conferencia: null });
  });
});
