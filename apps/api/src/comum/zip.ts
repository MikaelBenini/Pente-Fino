// Arquivo ZIP em memória, só com o que o Node já traz (zlib): evita uma dependência para um uso.
import { crc32, deflateRawSync } from 'node:zlib';

interface Entrada {
  nome: Buffer;
  crc: number;
  tamanho: number;
  dados: Buffer;
}

/** Nome em UTF-8 (bit 11). */
const BANDEIRAS = 0x0800;
const DEFLATE = 8;

/** Junta arquivos num ZIP; cada um é comprimido ao entrar, para não guardar o texto inteiro. */
export class Zip {
  private readonly entradas: Entrada[] = [];

  constructor(private readonly quando = new Date()) {}

  adicionar(nome: string, conteudo: Buffer): void {
    this.entradas.push({
      nome: Buffer.from(nome, 'utf-8'),
      crc: crc32(conteudo),
      tamanho: conteudo.length,
      dados: deflateRawSync(conteudo),
    });
  }

  fechar(): Buffer {
    // Data no formato do ZIP (MS-DOS), no horário de São Paulo.
    const d = new Date(this.quando.getTime() - 3 * 3_600_000);
    const hora = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
    const dia = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    const locais: Buffer[] = [];
    const central: Buffer[] = [];
    let posicao = 0;
    for (const e of this.entradas) {
      // Campos comuns aos dois cabeçalhos: versão, bandeiras, método, data, crc e tamanhos.
      const comum = Buffer.alloc(26);
      comum.writeUInt16LE(20, 0);
      comum.writeUInt16LE(BANDEIRAS, 2);
      comum.writeUInt16LE(DEFLATE, 4);
      comum.writeUInt16LE(hora, 6);
      comum.writeUInt16LE(dia, 8);
      comum.writeUInt32LE(e.crc, 10);
      comum.writeUInt32LE(e.dados.length, 14);
      comum.writeUInt32LE(e.tamanho, 18);
      comum.writeUInt16LE(e.nome.length, 22);
      const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comum, e.nome, e.dados]);
      const fim = Buffer.alloc(14);
      fim.writeUInt32LE(posicao, 10);
      central.push(
        Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), comum, fim, e.nome]),
      );
      locais.push(local);
      posicao += local.length;
    }
    const diretorio = Buffer.concat(central);
    const rodape = Buffer.alloc(22);
    rodape.write('PK\x05\x06', 0, 'latin1');
    rodape.writeUInt16LE(this.entradas.length, 8);
    rodape.writeUInt16LE(this.entradas.length, 10);
    rodape.writeUInt32LE(diretorio.length, 12);
    rodape.writeUInt32LE(posicao, 16);
    return Buffer.concat([...locais, diretorio, rodape]);
  }
}
