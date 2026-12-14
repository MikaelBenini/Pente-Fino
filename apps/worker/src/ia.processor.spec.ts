import {
  TEXTO_AVISO_IA,
  textoAvisoIa,
  TEXTO_IA_FALHOU,
  TEXTO_IA_INDISPONIVEL,
  type TrabalhoIa,
} from '@pente-fino/shared';
import type { Job } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let efeitosDaChamada: unknown[] | undefined;
const db = vi.hoisted(() => ({
  contextoDaIa: vi.fn(),
  chaveIaCreditos: vi.fn(async () => undefined),
  ferramentasDaIa: vi.fn((_p: unknown, _c: unknown, efeitos: unknown[]) => {
    efeitosDaChamada = efeitos;
    return [];
  }),
  gravarRespostaDaIa: vi.fn(),
  registrarUsoDaIa: vi.fn(async () => ({ custo: 10, notificacoes: [] })),
  lembretesDoAgendamento: vi.fn(async () => []),
  avisarEquipeSobreHorario: vi.fn(async () => null),
  notificacaoDoHorario: vi.fn(async () => null),
  avisarProblemaDaIa: vi.fn(async () => []),
  naConta: vi.fn(async (_p: unknown, _c: string, fn: (tx: unknown) => unknown) => fn({})),
}));
vi.mock('@pente-fino/db', () => db);

const { processadorDaIa } = await import('./ia.processor.js');
const { ErroProvedorIa } = await import('@pente-fino/ia');

const job = {
  data: {
    contaId: 'c',
    unidadeId: 'u',
    instancia: 'i',
    telefone: '5511999990000',
    mensagemId: 'm',
  },
} as Job<TrabalhoIa>;

const contexto = {
  contaId: 'c',
  unidadeId: 'u',
  clienteId: 'cl',
  config: { limiteMensalCentavos: 5000, ficha: { nome: '' } },
  modo: 'chave_propria',
  chave: 'sk-ant-x',
  sistema: 's',
  historico: [{ de: 'cliente', texto: 'oi' }],
  aviso: TEXTO_AVISO_IA,
  jaAvisou: false,
  dados: {},
};

function deps(responder = vi.fn()) {
  const agendar = vi.fn(async () => undefined);
  return {
    d: {
      prisma: {} as never,
      appUrl: 'http://app',
      agendar,
      agendarDirect: vi.fn(async () => undefined),
      adicionarEntrada: vi.fn(async () => undefined),
      adicionarNotificacao: vi.fn(async () => undefined),
      responder,
    },
    agendar,
    responder,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.gravarRespostaDaIa.mockResolvedValue({ saidas: ['s1', 's2'] });
});

describe('processador da IA', () => {
  it('sem IA agora: o aviso de assistente indisponível, sem chamar o provedor', async () => {
    db.contextoDaIa.mockResolvedValue({ indisponivel: 'limite_do_mes' });
    const { d, responder } = deps();
    expect(await processadorDaIa(d)(job)).toContain('indisponível');
    expect(responder).not.toHaveBeenCalled();
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ textos: [TEXTO_IA_INDISPONIVEL], paraEquipe: false }),
    );
  });

  it('com nome, o aviso de IA se apresenta pelo nome (07/12/2026)', async () => {
    db.contextoDaIa.mockResolvedValue({
      ...contexto,
      aviso: textoAvisoIa('Bia'),
    });
    const { d } = deps(
      vi.fn(async () => ({
        texto: 'Oi! Como posso ajudar?',
        paraEquipe: false,
        uso: { entrada: 10, saida: 5, cacheLeitura: 0, cacheEscrita: 0 },
        chamadas: [],
      })),
    );
    await processadorDaIa(d)(job);
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({
        textos: [
          expect.stringMatching(/^🤖 Aqui é Bia, o atendimento automático \(IA\)/),
          'Oi! Como posso ajudar?',
        ],
      }),
    );
  });

  it('sem o aviso quando o dono declarou que já avisa os clientes (14/12/2026)', async () => {
    db.contextoDaIa.mockResolvedValue({ ...contexto, aviso: null });
    const { d } = deps(
      vi.fn(async () => ({
        texto: 'Oi! Como posso ajudar?',
        paraEquipe: false,
        uso: { entrada: 10, saida: 5, cacheLeitura: 0, cacheEscrita: 0 },
        chamadas: [],
      })),
    );
    await processadorDaIa(d)(job);
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ textos: ['Oi! Como posso ajudar?'] }),
    );
  });

  it('responde com o aviso de IA na primeira vez, mede o uso e põe na fila de saída', async () => {
    db.contextoDaIa.mockResolvedValue(contexto);
    const { d, agendar } = deps(
      vi.fn(async () => ({
        texto: 'Tenho 10:00 amanhã. Marco?',
        paraEquipe: false,
        uso: { entrada: 100, saida: 20, cacheLeitura: 0, cacheEscrita: 0 },
        chamadas: ['horarios_livres'],
      })),
    );
    await processadorDaIa(d)(job);
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ textos: [TEXTO_AVISO_IA, 'Tenho 10:00 amanhã. Marco?'] }),
    );
    expect(db.registrarUsoDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ modo: 'chave_propria', ferramentas: ['horarios_livres'] }),
    );
    expect(agendar).toHaveBeenCalledWith({ contaId: 'c', instancia: 'i', saidas: ['s1', 's2'] });
  });

  it('marcou: o resumo do bot (com o link para remarcar ou cancelar) vai depois da resposta', async () => {
    db.contextoDaIa.mockResolvedValue({ ...contexto, jaAvisou: true });
    const resumo =
      'Pronto, horário marcado! ✅\nPrecisa mudar? Remarque ou cancele por aqui: http://app/h/x';
    const { d } = deps(
      vi.fn(async (p: { ferramentas: unknown }) => {
        void p;
        efeitosDaChamada?.push({
          agendamento: { id: 'a', inicio: '2026-12-07T17:00:00Z' },
          confirmacao: resumo,
        });
        return {
          texto: 'Marcado para segunda às 14h!',
          paraEquipe: false,
          uso: { entrada: 100, saida: 20, cacheLeitura: 0, cacheEscrita: 0 },
          chamadas: ['marcar'],
        };
      }),
    );
    await processadorDaIa(d)(job);
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ textos: ['Marcado para segunda às 14h!', resumo] }),
    );
  });

  it('a IA chamou a equipe: a conversa passa para a recepção', async () => {
    db.contextoDaIa.mockResolvedValue({ ...contexto, jaAvisou: true });
    const { d } = deps(
      vi.fn(async () => ({
        texto: null,
        paraEquipe: true,
        uso: { entrada: 50, saida: 5, cacheLeitura: 0, cacheEscrita: 0 },
        chamadas: ['chamar_equipe'],
      })),
    );
    await processadorDaIa(d)(job);
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({
        textos: ['Certo! Alguém da equipe vai responder por aqui.'],
        paraEquipe: true,
      }),
    );
  });

  it('conta da Anthropic sem crédito: a equipe é chamada e o dono é avisado', async () => {
    db.contextoDaIa.mockResolvedValue(contexto);
    const { d } = deps(
      vi.fn(async () => {
        throw new ErroProvedorIa('sem_credito', 'A conta da Anthropic está sem crédito.');
      }),
    );
    expect(await processadorDaIa(d)(job)).toContain('sem_credito');
    expect(db.gravarRespostaDaIa).toHaveBeenCalledWith(
      d.prisma,
      // 07/12/2026: o aviso repetido era barrado e o cliente ficava sem resposta.
      expect.objectContaining({ textos: [TEXTO_IA_FALHOU], paraEquipe: true }),
    );
    expect(db.avisarProblemaDaIa).toHaveBeenCalledWith(
      d.prisma,
      expect.objectContaining({ motivo: 'sem_credito', modo: 'chave_propria' }),
    );
  });
});
