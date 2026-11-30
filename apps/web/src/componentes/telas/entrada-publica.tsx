'use client';

// /entrada?t=token: o aluno lê o QR fixo do balcão, digita o celular do cadastro e entra (Fase 1c,
// A2). Sem login. O celular fica guardado neste aparelho para a próxima vez ser um toque só.
import type { CheckinDoAluno, QrDoCheckin } from '@pente-fino/shared';
import { Botao, Campo, Carregando, EstadoVazio } from '@pente-fino/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck, SearchX } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { Moldura } from './agendar';

const GUARDADO = 'pf-checkin-telefone';

function lerGuardado(): string {
  try {
    return localStorage.getItem(GUARDADO) ?? '';
  } catch {
    return '';
  }
}

export function TelaEntradaPublica() {
  const token = useSearchParams().get('t') ?? '';
  const valido = /^[A-Za-z0-9_-]{60,70}$/.test(token);
  const qr = useQuery({
    queryKey: ['publico', 'checkin', token],
    queryFn: () => api<QrDoCheckin>(`publico/checkin/${token}`),
    enabled: valido,
    retry: false,
  });
  const [telefone, setTelefone] = useState(lerGuardado);
  const entrar = useMutation({
    mutationFn: (t: string) =>
      api<CheckinDoAluno>(`publico/checkin/${token}`, { corpo: { telefone: t } }),
    onSuccess: (_r, t) => {
      try {
        localStorage.setItem(GUARDADO, t);
      } catch {
        // Sem armazenamento: digita de novo da próxima vez.
      }
    },
  });

  if (!valido || qr.isError)
    return (
      <Moldura>
        <EstadoVazio
          icone={SearchX}
          titulo="Este QR não abre"
          texto="Leia de novo o QR do balcão ou fale com a recepção."
        />
      </Moldura>
    );
  if (!qr.data)
    return (
      <Moldura>
        <Carregando />
      </Moldura>
    );

  const r = entrar.data;
  if (r)
    return (
      <Moldura>
        <EstadoVazio
          icone={CircleCheck}
          titulo={
            r.repetido ? `${r.primeiroNome}, você já entrou hoje` : `Bom treino, ${r.primeiroNome}!`
          }
          texto={
            r.repetido
              ? `Seu check-in de hoje foi às ${r.hora}.`
              : r.restam === null
                ? `Entrada às ${r.hora} na ${qr.data.unidade}.`
                : `Entrada às ${r.hora}. ${r.restam === 1 ? 'Resta 1 entrada' : `Restam ${r.restam} entradas`} neste mês.`
          }
          acao={
            r.vencidaEm ? (
              <Aviso tom="aviso">
                Sua mensalidade venceu em {r.vencidaEm.slice(8, 10)}/{r.vencidaEm.slice(5, 7)}.
                Acerte na recepção para continuar entrando.
              </Aviso>
            ) : undefined
          }
        />
      </Moldura>
    );

  return (
    <Moldura>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-tinta-suave">
          {qr.data.negocio} · {qr.data.unidade}
        </p>
        <h1 className="text-3xl font-bold">Check-in</h1>
      </header>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          entrar.mutate(telefone);
        }}
      >
        <Campo
          id="entrada-telefone"
          rotulo="Seu celular (o do cadastro)"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
        />
        {entrar.error && (
          <Aviso tom="erro">
            {entrar.error instanceof ErroApi
              ? entrar.error.message
              : 'Não foi possível agora. Tente de novo.'}
          </Aviso>
        )}
        <Botao
          type="submit"
          carregando={entrar.isPending}
          disabled={telefone.replace(/\D/g, '').length < 10}
        >
          Fazer check-in
        </Botao>
      </form>
    </Moldura>
  );
}
