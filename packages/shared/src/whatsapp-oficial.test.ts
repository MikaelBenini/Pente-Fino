import { describe, expect, it } from 'vitest';
import { opcaoZero, textoDoMenu } from './bot.js';
import { textoPerguntaAgenda } from './perguntas-agendamento.js';
import {
  cabeTextoLivre,
  estimarCustoMeta,
  lerSaudeDoNumero,
  limiteDoNivel,
  LIMITES_TOQUE,
  paraToque,
  qualidadeDaMeta,
  SAUDE_DESCONHECIDA,
  telaDisponivel,
  verificadaNaMeta,
} from './whatsapp-oficial.js';

const agora = new Date('2026-12-15T15:00:00Z');
const antes = (h: number) => new Date(agora.getTime() - h * 3_600_000);

describe('texto livre na API oficial', () => {
  it('só até 24 horas depois da última mensagem do cliente, com folga no fim', () => {
    expect(cabeTextoLivre(null, agora)).toBe(false);
    expect(cabeTextoLivre(antes(1), agora)).toBe(true);
    expect(cabeTextoLivre(antes(23.8), agora)).toBe(true);
    expect(cabeTextoLivre(antes(23.95), agora)).toBe(false);
    expect(cabeTextoLivre(antes(25), agora)).toBe(false);
  });
});

describe('estimativa da conta da Meta', () => {
  it('1.000 respostas grátis por mês; avisos e marketing sempre contam', () => {
    expect(estimarCustoMeta({ respostas: 1000, avisos: 0, marketing: 0 })).toBe(0);
    // Os exemplos de docs/plano-whatsapp-oficial.md.
    expect(estimarCustoMeta({ respostas: 1500, avisos: 300, marketing: 0 })).toBe(2800);
    expect(estimarCustoMeta({ respostas: 3000, avisos: 600, marketing: 50 })).toBe(10709);
    expect(estimarCustoMeta({ respostas: 8000, avisos: 1500, marketing: 200 })).toBe(36184);
  });
});

describe('lista numerada vira toque', () => {
  const valores = {} as Parameters<typeof textoDoMenu>[1];
  const menu = (rotulos: string[]) =>
    ({ texto: 'Como posso ajudar?', opcoes: rotulos.map((rotulo) => ({ rotulo })) }) as Parameters<
      typeof textoDoMenu
    >[0];

  it('até 3 opções curtas: botões, sem número no texto', () => {
    expect(paraToque(textoDoMenu(menu(['Agendar', 'Preços']), valores, true))).toEqual([
      {
        tipo: 'botoes',
        texto: 'Como posso ajudar?',
        opcoes: [
          { id: '1', titulo: 'Agendar' },
          { id: '2', titulo: 'Preços' },
          { id: '0', titulo: 'Voltar' },
        ],
      },
    ]);
  });

  it('mais de 3: lista; rótulo comprido vira título curto com a descrição inteira', () => {
    const longo = 'Nenhum serve: me avise se vagar neste dia';
    const [m, ...resto] = paraToque(
      textoDoMenu(menu(['9h', '10h', '11h', longo]), valores, false),
    )!;
    expect(resto).toEqual([]);
    expect(m!.tipo).toBe('lista');
    expect(m!.opcoes[3]).toMatchObject({ id: '4', descricao: longo });
    expect([...m!.opcoes[3]!.titulo].length).toBeLessThanOrEqual(LIMITES_TOQUE.tituloLinha);
  });

  it('rótulo maior que o botão: lista, mesmo com duas opções', () => {
    expect(paraToque('Qual?\n\n1. Corte masculino tradicional\n2. Barba')![0]!.tipo).toBe('lista');
  });

  it('mais de 10 opções: mais de uma lista, sem perder nenhuma', () => {
    const r = paraToque(
      textoDoMenu(menu(Array.from({ length: 12 }, (_, i) => `Serviço ${i + 1}`)), valores, true),
    )!;
    expect(r.map((m) => m.opcoes.length)).toEqual([10, 3]);
    expect(r.flatMap((m) => m.opcoes).map((o) => o.id)).toEqual([
      ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
      '0',
    ]);
  });

  it('o link da opção vai para o texto e a instrução do número some', () => {
    const r = paraToque(
      [
        'Quer remarcar?',
        '',
        '1. Hoje, às 15:00',
        '2. Outro dia (pelo site): https://x.dev/a',
        ...opcaoZero('deixar para depois'),
        '',
        'Responda o número que eu já marco.',
      ].join('\n'),
    )!;
    expect(r[0]!.texto).toBe('Quer remarcar?\n\nhttps://x.dev/a');
    expect(r[0]!.opcoes.map((o) => o.titulo)).toEqual([
      'Hoje, às 15:00',
      'Outro dia (pelo site)',
      'Deixar para depois',
    ]);
  });

  it('"Responda o número do dia, ou 0 para voltar ao menu": vira a opção de voltar', () => {
    const r = paraToque(
      'Qual dia?\n\n1. Hoje\n2. Amanhã\n\nResponda o número do dia, ou 0 para voltar ao menu.',
    )!;
    expect(r[0]!.opcoes.at(-1)).toEqual({ id: '0', titulo: 'Voltar ao menu' });
    expect(r[0]!.texto).toBe('Qual dia?');
  });

  it('pergunta de sim ou não vira botão; a de escolher várias continua em texto', () => {
    const p = { id: 'a', texto: 'Primeira vez?', opcoes: ['A', 'B'], obrigatoria: false };
    const sim = textoPerguntaAgenda({ ...p, tipo: 'sim_nao' } as never, 1, 1);
    expect(paraToque(sim)![0]!.opcoes.map((o) => o.titulo)).toEqual(['Sim', 'Não', 'Pular']);
    expect(paraToque(textoPerguntaAgenda({ ...p, tipo: 'varias' } as never, 1, 1))).toBeNull();
  });

  it('só o atalho do menu vira um botão; texto comum continua texto', () => {
    expect(paraToque('Digite 0 para ver o menu.')).toEqual([
      { tipo: 'botoes', texto: 'Quer continuar?', opcoes: [{ id: '0', titulo: 'Ver o menu' }] },
    ]);
    expect(paraToque('Seu horário está marcado para 15/12 às 14:00.')).toBeNull();
    expect(paraToque('O corte leva 30 min.\nDigite 0 para ver o menu.')).toBeNull();
  });
});

describe('saúde do número na Meta', () => {
  it('lê o nível do limite diário', () => {
    expect(limiteDoNivel('TIER_250')).toBe(250);
    expect(limiteDoNivel('TIER_2K')).toBe(2000);
    expect(limiteDoNivel('TIER_100K')).toBe(100_000);
    expect(limiteDoNivel('TIER_UNLIMITED')).toBe('ilimitado');
    expect(limiteDoNivel('OUTRO')).toBeNull();
    expect(limiteDoNivel(undefined)).toBeNull();
  });

  it('lê qualidade e verificação', () => {
    expect(qualidadeDaMeta('GREEN')).toBe('alta');
    expect(qualidadeDaMeta('RED')).toBe('baixa');
    expect(qualidadeDaMeta('UNKNOWN')).toBeNull();
    expect(verificadaNaMeta('verified')).toBe(true);
    expect(verificadaNaMeta('not_verified')).toBe(false);
    expect(verificadaNaMeta(undefined)).toBeNull();
  });

  it('a tela só aparece para quem a Meta deixa publicar', () => {
    const base = { qualidade: null } as const;
    expect(telaDisponivel({ ...base, empresaVerificada: false, limite: 250 })).toBe(false);
    expect(telaDisponivel({ ...base, empresaVerificada: true, limite: 250 })).toBe(true);
    expect(telaDisponivel({ ...base, empresaVerificada: false, limite: 2000 })).toBe(true);
    expect(telaDisponivel({ ...base, empresaVerificada: null, limite: 'ilimitado' })).toBe(true);
    // Sem saber, oferece: a Meta responde na hora ao ligar.
    expect(telaDisponivel(SAUDE_DESCONHECIDA)).toBe(true);
  });

  it('o guardado estranho vira desconhecido', () => {
    expect(lerSaudeDoNumero(null)).toEqual(SAUDE_DESCONHECIDA);
    expect(lerSaudeDoNumero({ empresaVerificada: 'sim', limite: -1, qualidade: 'x' })).toEqual(
      SAUDE_DESCONHECIDA,
    );
    expect(lerSaudeDoNumero({ empresaVerificada: true, limite: 1000, qualidade: 'media' })).toEqual(
      {
        empresaVerificada: true,
        limite: 1000,
        qualidade: 'media',
      },
    );
  });
});
