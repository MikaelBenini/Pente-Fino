import { metadadosComparativo, PaginaComparativo } from '@/componentes/site/pagina-comparativo';
import { concorrente } from '@/conteudo/comparativos';

const c = concorrente('barbeiro-app');
export const metadata = metadadosComparativo(
  'Pente Fino ou Barbeiro.app? Comparação de preço e recursos',
  'Pente Fino e Barbeiro.app lado a lado: quanto custa para 1, 3 e 5 barbeiros, teste, WhatsApp, comissão e lucro por serviço, com a fonte e a data de cada dado.',
  '/comparativo/barbeiro-app',
);

export default function Pagina() {
  return <PaginaComparativo c={c} />;
}
