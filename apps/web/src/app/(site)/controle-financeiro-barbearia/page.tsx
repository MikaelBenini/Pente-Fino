import { metadadosBusca, PaginaDeBusca } from '@/componentes/site/pagina-busca';
import { paginaBusca } from '@/conteudo/paginas-busca';

const pagina = paginaBusca('/controle-financeiro-barbearia');
export const generateMetadata = () => metadadosBusca(pagina);

export default function Pagina() {
  return <PaginaDeBusca pagina={pagina} />;
}
