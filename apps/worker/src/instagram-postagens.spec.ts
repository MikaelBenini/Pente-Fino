// Postagens do Instagram (ADR 0026, I4): publica uma vez só, espera o limite da Meta e avisa
// quando não sai. O banco é de mentira; a reserva e as regras no banco têm teste próprio.
import { chaveDaConta, cifrar, type PrismaClient } from '@pente-fino/db';
import { ErroInstagram, ProvedorInstagramFalso } from '@pente-fino/instagram';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const CONTA = '0b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e';
const CHAVE = Buffer.alloc(32, 7);
const AGORA = new Date('2026-12-12T12:00:00Z');
const min = (n: number) => new Date(AGORA.getTime() + n * 60_000);

const banco = vi.hoisted(() => ({
  reservada: null as Record<string, unknown> | null,
  guardar: vi.fn(),
  adiar: vi.fn(),
  publicada: vi.fn(),
  falha: vi.fn(),
}));
vi.mock('@pente-fino/db', async (original) => ({
  ...(await original<object>()),
  reservarPostagem: async () => banco.reservada,
  guardarMidiaDaPostagem: banco.guardar,
  adiarPostagem: banco.adiar,
  registrarPublicada: banco.publicada,
  registrarFalhaDaPostagem: banco.falha,
}));
const { publicarPostagem } = await import('./instagram-postagens.js');

const reserva = (o: object = {}) => ({
  id: 'p1',
  legenda: 'Corte novo',
  agendadaPara: AGORA,
  tentativas: 0,
  midiaId: null,
  midiaEm: null,
  fotos: ['/f/ig-1.jpg?ate=1&a=x', '/f/ig-2.jpg?ate=1&a=y'],
  contaIg: '178',
  tokenCifrado: cifrar('token-178-demo', chaveDaConta(CHAVE, CONTA, 'instagram')),
  ...o,
});
const avisar = vi.fn(async () => undefined);
const rodar = (provedor = new ProvedorInstagramFalso()) =>
  publicarPostagem(
    {
      prisma: {} as PrismaClient,
      provedor,
      chavePlataforma: CHAVE,
      appUrl: 'https://exemplo.com/',
      avisar,
      agora: () => AGORA,
      esperar: async () => undefined,
      log: () => undefined,
    },
    CONTA,
    'p1',
  );
const erroFalha = () => banco.falha.mock.calls[0]![3] as string;

describe('publicar a postagem', () => {
  beforeEach(() => {
    for (const f of [banco.guardar, banco.adiar, banco.publicada, banco.falha, avisar])
      f.mockClear();
    banco.falha.mockResolvedValue([{ usuarioId: 'dono' }]);
    banco.reservada = reserva();
  });

  it('prepara com o endereço público, guarda a mídia antes de publicar e grava o link', async () => {
    const p = new ProvedorInstagramFalso();
    expect(await rodar(p)).toBe('publicada');
    expect(p.preparadas[0]!.fotos[0]).toBe('https://exemplo.com/f/ig-1.jpg?ate=1&a=x');
    expect(banco.guardar.mock.invocationCallOrder[0]!).toBeLessThan(
      banco.publicada.mock.invocationCallOrder[0]!,
    );
    expect(banco.publicada.mock.calls[0]![3].link).toMatch(/^https:\/\/www\.instagram\.com\/p\//);
  });

  it('outra passada já pegou: não faz nada', async () => {
    banco.reservada = null;
    expect(await rodar()).toBe('nada');
  });

  it('a resposta se perdeu e a Meta já publicou: marca publicada sem publicar de novo', async () => {
    banco.reservada = reserva({ midiaId: 'm1', midiaEm: AGORA, tentativas: 1 });
    const p = new ProvedorInstagramFalso();
    p.publicadas.push({ contaIg: '178', midiaId: 'm1' });
    expect(await rodar(p)).toBe('publicada');
    expect(p.publicadas).toHaveLength(1);
    expect(p.preparadas).toHaveLength(0);
  });

  it('publicou sem confirmar: segura como "publicando"; na última tentativa, confere antes', async () => {
    const p = new ProvedorInstagramFalso();
    p.publicarMidia = async () => {
      throw new ErroInstagram('A Meta não respondeu.');
    };
    expect(await rodar(p)).toBe('esperando');
    expect(banco.adiar.mock.calls[0]![3]).toMatchObject({
      status: 'publicando',
      contarTentativa: true,
    });
    banco.reservada = reserva({ tentativas: 1 });
    expect(await rodar(p)).toBe('falhou');
    expect(erroFalha()).toContain('Confira no seu perfil');
    expect(avisar).toHaveBeenCalledOnce();
  });

  it('cota do dia cheia: espera 30 minutos; um dia depois, desiste', async () => {
    const p = new ProvedorInstagramFalso();
    p.cota = { usadas: 50, total: 50 };
    expect(await rodar(p)).toBe('esperando');
    expect(banco.adiar.mock.calls[0]![3]).toMatchObject({
      status: 'agendada',
      proximaEm: min(30),
    });
    expect(p.preparadas).toHaveLength(0);
    banco.reservada = reserva({ agendadaPara: min(-25 * 60) });
    expect(await rodar(p)).toBe('falhou');
  });

  it('token recusado: falha na hora e manda conectar de novo', async () => {
    banco.reservada = reserva({
      tokenCifrado: cifrar('vencido', chaveDaConta(CHAVE, CONTA, 'instagram')),
    });
    expect(await rodar()).toBe('falhou');
    expect(erroFalha()).toContain('Conecte o Instagram de novo');
  });

  it('foto recusada: tenta mais uma vez com mídia nova e depois falha', async () => {
    const p = new ProvedorInstagramFalso();
    p.situacaoDaMidia = async () => 'erro';
    expect(await rodar(p)).toBe('esperando');
    expect(banco.guardar).toHaveBeenLastCalledWith({}, CONTA, 'p1', null);
    banco.reservada = reserva({ tentativas: 1 });
    expect(await rodar(p)).toBe('falhou');
    expect(p.publicadas).toHaveLength(0);
  });

  it('ainda preparando: continua na próxima passada, sem contar tentativa', async () => {
    const p = new ProvedorInstagramFalso();
    p.situacaoDaMidia = async () => 'processando';
    expect(await rodar(p)).toBe('esperando');
    expect(banco.adiar.mock.calls[0]![3]).toEqual({ status: 'publicando', proximaEm: min(1) });
  });

  it('sem conexão: falha com o motivo e avisa', async () => {
    banco.reservada = { impedida: 'O Instagram desta unidade está desconectado.' };
    expect(await rodar()).toBe('falhou');
    expect(avisar).toHaveBeenCalledOnce();
  });
});
