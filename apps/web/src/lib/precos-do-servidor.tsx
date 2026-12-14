'use client';

import { TABELA_ATUAL, type TabelaPrecosPlanos } from '@pente-fino/shared';
import { createContext, useContext, type ReactNode } from 'react';

const Contexto = createContext<TabelaPrecosPlanos>(TABELA_ATUAL);

/** Os preços que o servidor leu do painel (`tabelaDoSite`): a tela abre com eles, sem trocar depois. */
export function PrecosDoServidor({
  tabela,
  children,
}: {
  tabela: TabelaPrecosPlanos;
  children: ReactNode;
}) {
  return <Contexto value={tabela}>{children}</Contexto>;
}

export const usePrecosDoServidor = () => useContext(Contexto);
