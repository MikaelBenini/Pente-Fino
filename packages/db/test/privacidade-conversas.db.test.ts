// Privacidade das conversas (ADR 0029): contato pessoal, prazo de guarda e quem escreve sem virar
// cliente.
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { EventoWhatsapp } from '@pente-fino/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apagarConversasVencidas,
  atenderMensagem,
  criarPrisma,
  instanciaDaUnidade,
  naConta,
  prazosDaCopia,
  prepararEnvio,
  registrarMensagemPropria,
  type Prisma,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
let unidadeId = '';
let outraUnidade = '';
let etiquetaId = '';
// Terça, 01/12/2026, 10:00 em São Paulo.
const agora = new Date('2026-12-01T13:00:00Z');
const antes = (h: number) => new Date(agora.getTime() - h * 3_600_000);
const fone = () => `55119${randomInt(10_000_000, 99_999_999)}`;
const na = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const chega = (texto: string, telefone: string, quando = agora) =>
  atenderMensagem(
    prisma,
    {
      tipo: 'mensagem',
      instancia: instanciaDaUnidade(unidadeId),
      idExterno: randomUUID(),
      telefone,
      nome: 'Tia Lúcia',
      texto,
      recebidaEm: quando.toISOString(),
    } satisfies Extract<EventoWhatsapp, { tipo: 'mensagem' }>,
    { appUrl: 'http://app.teste', agora: quando },
  );
const propria = (telefone: string) =>
  registrarMensagemPropria(prisma, {
    tipo: 'propria',
    instancia: instanciaDaUnidade(unidadeId),
    idExterno: randomUUID(),
    telefone,
    texto: 'Já estou indo',
    recebidaEm: agora.toISOString(),
  });
const escolher = (data: Prisma.UnidadeUncheckedUpdateInput) =>
  na((tx) => tx.unidade.update({ where: { id: unidadeId }, data }));
const mensagensDe = (telefone: string) =>
  na((tx) => tx.mensagem.findMany({ where: { telefone }, orderBy: { criadoEm: 'asc' } }));
const sessaoDe = (telefone: string) =>
  na((tx) => tx.botSessao.findFirst({ where: { unidadeId, telefone } }));
const clienteDe = (telefone: string) => na((tx) => tx.cliente.findFirst({ where: { telefone } }));
/** Conversa pronta no banco: uma mensagem e a sessão, com a idade em horas. */
async function conversa(
  horas: number,
  extra: { unidade?: string; telefone?: string; comEquipe?: boolean } = {},
) {
  const telefone = extra.telefone ?? fone();
  const unidade = extra.unidade ?? unidadeId;
  await na(async (tx) => {
    await tx.mensagem.create({
      data: {
        unidadeId: unidade,
        telefone,
        direcao: 'entrada',
        texto: 'conversa antiga',
        status: 'recebida',
        criadoEm: antes(horas),
      },
    });
    const s = await tx.botSessao.create({
      data: {
        unidadeId: unidade,
        telefone,
        sessao: { caminho: [], ultimaEm: antes(horas).toISOString(), comAtendente: false },
        ...(extra.comEquipe ? { atendenteDesde: antes(horas) } : {}),
      },
    });
    // O horário da última mudança é do Prisma: aqui precisa ser o da conversa.
    await tx.$executeRaw`UPDATE bot_sessao SET atualizado_em = ${antes(horas)} WHERE id = ${s.id}::uuid`;
  });
  return telefone;
}
const sobrou = async (telefone: string) => ({
  mensagens: (await mensagensDe(telefone)).length,
  sessoes: await na((tx) => tx.botSessao.count({ where: { telefone } })),
});
const TUDO = { mensagens: 1, sessoes: 1 };
const NADA = { mensagens: 0, sessoes: 0 };

beforeAll(async () => {
  prisma = criarPrisma();
  await na(async (tx) => {
    await tx.conta.create({ data: { id: conta, nome: 'Navalha', status: 'ativa', plano: 'pro' } });
    etiquetaId = (await tx.etiqueta.create({ data: { nome: 'Pessoal' } })).id;
    const u = await tx.unidade.create({ data: { nome: 'Centro' } });
    unidadeId = u.id;
    outraUnidade = (await tx.unidade.create({ data: { nome: 'Bairro' } })).id;
    await tx.botConexao.create({
      data: { unidadeId, instancia: instanciaDaUnidade(u.id), status: 'conectado' },
    });
  });
});
beforeEach(() =>
  escolher({
    botEtiquetaId: null,
    botEtiquetaModo: 'so',
    conversasDias: 90,
    botSalvarContatos: true,
  }),
);
afterAll(async () => {
  await na((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('todos, menos quem tem a etiqueta', () => {
  it('contato pessoal: o bot não responde e nada é guardado, nem o que o dono escreve', async () => {
    const telefone = fone();
    await na(async (tx) => {
      const c = await tx.cliente.create({ data: { nome: 'Tia Lúcia', telefone } });
      await tx.clienteEtiqueta.create({ data: { clienteId: c.id, etiquetaId } });
    });
    await escolher({ botEtiquetaId: etiquetaId, botEtiquetaModo: 'exceto' });
    expect(await chega('Vem almoçar?', telefone)).toEqual({ tipo: 'sem_etiqueta' });
    expect(await propria(telefone)).toBe('sem_etiqueta');
    expect(await sobrou(telefone)).toEqual(NADA);
    // SAIR vale para todos.
    expect(await chega('SAIR', telefone)).toMatchObject({
      tipo: 'respondida',
      consentimento: false,
    });
  });

  it('quem não tem a etiqueta, cadastrado ou não, é atendido e guardado', async () => {
    await escolher({ botEtiquetaId: etiquetaId, botEtiquetaModo: 'exceto' });
    const novo = fone();
    expect((await chega('oi', novo)).tipo).toBe('respondida');
    expect(await clienteDe(novo)).not.toBeNull();
    expect((await sobrou(novo)).mensagens).toBeGreaterThan(1);
  });
});

describe('prazo de guarda', () => {
  it('90 dias (padrão): a rotina do prazo menor não apaga nada', async () => {
    const t = await conversa(60 * 24);
    expect(await apagarConversasVencidas(prisma, conta, { agora })).toEqual({
      mensagens: 0,
      conversas: 0,
    });
    expect(await sobrou(t)).toEqual(TUDO);
  });

  it('7 dias: sai o que passou do prazo, fica o resto e a outra unidade não é tocada', async () => {
    await escolher({ conversasDias: 7 });
    const velha = await conversa(8 * 24);
    const nova = await conversa(6 * 24);
    const deFora = await conversa(8 * 24, { unidade: outraUnidade });
    // Lote de 1: passa por todos os lotes.
    await apagarConversasVencidas(prisma, conta, { agora, lote: 1 });
    expect(await sobrou(velha)).toEqual(NADA);
    expect(await sobrou(nova)).toEqual(TUDO);
    expect(await sobrou(deFora)).toEqual(TUDO);
  });

  it('não guardar: sai uma hora depois de parar; com a equipe, em até 24 horas', async () => {
    await escolher({ conversasDias: 0 });
    const emCurso = await conversa(0.5);
    const parada = await conversa(1.5);
    const comEquipe = await conversa(3, { comEquipe: true });
    const equipeVelha = await conversa(25, { comEquipe: true });
    await apagarConversasVencidas(prisma, conta, { agora });
    expect(await sobrou(emCurso)).toEqual(TUDO);
    expect(await sobrou(parada)).toEqual(NADA);
    expect(await sobrou(comEquipe)).toEqual(TUDO);
    expect(await sobrou(equipeVelha)).toEqual(NADA);
  });

  it('a conversa da equipe com o assistente do negócio não é apagada', async () => {
    await escolher({ conversasDias: 0 });
    const telefone = fone();
    await na(async (tx) => {
      const usuario = await tx.usuario.create({
        data: { nome: 'Rafael', email: `rafael-${conta}@teste.dev` },
      });
      await tx.assistenteEquipe.create({ data: { usuarioId: usuario.id, unidadeId, telefone } });
    });
    await conversa(5, { telefone });
    await apagarConversasVencidas(prisma, conta, { agora });
    expect(await sobrou(telefone)).toEqual(TUDO);
  });

  it('não guardar: lembrete e outros avisos automáticos não saem; a resposta do bot sai', async () => {
    const telefone = fone();
    await chega('oi', telefone);
    const aviso = () =>
      na(
        async (tx) =>
          (
            await tx.mensagem.create({
              data: {
                unidadeId,
                telefone,
                direcao: 'saida',
                texto: `Lembrete ${randomUUID()}`,
                status: 'pendente',
                automacao: 'lembrete',
              },
            })
          ).id,
      );
    await escolher({ conversasDias: 0 });
    const id = await aviso();
    await prepararEnvio(prisma, conta, id, agora);
    const m = await na((tx) => tx.mensagem.findUniqueOrThrow({ where: { id } }));
    expect(m.status).not.toBe('pendente');
    expect(m.erro).toContain('não guarda conversas');
    const r = await chega('menu', telefone);
    expect(r.tipo === 'respondida' && r.saidas.length).toBeGreaterThan(0);
  });

  it('a cópia da Evolution segue o prazo da unidade; com etiqueta, um dia', async () => {
    const instancia = instanciaDaUnidade(unidadeId);
    expect(await prazosDaCopia(prisma, conta)).toEqual([]);
    await escolher({ conversasDias: 30 });
    expect(await prazosDaCopia(prisma, conta)).toEqual([{ instancia, horas: 720 }]);
    await escolher({ conversasDias: 0 });
    expect(await prazosDaCopia(prisma, conta)).toEqual([{ instancia, horas: 24 }]);
    await escolher({ conversasDias: 90, botEtiquetaId: etiquetaId });
    expect(await prazosDaCopia(prisma, conta)).toEqual([{ instancia, horas: 24 }]);
  });
});

describe('não cadastrar quem escreve', () => {
  it('a conversa anda, aparece com o nome, e ninguém entra em Clientes', async () => {
    await escolher({ botSalvarContatos: false });
    const telefone = fone();
    for (const texto of ['oi', '1', 'menu']) {
      const r = await chega(texto, telefone);
      expect(r).toMatchObject({ tipo: 'respondida', clienteId: '', clienteNovo: false });
    }
    expect(await clienteDe(telefone)).toBeNull();
    expect(await sessaoDe(telefone)).toMatchObject({ clienteId: null, contatoNome: 'Tia Lúcia' });
    const ms = await mensagensDe(telefone);
    expect(ms.filter((m) => m.direcao === 'entrada')).toHaveLength(3);
    expect(ms.every((m) => m.clienteId === null)).toBe(true);
  });

  it('SAIR fica gravado: o contato entra em Clientes com a recusa', async () => {
    await escolher({ botSalvarContatos: false });
    const telefone = fone();
    await chega('SAIR', telefone);
    expect(await clienteDe(telefone)).toMatchObject({ consentimentoMsg: false });
  });

  it('quem já está em Clientes continua', async () => {
    await escolher({ botSalvarContatos: false });
    const telefone = fone();
    await na((tx) => tx.cliente.create({ data: { nome: 'Maria', telefone } }));
    await chega('oi', telefone);
    expect((await clienteDe(telefone))?.nome).toBe('Maria');
  });
});

it('o banco recusa prazo e modo fora da lista', async () => {
  await expect(escolher({ conversasDias: 15 })).rejects.toThrow();
  await expect(escolher({ botEtiquetaModo: 'outro' })).rejects.toThrow();
});
