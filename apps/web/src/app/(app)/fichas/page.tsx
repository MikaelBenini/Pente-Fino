import type { Metadata } from 'next';
import { TelaFichas } from '@/componentes/telas/fichas';

export const metadata: Metadata = { title: 'Fichas' };

export default function Pagina() {
  return <TelaFichas />;
}
