import type { Metadata } from 'next';
import { Casca } from '@/componentes/casca';
import { PrecosDoServidor } from '@/lib/precos-do-servidor';
import { tabelaDoSite } from '@/lib/servidor/precos';

/** Telas logadas não aparecem em buscador. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutApp({ children }: LayoutProps<'/'>) {
  return (
    <PrecosDoServidor tabela={await tabelaDoSite()}>
      <Casca>{children}</Casca>
    </PrecosDoServidor>
  );
}
