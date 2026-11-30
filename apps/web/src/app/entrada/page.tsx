import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Carregando } from '@pente-fino/ui';
import { TelaEntradaPublica } from '@/componentes/telas/entrada-publica';

// O QR do balcão (check-in pelo aluno): fora dos buscadores e sem enviar a URL adiante.
export const metadata: Metadata = {
  title: 'Check-in',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <TelaEntradaPublica />
    </Suspense>
  );
}
