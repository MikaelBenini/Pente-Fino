import type { Metadata } from 'next';
import { TelaCheckin } from '@/componentes/telas/checkin';

export const metadata: Metadata = { title: 'Check-in' };

export default function Pagina() {
  return <TelaCheckin />;
}
