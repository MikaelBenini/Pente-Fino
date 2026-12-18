import { describe, expect, it } from 'vitest';
import {
  avisoCaixaDivergente,
  avisoCaixaFechado,
  avisoCaixaSemFechar,
  avisoComandasPendentes,
  avisoMensalidadesVencidas,
  avisoResumoDoDia,
  destinatariosDoAviso,
  emailResumoDoDia,
  fimDoDiaDaUnidade,
  lerPreferenciasAvisos,
  linhasDoResumo,
  tiposDoPapel,
  vaiParaOCelular,
} from './avisos.js';

describe('central de avisos', () => {
  it('pendentes vão para a recepção; sem recepção, gestor; sem gestor, dono', () => {
    const dono = { usuarioId: 'd', papeis: ['dono'] as const };
    const gestor = { usuarioId: 'g', papeis: ['gestor'] as const };
    const recepcao = { usuarioId: 'r', papeis: ['recepcao'] as const };
    const barbeiro = { usuarioId: 'b', papeis: ['profissional'] as const };
    expect(destinatariosDoAviso('comandas_pendentes', [dono, gestor, recepcao, barbeiro])).toEqual([
      'r',
    ]);
    expect(destinatariosDoAviso('comandas_pendentes', [dono, gestor, barbeiro])).toEqual(['g']);
    expect(destinatariosDoAviso('comandas_pendentes', [dono, barbeiro])).toEqual(['d']);
    expect(destinatariosDoAviso('comandas_pendentes', [barbeiro])).toEqual([]);
    expect(destinatariosDoAviso('caixa_divergente', [dono, gestor, recepcao])).toEqual(['d', 'g']);
  });

  it('texto das comandas pendentes, só com as novas', () => {
    expect(avisoComandasPendentes({ unidadeId: 'u', novas: [], total: 3 })).toBeNull();
    const a = avisoComandasPendentes({
      unidadeId: 'u',
      novas: [
        {
          comandaId: 'c2',
          cliente: 'João Silva',
          profissional: 'Rafael Moura',
          fim: '2026-12-01T17:30:00.000Z',
        },
        { comandaId: 'c1', cliente: null, profissional: 'Thiago', fim: '2026-12-01T17:00:00.000Z' },
      ],
      total: 3,
    })!;
    expect(a).toEqual({
      tipo: 'comandas_pendentes',
      titulo: '2 comandas esperando confirmação',
      texto:
        'João (Rafael, até 14:30) e mais 1. 3 comandas pendentes para resolver com quem atendeu.',
      link: '/comandas',
      chave: 'pendentes:u:c1,c2',
    });
  });

  it('caixa com diferença', () => {
    const base = {
      caixaId: 'x',
      unidade: 'Centro',
      dia: '2026-12-01',
      totalSistema: 120000,
      fechadoPor: 'Juliana Castro',
    };
    expect(avisoCaixaDivergente({ ...base, totalInformado: 120000 })).toBeNull();
    const a = avisoCaixaDivergente({ ...base, totalInformado: 115000 })!;
    expect(a.titulo).toBe('Caixa de 01/12 fechado com diferença');
    expect(a.texto).toMatch(
      /^Centro: sistema R\$\s1\.200,00, contado R\$\s1\.150,00 \(faltam R\$\s50,00\)\. Fechado por Juliana\.$/,
    );
    expect(a.link).toBe('/caixa?dia=2026-12-01');
  });
});

describe('fim do dia', () => {
  const resumo = {
    unidade: 'Centro',
    faturamento: 120000,
    clientes: 25,
    faltas: 2,
    notasBaixas: 0,
    abertas: 1,
    mes: { faturamento: 3000000, projecao: 5200000 },
  };

  it('o dia acaba meia hora depois do último turno', () => {
    expect(fimDoDiaDaUnidade([])).toBeNull();
    expect(fimDoDiaDaUnidade([{ fimMin: 12 * 60 }, { fimMin: 19 * 60 }])).toBe(19 * 60 + 30);
    expect(fimDoDiaDaUnidade([{ fimMin: 23 * 60 + 50 }])).toBe(24 * 60 - 1);
  });

  it('resumo com o ritmo do mês, uma vez por unidade e dia', () => {
    const a = avisoResumoDoDia({ unidadeId: 'u', dia: '2026-12-01', resumo });
    expect(a.titulo).toBe('Resumo de 01/12 · Centro');
    expect(a.chave).toBe('resumo:u:2026-12-01');
    expect(linhasDoResumo(resumo).map((l) => l.replace(/\s/g, ' '))).toEqual([
      'Hoje: R$ 1.200,00 em 25 clientes · ticket R$ 48,00.',
      'Mês: R$ 30.000,00 até hoje, projeção de R$ 52.000,00.',
      '2 faltas.',
      '1 comanda esperando fechamento.',
    ]);
    const e = emailResumoDoDia({
      nome: 'Carlos Mendes',
      dia: '2026-12-01',
      resumo,
      link: 'https://app/inicio',
    });
    expect(e.assunto).toBe('Resumo de 01/12 · Centro');
    expect(e.texto).toMatch(/^Oi, Carlos\.\n\nHoje:/);
    expect(e.texto).toContain('Perfil → Notificações');
  });

  it('caixa aberto no fim do dia só se recebeu algo', () => {
    expect(
      avisoCaixaSemFechar({ unidadeId: 'u', unidade: 'Centro', dia: '2026-12-01', recebido: 0 }),
    ).toBeNull();
    expect(
      avisoCaixaSemFechar({ unidadeId: 'u', unidade: 'Centro', dia: '2026-12-01', recebido: 5000 })
        ?.link,
    ).toBe('/caixa?dia=2026-12-01');
  });
});

describe('preferências de avisos', () => {
  it('padrão: tudo no celular, resumo sem e-mail; lixo vira padrão', () => {
    const p = lerPreferenciasAvisos({});
    expect(p).toEqual({
      celular: {},
      resumoPorEmail: false,
      agendaNoCelular: true,
      semanaWhatsappPorEmail: true,
      relatorioMensal: 'nao',
      raioXSemanal: false,
    });
    expect(vaiParaOCelular(p, 'comandas_pendentes')).toBe(true);
    expect(lerPreferenciasAvisos({ celular: 'x' })).toEqual({
      celular: {},
      resumoPorEmail: false,
      agendaNoCelular: true,
      semanaWhatsappPorEmail: true,
      relatorioMensal: 'nao',
      raioXSemanal: false,
    });
    const desligado = lerPreferenciasAvisos({
      celular: { resumo_dia: false },
      resumoPorEmail: true,
    });
    expect(vaiParaOCelular(desligado, 'resumo_dia')).toBe(false);
    expect(desligado.resumoPorEmail).toBe(true);
  });

  it('cada papel vê só os seus tipos', () => {
    expect(tiposDoPapel(['recepcao'])).toEqual([
      'comandas_pendentes',
      'cliente_esperando',
      'contato_anuncio',
      'mensalidade_vencida',
      'clube_atrasado',
      'conversa_sua',
    ]);
    expect(tiposDoPapel(['profissional'])).toEqual([
      'agenda_google_caiu',
      'agenda_google_mexida',
      'conversa_sua',
    ]);
    expect(tiposDoPapel(['gestor'])).toEqual([
      'comandas_pendentes',
      'caixa_divergente',
      'caixa_sem_fechar',
      'caixa_fechado',
      'resumo_dia',
      'clube_online',
      'whatsapp_caiu',
      'cliente_esperando',
      'contato_anuncio',
      'nota_baixa',
      'whatsapp_protegido',
      'mentoria',
      'mensalidade_vencida',
      'ia_limite',
      'agenda_google_caiu',
      'agenda_google_mexida',
      'instagram_postagem_falhou',
      'clube_atrasado',
      'conversa_sua',
    ]);
  });

  it('avisos novos (16/11/2026): cliente esperando, contato de anúncio e nota baixa', async () => {
    const { avisoClienteEsperando, avisoContatoAnuncio, avisoNotaBaixa, destinatariosDoAviso } =
      await import('./avisos.js');
    expect(
      avisoClienteEsperando({
        unidadeId: 'u',
        sessaoId: 's',
        cliente: 'João',
        desde: '2026-11-16T12:00:00.000Z',
        minutos: 12,
      }),
    ).toMatchObject({
      tipo: 'cliente_esperando',
      link: '/conversas',
      chave: 'esperando:s:2026-11-16T12:00:00.000Z',
    });
    expect(
      avisoContatoAnuncio({ sessaoId: 's', desde: 'd', cliente: 'Ana', titulo: 'Corte R$ 50' })
        .texto,
    ).toContain('"Corte R$ 50"');
    expect(
      avisoNotaBaixa({
        avaliacaoId: 'a',
        cliente: 'Ana',
        profissional: 'Diego',
        nota: 1,
        comentario: null,
      }),
    ).toMatchObject({ titulo: 'Nota 1 de Ana', chave: 'nota:a' });
    // Cliente esperando: a recepção; sem recepção, o gestor.
    const pessoas = [
      { usuarioId: 'g', papeis: ['gestor' as const] },
      { usuarioId: 'r', papeis: ['recepcao' as const] },
    ];
    expect(destinatariosDoAviso('cliente_esperando', pessoas)).toEqual(['r']);
    expect(destinatariosDoAviso('cliente_esperando', [pessoas[0]!])).toEqual(['g']);
  });
});

describe('resumo do fechamento do caixa (seção 7)', () => {
  const totais = {
    totalRecebido: 123000,
    fechadas: 18,
    porForma: [
      { forma: 'dinheiro' as const, total: 30000 },
      { forma: 'pix' as const, total: 60000 },
      { forma: 'credito' as const, total: 33000 },
      { forma: 'debito' as const, total: 0 },
    ],
  };

  it('sem diferença: total, comandas e formas, do maior para o menor', () => {
    const a = avisoCaixaFechado({
      caixaId: 'c1',
      unidade: 'Centro',
      dia: '2026-11-14',
      fechadoPor: 'Marina Souza',
      totais,
    });
    expect(a.tipo).toBe('caixa_fechado');
    expect(a.titulo).toBe('Caixa de 14/11 fechado · Centro');
    expect(a.texto).toContain('recebidos em 18 comandas: Pix');
    expect(a.texto).toContain('Gaveta conferida, sem diferença. Fechado por Marina.');
    expect(a.texto).not.toMatch(/Débito/);
    expect(
      destinatariosDoAviso('caixa_fechado', [
        { usuarioId: 'r', papeis: ['recepcao'] },
        { usuarioId: 'd', papeis: ['dono'] },
      ]),
    ).toEqual(['d']);
  });

  it('com diferença, o aviso de diferença leva os mesmos totais', () => {
    const a = avisoCaixaDivergente({
      caixaId: 'c1',
      unidade: 'Centro',
      dia: '2026-11-14',
      totalSistema: 30000,
      totalInformado: 28000,
      fechadoPor: null,
      totais,
    });
    expect(a?.texto).toContain('faltam');
    expect(a?.texto).toContain('recebidos em 18 comandas');
  });
});

describe('link do aviso com a unidade e o dia (revisão de 16/11/2026)', () => {
  it('leva a unidade e, no resumo, o dia do resumo (também nos avisos antigos)', async () => {
    const { linkDoAviso } = await import('./avisos.js');
    const u = '0193a5b2-7c1d-7e8f-9a0b-1c2d3e4f5a6b';
    expect(
      linkDoAviso({
        tipo: 'resumo_dia',
        link: '/inicio',
        chave: `resumo:${u}:2026-11-16`,
        unidadeId: u,
      }),
    ).toBe(`/dia?dia=2026-11-16&unidade=${u}`);
    expect(
      linkDoAviso({
        tipo: 'caixa_fechado',
        link: '/caixa?dia=2026-11-16',
        chave: 'x',
        unidadeId: u,
      }),
    ).toBe(`/caixa?dia=2026-11-16&unidade=${u}`);
    expect(
      linkDoAviso({ tipo: 'comandas_pendentes', link: '/comandas', chave: 'x', unidadeId: u }),
    ).toBe(`/comandas?unidade=${u}`);
    // Sem unidade ou sem link: como está.
    expect(linkDoAviso({ tipo: 'x', link: '/conversas', chave: 'x', unidadeId: null })).toBe(
      '/conversas',
    );
    expect(linkDoAviso({ tipo: 'x', link: null, chave: 'x', unidadeId: u })).toBeNull();
  });
});

describe('alertas da mentoria (Fase 3, F5)', () => {
  it('despesa subindo só com 3 meses seguidos de alta', async () => {
    const { despesaSubindo } = await import('./avisos.js');
    expect(despesaSubindo([100, 120, 130])).toBe(true);
    expect(despesaSubindo([100, 120, 120])).toBe(false);
    expect(despesaSubindo([0, 120, 130])).toBe(false);
    expect(despesaSubindo([130, 120, 100])).toBe(false);
  });

  it('um aviso por assunto, com chave por mês', async () => {
    const { avisosDaMentoria } = await import('./avisos.js');
    const lista = avisosDaMentoria({
      unidadeId: 'u',
      mes: '2026-12',
      servicosNoPrejuizo: ['Corte', 'Barba', 'Sobrancelha', 'Pezinho'],
      planosArriscados: [{ nome: 'Clube Corte', explicacao: 'Cada um custa mais do que paga.' }],
      despesasSubindo: [{ categoria: 'Energia', valores: [30000, 34000, 41000] }],
    });
    expect(lista.map((a) => a.titulo)).toEqual([
      '4 serviços estão no prejuízo',
      'Clube "Clube Corte" está arriscado',
      '"Energia" subiu 3 meses seguidos',
    ]);
    expect(lista[0]!.texto).toContain('Corte, Barba, Sobrancelha e outros');
    expect(lista[2]!.texto).toContain('R$ 300,00 → R$ 340,00 → R$ 410,00');
    expect(lista.every((a) => a.chave.endsWith('2026-12'))).toBe(true);
    expect(
      avisosDaMentoria({
        unidadeId: 'u',
        mes: '2026-12',
        servicosNoPrejuizo: [],
        planosArriscados: [],
        despesasSubindo: [],
      }),
    ).toEqual([]);
  });
});

describe('caixa conferido no aviso (Fase 2, I4)', () => {
  it('a gaveta bateu, mas o Pix não: avisa com a forma', async () => {
    const { avisoCaixaDivergente } = await import('./avisos.js');
    const a = avisoCaixaDivergente({
      caixaId: 'c',
      unidade: 'Centro',
      dia: '2026-11-29',
      totalSistema: 30000,
      totalInformado: 30000,
      fechadoPor: 'Ana Paula',
      outras: [
        { forma: 'pix', diferenca: -1500 },
        { forma: 'credito', diferenca: 0 },
      ],
    });
    expect(a?.texto).toMatch(
      /^Centro: a gaveta bateu\. Pix: faltam R\$\s15,00\. Fechado por Ana\.$/,
    );
    expect(
      avisoCaixaDivergente({
        caixaId: 'c',
        unidade: 'Centro',
        dia: '2026-11-29',
        totalSistema: 30000,
        totalInformado: 30000,
        fechadoPor: null,
        outras: [{ forma: 'pix', diferenca: 0 }],
      }),
    ).toBeNull();
  });
});

describe('mensalidades vencidas (Fase 1c, A5)', () => {
  it('ninguém vencido: sem aviso; com 5, três nomes e "mais 2", uma vez por dia', () => {
    expect(avisoMensalidadesVencidas({ unidadeId: 'u', dia: '2027-03-10', alunos: [] })).toBeNull();
    const a = avisoMensalidadesVencidas({
      unidadeId: 'u',
      dia: '2027-03-10',
      alunos: ['Ana Lima', 'Bia Souza', 'Caio Reis', 'Davi Melo', 'Eva Dias'],
    })!;
    expect(a.titulo).toBe('5 alunos com a mensalidade vencida');
    expect(a.texto).toBe(
      'Ana, Bia, Caio e mais 2. Cobre quando chegarem ou mande o Pix pelo Clube.',
    );
    expect(a.chave).toBe('mensalidade_vencida:u:2027-03-10');
    expect(
      destinatariosDoAviso('mensalidade_vencida', [
        { usuarioId: 'r', papeis: ['recepcao'] },
        { usuarioId: 'd', papeis: ['dono'] },
      ]),
    ).toEqual(['r', 'd']);
  });
});
