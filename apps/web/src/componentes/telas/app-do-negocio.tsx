'use client';

import { formatarDiaPorExtenso, formatarHora, type HorarioDoLink } from '@pente-fino/shared';
import { useQueries } from '@tanstack/react-query';
import { CalendarClock, ChevronRight, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Botao } from '@pente-fino/ui';
import { api } from '@/lib/api';
import { useInstalarApp } from '@/lib/instalar';
import { esquecerHorarios, guardarHorario, horariosDaqui } from '@/lib/meus-horarios';
import { PassosIphone, ResultadoInstalar } from '../instalar-app';

/** Horários marcados por este aparelho, com a situação de agora (remarcado ou cancelado). */
export function MeusHorarios({ slug }: { slug: string }) {
  const [guardados, setGuardados] = useState(() => horariosDaqui(slug));
  const consultas = useQueries({
    queries: guardados.map((g) => ({
      queryKey: ['publico', 'horario', g.token, 'resumo'],
      queryFn: () => api<HorarioDoLink>(`publico/horario/${g.token}`),
      retry: false,
    })),
  });
  const marcados = consultas
    .map((c, i) => ({ h: c.data, token: guardados[i]!.token }))
    .filter((x) => x.h?.situacao === 'marcado' || x.h?.situacao === 'confirmado');
  // Remarcado para mais longe: guarda a data nova, senão ele sairia da lista antes da hora.
  useEffect(() => {
    for (const { h, token } of marcados)
      if (h && guardados.find((g) => g.token === token)?.inicio !== h.inicio)
        guardarHorario({ slug, token, inicio: h.inicio });
  });
  if (!marcados.length) return null;
  return (
    <section
      aria-labelledby="seus-horarios"
      className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="seus-horarios" className="text-lg font-semibold">
          {marcados.length === 1 ? 'Seu horário' : 'Seus horários'}
        </h2>
        <button
          type="button"
          onClick={() => {
            esquecerHorarios(slug);
            setGuardados([]);
          }}
          className="min-h-11 text-sm text-tinta-suave underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
        >
          Tirar deste aparelho
        </button>
      </div>
      <ul className="flex flex-col">
        {marcados.map(({ h, token }) => (
          <li key={token}>
            <a
              href={`/horario?t=${token}`}
              className="flex min-h-12 items-center gap-3 rounded-md font-semibold focus-visible:outline-2 focus-visible:outline-foco"
            >
              <CalendarClock aria-hidden className="size-5 shrink-0 text-modulo-texto" />
              <span className="min-w-0 flex-1">
                {formatarDiaPorExtenso(h!.inicio)}, {formatarHora(h!.inicio)}
                <span className="block text-sm font-normal text-tinta-suave">
                  {h!.servicos.join(' + ')} com {h!.profissional}
                </span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-tinta-suave" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Convite para pôr a página na tela do celular, com o nome e a logo do negócio. */
export function InstalarNegocio({ nome }: { nome: string }) {
  const { modo, instalar, resultado, ocupado } = useInstalarApp();
  const [aberto, setAberto] = useState(false);
  if ((modo !== 'botao' && modo !== 'iphone') || resultado === 'instalado')
    return resultado ? <ResultadoInstalar r={resultado} nome={nome} /> : null;
  return (
    <section
      aria-labelledby="titulo-instalar-negocio"
      className="flex flex-col gap-3 border-t border-borda pt-5 md:hidden"
    >
      <h2 id="titulo-instalar-negocio" className="font-semibold">
        Deixe na tela do seu celular
      </h2>
      <p className="text-sm text-tinta-suave">
        Abre como um app, com o nome do lugar, para marcar e ver os seus horários. Sem loja.
      </p>
      {modo === 'iphone' && aberto ? (
        <PassosIphone />
      ) : (
        <Botao
          variante="secundario"
          className="self-start"
          carregando={ocupado}
          onClick={() => (modo === 'iphone' ? setAberto(true) : void instalar())}
        >
          <Smartphone aria-hidden className="size-5" />
          {modo === 'iphone' ? 'Como colocar na tela' : 'Colocar na tela'}
        </Botao>
      )}
      <ResultadoInstalar r={resultado} nome={nome} />
    </section>
  );
}
