// Foto do item no bot (07/12/2026): sai como imagem; sem o arquivo, a legenda sai como texto.
import { ProvedorFalso } from '@pente-fino/whatsapp';
import type { Job } from 'bullmq';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const banco = vi.hoisted(() => ({
  prepararEnvio: vi.fn(),
  registrarEnvio: vi.fn(),
}));
vi.mock('@pente-fino/db', async (original) => ({
  ...(await original<object>()),
  prepararEnvio: banco.prepararEnvio,
  registrarEnvio: banco.registrarEnvio,
}));

const { lerFotoDoItem, lerPdfDoMenu, processadorDeSaida } = await import('./whatsapp.processor.js');

const FOTO = '0b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e';
const job = { data: { contaId: 'c', mensagemId: 'm' }, attemptsMade: 0, opts: {} } as Job<never>;
const preparo = (fotoId: string | null) => ({
  tipo: 'enviar',
  instancia: 'pf-u',
  telefone: '5511999990000',
  texto: 'Corte: R$ 45,00',
  digitandoMs: 0,
  proativa: false,
  fotoId,
  arquivoNome: null as string | null,
});

describe('foto do item na fila de saída', () => {
  let pasta: string;
  beforeEach(async () => {
    banco.prepararEnvio.mockReset();
    banco.registrarEnvio.mockReset();
    pasta ??= await mkdtemp(join(tmpdir(), 'fotos-'));
  });
  afterAll(async () => {
    if (pasta) await rm(pasta, { recursive: true, force: true });
  });

  it('com o JPEG no disco, manda a imagem com a legenda', async () => {
    await writeFile(join(pasta, `${FOTO}-wa.jpg`), Buffer.from('jpeg'));
    banco.prepararEnvio.mockResolvedValue(preparo(FOTO));
    const provedor = new ProvedorFalso();
    const processar = processadorDeSaida({} as never, provedor, {
      lerFoto: (id) => lerFotoDoItem(pasta, id),
    });
    expect(await processar(job)).toBe('enviada');
    expect(provedor.enviados).toEqual([
      expect.objectContaining({ texto: 'Corte: R$ 45,00', imagemBytes: 4 }),
    ]);
  });

  it('sem o arquivo, a legenda sai como texto (o cliente nunca fica sem resposta)', async () => {
    banco.prepararEnvio.mockResolvedValue(preparo('1b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e'));
    const provedor = new ProvedorFalso();
    const processar = processadorDeSaida({} as never, provedor, {
      lerFoto: (id) => lerFotoDoItem(pasta, id),
    });
    expect(await processar(job)).toBe('enviada');
    expect(provedor.enviados[0]?.imagemBytes).toBeUndefined();
    expect(provedor.enviados[0]?.texto).toBe('Corte: R$ 45,00');
  });

  it('não lê arquivo com nome fora do formato', async () => {
    expect(await lerFotoDoItem(pasta, '../segredo')).toBeNull();
  });

  it('PDF do menu sai como documento, com o nome que o dono deu (ADR 0025)', async () => {
    await writeFile(join(pasta, `${FOTO}.pdf`), Buffer.from('%PDF-1.4'));
    banco.prepararEnvio.mockResolvedValue({
      ...preparo(FOTO),
      texto: '📄 Cardápio.pdf',
      arquivoNome: 'Cardápio.pdf',
    });
    const provedor = new ProvedorFalso();
    const processar = processadorDeSaida({} as never, provedor, {
      lerFoto: (id) => lerFotoDoItem(pasta, id),
      lerPdf: (id) => lerPdfDoMenu(pasta, id),
    });
    expect(await processar(job)).toBe('enviada');
    expect(provedor.enviados).toEqual([
      expect.objectContaining({ documento: { nome: 'Cardápio.pdf', bytes: 8 } }),
    ]);
  });

  it('foto do menu sem legenda e sem o arquivo: não manda nada vazio', async () => {
    banco.prepararEnvio.mockResolvedValue({
      ...preparo('2b6a1c4e-1f2a-4c3b-9d8e-7f6a5b4c3d2e'),
      texto: '',
    });
    const provedor = new ProvedorFalso();
    const processar = processadorDeSaida({} as never, provedor, {
      lerFoto: (id) => lerFotoDoItem(pasta, id),
    });
    expect(await processar(job)).toBe('pulada');
    expect(provedor.enviados).toEqual([]);
    expect(banco.registrarEnvio).toHaveBeenCalledWith(
      {},
      'c',
      'm',
      expect.objectContaining({ ok: false }),
    );
  });
});
