// Baixar meus dados (Etapa 23): ZIP com uma planilha por assunto, só para o dono, só da conta
// dele, sem segredo nenhum, e também com a conta cancelada.
import type { INestApplication } from '@nestjs/common';
import { criarPrisma, naConta, type PrismaClient } from '@pente-fino/db';
import type request from 'supertest';
import type { App } from 'supertest/types.js';
import { como, criarApp, criarCenario, type Cenario } from './ajudantes.js';
import { lerZip } from './ler-zip.js';

const binario = (res: request.Response, cb: (err: Error | null, body: Buffer) => void) => {
  const partes: Buffer[] = [];
  res.on('data', (c: Buffer) => partes.push(c));
  res.on('end', () => cb(null, Buffer.concat(partes)));
};

let app: INestApplication<App>;
let a: Cenario;
let b: Cenario;
let prisma: PrismaClient;

const baixar = async (email: string) => {
  const quem = await como(app, email);
  const r = await quem.get('/exportacao/conta').buffer(true).parse(binario).expect(200);
  expect(r.headers['content-type']).toBe('application/zip');
  expect(r.headers['content-disposition']).toMatch(/pente-fino-dados-\d{4}-\d{2}-\d{2}\.zip/);
  return lerZip(r.body as Buffer);
};

beforeAll(async () => {
  app = await criarApp();
  prisma = criarPrisma();
  a = await criarCenario();
  b = await criarCenario();
  await naConta(prisma, a.contaId, async (tx) => {
    const cliente = await tx.cliente.create({
      data: {
        nome: '=HYPERLINK("x")',
        telefone: '5511977004001',
        aniversario: new Date('1990-12-25T00:00:00Z'),
      },
    });
    const servico = await tx.servico.create({
      data: { nome: 'Corte; à máquina', duracaoMin: 30, unidadeIds: [a.unidadeA] },
    });
    const profissional = await tx.profissional.create({
      data: {
        usuarioId: (await tx.usuario.findFirstOrThrow({ where: { email: a.emails.barbeiro } })).id,
        unidadeId: a.unidadeA,
        dataEntrada: new Date('2026-01-01T00:00:00Z'),
      },
    });
    const comanda = await tx.comanda.create({
      data: {
        unidadeId: a.unidadeA,
        profissionalId: profissional.id,
        clienteId: cliente.id,
        status: 'fechada',
        fechadaEm: new Date('2026-12-01T01:30:00Z'),
        totalBruto: 123456,
        totalLiquido: 123456,
      },
    });
    await tx.itemComanda.create({
      data: {
        comandaId: comanda.id,
        tipo: 'servico',
        servicoId: servico.id,
        profissionalId: profissional.id,
        precoUnitario: 123456,
      },
    });
    await tx.pagamento.create({ data: { comandaId: comanda.id, forma: 'pix', valor: 123456 } });
    // Mais que uma página de leitura: nenhum cliente some nem repete.
    await tx.cliente.createMany({
      data: Array.from({ length: 2050 }, (_, i) => ({ nome: `Cliente ${i}` })),
    });
  });
});

afterAll(async () => {
  await a.remover();
  await b.remover();
  await prisma.$disconnect();
  await app.close();
});

describe('baixar meus dados', () => {
  it('o dono recebe tudo, com datas de São Paulo, dinheiro em reais e sem fórmula', async () => {
    const z = await baixar(a.emails.dono);
    const clientes = z.get('clientes.csv')!;
    expect(clientes.charCodeAt(0)).toBe(0xfeff);
    expect(clientes).toContain('nome;telefone;email;aniversario;');
    expect(clientes).toContain(`"'=HYPERLINK(""x"")";(11) 97700-4001;;25/12/1990`);
    const nomes = clientes.match(/^Cliente \d+(?=;)/gm)!;
    expect(new Set(nomes).size).toBe(2050);
    expect(nomes).toHaveLength(2050);
    // 01:30 em UTC ainda é dia 30 em São Paulo.
    expect(z.get('comandas.csv')).toMatch(
      /30\/11\/2026 22:30;Unidade A;.*;fechada;1\.234,56;0,00;/,
    );
    expect(z.get('itens-das-comandas.csv')).toContain('"Corte; à máquina"');
    expect(z.get('pagamentos-das-comandas.csv')).toContain(';Pix;1.234,56;');
    expect(z.get('equipe.csv')).toContain(a.emails.dono);
    expect(z.get('LEIA-ME.txt')).toMatch(/clientes\.csv: .*\(2051\)/);
  });

  it('nenhum segredo nem dado de outra conta', async () => {
    const tudo = [...(await baixar(b.emails.dono)).values()].join('\n');
    expect(tudo).not.toContain('Corte; à máquina');
    expect(tudo).not.toContain(a.emails.dono);
    expect(tudo).not.toMatch(/argon2|senha_?hash|apikey|token;/i);
  });

  it('só o dono; fica na auditoria; e funciona com a conta cancelada', async () => {
    for (const email of [a.emails.gestor, a.emails.recepcao, a.emails.barbeiro])
      await (await como(app, email)).get('/exportacao/conta').expect(403);
    await naConta(prisma, a.contaId, (tx) =>
      tx.conta.update({
        where: { id: a.contaId },
        data: { status: 'cancelada', canceladaEm: new Date() },
      }),
    );
    // Entra com a senha, lê e baixa; gravar continua recusado.
    const dono = await como(app, a.emails.dono);
    await dono.get('/clientes?busca=Cliente').expect(200);
    await dono.post('/clientes', { nome: 'Novo cliente' }).expect(402);
    await baixar(a.emails.dono);
    const registros = await naConta(prisma, a.contaId, (tx) =>
      tx.auditoria.findMany({ where: { acao: 'exportar_dados' } }),
    );
    expect(registros).toHaveLength(2);
    expect(JSON.stringify(registros)).not.toContain('HYPERLINK');
  });
});
