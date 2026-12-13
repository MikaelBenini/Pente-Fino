import { unidadePublica } from '@/lib/servidor/pagina-publica';

// "App" do negócio sem loja: a página de agendamento instala no celular do cliente com o nome e a
// logo do negócio, e não do Pente Fino (que tem o próprio manifesto em /manifest.webmanifest).
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = await unidadePublica(slug);
  if (!u) return Response.json({ erro: 'Página não encontrada.' }, { status: 404 });
  const pagina = `/b/${slug}`;
  const fundo = u.visual?.paleta.papel ?? '#0b0b0b';
  return Response.json(
    {
      id: pagina,
      name: u.barbearia,
      // Embaixo do ícone cabem umas 12 letras; o celular corta o resto.
      short_name: u.barbearia,
      description: `Agende o seu horário: ${u.barbearia}.`,
      lang: 'pt-BR',
      start_url: pagina,
      scope: pagina,
      display: 'standalone',
      background_color: fundo,
      theme_color: fundo,
      icons: [192, 512].flatMap((t) =>
        ['any', 'maskable'].map((purpose) => ({
          src: `${pagina}/icone/${t}`,
          sizes: `${t}x${t}`,
          type: 'image/png',
          purpose,
        })),
      ),
    },
    {
      headers: {
        'content-type': 'application/manifest+json; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    },
  );
}
