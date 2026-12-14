import { metadadosRamo, PaginaDeRamo } from '@/componentes/site/pagina-ramo';
import { paginaRamo } from '@/conteudo/paginas-ramo';

const pagina = paginaRamo('/bot-de-whatsapp');
export const generateMetadata = () => metadadosRamo(pagina);

export default function Pagina() {
  return <PaginaDeRamo pagina={pagina} />;
}
