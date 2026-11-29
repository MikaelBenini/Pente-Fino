'use client';

// /ficha?t=token: o cliente responde a ficha sozinho, antes do atendimento (Fase 1d, E1). Sem
// login; o link vale 7 dias e uma vez só.
import type { FichaDoLink } from '@pente-fino/shared';
import { Carregando, EstadoVazio } from '@pente-fino/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck, SearchX } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { api, ErroApi } from '@/lib/api';
import { FormularioFicha } from '../formulario-ficha';
import { Moldura } from './agendar';

export function TelaFichaPublica() {
  const token = useSearchParams().get('t') ?? '';
  const valido = /^[A-Za-z0-9_-]{60,70}$/.test(token);
  const f = useQuery({
    queryKey: ['publico', 'ficha', token],
    queryFn: () => api<FichaDoLink>(`publico/ficha/${token}`),
    enabled: valido,
    retry: false,
  });
  const enviar = useMutation({
    mutationFn: (d: { respostas: Record<string, boolean | string>; aceitouTermo: boolean }) =>
      api(`publico/ficha/${token}`, { corpo: d }),
  });

  if (!valido || f.isError)
    return (
      <Moldura>
        <EstadoVazio
          icone={SearchX}
          titulo="Este link não abre mais"
          texto="Ele vale por 7 dias e uma vez só. Peça um novo à equipe."
        />
      </Moldura>
    );
  if (f.isPending)
    return (
      <Moldura>
        <Carregando />
      </Moldura>
    );
  const d = f.data;
  if (enviar.isSuccess)
    return (
      <Moldura>
        <EstadoVazio
          icone={CircleCheck}
          titulo="Pronto, recebemos"
          texto={`Obrigado, ${d.cliente}. A equipe de ${d.negocio} já tem as suas respostas para o atendimento.`}
        />
      </Moldura>
    );
  return (
    <Moldura>
      <header className="flex flex-col gap-1">
        <p className="text-tinta-suave">{d.negocio}</p>
        <h1 className="text-2xl font-semibold">Olá, {d.cliente}! Responda antes do atendimento</h1>
        <p className="text-tinta-suave">{d.nome}. Leva uns 2 minutos.</p>
      </header>
      <section className="rounded-lg border border-borda bg-superficie p-5">
        <FormularioFicha
          id="ficha-publica"
          perguntas={d.perguntas}
          termo={d.termo}
          enviando={enviar.isPending}
          rotuloEnviar="Enviar respostas"
          onEnviar={async (respostas, aceitouTermo) => {
            try {
              await enviar.mutateAsync({ respostas, aceitouTermo });
            } catch (e) {
              throw new Error(e instanceof ErroApi ? e.message : 'Não foi possível enviar agora.');
            }
          }}
        />
      </section>
      <p className="text-sm text-tinta-suave">{d.privacidade}</p>
    </Moldura>
  );
}
