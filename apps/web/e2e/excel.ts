import { deflateRawSync } from 'node:zlib';

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Um .xlsx mínimo, com textos compartilhados e XML comprimido, como o Excel grava. */
export function excel(linhas: (string | number)[][]): Buffer {
  const textos: string[] = [];
  const celula = (v: string | number, c: number, l: number) => {
    const ref = `${String.fromCharCode(65 + c)}${l + 1}`;
    if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
    if (!v) return '';
    textos.push(v);
    return `<c r="${ref}" t="s"><v>${textos.length - 1}</v></c>`;
  };
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const folha = `<worksheet ${NS}><sheetData>${linhas
    .map((l, i) => `<row r="${i + 1}">${l.map((v, c) => celula(v, c, i)).join('')}</row>`)
    .join('')}</sheetData></worksheet>`;
  const arquivos: Record<string, string> = {
    'xl/workbook.xml': `<workbook ${NS} xmlns:r="${REL}"><sheets><sheet name="Dados" sheetId="1" r:id="rId7"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="${REL}/worksheet" Target="worksheets/dados.xml"/></Relationships>`,
    'xl/worksheets/dados.xml': folha,
    'xl/sharedStrings.xml': `<sst ${NS}>${textos.map((t) => `<si><t>${escapar(t)}</t></si>`).join('')}</sst>`,
  };
  const partes: Buffer[] = [];
  const central: Buffer[] = [];
  let em = 0;
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = Buffer.from(nome);
    const cru = Buffer.from(texto);
    const dados = deflateRawSync(cru);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(cru.length, 22);
    local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(dados.length, 20);
    c.writeUInt32LE(cru.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(em, 42);
    partes.push(local, n, dados);
    central.push(c, n);
    em += 30 + n.length + dados.length;
  }
  const dir = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(Object.keys(arquivos).length, 8);
  fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(dir.length, 12);
  fim.writeUInt32LE(em, 16);
  return Buffer.concat([...partes, dir, fim]);
}
