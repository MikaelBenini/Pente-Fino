import type { Metadata } from 'next';
import { TelaMentoria } from '@/componentes/telas/mentoria';

export const metadata: Metadata = { title: 'Mentoria' };

export default function Pagina() {
  return <TelaMentoria />;
}
