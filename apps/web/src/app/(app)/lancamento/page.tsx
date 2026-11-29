import type { Metadata } from 'next';
import { TelaLancamento } from '@/componentes/telas/lancamento';

export const metadata: Metadata = { title: 'Lançamento rápido' };

export default function Pagina() {
  return <TelaLancamento />;
}
