import type { Metadata } from 'next';
import { TelaTurmas } from '@/componentes/telas/turmas';

export const metadata: Metadata = { title: 'Turmas' };

export default function Pagina() {
  return <TelaTurmas />;
}
