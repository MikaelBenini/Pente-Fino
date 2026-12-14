import Link from 'next/link';
import { Marca } from '../marca';
import { LinkCadastro } from './oferta-lancamento';

export function CabecalhoSite() {
  return (
    <header className="cabecalho-rolagem sticky top-0 z-30 border-b border-borda bg-fundo/90 backdrop-blur supports-[backdrop-filter]:bg-fundo/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Pente Fino, página inicial"
          className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foco"
        >
          <Marca compacta nomeSoNoComputador />
        </Link>
        <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/recursos"
            className="hidden min-h-11 items-center rounded-md px-2 font-medium text-tinta-suave hover:text-tinta sm:inline-flex sm:px-3"
          >
            Recursos
          </Link>
          <Link
            href="/melhor-sistema-para-barbearia"
            className="hidden min-h-11 items-center rounded-md px-2 font-medium text-tinta-suave hover:text-tinta sm:inline-flex sm:px-3"
          >
            Comparar
          </Link>
          <Link
            href="/indique"
            className="hidden min-h-11 items-center rounded-md px-2 font-medium text-tinta-suave hover:text-tinta lg:inline-flex lg:px-3"
          >
            Indique e ganhe
          </Link>
          <Link
            href="/planos"
            className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-tinta-suave hover:text-tinta sm:px-3"
          >
            Planos
          </Link>
          <Link
            href="/entrar"
            className="inline-flex min-h-11 items-center rounded-md px-2 font-medium text-tinta-suave hover:text-tinta sm:px-3"
          >
            Entrar
          </Link>
          <LinkCadastro className="px-3 whitespace-nowrap sm:px-5">Testar grátis</LinkCadastro>
        </nav>
      </div>
    </header>
  );
}
