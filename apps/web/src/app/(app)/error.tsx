'use client';

import { Botao } from '@pente-fino/ui';
import { useEffect } from 'react';
import { ehVersaoAntiga, recarregarSeVersaoNova } from '@/lib/versao-nova';

/** Erro numa tela do painel: com versão nova no ar, recarrega sozinho; senão, deixa tentar de novo. */
export default function ErroDaTela({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (!recarregarSeVersaoNova(error)) console.error(error);
  }, [error]);
  const versaoNova = ehVersaoAntiga(error);
  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-start gap-3 py-12">
      <h1 className="text-xl font-semibold">
        {versaoNova ? 'Saiu uma versão nova do sistema' : 'Esta tela não abriu'}
      </h1>
      <p className="text-tinta-suave">
        {versaoNova
          ? 'Recarregue a página para usar a versão nova. Nada do que você salvou se perdeu.'
          : 'Tente de novo. Se continuar, recarregue a página ou fale com o suporte.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {versaoNova ? (
          <Botao onClick={() => window.location.reload()}>Recarregar a página</Botao>
        ) : (
          <>
            <Botao onClick={() => reset()}>Tentar de novo</Botao>
            <Botao variante="secundario" onClick={() => window.location.reload()}>
              Recarregar a página
            </Botao>
          </>
        )}
      </div>
    </div>
  );
}
