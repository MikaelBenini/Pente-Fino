// Fotos do site da barbearia (lote 7c): /f/<id>-640.webp e /f/<id>-1600.webp. Vêm da API e
// ficam guardadas no navegador por um ano (o arquivo de um id nunca muda). Também o PDF do menu
// do bot (/f/<id>.pdf), que no Direct do Instagram vai como link (ADR 0026, I3).
import {
  NOME_ARQUIVO_FOTO,
  NOME_ARQUIVO_FOTO_INSTAGRAM,
  NOME_ARQUIVO_PDF_MENU,
} from '@pente-fino/shared';
import { urlDaApi } from '@/lib/servidor/sessao';

export async function GET(
  req: Request,
  ctx: { params: Promise<{ arquivo: string }> },
): Promise<Response> {
  const { arquivo } = await ctx.params;
  if (NOME_ARQUIVO_FOTO_INSTAGRAM.test(arquivo)) return fotoDePostagem(req, arquivo);
  const pdf = NOME_ARQUIVO_PDF_MENU.test(arquivo);
  if (!pdf && !NOME_ARQUIVO_FOTO.test(arquivo))
    return new Response('Arquivo não encontrado.', { status: 404 });
  const r = await fetch(`${urlDaApi()}/publico/${pdf ? 'arquivos' : 'fotos'}/${arquivo}`).catch(
    () => null,
  );
  if (!r?.ok || !r.body) return new Response('Arquivo não encontrado.', { status: 404 });
  return new Response(r.body, {
    headers: {
      'content-type': pdf ? 'application/pdf' : 'image/webp',
      'x-content-type-options': 'nosniff',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

/**
 * Foto de postagem do Instagram (ADR 0026, I4): /f/ig-<id>.jpg?ate=...&a=..., endereço assinado
 * que a Meta usa para buscar a foto. A API confere a assinatura e a validade.
 */
async function fotoDePostagem(req: Request, arquivo: string): Promise<Response> {
  const q = new URL(req.url).searchParams;
  const assinatura = new URLSearchParams({ ate: q.get('ate') ?? '', a: q.get('a') ?? '' });
  const r = await fetch(`${urlDaApi()}/publico/instagram/${arquivo}?${assinatura}`).catch(
    () => null,
  );
  if (!r?.ok || !r.body) return new Response('Arquivo não encontrado.', { status: 404 });
  return new Response(r.body, {
    headers: {
      'content-type': 'image/jpeg',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=3600',
    },
  });
}
