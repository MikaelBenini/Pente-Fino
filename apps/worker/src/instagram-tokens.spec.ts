// Instagram (ADR 0026): a rotina diária renova o token perto de vencer e só desconecta (avisando
// o dono) quando a Meta recusa o token de vez.
import { chaveDaConta, cifrar, decifrar, type PrismaClient } from '@pente-fino/db';
import { ErroInstagram, ProvedorInstagramFalso } from '@pente-fino/instagram';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CONTA = '0b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e';
const CHAVE = Buffer.alloc(32, 7);
const AGORA = new Date('2026-12-11T08:15:00Z');
const dias = (n: number) => new Date(AGORA.getTime() + n * 86_400_000);

const banco = vi.hoisted(() => ({
  conexoes: [] as Record<string, unknown>[],
  update: vi.fn(),
  avisar: vi.fn(),
}));
vi.mock('@pente-fino/db', async (original) => ({
  ...(await original<object>()),
  contasParaAvisos: async () => [CONTA],
  naConta: async (_p: unknown, _c: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      instagramConexao: {
        findMany: async () => banco.conexoes,
        update: banco.update,
      },
    }),
  avisarInstagramCaiu: banco.avisar,
}));

const { renovarTokensDoInstagram } = await import('./instagram-tokens.js');

const chave = chaveDaConta(CHAVE, CONTA, 'instagram');
const conexao = (token: string, tokenExpiraEm: Date | null, tokenDesde = dias(-45)) => ({
  id: 'x',
  unidadeId: 'u',
  usuario: 'demo',
  tokenCifrado: cifrar(token, chave),
  tokenDesde,
  tokenExpiraEm,
});
const rodar = (provedor = new ProvedorInstagramFalso()) =>
  renovarTokensDoInstagram({} as PrismaClient, {
    provedor,
    chavePlataforma: CHAVE,
    agora: AGORA,
    avisar: async () => undefined,
    log: () => undefined,
  });

describe('renovação dos tokens do Instagram', () => {
  beforeEach(() => {
    banco.update.mockReset();
    banco.avisar.mockReset().mockResolvedValue([{ usuarioId: 'dono' }]);
  });

  it('renova o token com 15 dias para vencer e grava a nova validade, cifrado', async () => {
    banco.conexoes = [conexao('token-1-demo', dias(15))];
    expect(await rodar()).toEqual({ renovados: 1, recusados: 0, limite: false });
    const data = banco.update.mock.calls[0]![0].data;
    expect(decifrar(data.tokenCifrado, chave)).toBe('token-1-demo');
    expect(data.tokenExpiraEm).toEqual(dias(60));
    expect(data.tokenDesde).toEqual(AGORA);
  });

  it('deixa quieto o token novo ou longe de vencer', async () => {
    banco.conexoes = [conexao('token-1-demo', dias(30)), conexao('token-1-demo', null, dias(-0.5))];
    expect(await rodar()).toEqual({ renovados: 0, recusados: 0, limite: false });
    expect(banco.update).not.toHaveBeenCalled();
  });

  it('token recusado: desconecta e avisa o dono; token que não renova mas vale: segue', async () => {
    banco.conexoes = [conexao('vencido', dias(1))];
    expect(await rodar()).toEqual({ renovados: 0, recusados: 1, limite: false });
    expect(banco.update.mock.calls[0]![0].data).toEqual({ status: 'desconectado' });
    expect(banco.avisar).toHaveBeenCalledOnce();

    banco.update.mockReset();
    const unificado = new ProvedorInstagramFalso();
    unificado.renovarToken = async () => {
      throw new ErroInstagram('Não renova por aqui.');
    };
    banco.conexoes = [conexao('token-1-demo', null)];
    expect(await rodar(unificado)).toEqual({ renovados: 0, recusados: 0, limite: false });
    expect(banco.update).not.toHaveBeenCalled();
  });

  it('limite da Meta: para na hora e tenta amanhã', async () => {
    const lento = new ProvedorInstagramFalso();
    lento.renovarToken = async () => {
      throw new ErroInstagram('Espere.', false, true);
    };
    banco.conexoes = [conexao('token-1-demo', dias(2)), conexao('token-2-outro', dias(2))];
    expect(await rodar(lento)).toEqual({ renovados: 0, recusados: 0, limite: true });
    expect(banco.update).not.toHaveBeenCalled();
  });
});
