import type { Metadata } from 'next';
import { RetornoInstagram } from '@/componentes/telas/instagram-retorno';

export const metadata: Metadata = { title: 'Conectar o Instagram' };

export default function Pagina() {
  return <RetornoInstagram />;
}
