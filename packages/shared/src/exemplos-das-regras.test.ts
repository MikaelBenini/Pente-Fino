// Os exemplos numéricos de docs/regras-de-negocio.md, rodando as funções de verdade. Se uma regra
// mudar, este teste quebra e lembra de atualizar o documento (Fase 0, 27/11/2026).
import { corteParaInstagram, desistiuDaPostagem } from './postagem-instagram.js';
import { describe, expect, it } from 'vitest';
import { precoMinimoDoCorte, sobraDoCorte } from './calculadoras.js';
import { agendaCobrada } from './licencas.js';
import { precoPorMes, TABELA_ATUAL } from './planos.js';
import { comissaoDoClube } from './clube.js';
import { comissaoItem } from './dinheiro.js';
import { proximoHorarioDeEnvio } from './estado-conversa.js';
import {
  calcularIndicadores,
  diasDeTrabalho,
  percentualMostravel,
  projetar,
} from './indicadores.js';
import { restanteAposSinal } from './sinal.js';
import { telefoneCanonico } from './whatsapp.js';
import { dividirEmParcelas } from './esquemas-resultados.js';
import { calcularFluxoDeCaixa } from './fluxo-caixa.js';
import { conferirCheckin } from './checkin.js';
import { conferirReserva, presencaDaTurma } from './turmas.js';
import { analisarServico, custoDaHora, simularClube, simularEse } from './mentoria.js';
import { ehProativa, limiteProativasDoDia } from './protecao-whatsapp.js';
import { ordemSemPreferencia } from './agenda.js';
import { valorDaCobranca } from './assinatura.js';
import { deveConvidarRetorno, intervaloDeRetorno } from './automacoes.js';

const item = (d: Partial<Parameters<typeof calcularIndicadores>[0][number]['itens'][number]>) => ({
  tipo: 'servico' as const,
  quantidade: 1,
  precoUnitario: 0,
  desconto: 0,
  ehExtra: false,
  pesoAtendimento: 1,
  custoUnitario: 0,
  comissaoValor: 0,
  ...d,
});

describe('exemplos de docs/regras-de-negocio.md', () => {
  it('E1 comissão do item: 40% de R$ 50,00 e valor fixo de R$ 15,00 em 2 unidades', () => {
    expect(comissaoItem(5000, 1, { percentualBp: 4000, valorFixo: null })).toBe(2000);
    expect(comissaoItem(3000, 2, { percentualBp: null, valorFixo: 1500 })).toBe(3000);
  });

  it('E2 indicadores do período', () => {
    const r = calcularIndicadores(
      [
        // Ana: corte e sobrancelha (extra).
        {
          itens: [
            item({ precoUnitario: 5000, comissaoValor: 2000, custoUnitario: 300 }),
            item({ precoUnitario: 1500, comissaoValor: 600, pesoAtendimento: 0, ehExtra: true }),
          ],
        },
        // Bruno: combo corte + barba (peso 2) e uma pomada.
        {
          itens: [
            item({
              precoUnitario: 8000,
              comissaoValor: 3200,
              custoUnitario: 500,
              pesoAtendimento: 2,
            }),
            item({
              tipo: 'produto',
              precoUnitario: 4000,
              comissaoValor: 400,
              custoUnitario: 2000,
              pesoAtendimento: 0,
            }),
          ],
        },
        // Caio, assinante do clube: corte coberto (valor zero; comissão sobre a tabela).
        { itens: [item({ precoUnitario: 0, comissaoValor: 2000, cobertoClube: true })] },
      ],
      [
        { grupo: 'fixa', valor: 8000 },
        { grupo: 'variavel', valor: 2000 },
        { grupo: 'investimento', valor: 30000 },
      ],
      { mensalidades: 9900 },
    );
    expect(r).toMatchObject({
      receitaServicos: 14500,
      receitaProdutos: 4000,
      receitaClube: 9900,
      faturamento: 28400,
      clientes: 3,
      clientesAvulsos: 2,
      ticketMedio: 9250,
      atendimentos: 4,
      atendimentosClube: 1,
      valorPorAtendimentoClube: 9900,
      extrasQuantidade: 1,
      extrasValor: 1500,
      comissoes: 8200,
      custoProdutos: 2800,
      despesasOperacionais: 18200,
      lucro: 10200,
    });
    expect(r.percentualExtras).toBeCloseTo(1 / 3);
    expect(r.percentualDespesas).toBeCloseTo(18200 / 28400);
  });

  it('E3 projeção do mês pelo calendário da unidade', () => {
    // Novembro de 2026, segunda a sábado, com folga no feriado de 02/11.
    const dias = diasDeTrabalho(
      '2026-11',
      [1, 2, 3, 4, 5, 6],
      [{ data: '2026-11-02', trabalha: false }],
    );
    expect(dias).toHaveLength(24);
    const p = projetar(1_200_000, dias, '2026-11-13');
    expect(p).toMatchObject({ diasTrabalhados: 10, diasDoMes: 24, projecao: 2_880_000 });
  });

  it('E4 sinal: abate do total no fechamento', () => {
    expect(restanteAposSinal(8000, [{ valor: 3000 }])).toBe(5000);
  });

  it('E5 comissão do clube: sobre a tabela, ou o valor fixo do dono', () => {
    const regra = { percentualBp: 4000, valorFixo: null };
    expect(
      comissaoDoClube({
        precoTabela: 5000,
        quantidade: 1,
        regraProfissional: regra,
        valorFixoClube: null,
      }),
    ).toBe(2000);
    expect(
      comissaoDoClube({
        precoTabela: 5000,
        quantidade: 1,
        regraProfissional: regra,
        valorFixoClube: 1500,
      }),
    ).toBe(1500);
  });

  it('E6 calculadoras: sobra do corte e preço mínimo', () => {
    expect(sobraDoCorte({ preco: 5000, comissaoPct: 40, produto: 300 })).toEqual({
      comissao: 2000,
      produto: 300,
      sobra: 2700,
    });
    expect(
      precoMinimoDoCorte({
        custosFixosMes: 600000,
        cortesMes: 400,
        comissaoPct: 40,
        produto: 300,
        margemPct: 20,
      }),
    ).toEqual({ preco: 4500, fixoPorCorte: 1500, comissao: 1800, margem: 900 });
  });

  it('E7 telefone do cliente com o nono dígito', () => {
    expect(telefoneCanonico('(44) 9976-4653')).toBe('5544999764653');
  });

  it('E9 pacote: entra no dia da venda; a sessão conta, mas fica fora do ticket', () => {
    const r = calcularIndicadores(
      [
        {
          itens: [
            item({ precoUnitario: 0, comissaoValor: 4000, pacoteClienteId: 'p1' }),
            item({ precoUnitario: 15000, comissaoValor: 6000 }),
          ],
        },
      ],
      [],
      { mensalidades: 0, pacotes: 24000 },
    );
    expect(r).toMatchObject({
      faturamento: 39000,
      receitaPacotes: 24000,
      receitaServicos: 15000,
      clientes: 1,
      atendimentos: 2,
      atendimentosPacote: 1,
      ticketMedio: 15000,
    });
    expect(
      comissaoDoClube({
        precoTabela: 10000,
        quantidade: 1,
        regraProfissional: { percentualBp: 4000 },
        valorFixoClube: null,
      }),
    ).toBe(4000);
  });

  it('E10 mentoria: custo da hora e preço do corte', () => {
    expect(custoDaHora({ despesasPorMes: [600000], minutosMes: 400 * 60 }).porHora).toBe(1500);
    expect(
      analisarServico({
        preco: 5000,
        duracaoMin: 40,
        produto: 300,
        custoHora: 1500,
        comissao: { percentualBp: 4000 },
        margemAlvoPct: 20,
      }),
    ).toMatchObject({
      custoTempo: 1000,
      comissao: 2000,
      lucro: 1700,
      margemPct: 34,
      precoMinimo: 2167,
      precoSugerido: 3250,
    });
  });

  it('E11 simulador do clube', () => {
    expect(
      simularClube({ preco: 9990, assinantes: 20, usoMedioMes: 2, custoPorAtendimento: 3300 }),
    ).toMatchObject({
      receitaMes: 199800,
      custoMes: 132000,
      lucroMes: 67800,
      equilibrioUso: 3,
      risco: 'seguro',
    });
  });

  it('E12 e se eu aumentar o preço', () => {
    expect(
      simularEse(
        {
          receitaServicos: 2_000_000,
          receitaProdutos: 0,
          comissoes: 800_000,
          lucro: 500_000,
          atendimentos: 400,
        },
        { tipo: 'preco', aumentoPct: 10, perdaPct: 5 },
      ).diferenca,
    ).toBe(54_000);
  });

  it('E13 despesa parcelada em 3 vezes', () => {
    expect(dividirEmParcelas(100000, 3)).toEqual([33334, 33333, 33333]);
  });

  it('E14 fluxo de caixa', () => {
    const f = calcularFluxoDeCaixa({
      meses: [
        { mes: '2026-12', despesasLancadas: 800000, despesasPrevistas: 0 },
        { mes: '2027-01', despesasLancadas: 300000, despesasPrevistas: 500000 },
      ],
      projecaoMesAtual: 2000000,
      faturamentoMedio: 1200000,
      taxaComissao: 0.4,
      custoFixoMes: 500000,
    });
    expect(f.meses.map((m) => m.saldo)).toEqual([400000, -80000]);
  });

  it('E15 plano de 3 entradas', () => {
    const plano = (usadas: number) => [
      { id: 'a', status: 'ativa' as const, vencimento: '2027-03-20', limite: 3, usadas },
    ];
    expect(conferirCheckin(plano(2), '2027-03-10')).toEqual({
      ok: true,
      adesaoId: 'a',
      restam: 0,
      vencidaEm: null,
    });
    expect(conferirCheckin(plano(3), '2027-03-10')).toMatchObject({
      ok: false,
      motivo: 'limite_do_ciclo',
    });
  });

  it('E16 turma de 2 vagas e a presença', () => {
    const turma = { ativa: true, diasSemana: [3], horaInicio: '19:00', vagas: 2 };
    const base = {
      turma,
      dia: '2027-03-10',
      hoje: '2027-03-10',
      horaAgora: '08:00',
      jaReservou: false,
      balcao: false,
    };
    expect(conferirReserva({ ...base, ocupadas: 0 })).toEqual({ ok: true, restam: 1 });
    expect(conferirReserva({ ...base, ocupadas: 2 })).toEqual({ ok: false, motivo: 'lotada' });
    expect(
      presencaDaTurma([{ status: 'presente' }, { status: 'presente' }, { status: 'faltou' }])
        .percentual,
    ).toBe(67);
  });

  it('E8 automático da madrugada sai às 7h', () => {
    expect(proximoHorarioDeEnvio(new Date('2026-11-20T23:30:00-03:00'))).toEqual(
      new Date('2026-11-21T07:00:00-03:00'),
    );
  });
});

describe('regras-de-negocio.md: proteção dos números de WhatsApp', () => {
  it('número conectado ontem: 20 proativas por dia; quem escreveu há pouco não conta', () => {
    const agora = new Date('2026-11-27T12:00:00-03:00');
    const ontem = new Date('2026-11-26T12:00:00-03:00');
    expect(limiteProativasDoDia(ontem, agora)).toBe(20);
    expect(ehProativa(agora.getTime() - 5 * 60_000, agora.getTime())).toBe(false);
    // O 21º lembrete criado às 12 h ficaria para amanhã às 9 h: 21 h depois, passa das 12 h e é
    // descartado (a regra de segurar vale até 12 h).
    const amanha9h = Date.parse('2026-11-28T09:00:00-03:00');
    expect((amanha9h - agora.getTime()) / 3_600_000).toBe(21);
  });
});

describe('regras-de-negocio.md: bot de WhatsApp com a Agenda adicional (ADR 0021)', () => {
  it('2 números com a Agenda = R$ 89,80; com a cortesia = R$ 79,80', () => {
    const preco = (c: { agendaContratada: boolean; agendaCortesia: boolean }) =>
      precoPorMes(
        'agenda',
        'mensal',
        2,
        undefined,
        false,
        'atendimento',
        agendaCobrada({ licenca: 'atendimento', segmento: 'outro', ...c }),
      );
    expect(preco({ agendaContratada: true, agendaCortesia: false })).toBe(8980);
    expect(preco({ agendaContratada: true, agendaCortesia: true })).toBe(7980);
  });
});

describe('regras-de-negocio.md: nichos do Bot de WhatsApp (ADR 0041)', () => {
  it('a recepção tem a Agenda pelo preço do Bot; o bot geral com a Agenda paga R$ 10 a mais', () => {
    const preco = (segmento: string) =>
      precoPorMes(
        'agenda',
        'mensal',
        1,
        undefined,
        false,
        'atendimento',
        agendaCobrada({
          licenca: 'atendimento',
          segmento,
          agendaContratada: true,
          agendaCortesia: false,
        }),
      );
    const semAgenda = precoPorMes('agenda', 'mensal', 1, undefined, false, 'atendimento');
    expect(preco('consultorio')).toBe(semAgenda);
    expect(preco('outro') - semAgenda).toBe(1000);
  });
});

describe('regras-de-negocio.md: postagens no Instagram (ADR 0026, I4)', () => {
  it('foto 900 × 1600 sai 900 × 1125; com a cota cheia, desiste um dia depois', () => {
    expect(corteParaInstagram(900, 1600)).toMatchObject({ largura: 900, altura: 1125 });
    const dezHoras = new Date('2026-12-14T13:00:00Z');
    const depois = (h: number) => new Date(dezHoras.getTime() + h * 3_600_000);
    expect(desistiuDaPostagem(dezHoras, depois(24))).toBe(false);
    expect(desistiuDaPostagem(dezHoras, depois(24.5))).toBe(true);
  });
});

describe('regras-de-negocio.md: número de WhatsApp a mais (ADR 0042)', () => {
  it('Pro com 2 números a mais = R$ 169,90; com 50% de cupom, R$ 94,95', () => {
    const preco = (descontoBp: number) =>
      valorDaCobranca(
        'pro',
        'mensal',
        1,
        TABELA_ATUAL,
        descontoBp,
        false,
        'barbearia',
        false,
        0,
        2,
      );
    expect(preco(0)).toBe(16990);
    expect(preco(5000)).toBe(9495);
  });
});

describe('regras-de-negocio.md: Instagram adicional (ADR 0026)', () => {
  it('Básico com 1 conta do Instagram = R$ 89,90; no Pro, incluído (R$ 149,90)', () => {
    const conta = {
      descontoBp: 0,
      automacoes: false,
      licenca: 'barbearia' as const,
      agenda: false,
    };
    const preco = (plano: 'basico' | 'pro', contas: number) =>
      valorDaCobranca(
        plano,
        'mensal',
        1,
        undefined,
        conta.descontoBp,
        conta.automacoes,
        conta.licenca,
        conta.agenda,
        contas,
      );
    expect(preco('basico', 1)).toBe(8990);
    expect(preco('pro', 1)).toBe(14990);
    expect(preco('basico', 0)).toBe(7990);
  });
});

describe('regras-de-negocio.md: porcentagem sobre o faturamento', () => {
  it('R$ 35,00 de faturamento e R$ 6.014,00 de custos: não mostra 17.182,9%', () => {
    expect(percentualMostravel(601_400 / 3_500, 3_500)).toBe(false);
  });
});

describe('regras-de-negocio.md: "sem preferência" de profissional', () => {
  it('(E17) Bia com 3 atendimentos no dia, Carla com 1: o horário vai para Carla', () => {
    const [primeira] = ordemSemPreferencia([
      { id: 'bia', marcadosNoDia: 3 },
      { id: 'carla', marcadosNoDia: 1 },
    ]);
    expect(primeira!.id).toBe('carla');
  });
});

describe('regras-de-negocio.md: retorno por serviço', () => {
  it('(E18) unhas com 21 dias e costume de 30: o convite sai no 22º dia', () => {
    const ultimaVisita = new Date('2026-11-01T15:00:00Z');
    const visitas = [
      new Date('2026-09-02T15:00:00Z'),
      new Date('2026-10-02T15:00:00Z'),
      ultimaVisita,
    ];
    const intervaloDias = intervaloDeRetorno(visitas, 30, [21]);
    expect(intervaloDias).toBe(21);
    const em = (dia: string) =>
      deveConvidarRetorno({
        ultimaVisita,
        intervaloDias,
        convidadoEm: null,
        temHorarioMarcado: false,
        agora: new Date(`${dia}T15:00:00Z`),
      });
    expect(em('2026-11-21')).toBe(false);
    expect(em('2026-11-22')).toBe(true);
  });
});
