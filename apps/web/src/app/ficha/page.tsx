import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Carregando } from '@pente-fino/ui';
import { TelaFichaPublica } from '@/componentes/telas/ficha-publica';

// O link é pessoal (dá acesso à ficha do cliente): fora dos buscadores e sem enviar a URL.
export const metadata: Metadata = {
  title: 'Sua ficha',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <TelaFichaPublica />
    </Suspense>
  );
}
