// Leitura da primeira aba de um Excel (.xlsx) no próprio navegador, sem biblioteca: o arquivo é um
// ZIP com XML dentro. Só texto e número interessam à importação; fórmula vem pelo resultado.

const LIMITE_ABERTO = 40_000_000;

async function abrir(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<(nome: string) => Promise<string | null>> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Fim do diretório central: assinatura nos últimos 64 KB (pode haver comentário depois).
  let fim = bytes.length - 22;
  const minimo = Math.max(0, fim - 65_536);
  while (fim >= minimo && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < minimo || fim < 0) throw new Error('não é um arquivo do Excel');
  const entradas = new Map<
    string,
    { metodo: number; tamanho: number; aberto: number; em: number }
  >();
  let p = v.getUint32(fim + 16, true);
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    const nome = v.getUint16(p + 28, true);
    entradas.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nome)), {
      metodo: v.getUint16(p + 10, true),
      tamanho: v.getUint32(p + 20, true),
      aberto: v.getUint32(p + 24, true),
      em: v.getUint32(p + 42, true),
    });
    p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (nome) => {
    const e = entradas.get(nome);
    if (!e) return null;
    if (e.aberto > LIMITE_ABERTO) throw new Error('planilha grande demais');
    const inicio = e.em + 30 + v.getUint16(e.em + 26, true) + v.getUint16(e.em + 28, true);
    const dados = bytes.subarray(inicio, inicio + e.tamanho);
    if (e.metodo === 0) return new TextDecoder().decode(dados);
    const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(fluxo).text();
  };
}

const xml = (t: string) => new DOMParser().parseFromString(t, 'application/xml');
const marcas = (d: Document | Element, nome: string) => [...d.getElementsByTagNameNS('*', nome)];
/** Texto de uma célula ou item: junta os pedaços com formatação, sem a pronúncia (rPh). */
const texto = (e: Element) =>
  marcas(e, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('');

/** "AB12" → 27 (coluna a partir de 0). */
function indiceDaColuna(ref: string): number {
  let n = 0;
  for (const c of ref.replace(/\d+$/, '')) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Número guardado em notação científica (telefone) volta a ser só dígitos. */
const numero = (t: string) => (/e\+?\d+$/i.test(t) ? String(Math.round(Number(t))) : t);

/** Linhas da primeira aba, com as células vazias no lugar. */
export async function lerXlsx(bytes: Uint8Array<ArrayBuffer>): Promise<string[][]> {
  const ler = await abrir(bytes);
  const livro = await ler('xl/workbook.xml');
  if (!livro) throw new Error('não é um arquivo do Excel');
  const aba = marcas(xml(livro), 'sheet')[0];
  const id = aba?.getAttributeNS(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'id',
  );
  const relacoes = await ler('xl/_rels/workbook.xml.rels');
  const alvo = relacoes
    ? marcas(xml(relacoes), 'Relationship')
        .find((r) => r.getAttribute('Id') === id)
        ?.getAttribute('Target')
    : null;
  const caminho = alvo ? (alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`) : null;
  const folha = await ler(caminho ?? 'xl/worksheets/sheet1.xml');
  if (!folha) throw new Error('planilha sem aba');
  const compartilhados = await ler('xl/sharedStrings.xml');
  const textos = compartilhados ? marcas(xml(compartilhados), 'si').map(texto) : [];

  const linhas: string[][] = [];
  for (const r of marcas(xml(folha), 'row')) {
    const linha: string[] = [];
    for (const c of marcas(r, 'c')) {
      const ref = c.getAttribute('r');
      const col = ref ? indiceDaColuna(ref) : linha.length;
      if (col < 0 || col > 500) continue;
      while (linha.length < col) linha.push('');
      const valor = marcas(c, 'v')[0]?.textContent ?? '';
      const tipo = c.getAttribute('t');
      linha[col] =
        tipo === 's'
          ? (textos[Number(valor)] ?? '')
          : tipo === 'inlineStr'
            ? texto(c)
            : tipo === 'b'
              ? valor === '1'
                ? 'sim'
                : 'não'
              : tipo
                ? valor
                : numero(valor);
    }
    const n = Number(r.getAttribute('r'));
    // Linhas em branco não vêm no arquivo: o número da linha mantém o relatório de erros certo.
    while (n && n <= 100_000 && linhas.length < n - 1) linhas.push([]);
    linhas.push(linha);
  }
  return linhas;
}
