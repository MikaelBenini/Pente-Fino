// Etiquetas do WhatsApp Business (ADR 0032): o que muda lá muda aqui, sem desfazer o que a equipe fez.
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  aplicarEtiquetas,
  leitorDaEvolution,
  type LeituraDoNumero,
} from '../src/etiquetas-whatsapp.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const conta = randomUUID();
const NUMERO = '5511900000001';
let prisma: PrismaClient;
let unidadeId = '';
let etiquetaId = '';
const banco = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);
const jid = (t: string) => `${t}@s.whatsapp.net`;
const ANA = '5511988880001';
const BIA = '5511988880002';
const CAIO = '5511988880003';

const leitura = (
  com: string[],
  sem: string[] = [],
  etiquetas = [{ labelId: '1', nome: 'cliente' }],
): LeituraDoNumero => ({
  etiquetas,
  conversas: [
    ...com.map((t) => ({ jid: jid(t), etiquetas: ['1'] })),
    ...sem.map((t) => ({ jid: jid(t), etiquetas: [] })),
  ],
  telefonePorLid: new Map(),
  nomes: new Map([[jid(BIA), 'Bia do Zap']]),
});
const passar = (l: LeituraDoNumero, numero = NUMERO) =>
  aplicarEtiquetas(prisma, conta, { unidadeId, numero }, l);
const doWhatsapp = () =>
  banco((tx) =>
    tx.etiquetaWhatsapp.findMany({ where: { unidadeId }, orderBy: { labelId: 'asc' } }),
  );
const quemTem = async () =>
  (
    await banco((tx) =>
      tx.cliente.findMany({
        where: { etiquetas: { some: { etiquetaId } } },
        orderBy: { telefone: 'asc' },
      }),
    )
  ).map((c) => c.telefone);
const ligar = async () => {
  const [e] = await doWhatsapp();
  await banco((tx) =>
    tx.etiquetaWhatsapp.update({ where: { id: e!.id }, data: { etiquetaId, vistos: [] } }),
  );
};

beforeAll(async () => {
  prisma = criarPrisma();
  await banco(async (tx) => {
    await tx.conta.create({ data: { id: conta, nome: 'Navalha', status: 'ativa', plano: 'pro' } });
    unidadeId = (await tx.unidade.create({ data: { nome: 'Centro' } })).id;
  });
});
beforeEach(() =>
  banco(async (tx) => {
    await tx.etiquetaWhatsapp.deleteMany({});
    await tx.etiqueta.deleteMany({});
    await tx.cliente.deleteMany({});
    etiquetaId = (await tx.etiqueta.create({ data: { nome: 'Cliente' } })).id;
    await tx.cliente.create({ data: { nome: 'Ana', telefone: ANA } });
  }),
);
afterAll(async () => {
  await banco((tx) => tx.conta.deleteMany({ where: { id: conta } }));
  await prisma.$disconnect();
});

describe('etiquetas do WhatsApp', () => {
  it('desligada só aparece na lista; ligada, põe em quem tem e cadastra quem falta', async () => {
    await passar(leitura([ANA, BIA]));
    expect(await doWhatsapp()).toMatchObject([{ nome: 'cliente', contatos: 2, etiquetaId: null }]);
    expect(await quemTem()).toEqual([]);
    await ligar();
    // Sem o nono dígito no WhatsApp, é o mesmo cliente.
    await passar(leitura([ANA.replace('119', '11'), BIA, CAIO]));
    expect(await quemTem()).toEqual([ANA, BIA, CAIO]);
    const cs = await banco((tx) => tx.cliente.findMany({ orderBy: { telefone: 'asc' } }));
    expect(cs.map((c) => c.nome)).toEqual(['Ana', 'Bia do Zap', 'Cliente do WhatsApp']);
    expect(cs[1]).toMatchObject({ consentimentoMsg: false, origemLead: 'Etiqueta do WhatsApp' });
  });

  it('saiu lá, sai aqui; a que a equipe pôs fica; conversa que sumiu não tira de ninguém', async () => {
    await banco(async (tx) => {
      const ana = await tx.cliente.findFirstOrThrow({ where: { telefone: ANA } });
      await tx.clienteEtiqueta.create({ data: { clienteId: ana.id, etiquetaId } });
    });
    await passar(leitura([]));
    await ligar();
    await passar(leitura([ANA, BIA, CAIO]));
    await passar(leitura([CAIO], [ANA, BIA]));
    expect(await quemTem()).toEqual([ANA, CAIO]);
    await passar(leitura([]));
    expect(await quemTem()).toEqual([ANA, CAIO]);
  });

  it('quem a equipe tirou ou apagou no sistema não volta sozinho', async () => {
    await passar(leitura([]));
    await ligar();
    await passar(leitura([ANA, BIA]));
    await banco(async (tx) => {
      await tx.clienteEtiqueta.deleteMany({ where: { cliente: { telefone: ANA } } });
      await tx.cliente.deleteMany({ where: { telefone: BIA } });
    });
    await passar(leitura([ANA, BIA]));
    expect(await quemTem()).toEqual([]);
    expect(await banco((tx) => tx.cliente.count())).toBe(1);
    // Tirou e pôs de novo no WhatsApp: é mudança de lá.
    await passar(leitura([], [ANA]));
    await passar(leitura([ANA]));
    expect(await quemTem()).toEqual([ANA]);
  });

  it('apagada no WhatsApp, a ligada avisa e ninguém perde; outro número começa do zero', async () => {
    await passar(leitura([]));
    await ligar();
    await passar(leitura([ANA]));
    await passar(leitura([], [], []));
    expect(await doWhatsapp()).toMatchObject([{ encontrada: false, etiquetaId }]);
    expect(await quemTem()).toEqual([ANA]);
    await passar(leitura([BIA]), '5511900000002');
    expect(await doWhatsapp()).toMatchObject([{ etiquetaId: null, contatos: 1 }]);
    expect(await quemTem()).toEqual([ANA]);
  });

  it('apagar a etiqueta do sistema desliga a leitura', async () => {
    await passar(leitura([]));
    await ligar();
    await banco((tx) => tx.etiqueta.delete({ where: { id: etiquetaId } }));
    await passar(leitura([BIA]));
    expect(await doWhatsapp()).toMatchObject([{ etiquetaId: null, contatos: 1 }]);
    expect(await banco((tx) => tx.cliente.count())).toBe(1);
  });
});

// Contra as tabelas de verdade da Evolution (a do ambiente de desenvolvimento). No CI ela não sobe.
const urlEvolution = process.env.EVOLUTION_TESTE_URL;
describe.skipIf(!urlEvolution)('leitura no banco da Evolution', () => {
  it('traz etiquetas, conversas, nomes e o telefone por trás do número escondido', async () => {
    const evolution = criarPrisma(urlEvolution!);
    const nome = `pf-teste-${randomUUID()}`;
    const id = randomUUID();
    const redis = {
      hmget: async (chave: string, ...campos: string[]) =>
        chave === `evolution:baileys:${id}`
          ? campos.map((c) => (c === 'lid-mapping-900_reverse' ? '"5511988880009"' : null))
          : campos.map(() => null),
    };
    try {
      await evolution.$executeRaw`INSERT INTO evolution_api."Instance" (id, name, "connectionStatus") VALUES (${id}, ${nome}, 'open')`;
      await evolution.$executeRaw`INSERT INTO evolution_api."Label" (id, "labelId", name, color, "instanceId", "updatedAt") VALUES (${randomUUID()}, '1', 'cliente', '2', ${id}, now())`;
      for (const [j, l] of [
        [jid(ANA), '["1"]'],
        ['900@lid', '["1"]'],
        ['901@lid', '["1"]'],
        [jid(CAIO), null],
      ])
        await evolution.$executeRaw`INSERT INTO evolution_api."Chat" (id, "remoteJid", labels, "instanceId", "updatedAt") VALUES (${randomUUID()}, ${j}, ${l}::jsonb, ${id}, now())`;
      await evolution.$executeRaw`INSERT INTO evolution_api."Contact" (id, "remoteJid", "pushName", "instanceId") VALUES (${randomUUID()}, ${jid(ANA)}, 'Ana Zap', ${id}), (${randomUUID()}, '900@lid', '900', ${id})`;
      await evolution.$executeRaw`INSERT INTO evolution_api."Message" (id, key, "messageType", message, "messageTimestamp", "instanceId", source) VALUES (${randomUUID()}, ${JSON.stringify({ remoteJid: '901@lid', remoteJidAlt: jid(BIA) })}::jsonb, 'conversation', '{}'::jsonb, 1, ${id}, 'android')`;
      const r = await leitorDaEvolution(evolution, redis as never)(nome);
      expect(r!.etiquetas).toEqual([{ labelId: '1', nome: 'cliente' }]);
      expect(r!.conversas).toHaveLength(3);
      expect(Object.fromEntries(r!.telefonePorLid)).toEqual({ '900': '5511988880009', '901': BIA });
      expect(Object.fromEntries(r!.nomes)).toEqual({ [jid(ANA)]: 'Ana Zap' });
      expect(await leitorDaEvolution(evolution, null)('pf-nao-existe')).toBeNull();
    } finally {
      await evolution.$executeRaw`DELETE FROM evolution_api."Instance" WHERE id = ${id}`;
      await evolution.$disconnect();
    }
  });
});
