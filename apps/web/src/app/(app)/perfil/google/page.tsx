import type { Metadata } from 'next';
import { RetornoAgendaGoogle } from '@/componentes/telas/agenda-google-retorno';

export const metadata: Metadata = { title: 'Conectar a Agenda Google' };

export default function Pagina() {
  return <RetornoAgendaGoogle />;
}
