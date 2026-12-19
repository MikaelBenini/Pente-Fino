// Bot do WhatsApp no banco: mensagem recebida → cliente, sessão, consentimento e respostas.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { MENSAGENS_BOT_PADRAO, type EventoWhatsapp, LINHA_PRINCIPAL } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  atenderMensagem,
  conexaoDaInstancia,
  criarPrisma,
  instanciaDaUnidade,
  naConta,
  prepararEnvio,
  registrarEnvio,
  registrarEstadoConexao,
  devolverConversasParadas,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
const outraConta = randomUUID();
let unidadeId = '';
let instancia = '';
const APP = 'http://app.teste';
const agora = new Date('2026-11-04T17:00:00Z');

const naMinhaConta = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

let seq = 0;
const evento = (
  texto: string,
  telefone = '5511988880001',
  extra: Partial<Extract<EventoWhatsapp, { tipo: 'mensagem' }>> = {},
): Extract<EventoWhatsapp, { tipo: 'mensagem' }> => ({
  tipo: 'mensagem',
  instancia,
  idExterno: `id-${++seq}-${randomUUID()}`,
  telefone,
  nome: 'Pedro Zap',
  texto,
  recebidaEm: agora.toISOString(),
  ...extra,
});

const textos = async (ids: string[]) =>
  naMinhaConta(async (tx) => {
    const ms = await tx.mensagem.findMany({ where: { id: { in: ids } } });
    return ids.map((id) => ms.find((m) => m.id === id)!.texto);
  });

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinhaConta(async (tx) => {
    // Pro: o bot responde (no Agenda e no Básico, só com as Automações).
    await tx.conta.create({
      data: { id: conta, nome: 'Barbearia Navalha', status: 'ativa', plano: 'pro' },
    });
    const u = await tx.unidade.create({ data: { nome: 'Barbearia Centro', endereco: 'Rua A, 1' } });
    unidadeId = u.id;
    instancia = instanciaDaUnidade(u.id);
    await tx.botConexao.create({
      data: { unidadeId, instancia, status: 'conectado', numero: '5511900000000' },
    });
    await tx.cliente.create({
      data: { nome: 'Maria Souza', telefone: '5511977770002', consentimentoMsg: false },
    });
  });
  await naConta(prisma, outraConta, async (tx) => {
    await tx.conta.create({ data: { id: outraConta, nome: 'Outra', status: 'ativa' } });
    const u = await tx.unidade.create({ data: { nome: 'Outra unidade' } });
    await tx.botConexao.create({ data: { unidadeId: u.id, instancia: instanciaDaUnidade(u.id) } });
  });
});

afterAll(async () => {
  await prisma.$transaction(async (tx) => {
    for (const id of [conta, outraConta]) {
      await tx.$queryRaw`SELECT set_config('app.conta_id', ${id}, true)`;
      await tx.conta.deleteMany({ where: { id } });
    }
  });
  await prisma.$disconnect();
});

describe('conexaoDaInstancia', () => {
  it('acha a conta e a unidade só pela instância', async () => {
    expect(await conexaoDaInstancia(prisma, instancia)).toMatchObject({
      contaId: conta,
      unidadeId,
      instancia,
      unidadePrincipalId: unidadeId,
      linha: LINHA_PRINCIPAL,
    });
  });

  it('instância desconhecida não acha nada, e sem declarar nada nenhuma linha aparece', async () => {
    expect(await conexaoDaInstancia(prisma, 'pf-nao-existe')).toBeNull();
    expect(await prisma.botConexao.count()).toBe(0);
  });
});

describe('atenderMensagem', () => {
  it('número novo vira cliente com origem "bot", recebe o menu e o convite para avisos', async () => {
    const r = await atenderMensagem(prisma, evento('oi'), { appUrl: APP, agora });
    expect(r.tipo).toBe('respondida');
    if (r.tipo !== 'respondida') return;
    expect(r.clienteNovo).toBe(true);
    const cliente = await naMinhaConta((tx) =>
      tx.cliente.findUnique({ where: { id: r.clienteId } }),
    );
    expect(cliente).toMatchObject({
      nome: 'Pedro Zap',
      telefone: '5511988880001',
      origemLead: 'bot',
      unidadeOrigemId: unidadeId,
      consentimentoEm: null,
    });
    const t = await textos(r.saidas);
    expect(t[0]).toContain('Aqui é a Barbearia Navalha'); // o nome da barbearia, não o da unidade
    expect(t[0]).not.toContain('Pedro'); // número novo não é cumprimentado pelo nome
    expect(t.some((x) => x.includes('1. '))).toBe(true);
    expect(t.at(-1)).toBe(MENSAGENS_BOT_PADRAO.convite_avisos);
  });

  it('a sessão continua: responder com número segue o menu, sem repetir o convite', async () => {
    const r = await atenderMensagem(prisma, evento('3'), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    const t = await textos(r.saidas);
    expect(t.join('\n')).toContain('Rua A, 1');
    expect(t).not.toContain(MENSAGENS_BOT_PADRAO.convite_avisos);
  });

  it('a mesma mensagem entregue de novo é descartada', async () => {
    const e = evento('preço');
    expect((await atenderMensagem(prisma, e, { appUrl: APP, agora })).tipo).toBe('respondida');
    expect(await atenderMensagem(prisma, e, { appUrl: APP, agora })).toEqual({ tipo: 'repetida' });
    const recebidas = await naMinhaConta((tx) =>
      tx.mensagem.count({ where: { idExterno: e.idExterno } }),
    );
    expect(recebidas).toBe(1);
  });

  it('RECEBER grava o aceite com data; SAIR desliga', async () => {
    const r1 = await atenderMensagem(prisma, evento('RECEBER'), { appUrl: APP, agora });
    if (r1.tipo !== 'respondida') throw new Error(r1.tipo);
    expect(r1.consentimento).toBe(true);
    let c = await naMinhaConta((tx) => tx.cliente.findUnique({ where: { id: r1.clienteId } }));
    expect(c).toMatchObject({ consentimentoMsg: true, consentimentoEm: agora });

    const depois = new Date(agora.getTime() + 60_000);
    await atenderMensagem(prisma, evento('sair'), { appUrl: APP, agora: depois });
    c = await naMinhaConta((tx) => tx.cliente.findUnique({ where: { id: r1.clienteId } }));
    expect(c).toMatchObject({ consentimentoMsg: false, consentimentoEm: depois });
  });

  it('cliente cadastrado é reconhecido (mesmo sem o nono dígito) e cumprimentado pelo nome', async () => {
    const r = await atenderMensagem(prisma, evento('olá', '551177770002'), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    expect(r.clienteNovo).toBe(false);
    const t = await textos(r.saidas);
    expect(t[0]).toContain('Maria');
    // Ainda não escolheu e é a primeira conversa: recebe o convite.
    expect(t.at(-1)).toBe(MENSAGENS_BOT_PADRAO.convite_avisos);
    const clientes = await naMinhaConta((tx) =>
      tx.cliente.count({ where: { telefone: { contains: '77770002' } } }),
    );
    expect(clientes).toBe(1);
  });

  it('instância sem conexão cadastrada não responde', async () => {
    const r = await atenderMensagem(
      prisma,
      { ...evento('oi'), instancia: 'pf-desconhecida' },
      { appUrl: APP, agora },
    );
    expect(r).toEqual({ tipo: 'sem_conexao' });
  });
});

// Horário fixo de dia: de madrugada (22h às 7h) a automática fica segurada e o teste mudaria
// conforme a hora em que o CI roda (falhou às 6h38 em 23/11/2026).
const MEIO_DIA = new Date('2026-11-24T15:00:00Z');

describe('vários números na unidade (ADR 0042)', () => {
  it('o adicional tem a própria conversa e responde pelo próprio número', async () => {
    const extra = `pf-n-teste-${randomUUID()}`;
    const adicional = await naMinhaConta((tx) =>
      tx.botConexao.create({
        data: {
          unidadeId,
          instancia: extra,
          nome: 'Vendas',
          status: 'conectado',
          numero: '5511900000001',
        },
      }),
    );
    // O primeiro número da unidade já é o principal: o segundo não toma o lugar dele.
    expect(adicional.unidadePrincipalId).toBeNull();
    expect(await conexaoDaInstancia(prisma, extra)).toMatchObject({ linha: adicional.id });

    const telefone = '5511988880077';
    const noPrincipal = await atenderMensagem(prisma, evento('oi', telefone), {
      appUrl: APP,
      agora,
    });
    const noAdicional = await atenderMensagem(
      prisma,
      { ...evento('oi', telefone), instancia: extra },
      { appUrl: APP, agora },
    );
    if (noPrincipal.tipo !== 'respondida' || noAdicional.tipo !== 'respondida')
      throw new Error('sem resposta');
    expect(noPrincipal.linha).toBe(LINHA_PRINCIPAL);
    expect(noAdicional).toMatchObject({ instancia: extra, linha: adicional.id });

    // Mesmo cliente, dois números: duas conversas, cada mensagem na sua linha.
    const { sessoes, linhas } = await naMinhaConta(async (tx) => ({
      sessoes: await tx.botSessao.findMany({
        where: { unidadeId, telefone },
        select: { linha: true },
        orderBy: { linha: 'asc' },
      }),
      linhas: await tx.mensagem.findMany({
        where: { id: { in: noAdicional.saidas } },
        select: { linha: true },
      }),
    }));
    expect(sessoes.map((x) => x.linha)).toEqual([LINHA_PRINCIPAL, adicional.id]);
    expect(linhas.every((m) => m.linha === adicional.id)).toBe(true);

    // A resposta sai pela instância do adicional, não pela do principal.
    expect(await prepararEnvio(prisma, conta, noAdicional.saidas[0]!, MEIO_DIA)).toMatchObject({
      tipo: 'enviar',
      instancia: extra,
      telefone,
    });
    expect(await prepararEnvio(prisma, conta, noPrincipal.saidas[0]!, MEIO_DIA)).toMatchObject({
      tipo: 'enviar',
      instancia,
    });
    await naMinhaConta((tx) => tx.botConexao.delete({ where: { id: adicional.id } }));
  });
});

describe('envio', () => {
  it('prepara a resposta pendente e marca enviada', async () => {
    const r = await atenderMensagem(prisma, evento('oi', '5511988880009'), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    const id = r.saidas[0]!;
    expect(await prepararEnvio(prisma, conta, id, MEIO_DIA)).toMatchObject({
      tipo: 'enviar',
      instancia,
      telefone: '5511988880009',
    });
    await registrarEnvio(prisma, conta, id, { ok: true, idExterno: 'W1' });
    expect(await prepararEnvio(prisma, conta, id, MEIO_DIA)).toEqual({ tipo: 'pular' });
    const m = await naMinhaConta((tx) => tx.mensagem.findUnique({ where: { id } }));
    expect(m).toMatchObject({ status: 'enviada', idExterno: 'W1' });
    expect(m?.enviadaEm).toBeInstanceOf(Date);
  });

  it('nunca envia para quem não falou com a barbearia', async () => {
    const id = await naMinhaConta(async (tx) => {
      const m = await tx.mensagem.create({
        data: {
          unidadeId,
          telefone: '5511966660000',
          direcao: 'saida',
          texto: 'promoção!',
          status: 'pendente',
        },
      });
      return m.id;
    });
    expect(await prepararEnvio(prisma, conta, id)).toEqual({ tipo: 'pular' });
    const m = await naMinhaConta((tx) => tx.mensagem.findUnique({ where: { id } }));
    expect(m).toMatchObject({ status: 'descartada' });
    expect(m?.erro).toMatch(/nunca falou/);
  });

  it('outra conta não prepara a mensagem desta', async () => {
    const r = await atenderMensagem(prisma, evento('oi'), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    expect(await prepararEnvio(prisma, outraConta, r.saidas[0]!)).toEqual({ tipo: 'pular' });
  });
});

describe('registrarEstadoConexao', () => {
  it('cair sozinha marca a hora; reconectar limpa; "conectando" no meio não derruba', async () => {
    await naMinhaConta(async (tx) => {
      let c = await registrarEstadoConexao(
        tx,
        unidadeId,
        { status: 'aguardando_qr', numero: null },
        agora,
      );
      expect(c).toMatchObject({ status: 'conectado', caiuEm: null });
      c = await registrarEstadoConexao(
        tx,
        unidadeId,
        { status: 'desconectado', numero: null },
        agora,
      );
      expect(c).toMatchObject({ status: 'desconectado', caiuEm: agora, numero: '5511900000000' });
      c = await registrarEstadoConexao(tx, unidadeId, {
        status: 'conectado',
        numero: '5511900000001',
      });
      expect(c).toMatchObject({ status: 'conectado', caiuEm: null, numero: '5511900000001' });
    });
  });

  it('com a conexão caída, as respostas não saem', async () => {
    const r = await atenderMensagem(prisma, evento('oi', '5511988880010'), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    await naMinhaConta((tx) =>
      registrarEstadoConexao(tx, unidadeId, { status: 'desconectado', numero: null }),
    );
    expect(await prepararEnvio(prisma, conta, r.saidas[0]!)).toEqual({ tipo: 'pular' });
    await naMinhaConta((tx) =>
      registrarEstadoConexao(tx, unidadeId, { status: 'conectado', numero: null }),
    );
  });
});

describe('pedido de atendente', () => {
  it('entra na fila das Conversas com o cliente; mensagem nova fica quieta e mantém a hora', async () => {
    const tel = '5511988880077';
    await atenderMensagem(prisma, evento('oi', tel), { appUrl: APP, agora });
    const r = await atenderMensagem(prisma, evento('atendente', tel), { appUrl: APP, agora });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    expect(r.acao).toBe('falar_com_atendente');
    const sessao = () =>
      naMinhaConta((tx) =>
        tx.botSessao.findUnique({
          where: { unidadeId_linha_telefone: { linha: LINHA_PRINCIPAL, unidadeId, telefone: tel } },
        }),
      );
    expect(await sessao()).toMatchObject({ clienteId: r.clienteId, atendenteDesde: agora });

    const depois = new Date(agora.getTime() + 60_000);
    const quieto = await atenderMensagem(prisma, evento('alô?', tel), {
      appUrl: APP,
      agora: depois,
    });
    if (quieto.tipo !== 'respondida') throw new Error(quieto.tipo);
    expect(quieto.saidas).toEqual([]);
    expect((await sessao())?.atendenteDesde).toEqual(agora);
  });
});

// Testes da conta de QA (05/12/2026): o envio falhava com a sessão caída e o painel seguia
// "conectado". A falha de conexão marca o número como desconectado; outra falha, não.
describe('falha de envio por conexão', () => {
  it('marca o número como desconectado só quando a sessão caiu', async () => {
    const [a, b] = await naMinhaConta((tx) =>
      Promise.all(
        ['um', 'dois'].map(async (texto) => {
          const m = await tx.mensagem.create({
            data: {
              unidadeId,
              telefone: '5511988880077',
              direcao: 'saida',
              texto,
              status: 'pendente',
            },
          });
          return m.id;
        }),
      ),
    );
    const status = () =>
      naMinhaConta((tx) => tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } }));
    await registrarEnvio(prisma, conta, a!, { ok: false, erro: 'POST x → 400: número inválido' });
    expect((await status())?.status).toBe('conectado');
    await registrarEnvio(prisma, conta, b!, {
      ok: false,
      erro: 'POST /message/sendText → 500: Connection Closed',
    });
    const c = await status();
    expect(c).toMatchObject({ status: 'desconectado' });
    expect(c?.caiuEm).toBeInstanceOf(Date);
    // Volta como estava para os outros testes.
    await naMinhaConta((tx) =>
      tx.botConexao.update({
        where: { unidadePrincipalId: unidadeId },
        data: { status: 'conectado', caiuEm: null },
      }),
    );
  });
});

describe('foto do item (07/12/2026)', () => {
  it('pergunta do item manda a foto depois do preço; desligado, só o texto', async () => {
    const fotoId = randomUUID();
    await naMinhaConta(async (tx) => {
      // O teste anterior derruba a conexão; com ela caída, o bot não responde.
      await registrarEstadoConexao(tx, unidadeId, { status: 'conectado', numero: null });
      const s = await tx.servico.create({
        data: { nome: 'Progressiva', duracaoMin: 90, unidadeIds: [unidadeId], fotoId },
      });
      await tx.precoServico.create({
        data: { servicoId: s.id, unidadeId, valor: 15000, vigenciaInicio: new Date('2026-01-01') },
      });
    });
    const fotosDe = async (ids: string[]) =>
      naMinhaConta((tx) =>
        tx.mensagem.findMany({ where: { id: { in: ids } }, orderBy: { criadoEm: 'asc' } }),
      );

    const r = await atenderMensagem(prisma, evento('tem foto da progressiva?', '5511988880091'), {
      appUrl: APP,
      agora,
    });
    if (r.tipo !== 'respondida') throw new Error(r.tipo);
    const ms = await fotosDe(r.saidas);
    const comFoto = ms.filter((m) => m.fotoId);
    expect(comFoto).toHaveLength(1);
    expect(ms.some((m) => m.texto.includes('Progressiva custa R$ 150,00'))).toBe(true);

    await naMinhaConta((tx) =>
      tx.conta.update({ where: { id: conta }, data: { botFotos: false } }),
    );
    const r2 = await atenderMensagem(
      prisma,
      evento('quanto custa a progressiva?', '5511988880092'),
      { appUrl: APP, agora },
    );
    if (r2.tipo !== 'respondida') throw new Error(r2.tipo);
    const ms2 = await fotosDe(r2.saidas);
    expect(ms2.some((m) => m.fotoId)).toBe(false);
    expect(ms2.some((m) => m.texto.includes('Progressiva custa'))).toBe(true);
    await naMinhaConta((tx) => tx.conta.update({ where: { id: conta }, data: { botFotos: true } }));
  });
});

describe('blocos do fluxo (ADR 0025, etapa 3)', () => {
  it('PDF sai na fila depois do texto; a resposta guardada vai para a ficha e as anotações', async () => {
    const pdfId = randomUUID();
    const tel = '5511988880093';
    const menu = {
      menu: {
        texto: 'Como posso ajudar?',
        opcoes: [
          {
            id: 'cardapio',
            rotulo: 'Cardápio',
            resposta: 'Segue:',
            acao: null,
            submenu: null,
            anexo: { id: pdfId, tipo: 'pdf', nome: 'Cardápio.pdf' },
          },
          {
            id: 'email',
            rotulo: 'E-mail',
            resposta: 'Qual o seu e-mail?',
            acao: null,
            submenu: null,
            guardar: 'email',
          },
        ],
      },
      palavrasChave: [],
    };
    const menuId = await naMinhaConta(async (tx) => {
      await registrarEstadoConexao(tx, unidadeId, { status: 'conectado', numero: null });
      return (await tx.botMenu.create({ data: { unidadeId, status: 'publicado', menu } })).id;
    });
    try {
      const falar = async (texto: string) => {
        const r = await atenderMensagem(prisma, evento(texto, tel), { appUrl: APP, agora });
        if (r.tipo !== 'respondida') throw new Error(r.tipo);
        return naMinhaConta(async (tx) => {
          const ms = await tx.mensagem.findMany({ where: { id: { in: r.saidas } } });
          return r.saidas.map((id) => ms.find((m) => m.id === id)!);
        });
      };
      await falar('oi');
      const c = await falar('1');
      expect(c.map((m) => [m.texto, m.fotoId, m.arquivoNome])).toEqual([
        ['Segue:', null, null],
        ['📄 Cardápio.pdf', pdfId, 'Cardápio.pdf'],
        ['Digite 0 para ver o menu.', null, null],
      ]);

      await falar('0');
      expect((await falar('2')).map((m) => m.texto)).toEqual(['Qual o seu e-mail?']);
      await falar('é pedro@zap.com.br');
      const ficha = await naMinhaConta((tx) =>
        tx.cliente.findFirstOrThrow({ where: { telefone: tel }, include: { notas: true } }),
      );
      expect(ficha.email).toBe('pedro@zap.com.br');
      expect(ficha.notas.map((n) => n.texto)).toEqual([
        'E-mail: pedro@zap.com.br (respondeu no WhatsApp)',
      ]);
    } finally {
      await naMinhaConta((tx) => tx.botMenu.delete({ where: { id: menuId } }));
    }
  });
});

describe('conversa parada volta ao bot (08/12/2026)', () => {
  it('assumida e parada no tempo da conta volta sem mensagem; esperando e recente ficam', async () => {
    const h = (min: number) => new Date(agora.getTime() - min * 60_000);
    const sessao = (min: number) => ({
      caminho: [],
      comAtendente: true,
      erros: 0,
      ultimaEm: h(min).toISOString(),
    });
    const ids = await naMinhaConta(async (tx) => {
      await tx.conta.update({ where: { id: conta }, data: { botDevolverMin: 60 } });
      const criar = (telefone: string, min: number, atendenteDesde: Date | null) =>
        tx.botSessao.create({
          data: { unidadeId, telefone, sessao: sessao(min), atendenteDesde },
          select: { id: true },
        });
      return {
        parada: (await criar('5511988880094', 90, null)).id,
        recente: (await criar('5511988880095', 30, null)).id,
        esperando: (await criar('5511988880096', 90, h(90))).id,
      };
    });
    try {
      expect(await devolverConversasParadas(prisma, conta, agora)).toBe(1);
      await naMinhaConta(async (tx) => {
        const ler = async (id: string) =>
          (await tx.botSessao.findUniqueOrThrow({ where: { id } })).sessao as {
            comAtendente: boolean;
          };
        expect((await ler(ids.parada)).comAtendente).toBe(false);
        expect((await ler(ids.recente)).comAtendente).toBe(true);
        expect((await ler(ids.esperando)).comAtendente).toBe(true);
        const ev = await tx.botSessaoEvento.findFirst({
          where: { sessaoId: ids.parada },
          orderBy: { criadoEm: 'desc' },
        });
        expect(ev).toMatchObject({ para: 'bot', origem: 'atendimento_parado' });
        expect(await tx.mensagem.count({ where: { telefone: '5511988880094' } })).toBe(0);
      });
    } finally {
      await naMinhaConta(async (tx) => {
        await tx.botSessao.deleteMany({ where: { id: { in: Object.values(ids) } } });
        await tx.conta.update({ where: { id: conta }, data: { botDevolverMin: 120 } });
      });
    }
  });
});
