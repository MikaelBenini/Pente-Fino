// Agenda Google (ADR 0030): uma passada deixa o calendário da pessoa igual à agenda e traz os
// períodos ocupados, sem mandar nada repetido e sem mexer na agenda de outra pessoa.
import { chaveDaConta, cifrar, criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import { ErroGoogle, ProvedorAgendaGoogleFalso } from '@pente-fino/google-agenda';
import type { TrabalhoNotificacao } from '@pente-fino/shared';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  sincronizarAgenda,
  type DependenciasAgendaGoogle,
  type TrabalhoNaFila,
} from '../src/agenda-google.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const TODO_DIA = [0, 1, 2, 3, 4, 5, 6];
const CHAVE = Buffer.alloc(32, 5);
const conta = randomUUID();
// Meio-dia de amanhã em São Paulo: nada no teste vira de dia.
const agora = new Date(`${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}T15:00:00Z`);
const hora = (n: number) => new Date(agora.getTime() + n * 3_600_000);
let prisma: PrismaClient;
let unidadeId = '';
let clienteId = '';
const pessoas: { usuarioId: string; profissionalId: string; conexaoId: string }[] = [];
let g: ProvedorAgendaGoogleFalso;
let avisos: TrabalhoNotificacao[] = [];
let fila: TrabalhoNaFila[] = [];

const banco = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const passar = (pessoa = 0, quando = agora) => {
  const d: DependenciasAgendaGoogle = {
    prisma,
    provedor: g,
    chavePlataforma: CHAVE,
    avisar: async (n) => avisos.push(...n),
    whatsapp: async (n) => fila.push(...n),
    log: () => undefined,
    agora: quando,
  };
  return sincronizarAgenda(d, conta, pessoas[pessoa]!.conexaoId);
};
const marcar = (inicio: number, pessoa = 0) =>
  banco((tx) =>
    tx.agendamento.create({
      data: {
        unidadeId,
        profissionalId: pessoas[pessoa]!.profissionalId,
        clienteId,
        inicio: hora(inicio),
        fim: hora(inicio + 1),
        observacao: 'segredo da cliente',
      },
    }),
  );
const eventos = () => [...g.calendarios.values()].flatMap((c) => [...c.values()]);
const conexao = (pessoa = 0) =>
  banco((tx) => tx.agendaGoogle.findUniqueOrThrow({ where: { id: pessoas[pessoa]!.conexaoId } }));
const bloqueios = (pessoa = 0) =>
  banco((tx) =>
    tx.bloqueioAgenda.findMany({
      where: { profissionalId: pessoas[pessoa]!.profissionalId },
      orderBy: { inicio: 'asc' },
    }),
  );

beforeAll(async () => {
  prisma = criarPrisma();
  await banco(async (tx) => {
    await tx.conta.create({ data: { id: conta, nome: 'Navalha', status: 'ativa', plano: 'pro' } });
    unidadeId = (await tx.unidade.create({ data: { nome: 'Centro', diasTrabalho: TODO_DIA } })).id;
    clienteId = (await tx.cliente.create({ data: { nome: 'Ana Souza', telefone: '11987654321' } }))
      .id;
    for (const nome of ['Um', 'Dois']) {
      const u = await tx.usuario.create({
        data: {
          nome,
          email: `${nome.toLowerCase()}-${conta}@exemplo.test`,
          senhaHash: 'x',
          papeis: { create: { papel: 'profissional', unidadeId } },
        },
      });
      const p = await tx.profissional.create({
        data: {
          usuarioId: u.id,
          unidadeId,
          dataEntrada: agora,
          horarios: {
            create: TODO_DIA.map((diaSemana) => ({ diaSemana, inicioMin: 480, fimMin: 1260 })),
          },
        },
      });
      pessoas.push({ usuarioId: u.id, profissionalId: p.id, conexaoId: '' });
    }
  });
});

beforeEach(async () => {
  g = new ProvedorAgendaGoogleFalso();
  avisos = [];
  fila = [];
  await banco(async (tx) => {
    await tx.agendaGoogle.deleteMany({});
    await tx.comanda.deleteMany({});
    await tx.agendamento.deleteMany({});
    await tx.bloqueioAgenda.deleteMany({});
    await tx.aviso.deleteMany({});
    await tx.profissional.updateMany({ data: { ativo: true } });
    for (const p of pessoas)
      p.conexaoId = (
        await tx.agendaGoogle.create({
          data: {
            usuarioId: p.usuarioId,
            tokenCifrado: cifrar('renovacao', chaveDaConta(CHAVE, conta, 'google-agenda')),
            podeOcupar: true,
          },
        })
      ).id;
  });
});

afterAll(async () => {
  await banco((tx) => tx.conta.delete({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('horários no Google', () => {
  it('manda só os da pessoa, com o primeiro nome, e nada quando não mudou', async () => {
    const h = await marcar(2);
    await marcar(3, 1);
    expect(await passar()).toBe(true);
    expect(eventos()).toHaveLength(1);
    const e = eventos()[0]!;
    expect(e).toMatchObject({ id: h.id.replaceAll('-', ''), titulo: 'Atendimento · Ana' });
    expect(JSON.stringify(e)).not.toMatch(/Souza|98765|segredo/);
    expect((await conexao()).sincronizadaEm).toEqual(agora);

    g.chamadas = 0;
    await passar();
    expect(g.chamadas).toBe(0);
  });

  it('remarcar muda o mesmo evento; cancelar tira; o que passou fica', async () => {
    const a = await marcar(2);
    const b = await marcar(4);
    const c = await marcar(6);
    await passar();
    await banco(async (tx) => {
      await tx.agendamento.update({
        where: { id: a.id },
        data: { inicio: hora(8), fim: hora(9) },
      });
      await tx.agendamento.update({ where: { id: b.id }, data: { status: 'cancelado' } });
    });
    await passar();
    expect(eventos().map((e) => e.inicio)).toEqual([hora(8), hora(6)]);
    await passar(0, hora(7.5));
    expect(eventos().map((e) => e.id)).toContain(c.id.replaceAll('-', ''));
  });

  it('caiu no meio: repetir não duplica', async () => {
    await marcar(2);
    await passar();
    await banco((tx) => tx.agendaGoogleEvento.deleteMany({}));
    expect(await passar()).toBe(true);
    expect(eventos()).toHaveLength(1);
  });

  it('a pessoa apagou o calendário no Google: a passada seguinte cria outro com tudo', async () => {
    await marcar(2);
    await passar();
    g.calendarios.clear();
    await marcar(4);
    expect(await passar()).toBe(false);
    expect((await conexao()).erro).not.toBeNull();
    expect(await passar()).toBe(true);
    expect(g.calendarios.size).toBe(1);
    expect(eventos()).toHaveLength(2);
    expect((await conexao()).erro).toBeNull();
  });

  it('saiu da equipe: os horários futuros saem do Google', async () => {
    await marcar(2);
    await passar();
    await banco((tx) =>
      tx.profissional.update({ where: { id: pessoas[0]!.profissionalId }, data: { ativo: false } }),
    );
    await passar();
    expect(eventos()).toHaveLength(0);
  });
});

describe('mudança feita no Google', () => {
  /** Um horário com comanda prevista, como o sistema marca, já no calendário. */
  const marcado = async (inicio: number) => {
    const ag = await marcar(inicio);
    await banco((tx) =>
      tx.comanda.create({
        data: {
          unidadeId,
          profissionalId: pessoas[0]!.profissionalId,
          clienteId,
          agendamentoId: ag.id,
          status: 'prevista',
        },
      }),
    );
    return { id: ag.id, evento: ag.id.replaceAll('-', '') };
  };
  const cal = () => [...g.calendarios.values()][0]!;
  const mover = (evento: string, h: number) =>
    cal().set(evento, { ...cal().get(evento)!, inicio: hora(h), fim: hora(h + 1) });
  const agendamento = (id: string) =>
    banco((tx) => tx.agendamento.findUniqueOrThrow({ where: { id }, include: { comanda: true } }));
  const gravados = () =>
    banco((tx) => tx.aviso.findMany({ orderBy: { criadoEm: 'asc' }, select: { titulo: true } }));

  it('mover remarca, com auditoria, aviso ao cliente e a vaga na fila', async () => {
    const a = await marcado(2);
    await passar();
    mover(a.evento, 4);
    // Antes de 2 minutos não lê de novo.
    await passar(0, hora(1 / 60));
    expect((await agendamento(a.id)).inicio).toEqual(hora(2));
    expect(await passar(0, hora(0.05))).toBe(true);
    expect((await agendamento(a.id)).inicio).toEqual(hora(4));
    expect(fila.map((f) => f.dados.tipo)).toEqual(
      expect.arrayContaining(['vaga', 'horario_mudou']),
    );
    expect(await gravados()).toEqual([{ titulo: 'Remarcado pelo Google' }]);
    const aud = await banco((tx) =>
      tx.auditoria.findFirstOrThrow({ where: { entidadeId: a.id, acao: 'remarcar_pelo_google' } }),
    );
    expect(aud.usuarioId).toBe(pessoas[0]!.usuarioId);
    // Igual dos dois lados: mais nada acontece.
    await passar(0, hora(0.1));
    await passar(0, hora(0.15));
    expect(await gravados()).toHaveLength(1);
    expect(eventos()[0]!.inicio).toEqual(hora(4));
  });

  it('horário ocupado: volta ao lugar, com o motivo', async () => {
    const a = await marcado(2);
    await marcado(4);
    await passar();
    mover(a.evento, 4);
    await passar(0, hora(0.05));
    expect((await agendamento(a.id)).inicio).toEqual(hora(2));
    expect(cal().get(a.evento)!.inicio).toEqual(hora(2));
    expect(await gravados()).toEqual([{ titulo: 'A mudança feita no Google não valeu' }]);
    expect(fila).toHaveLength(0);
  });

  it('apagar cancela o horário e a comanda; com sinal pago, volta', async () => {
    const a = await marcado(2);
    const b = await marcado(4);
    await banco(async (tx) => {
      const c = await tx.comanda.findFirstOrThrow({ where: { agendamentoId: b.id } });
      await tx.pagamento.create({
        data: { comandaId: c.id, forma: 'pix', valor: 1000, sinal: true },
      });
    });
    await passar();
    cal().delete(a.evento);
    cal().delete(b.evento);
    expect(await passar(0, hora(0.05))).toBe(true);
    expect(await agendamento(a.id)).toMatchObject({
      status: 'cancelado',
      comanda: { status: 'cancelada' },
    });
    expect((await agendamento(b.id)).status).toBe('agendado');
    expect(cal().has(b.evento)).toBe(true);
    expect(fila.map((f) => f.dados.tipo)).toEqual(['vaga', 'horario_cancelado']);
    expect(await passar(0, hora(0.06))).toBe(true);
    expect(eventos()).toHaveLength(1);
  });

  it('apagou muitos de uma vez: nada é cancelado e tudo volta', async () => {
    for (let h = 1; h <= 6; h++) await marcado(h);
    await passar();
    cal().clear();
    await passar(0, hora(0.05));
    expect(eventos()).toHaveLength(6);
    expect(await banco((tx) => tx.agendamento.count({ where: { status: 'cancelado' } }))).toBe(0);
    expect(await gravados()).toEqual([{ titulo: 'Nenhum horário foi cancelado' }]);
  });

  it('primeira leitura depois de conectar de novo: só acerta o Google', async () => {
    const a = await marcado(2);
    await passar();
    await banco((tx) => tx.agendaGoogle.updateMany({ data: { conferidaEm: null } }));
    mover(a.evento, 4);
    await passar(0, hora(0.05));
    expect((await agendamento(a.id)).inicio).toEqual(hora(2));
    expect(cal().get(a.evento)!.inicio).toEqual(hora(2));
    expect(await gravados()).toHaveLength(0);
  });

  it('cancelado aqui e apagado lá ao mesmo tempo: fica cancelado, sem aviso', async () => {
    const a = await marcado(2);
    await passar();
    cal().clear();
    await banco((tx) =>
      tx.agendamento.update({ where: { id: a.id }, data: { status: 'cancelado' } }),
    );
    expect(await passar(0, hora(0.05))).toBe(true);
    expect(eventos()).toHaveLength(0);
    expect(await gravados()).toHaveLength(0);
  });
});

describe('acesso ao Google', () => {
  it('encerrado: desconecta e avisa uma vez, só a pessoa', async () => {
    await marcar(2);
    g.falhar = new ErroGoogle('invalid_grant', 'acessoRecusado');
    expect(await passar()).toBe(false);
    expect((await conexao()).status).toBe('desconectado');
    await passar();
    const gravados = await banco((tx) => tx.aviso.findMany({}));
    expect(gravados.map((a) => [a.tipo, a.usuarioId])).toEqual([
      ['agenda_google_caiu', pessoas[0]!.usuarioId],
    ]);
  });

  it('Google fora do ar: continua conectada e tenta de novo', async () => {
    await marcar(2);
    g.falhar = new ErroGoogle('Google 503');
    expect(await passar()).toBe(false);
    expect(await conexao()).toMatchObject({ status: 'conectado', erro: 'Google 503' });
    expect(await passar()).toBe(true);
    expect(avisos).toHaveLength(0);
  });
});

describe('compromissos do Google', () => {
  const ocupar = (sim: boolean) =>
    banco((tx) =>
      tx.agendaGoogle.update({
        where: { id: pessoas[0]!.conexaoId },
        data: { ocupar: sim, ocupadoLidoEm: null },
      }),
    );

  it('desligado, nada fecha aqui', async () => {
    g.ocupado = [{ inicio: hora(3), fim: hora(4) }];
    await passar();
    expect(await bloqueios()).toHaveLength(0);
  });

  it('ligado, fecha o horário da pessoa, acompanha o Google e respeita o bloqueio feito à mão', async () => {
    await banco((tx) =>
      tx.bloqueioAgenda.create({
        data: {
          profissionalId: pessoas[0]!.profissionalId,
          inicio: hora(5),
          fim: hora(6),
          motivo: 'Almoço',
        },
      }),
    );
    await ocupar(true);
    g.ocupado = [{ inicio: hora(3), fim: hora(4) }];
    await passar();
    expect((await bloqueios()).map((b) => [b.motivo, b.doGoogle])).toEqual([
      ['Compromisso no Google', true],
      ['Almoço', false],
    ]);
    expect(await bloqueios(1)).toHaveLength(0);

    // Antes de 5 minutos não lê de novo; depois, o que saiu de lá sai daqui.
    g.ocupado = [];
    await passar(0, hora(1 / 60));
    expect(await bloqueios()).toHaveLength(2);
    await passar(0, hora(0.1));
    expect((await bloqueios()).map((b) => b.motivo)).toEqual(['Almoço']);
  });
});
