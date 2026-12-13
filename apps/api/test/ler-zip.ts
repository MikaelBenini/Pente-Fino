import { crc32, inflateRawSync } from 'node:zlib';

/** Lê um ZIP pelo diretório central, como faz quem abre o arquivo, e confere a soma de cada um. */
export function lerZip(b: Buffer): Map<string, string> {
  const fim = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const saida = new Map<string, string>();
  let p = b.readUInt32LE(fim + 16);
  for (let i = 0; i < b.readUInt16LE(fim + 10); i++) {
    const comprimido = b.readUInt32LE(p + 20);
    const nNome = b.readUInt16LE(p + 28);
    const local = b.readUInt32LE(p + 42);
    const inicio = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const dados = inflateRawSync(b.subarray(inicio, inicio + comprimido));
    const nome = b.subarray(p + 46, p + 46 + nNome).toString('utf-8');
    if (crc32(dados) !== b.readUInt32LE(p + 16) || dados.length !== b.readUInt32LE(p + 24))
      throw new Error(`${nome}: soma ou tamanho não confere`);
    saida.set(nome, dados.toString('utf-8'));
    p += 46 + nNome + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return saida;
}
