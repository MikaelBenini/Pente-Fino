// Assistente do painel (IA5, ADR 0027), com a IA falsa no lugar do provedor: as ferramentas usam as
// rotas de verdade com o login de quem pergunta, e nada muda sem a confirmação.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta } from '@pente-fino/db';
import { ErroProvedorIa, type PedidoIa, type ResultadoIa } from '@pente-fino/ia';
import {
  type AlteracaoDoAssistente,
  dataLocal,
  type DespesaDetalhe,
  type RespostaAssistente,
  type SituacaoAssistentePainel,
  type TabelaPrecos,
} from '@pente-fino/shared';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { RESPONDER_IA } from '../src/assistente-painel/assistente-painel.service.js';
import { configurarApp } from '../src/configurar-app.js';
import { como, criarCenario, type Cenario } from './ajudantes.js';

let app: INestApplication<App>;
let a: Cenario;
type Cliente = Awaited<ReturnType<typeof como>>;
let dono: Cliente;
let gestor: Cliente;
let recepcao: Cliente;
let servicoId: string;
const prisma = criarPrisma();
const hoje = dataLocal(new Date());
const mes = hoje.slice(0, 7);

/** O que a "IA" faz na próxima pergunta, com as ferramentas de verdade. */
let roteiro: (
  usar: (nome: string, entrada: object) => Promise<unknown>,
  p: PedidoIa,
) => Promise<string>;
const uso = { entrada: 1000, saida: 200, cacheLeitura: 0, cacheEscrita: 0 };

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RESPONDER_IA)
    .useValue(async (p: PedidoIa): Promise<ResultadoIa> => {
      const chamadas: string[] = [];
      const texto = await roteiro(async (nome, entrada) => {
        const f = p.ferramentas.find((x) => x.nome === nome);
        if (!f) throw new Error(`sem a ferramenta ${nome}`);
        chamadas.push(nome);
        return f.executar(f.entrada.parse(entrada));
      }, p);
      return { texto, paraEquipe: false, uso, chamadas };
    })
    .compile();
  app = modulo.createNestApplication<INestApplication<App>>({ bufferLogs: true });
  configurarApp(app);
  await app.init();
  a = await criarCenario();
  [dono, gestor, recepcao] = await Promise.all([
    como(app, a.emails.dono),
    como(app, a.emails.gestor),
    como(app, a.emails.recepcao),
  ]);
  servicoId = await naConta(prisma, a.contaId, async (tx) => {
    const s = await tx.servico.create({
      data: { nome: 'Corte', duracaoMin: 30, categoria: 'principal', unidadeIds: [a.unidadeA] },
    });
    await tx.precoServico.create({
      data: {
        servicoId: s.id,
        unidadeId: a.unidadeA,
        valor: 5000,
        vigenciaInicio: new Date('2026-01-01T00:00:00Z'),
      },
    });
    return s.id;
  });
});

afterAll(async () => {
  await a.remover();
  await prisma.$disconnect();
  await app.close();
});

const perguntar = async (c: Cliente, texto: string) =>
  (await c.post('/assistente-painel/perguntas', { texto }).expect(200)).body as RespostaAssistente;
const agir = (c: Cliente, x: AlteracaoDoAssistente, acao: string, conferido = true) =>
  c.post(`/assistente-painel/alteracoes/${x.id}/${acao}`, { conferido });
const precoDeHoje = async () =>
  ((await dono.get('/precos').expect(200)).body as TabelaPrecos).vigentes.find(
    (p) => p.servicoId === servicoId,
  )?.valor;

describe('assistente do painel', () => {
  it('nasce desligado; ligado pelo dono, dono e gestor usam; a recepção, não', async () => {
    const s = (await dono.get('/assistente-painel').expect(200)).body as SituacaoAssistentePainel;
    expect(s).toMatchObject({ disponivel: false, motivo: 'desligado' });
    await dono.post('/assistente-painel/perguntas', { texto: 'oi tudo bem' }).expect(409);
    const config = {
      modo: 'chave_propria',
      quando: 'nao_entender',
      horario: 'qualquer',
      limiteMensalCentavos: 5000,
      ficha: { sobre: 'Barbearia clássica no centro da cidade.' },
      chave: 'sk-ant-api03-chave-de-teste-da-barbearia',
    };
    // Ligar a IA dos clientes não liga a do painel.
    await dono.put('/conta/ia', config).expect(200);
    expect((await dono.get('/assistente-painel')).body.disponivel).toBe(false);
    await dono.put('/conta/ia', { ...config, painel: true }).expect(200);
    for (const c of [dono, gestor])
      expect((await c.get('/assistente-painel').expect(200)).body.disponivel).toBe(true);
    await recepcao.get('/assistente-painel').expect(403);
    await recepcao.post('/assistente-painel/perguntas', { texto: 'quanto entrou?' }).expect(403);
  });

  it('consulta pelas rotas de verdade, com o alcance de quem pergunta, e mede o uso', async () => {
    roteiro = async (usar, p) => {
      expect(p.sistema).toContain('Unidade A');
      expect(p.sistema).not.toContain('Unidade B');
      await usar('indicadores', { de: `${mes}-01`, ate: hoje, unidadeId: a.unidadeA });
      // Outra unidade: a própria API nega, e a IA recebe a recusa.
      await expect(
        usar('indicadores', { de: `${mes}-01`, ate: hoje, unidadeId: a.unidadeB }),
      ).rejects.toThrow(/permissão/);
      // Preço, meta e o histórico de mudanças são do dono.
      await expect(usar('propor_precos', {})).rejects.toThrow('sem a ferramenta');
      await expect(usar('o_que_mudou_no_sistema', {})).rejects.toThrow('sem a ferramenta');
      const equipe = JSON.stringify(await usar('equipe', { unidadeId: null }));
      expect(equipe).not.toContain('@e2e');
      return 'Entraram R$ 0,00.';
    };
    const r = await perguntar(gestor, 'quanto entrou no mês?');
    expect(r).toEqual({ texto: 'Entraram R$ 0,00.', propostas: [] });
    const usos = await naConta(prisma, a.contaId, (tx) => tx.usoIa.findMany());
    expect(usos).toHaveLength(1);
    expect(usos[0]).toMatchObject({ unidadeId: null, ferramentas: expect.any(Array) });
  });

  it('preço: propõe, exige a conferência, confirma, desfaz e refaz, com a origem na auditoria', async () => {
    roteiro = async (usar) => {
      await usar('propor_precos', { itens: [{ servicoId, unidadeId: a.unidadeA, valor: 5500 }] });
      return 'A proposta está na tela.';
    };
    const { propostas } = await perguntar(dono, 'sobe o corte para 55');
    const p = propostas[0]!;
    expect(p).toMatchObject({ estado: 'pendente', reforcada: true, tipo: 'preco' });
    expect(p.linhas[0]!.antes).toMatch(/50,00/);
    expect(p.linhas[0]!.depois).toMatch(/55,00/);
    expect(await precoDeHoje()).toBe(5000);

    // Outra pessoa não confirma, nem sem marcar a conferência.
    await agir(gestor, p, 'confirmar').expect(404);
    await agir(dono, p, 'confirmar', false).expect(400);
    expect(await precoDeHoje()).toBe(5000);

    expect((await agir(dono, p, 'confirmar').expect(200)).body.estado).toBe('feita');
    expect(await precoDeHoje()).toBe(5500);
    await agir(dono, p, 'confirmar').expect(409);

    expect((await agir(dono, p, 'desfazer').expect(200)).body.estado).toBe('desfeita');
    expect(await precoDeHoje()).toBe(5000);
    await agir(dono, p, 'refazer').expect(200);
    expect(await precoDeHoje()).toBe(5500);

    // Mudou pela tela depois: desfazer não passa por cima.
    await dono
      .post('/precos', {
        vigenciaInicio: hoje,
        precos: [{ servicoId, unidadeId: a.unidadeA, valor: 6000 }],
      })
      .expect(201);
    await agir(dono, p, 'desfazer').expect(409);
    expect(await precoDeHoje()).toBe(6000);

    const registros = await naConta(prisma, a.contaId, (tx) =>
      tx.auditoria.findMany({ where: { entidade: 'preco_servico' }, orderBy: { criadoEm: 'asc' } }),
    );
    expect(registros.map((r) => r.origem)).toEqual([
      'assistente',
      'assistente',
      'assistente',
      'usuario',
    ]);
  });

  it('ninguém de fora marca uma mudança como do assistente', async () => {
    await dono
      .post('/precos', {
        vigenciaInicio: hoje,
        precos: [{ servicoId, unidadeId: a.unidadeA, valor: 6100 }],
      })
      .set('x-pente-fino-assistente', 'chute')
      .expect(201);
    const r = await naConta(prisma, a.contaId, (tx) =>
      tx.auditoria.findFirstOrThrow({
        where: { entidade: 'preco_servico' },
        orderBy: { criadoEm: 'desc' },
      }),
    );
    expect(r.origem).toBe('usuario');
  });

  it('despesa e folga: confirma e desfaz; recusada não muda nada', async () => {
    const categoriaId = await naConta(
      prisma,
      a.contaId,
      async (tx) => (await tx.categoriaDespesa.create({ data: { nome: 'Luz', grupo: 'fixa' } })).id,
    );
    roteiro = async (usar) => {
      await usar('propor_despesa', {
        unidadeId: a.unidadeA,
        categoriaId,
        descricao: 'Conta de luz',
        valor: 32000,
        competencia: mes,
        vencimento: null,
        pago: false,
      });
      await usar('propor_dia_de_folga', {
        unidadeId: a.unidadeA,
        dia: `${mes}-25`,
        trabalha: false,
        motivo: 'Natal',
      });
      return 'Duas propostas na tela.';
    };
    const { propostas } = await perguntar(gestor, 'lança a luz e fecha dia 25');
    const [luz, natal] = propostas;
    const despesas = async () =>
      (await gestor.get(`/despesas?mes=${mes}&unidadeId=${a.unidadeA}`).expect(200))
        .body as DespesaDetalhe[];
    await agir(gestor, luz!, 'confirmar').expect(200);
    expect((await despesas()).map((d) => d.valor)).toContain(32000);
    await agir(gestor, luz!, 'desfazer').expect(200);
    expect(await despesas()).toEqual([]);

    const dias = async () =>
      (await gestor.get(`/unidades/${a.unidadeA}/calendario?de=${mes}-25&ate=${mes}-25`)).body;
    expect(natal!.reforcada).toBe(false);
    await agir(gestor, natal!, 'confirmar', false).expect(200);
    expect(await dias()).toMatchObject([{ trabalha: false, motivo: 'Natal' }]);
    await agir(gestor, natal!, 'desfazer', false).expect(200);
    expect(await dias()).toEqual([]);

    const outra = (await perguntar(gestor, 'de novo')).propostas[0]!;
    await gestor.post(`/assistente-painel/alteracoes/${outra.id}/recusar`).expect(204);
    await agir(gestor, outra, 'confirmar').expect(409);
    expect(await despesas()).toEqual([]);
  });

  it('o dono pergunta o que mudou; erro do provedor vira mensagem clara', async () => {
    roteiro = async (usar) => {
      const r = JSON.stringify(await usar('o_que_mudou_no_sistema', { de: hoje, ate: hoje }));
      expect(r).toContain('preco_servico: novos_precos');
      expect(r).toContain('"pelo":"assistente"');
      expect(r).not.toContain('sk-ant');
      return 'O preço do corte mudou hoje.';
    };
    await perguntar(dono, 'o que mudou hoje?');
    roteiro = async () => {
      throw new ErroProvedorIa('sem_credito', 'x');
    };
    const r = await dono.post('/assistente-painel/perguntas', { texto: 'e agora?' }).expect(503);
    expect(r.body.erro.mensagem).toContain('sem crédito');
  });

  it('outra conta não vê nem confirma', async () => {
    const b = await criarCenario();
    try {
      const outro = await como(app, b.emails.dono);
      const { alteracoes } = (await dono.get('/assistente-painel'))
        .body as SituacaoAssistentePainel;
      expect(alteracoes.length).toBeGreaterThan(0);
      expect((await outro.get('/assistente-painel')).body.alteracoes).toEqual([]);
      await agir(outro, alteracoes[0]!, 'desfazer').expect(404);
    } finally {
      await b.remover();
    }
  });
});
