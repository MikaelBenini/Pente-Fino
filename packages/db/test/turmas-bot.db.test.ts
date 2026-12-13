// Fase 1c, A4b: reservar e cancelar a vaga da turma pela conversa do WhatsApp.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { menuBotPadrao, vocabulario } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  criarPrisma,
  instanciaDaUnidade,
  json,
  naConta,
  passoDasAulas,
  reservarVagaNaTurma,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
let unidadeId = '';
let funcional = '';
let instancia = '';
// Terça, 01/12/2026, 09:00 em São Paulo.
const agora = new Date('2026-12-01T12:00:00Z');
const dia = (d: string) => new Date(`${d}T00:00:00Z`);
const naMinhaConta = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const clientes: Record<string, string> = {};
const ALUNA = '5511977773001';
const VENCIDO = '5511977773002';
const OUTRA = '5511977773003';

async function fala(telefone: string, texto: string) {
  const r = await atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia,
      idExterno: randomUUID(),
      telefone,
      nome: 'Aluno Zap',
      texto,
      recebidaEm: agora.toISOString(),
    },
    { appUrl: 'http://app.teste', agora },
  );
  if (r.tipo !== 'respondida') throw new Error(r.tipo);
  const ms = await naMinhaConta((tx) => tx.mensagem.findMany({ where: { id: { in: r.saidas } } }));
  return r.saidas.map((id) => ms.find((m) => m.id === id)!.texto).join('\n---\n');
}
const reservas = (clienteId: string) =>
  naMinhaConta((tx) => tx.reservaTurma.findMany({ where: { clienteId } }));

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinhaConta(async (tx) => {
    await tx.conta.create({
      data: {
        id: conta,
        nome: 'Academia Força',
        status: 'ativa',
        plano: 'pro',
        licenca: 'fitness',
        segmento: 'academia',
      },
    });
    const u = await tx.unidade.create({
      data: { nome: 'Centro', diasTrabalho: [0, 1, 2, 3, 4, 5, 6] },
    });
    unidadeId = u.id;
    instancia = instanciaDaUnidade(u.id);
    await tx.botConexao.create({ data: { unidadeId, instancia, status: 'conectado' } });
    const menu = menuBotPadrao(vocabulario('academia'));
    menu.menu.opcoes = [
      { id: 'aulas', rotulo: 'Aulas', resposta: '', acao: 'ver_aulas', submenu: null },
      ...menu.menu.opcoes.slice(0, 3),
    ];
    await tx.botMenu.create({
      data: { status: 'publicado', menu: json(menu), publicadoEm: agora },
    });
    // Terça e quinta, 18h, uma vaga; terça às 8h já passou.
    const t = await tx.turma.create({
      data: {
        unidadeId,
        nome: 'Funcional',
        diasSemana: [2, 4],
        horaInicio: '18:00',
        duracaoMin: 60,
        vagas: 1,
      },
    });
    funcional = t.id;
    await tx.turma.create({
      data: {
        unidadeId,
        nome: 'Yoga',
        diasSemana: [2],
        horaInicio: '08:00',
        duracaoMin: 60,
        vagas: 10,
      },
    });
    const plano = await tx.itemClube.create({
      data: { unidadeId, tipo: 'acesso', nome: 'Livre', valor: 9900 },
    });
    for (const [telefone, vencimento, status] of [
      [ALUNA, '2026-12-20', 'ativa'],
      [OUTRA, '2026-12-20', 'ativa'],
      [VENCIDO, '2026-10-01', 'vencida'],
    ] as const) {
      const c = await tx.cliente.create({ data: { nome: 'Ana Aluna', telefone } });
      clientes[telefone] = c.id;
      await tx.adesaoClube.create({
        data: {
          clienteId: c.id,
          itemClubeId: plano.id,
          status,
          inicio: dia('2026-09-01'),
          vencimento: dia(vencimento),
        },
      });
    }
  });
});

afterAll(async () => {
  await naMinhaConta((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('aulas pela conversa', () => {
  it('reserva: dia, aula e pronto; a aula que já passou não aparece', async () => {
    await fala(ALUNA, 'oi');
    const dias = await fala(ALUNA, '1');
    expect(dias).toContain('1. Hoje (ter, 01/12)\n2. Quinta, 03/12\n3. Terça, 08/12');
    const aulas = await fala(ALUNA, '1');
    expect(aulas).toContain('1. 18:00 · Funcional (1 vaga)');
    expect(aulas).not.toContain('Yoga');
    expect(await fala(ALUNA, '1')).toContain('Vaga reservada! ✅\nFuncional, Hoje (ter, 01/12)');
    expect(await reservas(clientes[ALUNA]!)).toMatchObject([
      { turmaId: funcional, status: 'reservada', origem: 'bot' },
    ]);
  });

  it('lotada não reserva, volta aos dias; 0 sobe um nível e depois vai ao menu', async () => {
    await fala(OUTRA, 'oi');
    await fala(OUTRA, '1');
    expect(await fala(OUTRA, '1')).toContain('(lotada)');
    const r = await fala(OUTRA, '1');
    expect(r).toContain('A turma está lotada neste dia.');
    expect(r).toContain('Para qual dia');
    await fala(OUTRA, '2');
    expect(await fala(OUTRA, '0')).toContain('Para qual dia');
    expect(await fala(OUTRA, '0')).toContain('1. Aulas');
    expect(await reservas(clientes[OUTRA]!)).toEqual([]);
  });

  it('quem tem vaga cancela pela mesma lista, e a vaga volta', async () => {
    await fala(ALUNA, 'menu');
    expect(await fala(ALUNA, '1')).toContain(
      'Suas vagas:\n• Funcional, Hoje (ter, 01/12), às 18:00',
    );
    await fala(ALUNA, '1');
    expect(await fala(ALUNA, '1')).toContain('1. Cancelar a vaga\n2. Manter');
    expect(await fala(ALUNA, 'cancelar')).toContain('Vaga cancelada.');
    expect((await reservas(clientes[ALUNA]!))[0]!.status).toBe('cancelada');
  });

  it('plano vencido: vê a grade e o motivo, sem reservar', async () => {
    await fala(VENCIDO, 'oi');
    const r = await fala(VENCIDO, '1');
    expect(r).toContain('• Funcional: Ter, Qui, às 18:00');
    expect(r).toContain('a sua mensalidade está vencida');
    expect(await reservas(clientes[VENCIDO]!)).toEqual([]);
  });

  it('duas respostas que não servem voltam ao menu; palavra-chave sai da lista', async () => {
    await fala(OUTRA, 'menu');
    await fala(OUTRA, '1');
    expect(await fala(OUTRA, '99')).toContain('Não entendi');
    expect(await fala(OUTRA, '99')).toContain('1. Aulas');
    await fala(OUTRA, '1');
    const r = await fala(OUTRA, 'atendente');
    expect(r).not.toContain('Não entendi');
  });

  it('dois alunos ao mesmo tempo na última vaga: só um fica com ela', async () => {
    const tentar = (clienteId: string) =>
      naMinhaConta((tx) =>
        reservarVagaNaTurma(
          tx,
          { turmaId: funcional, clienteId, dia: '2026-12-03' },
          'link',
          null,
          agora,
        ),
      );
    const r = await Promise.allSettled([tentar(clientes[ALUNA]!), tentar(clientes[OUTRA]!)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('o simulador do painel mostra o caminho e não grava', async () => {
    const antes = await naMinhaConta((tx) => tx.reservaTurma.count());
    const d = { unidadeId, clienteId: '', agora, simulacao: true };
    const r = await naMinhaConta(async (tx) => {
      const a = await passoDasAulas(tx, null, '', d);
      const b = await passoDasAulas(tx, a.aulas, '1', d);
      return passoDasAulas(tx, b.aulas, '1', d);
    });
    expect(r.respostas[0]).toContain('Vaga reservada!');
    expect(await naMinhaConta((tx) => tx.reservaTurma.count())).toBe(antes);
  });
});
