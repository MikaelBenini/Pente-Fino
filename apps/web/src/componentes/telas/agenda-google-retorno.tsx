'use client';

// Volta do login do Google (ADR 0030): manda o código para a API trocar pelo acesso e volta ao
// Perfil.
import { useQueryClient } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { CHAVE_AGENDA_GOOGLE } from '../agenda-google';
import { Aviso } from '../aviso';
import { CabecalhoPagina } from '../pagina';

export function RetornoAgendaGoogle() {
  const q = useSearchParams();
  const codigo = q.get('code') ?? '';
  const estado = q.get('state') ?? '';
  const rota = useRouter();
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(
    codigo && estado
      ? null
      : q.get('error') === 'access_denied'
        ? 'Você saiu do login do Google sem liberar a agenda. Nada mudou.'
        : 'O login do Google voltou incompleto. Comece de novo.',
  );
  // O código vale uma vez só: o efeito repetido não pode gastar de novo.
  const enviado = useRef(false);

  useEffect(() => {
    if (enviado.current || !codigo || !estado) return;
    enviado.current = true;
    api('me/agenda-google/retorno', { corpo: { codigo, estado } })
      .then(async () => {
        await cliente.invalidateQueries({ queryKey: CHAVE_AGENDA_GOOGLE });
        rota.replace('/perfil?aba=integracoes');
      })
      .catch((e: unknown) =>
        setErro(e instanceof ErroApi ? e.message : 'Não deu para conectar. Comece de novo.'),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez, com o que veio no endereço
  }, []);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <CabecalhoPagina titulo="Conectar a Agenda Google" />
      {erro ? (
        <>
          <Aviso tom="erro">{erro}</Aviso>
          <Link
            href="/perfil?aba=integracoes"
            className="inline-flex min-h-11 items-center self-start font-semibold text-acao-texto underline underline-offset-4"
          >
            Voltar para o Perfil
          </Link>
        </>
      ) : (
        <p role="status" className="flex items-center gap-3 text-tinta-suave">
          <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          Conectando a agenda...
        </p>
      )}
    </div>
  );
}
