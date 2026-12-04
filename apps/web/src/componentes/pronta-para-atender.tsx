'use client';

import { passosDaUnidade, type ProntidaoUnidade } from '@pente-fino/shared';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { api } from '@/lib/api';

/**
 * O que a unidade precisa para atender (relatório de produção, 30/11/2026: a segunda unidade
 * ficava sem preço nem link e nada dizia o que faltava).
 */
export function ProntaParaAtender({ unidadeId }: { unidadeId: string }) {
  const q = useQuery({
    queryKey: ['unidades', 'prontidao'],
    queryFn: () => api<ProntidaoUnidade[]>('unidades/prontidao'),
    staleTime: 30_000,
  });
  const p = q.data?.find((x) => x.unidadeId === unidadeId);
  if (!p) return null;
  const { passos, faltam, pronta } = passosDaUnidade(p);
  if (pronta)
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-acao-texto">
        <Check aria-hidden className="size-4" /> Pronta para atender
      </p>
    );
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-borda p-3">
      <p className="text-sm font-semibold">
        Para atender: {faltam === 1 ? 'falta 1 passo' : `faltam ${faltam} passos`}
      </p>
      <ul className="flex flex-col gap-1 text-sm" aria-label="O que a unidade precisa para atender">
        {passos.map((x) => (
          <li key={x.item} className="flex items-center gap-2">
            {x.feito ? (
              <Check aria-hidden className="size-4 shrink-0 text-acao-texto" />
            ) : (
              <span
                aria-hidden
                className="size-4 shrink-0 rounded-full border-2 border-borda-forte"
              />
            )}
            {x.feito ? (
              <span className="text-tinta-suave">{x.texto}</span>
            ) : (
              <Link href={x.rota} className="font-semibold underline underline-offset-4">
                {x.texto}
              </Link>
            )}
            <span className="sr-only">{x.feito ? ' (feito)' : ' (falta)'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
