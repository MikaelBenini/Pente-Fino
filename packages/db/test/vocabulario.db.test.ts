import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { menuBotPadrao, vocabulario } from '@pente-fino/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  criarPrisma,
  jsonOrdenado,
  naConta,
  textosProntosNoVocabulario,
  type PrismaClient,
} from '../src/index.js';

const envDaRaiz = new URL('../../../.env', import.meta.url);
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

let prisma: PrismaClient;
const conta = randomUUID();
const naMinha = <T>(fn: Parameters<typeof naConta<T>>[2]) => naConta(prisma, conta, fn);

beforeAll(async () => {
  prisma = criarPrisma();
  await naMinha((tx) =>
    tx.conta.create({
      data: { id: conta, nome: 'Vocabulário', plano: 'pro', segmento: 'barbearia' },
    }),
  );
});

afterAll(async () => {
  await naMinha((tx) => tx.conta.delete({ where: { id: conta } }));
  await prisma.$disconnect();
});

// Relato do dono (04/12/2026): "alguns módulos têm escrito barbeiro, mas não é barbearia". A conta
// mudou de produto pela administração e os textos prontos ficaram no vocabulário de antes.
describe('textos prontos seguem o tipo de negócio', () => {
  it('o menu e as mensagens que ninguém editou mudam; o personalizado fica', async () => {
    const barbearia = vocabulario('barbearia');
    await naMinha(async (tx) => {
      await tx.botMenu.create({
        data: { status: 'publicado', menu: menuBotPadrao(barbearia) as never },
      });
      await tx.modeloMensagem.createMany({
        data: [
          {
            tipo: 'parabens',
            texto:
              'Feliz aniversário, {cliente}! 🎉 A equipe da {barbearia} deseja um dia incrível. Quando quiser ficar no grau, responda AGENDAR.',
          },
          { tipo: 'lembrete', texto: 'Texto do dono, não mexer.' },
        ],
      });
      await textosProntosNoVocabulario(
        tx,
        { segmento: 'barbearia', agenda: true },
        { segmento: 'estetica', agenda: true },
      );
    });
    const { menu, msgs } = await naMinha(async (tx) => ({
      menu: await tx.botMenu.findFirstOrThrow({ where: { unidadeId: null } }),
      msgs: await tx.modeloMensagem.findMany({ where: { unidadeId: null } }),
    }));
    expect(jsonOrdenado(menu.menu)).toBe(jsonOrdenado(menuBotPadrao(vocabulario('estetica'))));
    expect(JSON.stringify(menu.menu)).not.toContain('barbeiro');
    expect(msgs.find((m) => m.tipo === 'parabens')?.texto).not.toContain('no grau');
    expect(msgs.find((m) => m.tipo === 'lembrete')?.texto).toBe('Texto do dono, não mexer.');

    // Bot sem a Agenda: o menu pronto vira o geral.
    await naMinha((tx) =>
      textosProntosNoVocabulario(
        tx,
        { segmento: 'estetica', agenda: true },
        { segmento: 'estetica', agenda: false },
      ),
    );
    const geral = await naMinha((tx) =>
      tx.botMenu.findFirstOrThrow({ where: { unidadeId: null } }),
    );
    expect(JSON.stringify(geral.menu)).toContain('Fazer um pedido ou orçamento');
  });
});
