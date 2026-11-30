import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Carregando } from '@pente-fino/ui';
import { TelaAulasPublica } from '@/componentes/telas/aulas-publica';

// Link das turmas para o aluno reservar: fora dos buscadores e sem enviar a URL adiante.
export const metadata: Metadata = {
  title: 'Reservar aula',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Pagina() {
  return (
    <Suspense fallback={<Carregando />}>
      <TelaAulasPublica />
    </Suspense>
  );
}
