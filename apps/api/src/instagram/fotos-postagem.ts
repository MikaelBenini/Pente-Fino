// Fotos das postagens do Instagram (ADR 0026, I4): JPEG refeito do zero (sem os dados da câmera),
// já na proporção que a Meta aceita, em FOTOS_DIR/instagram/<id>.jpg. Só saem com endereço assinado.
import {
  corteParaInstagram,
  LARGURA_MAXIMA_INSTAGRAM,
  LARGURA_MINIMA_INSTAGRAM,
  MAXIMO_BYTES_FOTO,
} from '@pente-fino/shared';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { Erros } from '../comum/erros.js';

export interface FotoPostagemPronta {
  dados: Buffer;
  largura: number;
  altura: number;
}

export async function processarFotoPostagem(base64: string): Promise<FotoPostagemPronta> {
  const original = Buffer.from(base64, 'base64');
  if (original.length === 0 || original.length > MAXIMO_BYTES_FOTO)
    throw Erros.requisicaoInvalida('foto_invalida', 'Foto grande demais. Tente outra.');
  let foto: FotoPostagemPronta;
  try {
    // Primeiro gira e reduz; o corte vem depois, sobre as medidas finais (sem arredondar a
    // proporção para fora da faixa da Meta).
    const { data, info } = await sharp(original, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: LARGURA_MAXIMA_INSTAGRAM, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .toColourspace('srgb')
      .png({ compressionLevel: 1 })
      .toBuffer({ resolveWithObject: true });
    const c = corteParaInstagram(info.width, info.height);
    const dados = await sharp(data)
      .extract({ left: c.x, top: c.y, width: c.largura, height: c.altura })
      .jpeg({ quality: 88 })
      .toBuffer();
    foto = { dados, largura: c.largura, altura: c.altura };
  } catch {
    throw Erros.requisicaoInvalida(
      'foto_invalida',
      'Não deu para abrir essa imagem. Use uma foto JPG, PNG ou WebP.',
    );
  }
  if (foto.largura < LARGURA_MINIMA_INSTAGRAM)
    throw Erros.requisicaoInvalida(
      'foto_invalida',
      `Foto pequena demais: precisa ter pelo menos ${LARGURA_MINIMA_INSTAGRAM} pixels de largura.`,
    );
  return foto;
}

const caminho = (pasta: string, id: string) => join(pasta, 'instagram', `${id}.jpg`);

export async function gravarFotoPostagem(pasta: string, id: string, dados: Buffer): Promise<void> {
  await mkdir(join(pasta, 'instagram'), { recursive: true });
  await writeFile(caminho(pasta, id), dados);
}

/** Quem chama já conferiu a assinatura (o id vem dela). */
export async function lerFotoPostagem(pasta: string, id: string): Promise<Buffer | null> {
  return readFile(caminho(pasta, id)).catch(() => null);
}

export async function apagarFotosPostagem(pasta: string, ids: readonly string[]): Promise<void> {
  await Promise.all(ids.map((id) => rm(caminho(pasta, id), { force: true })));
}
