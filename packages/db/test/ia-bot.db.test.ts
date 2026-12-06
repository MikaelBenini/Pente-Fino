// Fase 4 (ADR 0020): a IA do bot no banco, sem o provedor. Quando a mensagem vai para a IA, o
// contexto (chave decifrada, histórico), as ferramentas presas ao cliente, o uso e os créditos.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { TEXTO_OFERTA_ASSISTENTE } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  cifrarChaveIa,
  contextoDaIa,
  criarPrisma,
  ferramentasDaIa,
  ferramentasParaTesteDaIa,
  gravarRespostaDaIa,
  instanciaDaUnidade,
  naConta,
  registrarUsoDaIa,
  type EfeitoDaIa,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
const chavePlataforma = Buffer.alloc(32, 3);
let unidadeId = '';
let instancia = '';
let corte = '';
// Terça, 01/12/2026, 09:00 em São Paulo.
const agora = new Date('2026-12-01T12:00:00Z');
const naMinhaConta = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

async function fala(telefone: string, texto: string, quando = agora) {
  const r = await atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia,
      idExterno: randomUUID(),
      telefone,
      nome: 'Cliente Zap',
      texto,
      recebidaEm: quando.toISOString(),
    },
    { appUrl: 'http://app.teste', agora: quando },
  );
  if (r.tipo !== 'respondida') throw new Error(r.tipo);
  const ms = await naMinhaConta((tx) =>
    tx.mensagem.findMany({ where: { id: { in: r.saidas } }, orderBy: { criadoEm: 'asc' } }),
  );
  return { r, texto: r.saidas.map((id) => ms.find((m) => m.id === id)!.texto).join('\n---\n') };
}

const ligarIa = (config: object) =>
  naMinhaConta((tx) =>
    tx.conta.update({
      where: { id: conta },
      data: {
        ia: config,
        iaChaveCifrada: cifrarChaveIa(chavePlataforma, conta, 'sk-ant-teste-chave-da-barbearia'),
      },
    }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinhaConta(async (tx) => {
    await tx.conta.create({
      data: { id: conta, nome: 'Barbearia Navalha', status: 'ativa', plano: 'pro' },
    });
    const u = await tx.unidade.create({
      data: {
        nome: 'Centro',
        diasTrabalho: [0, 1, 2, 3, 4, 5, 6],
        agendamentoPublico: true,
        slug: `navalha-ia-${conta.slice(0, 8)}`,
        regrasAgendamento: { antecedenciaMin: 0 },
      },
    });
    unidadeId = u.id;
    instancia = instanciaDaUnidade(u.id);
    await tx.botConexao.create({ data: { unidadeId, instancia, status: 'conectado' } });
    const usuario = await tx.usuario.create({
      data: { nome: 'Rafael Moura', email: `rafael-ia-${conta}@teste.dev` },
    });
    // O dono recebe os avisos de limite do assistente.
    const dono = await tx.usuario.create({
      data: { nome: 'Dono Navalha', email: `dono-ia-${conta}@teste.dev` },
    });
    await tx.papelUsuario.create({ data: { usuarioId: dono.id, papel: 'dono', unidadeId: null } });
    const p = await tx.profissional.create({
      data: { usuarioId: usuario.id, unidadeId, dataEntrada: new Date('2026-01-01') },
    });
    await tx.horarioProfissional.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
        profissionalId: p.id,
        diaSemana,
        inicioMin: 9 * 60,
        fimMin: 12 * 60,
      })),
    });
    const s = await tx.servico.create({
      data: { nome: 'Corte', duracaoMin: 30, unidadeIds: [unidadeId] },
    });
    corte = s.id;
    await tx.precoServico.create({
      data: { servicoId: s.id, unidadeId, valor: 4500, vigenciaInicio: new Date('2026-01-01') },
    });
  });
});

afterAll(async () => {
  await naMinhaConta((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('IA do bot no banco', () => {
  it('desligada: "não entendi" de sempre, sem IA e sem a oferta do assistente', async () => {
    const t = '5511955550001';
    expect((await fala(t, 'oi')).texto).not.toContain(TEXTO_OFERTA_ASSISTENTE);
    const { r, texto } = await fala(t, 'xpto qualquer');
    expect(r.paraIa).toBeUndefined();
    expect(texto).toContain('Não entendi');
  });

  it('ligada: o menu oferece o assistente e o "não entendi" vai para a IA', async () => {
    await ligarIa({ modo: 'chave_propria' });
    const t = '5511955550002';
    expect((await fala(t, 'oi')).texto).toContain(TEXTO_OFERTA_ASSISTENTE);
    const { r, texto } = await fala(t, 'xpto qualquer');
    expect(r.paraIa?.mensagemId).toBeDefined();
    expect(texto).toBe('');
    // Número do menu continua com o bot.
    expect((await fala(t, '2')).r.paraIa).toBeUndefined();
  });

  it('ASSISTENTE liga a conversa com a IA; MENU volta ao menu', async () => {
    const t = '5511955550003';
    await fala(t, 'oi');
    expect((await fala(t, 'assistente')).r.paraIa).toBeDefined();
    expect((await fala(t, 'quero cortar o cabelo semana que vem')).r.paraIa).toBeDefined();
    const menu = await fala(t, 'menu');
    expect(menu.r.paraIa).toBeUndefined();
    expect(menu.texto).toContain('Como posso ajudar?');
  });

  it('"sempre" (painel simples): toda mensagem vai para a IA; MENU continua com o bot', async () => {
    await ligarIa({ modo: 'chave_propria', quando: 'sempre' });
    const t = '5511955550010';
    expect((await fala(t, 'oi')).r.paraIa).toBeDefined();
    expect((await fala(t, 'tem horário amanhã?')).r.paraIa).toBeDefined();
    const menu = await fala(t, 'menu');
    expect(menu.r.paraIa).toBeUndefined();
    expect(menu.texto).toContain('Como posso ajudar?');
    await ligarIa({ modo: 'chave_propria' });
  });

  it('contexto: a chave decifrada, o histórico e o aviso de IA ainda não dado', async () => {
    const t = '5511955550003';
    const c = await contextoDaIa(prisma, {
      contaId: conta,
      unidadeId,
      telefone: t,
      agora,
      appUrl: 'http://app.teste',
      chavePlataforma,
    });
    if ('indisponivel' in c) throw new Error(c.indisponivel);
    expect(c.chave).toBe('sk-ant-teste-chave-da-barbearia');
    expect(c.modo).toBe('chave_propria');
    expect(c.historico.some((m) => m.texto === 'quero cortar o cabelo semana que vem')).toBe(true);
    expect(c.jaAvisou).toBe(false);
    expect(c.sistema).toContain('Barbearia Navalha');
    expect(c.sistema).not.toContain('Observações do dono');
    // Tipo de negócio e o menu do bot vão sempre; a conta pro marca horário (ferramentas todas).
    expect(c.sistema).toContain('Tipo de negócio: Barbearia.');
    expect(c.sistema).toContain('O que o menu do bot responde');
    expect(c.temAgenda).toBe(true);
  });

  it('recado do dono entra no prompt, abaixo das regras', async () => {
    await ligarIa({ modo: 'chave_propria', recado: 'Sempre ofereça o combo corte + barba.' });
    const c = await contextoDaIa(prisma, {
      contaId: conta,
      unidadeId,
      telefone: '5511955550003',
      agora,
      appUrl: 'http://app.teste',
      chavePlataforma,
    });
    if ('indisponivel' in c) throw new Error(c.indisponivel);
    expect(c.sistema).toMatch(
      /chame a equipe[\s\S]*Observações do dono[\s\S]*combo corte \+ barba/,
    );
    await ligarIa({ modo: 'chave_propria' });
  });

  it('ferramentas: vê horários, marca, lista e cancela só o que é do cliente', async () => {
    const t = '5511955550004';
    await fala(t, 'oi');
    const c = await contextoDaIa(prisma, {
      contaId: conta,
      unidadeId,
      telefone: t,
      agora,
      appUrl: 'http://app.teste',
      chavePlataforma,
    });
    if ('indisponivel' in c) throw new Error(c.indisponivel);
    const efeitos: EfeitoDaIa[] = [];
    const f = Object.fromEntries(
      ferramentasDaIa(prisma, c, efeitos).map((x) => [
        x.nome,
        x.executar as (e: unknown) => Promise<never>,
      ]),
    );
    const livres = (await f.horarios_livres!({
      dia: '2026-12-01',
      servico_ids: [corte],
      profissional_id: null,
    })) as { horarios: { inicio: string; profissional_id: string; hora: string }[] };
    expect(livres.horarios[0]!.hora).toBe('09:00');
    const h = livres.horarios[2]!;
    const marcado = (await f.marcar!({
      servico_ids: [corte],
      inicio: h.inicio,
      profissional_id: h.profissional_id,
    })) as { ok: boolean; confirmacao: string };
    expect(marcado.confirmacao).toContain('Pronto, horário marcado!');
    expect(efeitos[0]?.agendamento).toBeDefined();
    const meus = (await f.meus_horarios!({})) as { agendamento_id: string }[];
    expect(meus).toHaveLength(1);
    // Outro cliente não cancela esse horário.
    const t2 = '5511955550005';
    await fala(t2, 'oi');
    const c2 = await contextoDaIa(prisma, {
      contaId: conta,
      unidadeId,
      telefone: t2,
      agora,
      appUrl: 'http://app.teste',
      chavePlataforma,
    });
    if ('indisponivel' in c2) throw new Error(c2.indisponivel);
    const f2 = Object.fromEntries(
      ferramentasDaIa(prisma, c2, []).map((x) => [
        x.nome,
        x.executar as (e: unknown) => Promise<never>,
      ]),
    );
    await expect(f2.cancelar!({ agendamento_id: meus[0]!.agendamento_id })).rejects.toThrow(
      'não é deste cliente',
    );
    expect(await f.cancelar!({ agendamento_id: meus[0]!.agendamento_id })).toEqual({ ok: true });
  });

  it('uso: créditos descontam do saldo; passou de 50% do limite, avisa uma vez', async () => {
    await ligarIa({ modo: 'creditos', limiteMensalCentavos: 500 });
    await naMinhaConta((tx) =>
      tx.creditoIa.create({
        data: { tipo: 'compra', valorMilesimos: 1_000_000, descricao: 'Compra de teste' },
      }),
    );
    // 5 milhões de tokens de saída no Haiku: US$ 2,50 × 5,5 = R$ 13,75 (passa do limite de R$ 5).
    const r = await registrarUsoDaIa(prisma, {
      contaId: conta,
      unidadeId,
      modo: 'creditos',
      uso: { entrada: 0, saida: 5_000_000, cacheLeitura: 0, cacheEscrita: 0 },
      ferramentas: ['marcar'],
      limiteMensalCentavos: 500,
      agora,
    });
    expect(r.custo).toBe(1_375_000);
    const saldo = await naMinhaConta((tx) =>
      tx.creditoIa.aggregate({ _sum: { valorMilesimos: true } }),
    );
    // Com a margem dos créditos: 1.375.000 × 1,5.
    expect(r.cobrado).toBe(2_062_500);
    expect(saldo._sum.valorMilesimos).toBe(1_000_000 - 2_062_500);
    const avisos = await naMinhaConta((tx) =>
      tx.aviso.findMany({ where: { tipo: 'ia_limite' }, select: { chave: true } }),
    );
    expect(new Set(avisos.map((a) => a.chave))).toEqual(new Set(['ia_limite:2026-12:100']));
    // Sem saldo e acima do limite: a IA não entra mais (volta o "não entendi").
    const { r: depois } = await fala('5511955550006', 'xpto');
    expect(depois.paraIa).toBeUndefined();
  });

  it('resposta descartada se o cliente mandou outra mensagem enquanto a IA pensava', async () => {
    await ligarIa({ modo: 'chave_propria', limiteMensalCentavos: 500_000 });
    const t = '5511955550007';
    await fala(t, 'oi');
    const { r } = await fala(t, 'xpto', new Date(agora.getTime() + 60_000));
    await fala(t, 'outra coisa', new Date(agora.getTime() + 62_000));
    expect(
      await gravarRespostaDaIa(prisma, {
        contaId: conta,
        unidadeId,
        telefone: t,
        mensagemId: r.paraIa!.mensagemId,
        textos: ['resposta velha'],
        paraEquipe: false,
        agora,
      }),
    ).toBeNull();
  });

  it('ferramentas para testar a chave: as mesmas do bot, sem banco e sem executar', async () => {
    const reais = ferramentasDaIa(
      prisma,
      { contaId: conta, unidadeId, dados: { agora } } as never,
      [],
    );
    const teste = ferramentasParaTesteDaIa(agora);
    expect(teste.map((f) => f.nome)).toEqual(reais.map((f) => f.nome));
    await expect(teste[0]!.executar({} as never)).rejects.toThrow('não executa');
  });

  it('ficha do negócio no prompt; sem a Agenda, só preços e chamar a equipe', async () => {
    await ligarIa({
      modo: 'chave_propria',
      ficha: {
        sobre: 'Barbearia clássica no centro, especialista em navalha.',
        perguntas: [{ pergunta: 'Tem estacionamento?', resposta: 'Sim, convênio na Rua B.' }],
        regras: 'Atraso de 15 minutos remarca.',
      },
    });
    await naMinhaConta((tx) =>
      tx.conta.update({
        where: { id: conta },
        data: { licenca: 'atendimento', agendaContratada: false },
      }),
    );
    try {
      const c = await contextoDaIa(prisma, {
        contaId: conta,
        unidadeId,
        telefone: '5511955550003',
        agora,
        appUrl: 'http://app.teste',
        chavePlataforma,
      });
      if ('indisponivel' in c) throw new Error(c.indisponivel);
      expect(c.sistema).toContain('O que o negócio faz: Barbearia clássica no centro');
      expect(c.sistema).toContain('Tem estacionamento? → Sim, convênio na Rua B.');
      expect(c.sistema).toContain('Regras da casa: Atraso de 15 minutos remarca.');
      expect(c.sistema).toContain('não marca horário pelo WhatsApp');
      expect(c.temAgenda).toBe(false);
      expect(ferramentasDaIa(prisma, c, []).map((f) => f.nome)).toEqual([
        'servicos',
        'chamar_equipe',
      ]);
    } finally {
      await naMinhaConta((tx) =>
        tx.conta.update({ where: { id: conta }, data: { licenca: 'barbearia' } }),
      );
      await ligarIa({ modo: 'chave_propria' });
    }
  });
});
