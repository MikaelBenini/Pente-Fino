// Envio pela API oficial do WhatsApp (ADR 0038): botões e listas no menu, modelo fora das 24 horas.
import { chaveDaConta, decifrar, type EnvioOficial } from '@pente-fino/db';
import type { CredencialOficial, Enviado, WhatsappOficial } from '@pente-fino/whatsapp';

export function credencialDe(e: EnvioOficial, chavePlataforma: string): CredencialOficial {
  return {
    telefoneId: e.telefoneId,
    wabaId: e.wabaId,
    token: decifrar(e.tokenCifrado, chaveDaConta(chavePlataforma, e.contaId, 'whatsapp-oficial')),
  };
}

export async function enviarPelaOficial(
  meta: WhatsappOficial,
  chavePlataforma: string,
  d: {
    oficial: EnvioOficial;
    telefone: string;
    texto: string;
    jpeg: Buffer | null;
    pdf: { conteudo: Buffer; nome: string } | null;
  },
): Promise<Enviado> {
  const c = credencialDe(d.oficial, chavePlataforma);
  if (d.oficial.modelo) return meta.enviarModelo(c, d.telefone, d.oficial.modelo);
  if (d.pdf) return meta.enviarDocumento(c, d.telefone, d.pdf.conteudo, d.pdf.nome);
  if (d.jpeg) return meta.enviarImagem(c, d.telefone, d.jpeg, d.texto);
  if (!d.oficial.toque) return meta.enviarTexto(c, d.telefone, d.texto);
  let ultima: Enviado | null = null;
  for (const m of d.oficial.toque) {
    try {
      ultima = await meta.enviarToque(c, d.telefone, m);
    } catch (e) {
      // Já saiu uma parte: tentar tudo de novo repetiria a primeira lista para o cliente.
      if (ultima) return ultima;
      throw e;
    }
  }
  return ultima!;
}
