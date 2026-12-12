// Cifra de segredos guardados pela administração (segundo fator, senha do SMTP): AES-256-GCM com
// a PLATAFORMA_CHAVE (32 bytes). Formato: iv(12) + tag(16) + texto, em base64.
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export function cifrar(texto: string, chave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString('base64');
}

export function decifrar(cifrado: string, chave: Buffer): string {
  const b = Buffer.from(cifrado, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

/**
 * Chave de uma conta para dado sensível (ficha clínica, ADR 0017): derivada da PLATAFORMA_CHAVE
 * com HKDF-SHA256 e o id da conta. Vazamento do banco sozinho não abre nada; uma conta não abre a
 * ficha de outra mesmo com o mesmo segredo.
 */
export function chaveDaConta(
  chavePlataforma: Buffer,
  contaId: string,
  uso = 'ficha-clinica',
): Buffer {
  return Buffer.from(hkdfSync('sha256', chavePlataforma, contaId, `pente-fino/${uso}`, 32));
}

const uuidParaBytes = (u: string) => Buffer.from(u.replace(/-/g, ''), 'hex');
const bytesParaUuid = (b: Buffer) =>
  b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const assinatura = (chave: Buffer, dados: Buffer) =>
  createHmac('sha256', chaveDaConta(chave, 'plataforma', 'link-ficha'))
    .update(dados)
    .digest()
    .subarray(0, 16);

/**
 * Link assinado da ficha (o cliente responde sem login): conta e link no próprio token, com
 * HMAC. Quem não tem a chave não forja; o uso único e a validade ficam na tabela link_ficha.
 */
export function assinarLinkFicha(chave: Buffer, contaId: string, linkId: string): string {
  const dados = Buffer.concat([uuidParaBytes(contaId), uuidParaBytes(linkId)]);
  return Buffer.concat([dados, assinatura(chave, dados)]).toString('base64url');
}

export function lerLinkFicha(
  chave: Buffer,
  token: string,
): { contaId: string; linkId: string } | null {
  const b = Buffer.from(token, 'base64url');
  if (b.length !== 48) return null;
  const dados = b.subarray(0, 32);
  if (!timingSafeEqual(b.subarray(32), assinatura(chave, dados))) return null;
  return {
    contaId: bytesParaUuid(dados.subarray(0, 16)),
    linkId: bytesParaUuid(dados.subarray(16)),
  };
}

const assinaturaQr = (chave: Buffer, dados: Buffer) =>
  createHmac('sha256', chaveDaConta(chave, 'plataforma', 'qr-checkin'))
    .update(dados)
    .digest()
    .subarray(0, 16);

/**
 * QR do check-in na recepção (Fase 1c, A2; decisão do dono em 30/11/2026: fixo, para imprimir e
 * colar no balcão). Conta e unidade no token, com HMAC: quem não tem a chave não forja o QR de
 * outra unidade. Cada entrada fica registrada com o aluno, então o uso fora do balcão aparece.
 */
export function assinarQrCheckin(chave: Buffer, contaId: string, unidadeId: string): string {
  const dados = Buffer.concat([uuidParaBytes(contaId), uuidParaBytes(unidadeId)]);
  return Buffer.concat([dados, assinaturaQr(chave, dados)]).toString('base64url');
}

export function lerQrCheckin(
  chave: Buffer,
  token: string,
): { contaId: string; unidadeId: string } | null {
  const b = Buffer.from(token, 'base64url');
  if (b.length !== 48) return null;
  const dados = b.subarray(0, 32);
  if (!timingSafeEqual(b.subarray(32), assinaturaQr(chave, dados))) return null;
  return {
    contaId: bytesParaUuid(dados.subarray(0, 16)),
    unidadeId: bytesParaUuid(dados.subarray(16)),
  };
}

const assinaturaFoto = (chave: Buffer, fotoId: string, ate: number) =>
  createHmac('sha256', chaveDaConta(chave, 'plataforma', 'foto-instagram'))
    .update(`${fotoId}.${ate}`)
    .digest()
    .subarray(0, 16);

/**
 * Endereço assinado da foto de postagem (ADR 0026, I4): a Meta busca a foto por ele e a tela mostra
 * a miniatura. Vale pelo menos 24 horas (a validade de um contêiner na Meta); rascunho não fica em
 * endereço público. `ate` sobe de hora em hora, para o navegador reaproveitar a miniatura.
 */
export function caminhoDaFotoInstagram(chave: Buffer, fotoId: string, agora = new Date()): string {
  const hora = 3_600_000;
  const ate = (Math.floor(agora.getTime() / hora) + 25) * hora;
  return `/f/ig-${fotoId}.jpg?ate=${ate}&a=${assinaturaFoto(chave, fotoId, ate).toString('base64url')}`;
}

export function fotoInstagramAssinada(
  chave: Buffer,
  d: { fotoId: string; ate: string; a: string },
  agora = new Date(),
): boolean {
  const ate = Number(d.ate);
  if (!Number.isSafeInteger(ate) || ate <= agora.getTime()) return false;
  const a = Buffer.from(d.a, 'base64url');
  return a.length === 16 && timingSafeEqual(a, assinaturaFoto(chave, d.fotoId, ate));
}

/** Cifra de arquivo (foto do cliente, E3): AES-256-GCM, iv(12) + tag(16) + conteúdo, em bytes. */
export function cifrarBytes(dados: Buffer, chave: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]);
}

export function decifrarBytes(cifrado: Buffer, chave: Buffer): Buffer {
  const d = createDecipheriv('aes-256-gcm', chave, cifrado.subarray(0, 12));
  d.setAuthTag(cifrado.subarray(12, 28));
  return Buffer.concat([d.update(cifrado.subarray(28)), d.final()]);
}
