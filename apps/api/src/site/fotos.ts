// Fotos do site da barbearia (seção 7, lote 7c). A imagem já chega reduzida do navegador; aqui
// ela é refeita do zero (sem os dados da câmera, como a localização), girada pela orientação da
// foto e guardada em dois tamanhos WebP: FOTOS_DIR/<id>-640.webp e <id>-1600.webp.
import {
  MAXIMO_BYTES_FOTO,
  NOME_ARQUIVO_FOTO,
  NOME_ARQUIVO_PDF_MENU,
  TAMANHOS_FOTO,
} from '@pente-fino/shared';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cifrarBytes, decifrarBytes } from '@pente-fino/db';
import sharp from 'sharp';
import { Erros } from '../comum/erros.js';

export interface FotoProcessada {
  largura: number;
  altura: number;
  bytes: number;
  arquivos: { tamanho: number; dados: Buffer }[];
}

/** Lê, limpa e reduz a foto. Erro de requisição quando não é uma imagem que dá para abrir. */
export async function processarFoto(base64: string): Promise<FotoProcessada> {
  const original = Buffer.from(base64, 'base64');
  if (original.length === 0 || original.length > MAXIMO_BYTES_FOTO)
    throw Erros.requisicaoInvalida('foto_invalida', 'Foto grande demais. Tente outra.');
  try {
    // rotate() sem ângulo aplica a orientação da câmera; sem withMetadata(), nada da câmera fica.
    const base = sharp(original, { limitInputPixels: 40_000_000 }).rotate();
    const arquivos = await Promise.all(
      TAMANHOS_FOTO.map(async (tamanho) => ({
        tamanho,
        dados: await base
          .clone()
          .resize({ width: tamanho, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer(),
      })),
    );
    const maior = await sharp(arquivos[arquivos.length - 1]!.dados).metadata();
    return {
      largura: maior.width ?? 0,
      altura: maior.height ?? 0,
      bytes: arquivos.reduce((s, a) => s + a.dados.length, 0),
      arquivos,
    };
  } catch {
    throw Erros.requisicaoInvalida(
      'foto_invalida',
      'Não deu para abrir essa imagem. Use uma foto JPG, PNG ou WebP.',
    );
  }
}

export async function gravarFoto(pasta: string, id: string, foto: FotoProcessada): Promise<void> {
  await mkdir(pasta, { recursive: true });
  await Promise.all(
    foto.arquivos.map((a) => writeFile(join(pasta, `${id}-${a.tamanho}.webp`), a.dados)),
  );
}

export async function apagarFoto(pasta: string, id: string): Promise<void> {
  await Promise.all([
    ...TAMANHOS_FOTO.map((t) => rm(join(pasta, `${id}-${t}.webp`), { force: true })),
    rm(join(pasta, `${id}-wa.jpg`), { force: true }),
  ]);
}

/**
 * Cópia em JPEG da foto do item para o WhatsApp (WebP chega lá como figurinha). Fica em
 * <id>-wa.jpg, fora da rota pública (o nome não casa com NOME_ARQUIVO_FOTO); o worker lê do disco.
 */
export async function gravarFotoWhatsapp(
  pasta: string,
  id: string,
  foto: FotoProcessada,
): Promise<void> {
  const maior = foto.arquivos[foto.arquivos.length - 1]!.dados;
  const jpeg = await sharp(maior)
    .resize({ width: 1280, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  await mkdir(pasta, { recursive: true });
  await writeFile(join(pasta, `${id}-wa.jpg`), jpeg);
}

/**
 * PDF da opção do menu do bot (ADR 0025, etapa 3): FOTOS_DIR/<id>.pdf; o worker lê do disco e manda
 * como documento no WhatsApp. No Instagram sai como link (/f/<id>.pdf, rota /publico/arquivos).
 */
export async function gravarPdfDoMenu(
  pasta: string,
  id: string,
  base64: string,
  maximo: number,
): Promise<void> {
  const pdf = Buffer.from(base64, 'base64');
  if (pdf.length === 0 || pdf.length > maximo)
    throw Erros.requisicaoInvalida('arquivo_invalido', 'Arquivo grande demais: até 4 MB.');
  if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-')
    throw Erros.requisicaoInvalida(
      'arquivo_invalido',
      'Esse arquivo não é um PDF. Escolha um PDF ou uma foto.',
    );
  await mkdir(pasta, { recursive: true });
  await writeFile(join(pasta, `${id}.pdf`), pdf);
}

/**
 * PDF do menu pedido em /publico/arquivos/:arquivo (no Direct do Instagram o PDF vai como link,
 * ADR 0026, I3); null quando o nome não é <id>.pdf ou o arquivo não existe.
 */
export async function lerPdfDoMenu(pasta: string, arquivo: string): Promise<Buffer | null> {
  if (!NOME_ARQUIVO_PDF_MENU.test(arquivo)) return null;
  try {
    return await readFile(join(pasta, arquivo));
  } catch {
    return null;
  }
}

/** Arquivo pedido em /publico/fotos/:arquivo; null quando o nome não vale ou não existe. */
export async function lerFoto(pasta: string, arquivo: string): Promise<Buffer | null> {
  if (!NOME_ARQUIVO_FOTO.test(arquivo)) return null;
  try {
    return await readFile(join(pasta, arquivo));
  } catch {
    return null;
  }
}

// ─── Fotos de antes e depois do cliente (Fase 1d, E3; ADR 0017) ────────────────
// Ficam em <FOTOS_DIR>/privadas (mesmo volume, mesmo backup), cifradas com a chave da conta. A rota
// pública de fotos só aceita nome de arquivo sem pasta: daqui nada sai sem login e permissão.

const pastaPrivada = (pasta: string) => join(pasta, 'privadas');
const arquivoPrivado = (pasta: string, id: string, tamanho: number) =>
  join(pastaPrivada(pasta), `${id}-${tamanho}.bin`);

export async function gravarFotoPrivada(
  pasta: string,
  id: string,
  foto: FotoProcessada,
  chave: Buffer,
): Promise<void> {
  await mkdir(pastaPrivada(pasta), { recursive: true });
  await Promise.all(
    foto.arquivos.map((a) =>
      writeFile(arquivoPrivado(pasta, id, a.tamanho), cifrarBytes(a.dados, chave)),
    ),
  );
}

export async function lerFotoPrivada(
  pasta: string,
  id: string,
  tamanho: number,
  chave: Buffer,
): Promise<Buffer | null> {
  try {
    return decifrarBytes(await readFile(arquivoPrivado(pasta, id, tamanho)), chave);
  } catch {
    return null;
  }
}

export async function apagarFotoPrivada(pasta: string, id: string): Promise<void> {
  await Promise.all(TAMANHOS_FOTO.map((t) => rm(arquivoPrivado(pasta, id, t), { force: true })));
}
