import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import { Provedores } from '@/componentes/provedores';
import { URL_SITE } from '@/lib/site';
import { SCRIPT_INSTALAR } from '@/lib/instalar-script';
import { SCRIPT_TEMA } from '@/lib/tema';
import './globals.css';

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-barlow',
  display: 'swap',
});
const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Pente Fino', template: '%s · Pente Fino' },
  description:
    'Sistema para barbearia, salão, estética e tatuagem: agenda, comanda, caixa, comissão e o lucro real.',
  applicationName: 'Pente Fino',
  // Respeita o tamanho de letra escolhido no celular (guia respect-os-text-scale): os textos
  // estão em rem e a raiz não fixa tamanho.
  other: { 'text-scale': 'scale' },
  metadataBase: new URL(URL_SITE),
  openGraph: { type: 'website', locale: 'pt_BR', siteName: 'Pente Fino' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Pente Fino', statusBarStyle: 'black-translucent' },
  icons: {
    // O favicon.ico de app/ o Next publica sozinho; o SVG precisa vir aqui junto do da Apple.
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: '/icones/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b0b0b',
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${barlow.variable} ${barlowCondensed.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_INSTALAR }} />
      </head>
      <body className="min-h-dvh">
        <Provedores>{children}</Provedores>
      </body>
    </html>
  );
}
