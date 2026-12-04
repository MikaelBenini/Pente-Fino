'use client';

// Tela de carregamento do painel com a cara do Pente Fino (pedido do dono em 04/12/2026: "ao
// trocar de negócio, se o navegador puxar uma tela de loading, estilize"). Na troca de negócio,
// diz para qual negócio está indo (o nome fica guardado na sessão do navegador durante a troca).
import { useState } from 'react';
import { Marca } from './marca';

export const CHAVE_TROCANDO = 'pf-trocando-negocio';

export function TelaCarregando() {
  const [indo] = useState(() => {
    try {
      return typeof window === 'undefined' ? null : sessionStorage.getItem(CHAVE_TROCANDO);
    } catch {
      return null;
    }
  });
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-dvh place-items-center bg-fundo px-6 text-tinta"
    >
      <div className="flex flex-col items-center gap-6 text-center">
        <Marca />
        <div aria-hidden className="h-1 w-40 overflow-hidden rounded-full bg-superficie-2">
          <div className="carregando-barra h-full w-1/3 rounded-full bg-modulo" />
        </div>
        <p className="text-lg font-semibold">
          {indo ? `Abrindo ${indo}…` : 'Abrindo o seu painel…'}
        </p>
      </div>
    </div>
  );
}
