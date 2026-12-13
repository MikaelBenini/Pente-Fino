import { iconeDoNegocio } from '@/lib/servidor/imagem-previa';
import { unidadePublica } from '@/lib/servidor/pagina-publica';

/** Só os tamanhos que o manifesto e o iPhone pedem. */
const TAMANHOS = new Set(['180', '192', '512']);

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; tamanho: string }> },
) {
  const { slug, tamanho } = await params;
  const u = TAMANHOS.has(tamanho) ? await unidadePublica(slug) : null;
  if (!u) return new Response(null, { status: 404 });
  return iconeDoNegocio({ previa: u.previa, nome: u.barbearia, lado: Number(tamanho) });
}
