import { metadadosRamo, PaginaDeRamo } from '@/componentes/site/pagina-ramo';
import { paginaRamo } from '@/conteudo/paginas-ramo';

const pagina = paginaRamo('/sistema-para-estudio-de-tatuagem');
export const generateMetadata = () => metadadosRamo(pagina);

export default function Pagina() {
  return <PaginaDeRamo pagina={pagina} />;
}
