import type { Metadata } from 'next';
import { TelaAgendamentoOnline } from '@/componentes/telas/agendamento-online';

export const metadata: Metadata = { title: 'Agendamento online' };

export default function Pagina() {
  return <TelaAgendamentoOnline />;
}
