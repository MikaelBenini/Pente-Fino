import { describe, expect, it } from 'vitest';
import {
  aplicarDesconto,
  avaliarCupom,
  descontoQueVale,
  cupomSchema,
  lerCupons,
  lerTabelasPreco,
  TABELA_PADRAO,
  TABELA_ATUAL,
  tabelaVigente,
  diasRestantesTeste,
  incluiRecurso,
  precoPorMes,
  conferirTrocaDePlano,
  RECURSOS,
  RECURSOS_PLANO,
  temRecurso,
  textoRecursoBloqueado,
  resumoAnual,
  verificarLimite,
  nomeDoPlano,
  textoLimitesDoPlano,
  textoEconomiaAnual,
  PLANOS,
  podeContratarAutomacoes,
  RECURSOS_DAS_AUTOMACOES,
  recursoAdicional,
} from './planos.js';
import { instagramIncluso } from './instagram.js';
import { valorDaCobranca } from './assinatura.js';

describe('limites do plano', () => {
  it('básico: 1 unidade e 3 profissionais', () => {
    expect(verificarLimite('basico', 'unidades', 0)).toBeNull();
    expect(verificarLimite('basico', 'unidades', 1)).toMatch(/permite 1 unidade/);
    expect(verificarLimite('basico', 'profissionais', 2)).toBeNull();
    expect(verificarLimite('basico', 'profissionais', 3)).toMatch(/3 profissionais ativos/);
  });

  it('pro: até 10 profissionais', () => {
    expect(verificarLimite('pro', 'profissionais', 9)).toBeNull();
    expect(verificarLimite('pro', 'profissionais', 10)).not.toBeNull();
  });

  it('premium: sem limite', () => {
    expect(verificarLimite('premium', 'unidades', 40)).toBeNull();
    expect(verificarLimite('premium', 'profissionais', 500)).toBeNull();
  });
});

describe('preços de venda (seção 7 da documentação)', () => {
  it('mensal e anual por mês', () => {
    expect(precoPorMes('basico', 'mensal')).toBe(7990);
    expect(precoPorMes('pro', 'anual')).toBe(12490);
  });

  it('anual total e economia batem com a tabela', () => {
    expect(resumoAnual('basico')).toEqual({ total: 80280, economia: 15600 });
    expect(resumoAnual('pro')).toEqual({ total: 149880, economia: 30000 });
    expect(resumoAnual('premium')).toEqual({ total: 249480, economia: 50400 });
  });

  it('rede de 4 unidades no Premium: R$ 549,60 no mensal e R$ 456,60 no anual', () => {
    expect(precoPorMes('premium', 'mensal', 4)).toBe(54960);
    expect(precoPorMes('premium', 'anual', 4)).toBe(45660);
  });

  it('unidade extra só conta no Premium', () => {
    expect(precoPorMes('pro', 'mensal', 3)).toBe(14990);
  });

  it('cada plano inclui o que o anterior tem', () => {
    const basico = RECURSOS_PLANO.filter((r) => incluiRecurso('basico', r));
    const pro = RECURSOS_PLANO.filter((r) => incluiRecurso('pro', r));
    expect(pro.length).toBeGreaterThan(basico.length);
    expect(basico.every((r) => incluiRecurso('premium', r))).toBe(true);
  });
});

describe('diasRestantesTeste', () => {
  it('conta dias pelo calendário de São Paulo', () => {
    const agora = new Date('2026-11-04T15:00:00Z'); // 12h em SP
    expect(diasRestantesTeste(new Date('2026-11-18T15:00:00Z'), agora)).toBe(14);
    // 01h UTC do dia 19 ainda é dia 18 em SP.
    expect(diasRestantesTeste(new Date('2026-11-19T01:00:00Z'), agora)).toBe(14);
    expect(diasRestantesTeste(new Date('2026-11-04T23:00:00Z'), agora)).toBe(0);
    expect(diasRestantesTeste(new Date('2026-11-02T12:00:00Z'), agora)).toBe(-2);
  });
});

describe('recursos por plano', () => {
  it('Básico não tem os do Pro; Pro não tem os do Premium', () => {
    // Comissões em todos os planos (estudo de planos, 12/11/2026).
    expect(temRecurso('basico', 'comissoes')).toBe(true);
    expect(temRecurso('basico', 'metas')).toBe(false);
    expect(temRecurso('pro', 'metas')).toBe(true);
    expect(temRecurso('pro', 'rede')).toBe(false);
    expect(temRecurso('premium', 'rede')).toBe(true);
    expect(temRecurso('premium', 'listaEspera')).toBe(true);
  });

  it('a frase diz em que plano está e qual é o da conta', () => {
    expect(textoRecursoBloqueado('rede', 'pro')).toBe(
      'Várias unidades e painel da rede: faz parte do plano Premium. Seu plano é o Pro; mude de plano para usar.',
    );
  });

  it('o comparativo traz cada recurso conferido pela API, no plano certo', () => {
    for (const r of Object.keys(RECURSOS) as (keyof typeof RECURSOS)[]) {
      const item = RECURSOS_PLANO.find((x) => x.recurso === r);
      expect(item?.desde).toBe(RECURSOS[r].desde);
    }
  });

  it('o que vem pagando à parte bate com a regra da API (Automações e Instagram)', () => {
    const adicionais = (nome: RegExp) => {
      const r = RECURSOS_PLANO.find((x) => nome.test(x.nome))!;
      return PLANOS.filter((p) => recursoAdicional(p, r));
    };
    // Automações à parte só no Básico (o Agenda deixou de contratar).
    for (const r of RECURSOS_DAS_AUTOMACOES) {
      const item = RECURSOS_PLANO.find((x) => x.recurso === r)!;
      expect(PLANOS.filter((p) => recursoAdicional(p, item))).toEqual(['basico']);
      expect(podeContratarAutomacoes('basico')).toBe(true);
    }
    // Instagram: incluso no Pro e no Premium, adicional nos outros (`instagramIncluso`).
    expect(adicionais(/^Instagram/)).toEqual(
      PLANOS.filter((p) => !instagramIncluso(p, 'barbearia')),
    );
    expect(adicionais(/^Site/)).toEqual([]);
  });
});

describe('troca de plano', () => {
  const uso = {
    unidades: 1,
    profissionais: 4,
    whatsappConectado: true,
    adesoesAtivas: 12,
    esperaAguardando: 0,
  };

  it('subir: sem bloqueio nem perda, com o valor novo', () => {
    const p = conferirTrocaDePlano({
      de: 'basico',
      para: 'pro',
      ciclo: 'mensal',
      uso: { ...uso, whatsappConectado: false },
    });
    expect(p).toMatchObject({
      sobe: true,
      valorAtual: 7990,
      valorNovo: 14990,
      bloqueios: [],
      perdas: [],
    });
  });

  it('descer para o Básico: os limites bloqueiam (o WhatsApp não); o que se perde aparece', () => {
    const p = conferirTrocaDePlano({ de: 'pro', para: 'basico', ciclo: 'anual', uso });
    expect(p.sobe).toBe(false);
    expect(p.valorNovo).toBe(6690);
    expect(p.bloqueios).toEqual([
      'O plano Básico vai até 3 profissionais ativos; a conta tem 4. Registre a saída de quem não atende mais em Equipe.',
    ]);
    expect(p.perdas).toContain(
      'Clube de assinatura: planos, combos e convênios (12 assinantes continuam cadastrados, sem novas adesões nem baixas)',
    );
    expect(p.perdas).toHaveLength(8);
    expect(p.perdas.join(' ')).not.toContain('Comissão automática');
    // Com as Automações à parte no Básico, o bot e o resto delas continuam.
    const comAutomacoes = conferirTrocaDePlano({
      de: 'pro',
      para: 'basico',
      ciclo: 'mensal',
      uso,
      automacoesNovo: true,
    });
    expect(comAutomacoes.valorNovo).toBe(7990 + 1000);
    expect(comAutomacoes.perdas.join(' ')).not.toMatch(/Bot de WhatsApp|Lista de espera/);
    expect(comAutomacoes.perdas).toHaveLength(4);
  });

  it('descer do Premium para o Pro com duas unidades: bloqueia', () => {
    const p = conferirTrocaDePlano({
      de: 'premium',
      para: 'pro',
      ciclo: 'mensal',
      uso: { ...uso, unidades: 2 },
    });
    expect(p.bloqueios[0]).toMatch(/^O plano Pro vai até 1 unidade; a conta tem 2 ativas/);
    expect(p.perdas).toEqual([
      'Várias unidades e painel da rede',
      'Lucro real e margem por serviço e produto',
    ]);
  });
});

describe('tabelas de preço com vigência', () => {
  const nova = {
    desde: '2027-01-01',
    planos: {
      basico: { mensal: 8990, anualPorMes: 7490 },
      pro: { mensal: 15990, anualPorMes: 13290 },
      premium: { mensal: 26990, anualPorMes: 22490 },
    },
    unidadeExtra: { mensal: 10990, anualPorMes: 9190 },
  };

  it('a tabela do lançamento é sempre a base; lixo e datas repetidas não entram', () => {
    expect(lerTabelasPreco(null)).toEqual([TABELA_PADRAO, TABELA_ATUAL]);
    expect(lerTabelasPreco([nova, { desde: 'x' }, { ...nova }]).map((t) => t.desde)).toEqual([
      TABELA_PADRAO.desde,
      TABELA_ATUAL.desde,
      '2027-01-01',
    ]);
  });

  it('bot a R$ 79,99 desde 15/12/2026; quem assinou antes continua em R$ 49,90', () => {
    const tabelas = lerTabelasPreco(null);
    const bot = (data: string | null, ciclo: 'mensal' | 'anual' = 'mensal', numeros = 1) =>
      precoPorMes('agenda', ciclo, numeros, tabelaVigente(tabelas, data), false, 'atendimento');
    expect(bot(null)).toBe(4990);
    expect(bot('2026-12-14')).toBe(4990);
    expect(bot('2026-12-15')).toBe(7999);
    expect(bot('2026-12-15', 'anual')).toBe(6690);
    expect(bot('2026-12-15', 'mensal', 2)).toBe(7999 + 2990);
    // Os outros produtos não mudam.
    expect(precoPorMes('pro', 'mensal', 1, tabelaVigente(tabelas, '2026-12-15'))).toBe(14990);
  });

  it('preço mudado antes do bot continua valendo; a cadastrada no mesmo dia fica no lugar', () => {
    const antes = lerTabelasPreco([{ ...nova, desde: '2026-12-14' }]);
    const naData = tabelaVigente(antes, '2026-12-20');
    expect(naData.planos.pro.mensal).toBe(15990);
    expect(naData.bot.numero.mensal).toBe(7999);
    const propria = {
      ...TABELA_ATUAL,
      bot: { ...TABELA_ATUAL.bot, numero: { mensal: 8999, anualPorMes: 7990 } },
    };
    expect(tabelaVigente(lerTabelasPreco([propria]), '2026-12-15').bot.numero.mensal).toBe(8999);
  });

  it('estética, tatuagem, Instagram e os adicionais do bot saem da tabela', () => {
    const t = {
      ...TABELA_ATUAL,
      estetica: { ...TABELA_ATUAL.estetica, pro: { mensal: 18990, anualPorMes: 15990 } },
      bot: { ...TABELA_ATUAL.bot, agenda: { mensal: 1500, anualPorMes: 1250 } },
      instagram: { mensal: 1200, anualPorMes: 1000 },
    };
    expect(precoPorMes('pro', 'mensal', 1, t, false, 'estetica')).toBe(18990);
    expect(precoPorMes('pro', 'mensal', 1, t, false, 'tatuagem')).toBe(12990);
    expect(precoPorMes('agenda', 'mensal', 1, t, false, 'atendimento', true)).toBe(7999 + 1500);
    expect(valorDaCobranca('basico', 'mensal', 1, t, 0, false, 'barbearia', false, 2)).toBe(
      7990 + 2 * 1200,
    );
  });

  it('cada conta paga pela tabela da data em que contratou', () => {
    const tabelas = lerTabelasPreco([nova]);
    expect(precoPorMes('pro', 'mensal', 1, tabelaVigente(tabelas, '2026-12-31'))).toBe(14990);
    expect(precoPorMes('pro', 'mensal', 1, tabelaVigente(tabelas, '2027-01-01'))).toBe(15990);
    expect(precoPorMes('premium', 'anual', 3, tabelaVigente(tabelas, '2027-02-10'))).toBe(
      22490 + 2 * 9190,
    );
    // Conta antiga, sem data: a do lançamento.
    expect(tabelaVigente(tabelas, null)).toBe(TABELA_PADRAO);
    expect(resumoAnual('basico', 1, tabelaVigente(tabelas, '2027-06-01')).total).toBe(7490 * 12);
  });
});

describe('cupons', () => {
  const fundador = cupomSchema.parse({ codigo: ' fundador ', descontoBp: 3000, vagas: 20 });

  it('código em maiúsculas; desconto aplicado no centavo', () => {
    expect(fundador).toMatchObject({ codigo: 'FUNDADOR', validoAte: null, ativo: true });
    expect(aplicarDesconto(14990, 3000)).toBe(10493);
    expect(aplicarDesconto(14990)).toBe(14990);
    expect(cupomSchema.safeParse({ codigo: 'a', descontoBp: 10 }).success).toBe(false);
  });

  it('aceita até acabarem as vagas ou o prazo; inativo não existe', () => {
    expect(avaliarCupom(fundador, { hoje: '2026-11-10', usados: 19 })).toEqual({
      ok: true,
      descontoBp: 3000,
      codigo: 'FUNDADOR',
    });
    expect(avaliarCupom(fundador, { hoje: '2026-11-10', usados: 20 })).toEqual({
      ok: false,
      motivo: 'Este cupom esgotou: as vagas acabaram.',
    });
    expect(
      avaliarCupom({ ...fundador, validoAte: '2026-11-09' }, { hoje: '2026-11-10', usados: 0 }),
    ).toMatchObject({ ok: false, motivo: 'Este cupom já expirou.' });
    expect(avaliarCupom({ ...fundador, ativo: false }, { hoje: '2026-11-10', usados: 0 }).ok).toBe(
      false,
    );
    expect(lerCupons([fundador, { codigo: 'x' }, fundador]).map((c) => c.codigo)).toEqual([
      'FUNDADOR',
    ]);
  });
});

describe('oferta de lançamento', () => {
  it('o contador só aparece quando sobra pouco', async () => {
    const { textoVagasOferta } = await import('./planos.js');
    expect(textoVagasOferta(null)).toBeNull();
    expect(textoVagasOferta(20)).toBeNull();
    expect(textoVagasOferta(6)).toBeNull();
    expect(textoVagasOferta(5)).toBe('Últimas 5 vagas');
    expect(textoVagasOferta(1)).toBe('Última vaga');
    expect(textoVagasOferta(0)).toBeNull();
  });
});

describe('briefing do site: oferta, economia anual e lucro por plano', () => {
  it('a oferta vale até o fim do último dia', async () => {
    const { ofertaVigente, OFERTA_LANCAMENTO } = await import('./planos.js');
    expect(OFERTA_LANCAMENTO.ate).toBe('2027-01-31');
    expect(ofertaVigente('2027-01-31')).toBe(true);
    expect(ofertaVigente('2027-02-01')).toBe(false);
  });

  it('a economia do anual é calculada: até R$ 504 (Premium), não "2 meses"', async () => {
    const { textoEconomiaAnual } = await import('./planos.js');
    expect(resumoAnual('basico').economia).toBe(15_600);
    expect(textoEconomiaAnual()).toBe('economize até R$ 504/ano');
  });

  it('com 30% de cupom, os preços do briefing (B3) batem com a cobrança', () => {
    const com = (p: 'basico' | 'pro' | 'premium', c: 'mensal' | 'anual') =>
      aplicarDesconto(precoPorMes(p, c), 3000);
    expect([com('basico', 'mensal'), com('pro', 'mensal'), com('premium', 'mensal')]).toEqual([
      5593, 10493, 17493,
    ]);
    expect([com('basico', 'anual'), com('pro', 'anual'), com('premium', 'anual')]).toEqual([
      4683, 8743, 14553,
    ]);
  });

  it('lucro por serviço segue a constante do plano (padrão: só no Premium)', async () => {
    const { LUCRO_POR_SERVICO_NO_PRO } = await import('./planos.js');
    expect(RECURSOS.lucroReal.desde).toBe(LUCRO_POR_SERVICO_NO_PRO ? 'pro' : 'premium');
  });
});

describe('plano Agenda', () => {
  it('R$ 10 por mês (R$ 99 no ano), 1 unidade e até 2 barbeiros', () => {
    expect(precoPorMes('agenda', 'mensal')).toBe(1000);
    expect(precoPorMes('agenda', 'anual') * 12).toBe(9900);
    expect(verificarLimite('agenda', 'profissionais', 2)).toMatch(/Agenda permite 2/);
    expect(verificarLimite('agenda', 'profissionais', 1)).toBeNull();
  });

  it('as Automações somam R$ 10 no Agenda e no Básico; do Pro em diante já vêm', () => {
    expect(precoPorMes('agenda', 'mensal', 1, undefined, true)).toBe(2000);
    expect(precoPorMes('basico', 'mensal', 1, undefined, true)).toBe(8990);
    expect(precoPorMes('pro', 'mensal', 1, undefined, true)).toBe(14990);
    expect(temRecurso('agenda', 'bot')).toBe(false);
    expect(temRecurso('agenda', 'bot', true)).toBe(true);
    expect(temRecurso('basico', 'automacoes', true)).toBe(true);
    expect(temRecurso('agenda', 'operacao', true)).toBe(false);
    expect(temRecurso('agenda', 'clube', true)).toBe(false);
    expect(temRecurso('pro', 'automacoes')).toBe(true);
    expect(textoRecursoBloqueado('bot', 'agenda')).toMatch(/no Básico com o Bot que marca sozinho/);
    expect(textoRecursoBloqueado('bot', 'basico')).toMatch(/vem com o Bot que marca sozinho/);
  });

  it('desde 15/12/2026 o bot à parte soma R$ 30 no Básico; quem já tinha segue em R$ 10', () => {
    const tabelas = lerTabelasPreco(null);
    const basicoComBot = (dia: string, ciclo: 'mensal' | 'anual') =>
      precoPorMes('basico', ciclo, 1, tabelaVigente(tabelas, dia), true);
    expect(basicoComBot('2026-12-14', 'mensal')).toBe(8990);
    expect(basicoComBot('2026-12-15', 'mensal')).toBe(10990);
    expect(basicoComBot('2026-12-15', 'anual')).toBe(6690 + 2490);
    // O Pro continua com tudo incluído, e o bot sozinho custa menos que o Básico com ele.
    expect(precoPorMes('pro', 'mensal', 1, TABELA_ATUAL, true)).toBe(14990);
    expect(TABELA_ATUAL.bot.numero.mensal).toBeLessThan(basicoComBot('2026-12-15', 'mensal'));
  });

  it('cupom no Agenda só com as Automações juntas', () => {
    expect(descontoQueVale('agenda', false, 3000)).toBe(0);
    expect(descontoQueVale('agenda', true, 3000)).toBe(3000);
    expect(descontoQueVale('basico', false, 3000)).toBe(3000);
    expect(valorDaCobranca('agenda', 'mensal', 1, undefined, 3000)).toBe(1000);
    expect(valorDaCobranca('agenda', 'mensal', 1, undefined, 3000, true)).toBe(1400);
  });

  it('subir do Agenda: nada se perde; ligar as Automações conta como subir', () => {
    const uso = {
      unidades: 1,
      profissionais: 2,
      whatsappConectado: true,
      adesoesAtivas: 0,
      esperaAguardando: 0,
    };
    const p = conferirTrocaDePlano({ de: 'agenda', para: 'basico', ciclo: 'mensal', uso });
    expect(p.sobe).toBe(true);
    expect(p.bloqueios).toEqual([]);
    expect(p.perdas).toEqual([]);
    const ligar = conferirTrocaDePlano({
      de: 'agenda',
      para: 'agenda',
      ciclo: 'mensal',
      uso,
      automacoesNovo: true,
    });
    expect(ligar.sobe).toBe(true);
    expect(ligar.valorNovo).toBe(2000);
  });

  it('tabela antiga sem o Agenda usa o preço de lançamento dele', () => {
    const nova = lerTabelasPreco([
      {
        desde: '2027-01-01',
        planos: {
          basico: { mensal: 8990, anualPorMes: 7490 },
          pro: { mensal: 15990, anualPorMes: 13290 },
          premium: { mensal: 26990, anualPorMes: 22490 },
        },
        unidadeExtra: { mensal: 10990, anualPorMes: 9190 },
      },
    ]).at(-1);
    expect(nova!.planos.agenda).toEqual({ mensal: 1000, anualPorMes: 825 });
    expect(nova!.automacoes).toEqual({ mensal: 1000, anualPorMes: 825 });
  });
});

describe('oQueOPlanoJaTem (oferta de outro plano)', () => {
  it('plano Agenda: agenda, link, avisos e o limite da equipe no vocabulário do negócio', async () => {
    const { oQueOPlanoJaTem } = await import('./planos.js');
    const r = oQueOPlanoJaTem('agenda', 'tatuadores');
    expect(r[0]).toMatch(/Agenda/);
    expect(r.at(-1)).toBe('Até 2 tatuadores');
    expect(r.join(' ')).not.toMatch(/[Cc]omanda/);
    expect(oQueOPlanoJaTem('premium').at(-1)).toBe('Profissionais e unidades sem limite');
  });
});

describe('textos do plano pela licença (07/12/2026)', () => {
  it('o Bot de WhatsApp não herda o nome nem os limites do plano Agenda', () => {
    expect(nomeDoPlano('agenda', 'atendimento')).toBe('Bot de WhatsApp');
    expect(textoLimitesDoPlano('agenda', 'atendimento')).toBe(
      '1 número de WhatsApp, até 3 profissionais (outro número por mais R$ 29,90/mês)',
    );
    expect(textoLimitesDoPlano('agenda')).toBe('1 unidade, até 2 profissionais');
    expect(textoLimitesDoPlano('premium')).toBe('Várias unidades · profissionais ilimitados');
  });

  it('a economia no anual conta só os planos da licença', () => {
    expect(textoEconomiaAnual(undefined, 'atendimento')).toBe('economize R$ 96/ano');
    expect(textoEconomiaAnual()).toMatch(/^economize até R\$ /);
  });
});
