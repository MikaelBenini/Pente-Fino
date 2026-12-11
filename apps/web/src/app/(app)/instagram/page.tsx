import type { Metadata } from 'next';
import { TelaInstagram } from '@/componentes/telas/instagram';

export const metadata: Metadata = { title: 'Instagram' };

export default function Pagina() {
  return <TelaInstagram />;
}
