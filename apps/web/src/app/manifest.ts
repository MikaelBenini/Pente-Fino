import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    // id fixo: o navegador reconhece o app instalado mesmo se o start_url mudar (guia pwa/install-web-app).
    id: '/app',
    name: 'Pente Fino',
    short_name: 'Pente Fino',
    description:
      'Atendimento no WhatsApp e gestão do seu negócio: agenda, comandas, comissões e lucro real.',
    lang: 'pt-BR',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0b0b0b',
    theme_color: '#0b0b0b',
    icons: [
      { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icones/icone-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
