// Assistente do painel (IA5, ADR 0027), com a IA falsa no lugar do provedor: as ferramentas usam as
// rotas de verdade com o login de quem pergunta, e nada muda sem a confirmação.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta } from '@pente-fino/db';
import { ErroProvedorIa, type PedidoIa, type ResultadoIa } from '@pente-fino/ia';
import {
  type AlteracaoDoAssistente,
  dataLocal,
  type DespesaDetalhe,
  type PerguntasAgendamento,
  type ProfissionalDetalhe,
  type RespostaAssistente,
  type ServicoDetalhe,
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
    expect(r).toEqual({ texto: 'Entraram R$ 0,00.', propostas: [], atalhos: [] });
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

  it('serviço: cria com preço, desfaz, refaz e não repete nome', async () => {
    roteiro = async (usar) => {
      const item = {
        duracaoMin: 45,
        preco: 8000,
        custoProduto: 0,
        ehExtra: false,
        categoria: '',
        descricao: '',
      };
      await expect(
        usar('propor_servicos', { itens: [{ ...item, nome: 'corte' }], unidadeIds: [] }),
      ).rejects.toThrow('Já existe');
      await usar('propor_servicos', {
        itens: [
          { ...item, nome: 'Luzes' },
          { ...item, nome: 'Hidratação', ehExtra: true },
        ],
        unidadeIds: [a.unidadeA],
      });
      await usar('propor_mudar_servico', { servicoId, duracaoMin: 40, nome: 'Corte' });
      return 'Na tela.';
    };
    const [novos, muda] = (await perguntar(dono, 'cria luzes e hidratação')).propostas;
    const ativos = async () =>
      ((await dono.get('/servicos').expect(200)).body as ServicoDetalhe[]).filter((s) => s.ativo);
    await agir(dono, novos!, 'confirmar', false).expect(400);
    await agir(dono, novos!, 'confirmar').expect(200);
    const luzes = (await ativos()).find((s) => s.nome === 'Luzes')!;
    expect(luzes).toMatchObject({ duracaoMin: 45, pesoAtendimento: 1, unidadeIds: [a.unidadeA] });
    expect((await ativos()).find((s) => s.nome === 'Hidratação')?.pesoAtendimento).toBe(0);
    const precos = (await dono.get('/precos').expect(200)).body as TabelaPrecos;
    expect(precos.vigentes.find((p) => p.servicoId === luzes.id)?.valor).toBe(8000);
    await agir(dono, novos!, 'desfazer').expect(200);
    expect((await ativos()).map((s) => s.nome)).toEqual(['Corte']);
    await agir(dono, novos!, 'refazer').expect(200);
    expect((await ativos()).find((s) => s.nome === 'Luzes')?.id).toBe(luzes.id);

    // Só o que mudou aparece: o nome era o mesmo.
    expect(muda!.linhas).toEqual([{ rotulo: 'Duração', antes: '30 min', depois: '40 min' }]);
    await agir(dono, muda!, 'confirmar').expect(200);
    await agir(dono, muda!, 'desfazer').expect(200);
    expect((await ativos()).find((s) => s.id === servicoId)?.duracaoMin).toBe(30);
  });

  it('convite: entra na agenda, o link só aparece para quem confirmou e não fica guardado', async () => {
    const email = `bia-${a.contaId}@exemplo.test`;
    roteiro = async (usar) => {
      const pedido = {
        nome: 'Bia Nova',
        email,
        telefone: '',
        papel: 'profissional',
        unidadeId: a.unidadeA,
        comissaoServicoBp: 4000,
        comissaoProdutoBp: 1000,
      };
      await expect(usar('propor_convite', { ...pedido, email: 'bia' })).rejects.toThrow(/mail/);
      await usar('propor_convite', pedido);
      return 'Na tela.';
    };
    const p = (await perguntar(dono, 'chama a Bia')).propostas[0]!;
    expect(p).toMatchObject({ desfazivel: false, reforcada: true });
    const feito = (await agir(dono, p, 'confirmar').expect(200)).body as AlteracaoDoAssistente;
    expect(feito.link?.url).toContain('https://wa.me/');
    await agir(dono, p, 'desfazer').expect(409);
    const equipe = (await dono.get('/profissionais').expect(200)).body as ProfissionalDetalhe[];
    expect(equipe.find((x) => x.email === email)).toMatchObject({ pendente: true });
    const linha = await naConta(prisma, a.contaId, (tx) =>
      tx.assistenteAlteracao.findUniqueOrThrow({ where: { id: p.id } }),
    );
    expect(JSON.stringify(linha)).not.toContain('convite?');
    expect(linha.resultado).toBeNull();
    const tela = (await dono.get('/assistente-painel')).body as SituacaoAssistentePainel;
    expect(tela.alteracoes.find((x) => x.id === p.id)?.link).toBeUndefined();
  });

  it('agenda: marca no horário livre, remarca e cancela; o apagado do cliente leva os pedidos', async () => {
    const prof = (
      (await dono.get('/profissionais').expect(200)).body as ProfissionalDetalhe[]
    ).find((x) => x.unidadeId === a.unidadeA)!;
    const dia = dataLocal(new Date(Date.now() + 3 * 86_400_000));
    await dono
      .put(`/profissionais/${prof.id}/horarios`, {
        horarios: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
          diaSemana,
          inicioMin: 540,
          fimMin: 1080,
        })),
      })
      .expect(200);
    await dono.put(`/unidades/${a.unidadeA}/calendario/${dia}`, { trabalha: true }).expect(200);
    const base = { unidadeId: a.unidadeA, dia };
    roteiro = async (usar) => {
      const pedido = {
        ...base,
        profissionalId: prof.id,
        clienteId: null,
        clienteNovo: { nome: 'Caio Pedido', telefone: '11 98877-6655' },
        hora: '10:00',
        servicoIds: [servicoId],
      };
      await expect(usar('propor_horario', { ...pedido, hora: '03:00' })).rejects.toThrow(
        /não está livre/,
      );
      await usar('propor_horario', pedido);
      return 'Na tela.';
    };
    const novo = (await perguntar(dono, 'marca o Caio')).propostas[0]!;
    await agir(dono, novo, 'confirmar').expect(200);

    type Marcado = { agendamentoId: string; cliente: string; inicio: string };
    roteiro = async (usar) => {
      const [m] = (await usar('horarios_marcados', base)) as Marcado[];
      expect(m).toMatchObject({ cliente: 'Caio Pedido', inicio: expect.stringContaining('10:00') });
      await usar('propor_remarcar', {
        ...base,
        agendamentoId: m!.agendamentoId,
        diaDeAntes: dia,
        hora: '11:00',
        profissionalId: null,
        avisarCliente: false,
      });
      return 'Na tela.';
    };
    const muda = (await perguntar(dono, 'passa para as 11')).propostas[0]!;
    await agir(dono, muda, 'confirmar').expect(200);
    await agir(dono, muda, 'desfazer').expect(200);
    await agir(dono, muda, 'refazer').expect(200);
    roteiro = async (usar) => {
      const [m] = (await usar('horarios_marcados', base)) as Marcado[];
      expect(m!.inicio).toContain('11:00');
      await usar('propor_cancelar_horario', {
        ...base,
        agendamentoId: m!.agendamentoId,
        motivo: 'Pediu para cancelar',
        avisarCliente: false,
      });
      return 'Na tela.';
    };
    const cancela = (await perguntar(dono, 'cancela o Caio')).propostas[0]!;
    expect(cancela.desfazivel).toBe(false);
    await agir(dono, cancela, 'confirmar').expect(200);

    const c = (await dono.get('/clientes?busca=Caio').expect(200)).body[0] as {
      id: string;
      nome: string;
    };
    await dono
      .post(`/clientes/${c.id}/anonimizar`, {
        confirmacao: c.nome,
        motivo: 'Pedido do titular',
      })
      .expect(200);
    const sobra = await naConta(prisma, a.contaId, (tx) => tx.assistenteAlteracao.findMany());
    expect(JSON.stringify(sobra)).not.toMatch(/Caio|98877/);
  });

  it('bot: perguntas antes de marcar, mensagens e o que liga e desliga', async () => {
    roteiro = async (usar) => {
      const pergunta = { id: '', opcoes: [], obrigatoria: true, servicoIds: [] };
      await usar('propor_perguntas', {
        onde: 'link',
        abertura: 'Antes de marcar:',
        perguntas: [
          { ...pergunta, texto: 'Qual é a sua idade?', tipo: 'texto' },
          { ...pergunta, texto: 'Sai muito à noite?', tipo: 'sim_nao' },
        ],
      });
      await expect(
        usar('propor_mensagens_do_bot', { mensagens: [{ tipo: 'boas_vindas', texto: 'Oi {x}' }] }),
      ).rejects.toThrow(/variáveis/);
      await usar('propor_mensagens_do_bot', {
        mensagens: [{ tipo: 'boas_vindas', texto: 'Oi, {cliente}!' }],
      });
      await usar('propor_ligar_no_bot', { chave: 'aniversario', ligado: true });
      const bot = JSON.stringify(await usar('configuracao_do_bot', {}));
      expect(bot).toContain('boas_vindas');
      return 'Na tela.';
    };
    const ps = (await perguntar(dono, 'configura meu bot')).propostas;
    expect(ps).toHaveLength(3);
    const perguntas = async () =>
      (await dono.get('/conta/perguntas-agendamento').expect(200)).body as PerguntasAgendamento;
    for (const p of ps) {
      const r = await agir(dono, p, 'confirmar');
      expect(r.body).toMatchObject({ estado: 'feita' });
    }
    expect((await perguntas()).perguntas.map((p) => p.texto)).toEqual([
      'Qual é a sua idade?',
      'Sai muito à noite?',
    ]);
    expect((await dono.get('/bot')).body.mensagens.boas_vindas).toBe('Oi, {cliente}!');
    expect((await dono.get('/bot/automacoes')).body.config.aniversario).toBe(true);
    for (const p of ps) await agir(dono, p, 'desfazer').expect(200);
    expect(await perguntas()).toMatchObject({ onde: 'desligado', perguntas: [] });
    expect((await dono.get('/bot/automacoes')).body.config.aniversario).toBe(false);
  });

  it('expediente, funcionamento, produto e cliente', async () => {
    const semana = [{ dias: [1, 2, 3, 4, 5], das: '08:00', ate: '17:00' }];
    const prof = (
      (await dono.get('/profissionais').expect(200)).body as ProfissionalDetalhe[]
    ).find((x) => x.unidadeId === a.unidadeA)!;
    roteiro = async (usar) => {
      await usar('propor_expediente', { profissionalId: prof.id, turnos: semana });
      await usar('propor_funcionamento', { unidadeId: a.unidadeA, turnos: semana });
      await usar('propor_produto', {
        nome: 'Pomada',
        precoVenda: 4000,
        custo: 1500,
        unidadeIds: [a.unidadeA],
      });
      return 'Na tela.';
    };
    const ps = (await perguntar(dono, 'muda tudo')).propostas;
    expect(ps).toHaveLength(3);
    for (const acao of ['confirmar', 'desfazer', 'refazer'])
      for (const p of ps) await agir(dono, p, acao).expect(200);
    roteiro = async (usar) => {
      await usar('propor_cliente', { nome: 'Davi', telefone: '11 97777-1234' });
      return 'Na tela.';
    };
    const cliente = (await perguntar(dono, 'cadastra o Davi')).propostas[0]!;
    await agir(dono, cliente, 'confirmar').expect(200);
    expect((await dono.get('/clientes?busca=Davi')).body[0].telefone).toBe('5511977771234');
  });

  it('botões: só as telas de quem pergunta; o gestor não propõe o que é do dono', async () => {
    roteiro = async (usar) => {
      await usar('mostrar_botao', { telas: ['whatsapp', 'senha'] });
      await expect(usar('mostrar_botao', { telas: ['assinatura'] })).rejects.toThrow();
      // Sem a ligação com o Google, o botão não aparece.
      await expect(usar('mostrar_botao', { telas: ['agenda_google'] })).rejects.toThrow(/Google/);
      await expect(usar('propor_servicos', {})).rejects.toThrow('sem a ferramenta');
      return 'Toque no botão.';
    };
    const r = await perguntar(gestor, 'como conecto o whatsapp?');
    expect(r.atalhos.map((x) => x.rota)).toEqual(['/bot?aba=conexao', '/perfil?aba=seguranca']);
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
