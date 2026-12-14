'use client';

import { cn } from '@pente-fino/ui';
import { type ReactNode, useId, useState } from 'react';
import { eventoGoogle } from './tag-google';

export type Publico = 'bot' | 'sistema';

/**
 * "O que você precisa?" (ADR 0036): o bot e o sistema são para públicos diferentes e, lado a lado,
 * pareciam o mesmo produto por preços parecidos. A pessoa escolhe e vê só o que é dela. O outro
 * lado continua na página (escondido), para o Google ler os dois.
 */
export function EscolhaPublico({
  inicial,
  precoBot,
  precoSistema,
  bot,
  sistema,
}: {
  inicial: Publico;
  precoBot: string;
  precoSistema: string;
  bot: ReactNode;
  sistema: ReactNode;
}) {
  const [publico, setPublico] = useState<Publico>(inicial);
  const id = useId();
  const opcoes = [
    {
      valor: 'bot',
      titulo: 'Responder no WhatsApp',
      texto: 'Loja, restaurante, oficina, serviços. O bot atende, mostra preços e recebe pedidos.',
      preco: `${precoBot} por mês`,
    },
    {
      valor: 'sistema',
      titulo: 'Controlar o negócio',
      texto: 'Barbearia, salão, estética, tatuagem. Agenda, comanda, caixa, comissão e lucro.',
      preco: `A partir de ${precoSistema} por mês`,
    },
  ] as const;
  return (
    <div className="flex flex-col gap-10">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-3 text-xl font-semibold">O que você precisa?</legend>
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={cn(
              'flex cursor-pointer gap-3 rounded-xl border p-5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco',
              publico === o.valor
                ? 'border-modulo bg-superficie'
                : 'border-borda hover:border-borda-forte',
            )}
          >
            <input
              type="radio"
              name={id}
              value={o.valor}
              checked={publico === o.valor}
              onChange={() => {
                setPublico(o.valor);
                eventoGoogle('escolher_publico', { publico: o.valor });
              }}
              className="mt-1 size-5 shrink-0 accent-modulo"
            />
            <span className="flex flex-col gap-1">
              <span className="text-lg font-semibold">{o.titulo}</span>
              <span className="text-tinta-suave">{o.texto}</span>
              <span className="font-semibold tabular-nums">{o.preco}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div hidden={publico !== 'bot'}>{bot}</div>
      <div hidden={publico !== 'sistema'}>{sistema}</div>
    </div>
  );
}
