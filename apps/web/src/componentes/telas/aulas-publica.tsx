'use client';

// /aulas?t=token: o aluno digita o celular do cadastro, vê as aulas dos próximos 7 dias e reserva
// ou cancela a vaga (Fase 1c, A4). Sem login; só com o plano de acesso em dia. O celular fica
// guardado neste aparelho (o mesmo do check-in pelo QR).
import { DIAS_SEMANA, formatarData, type AulaDoLink, type AulasDoLink } from '@pente-fino/shared';
import { Botao, Campo, EstadoVazio } from '@pente-fino/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SearchX } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { Moldura } from './agendar';

const GUARDADO = 'pf-checkin-telefone';
const lerGuardado = () => {
  try {
    return localStorage.getItem(GUARDADO) ?? '';
  } catch {
    return '';
  }
};
const guardar = (t: string) => {
  try {
    localStorage.setItem(GUARDADO, t);
  } catch {
    // Sem armazenamento: digita de novo da próxima vez.
  }
};
const nomeDoDia = (dia: string) =>
  `${DIAS_SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()]}, ${formatarData(`${dia}T12:00:00Z`).slice(0, 5)}`;

export function TelaAulasPublica() {
  const token = useSearchParams().get('t') ?? '';
  const valido = /^[A-Za-z0-9_-]{60,70}$/.test(token);
  const [digitado, setDigitado] = useState(lerGuardado);
  const [telefone, setTelefone] = useState<string | null>(null);
  const cliente = useQueryClient();
  const chave = ['publico', 'aulas', token, telefone];
  const aulas = useQuery({
    queryKey: chave,
    queryFn: () => api<AulasDoLink>(`publico/turmas/${token}/aulas`, { corpo: { telefone } }),
    enabled: valido && !!telefone,
    retry: false,
  });
  const [erro, setErro] = useState<string | null>(null);
  const acao = useMutation({
    mutationFn: (a: AulaDoLink) =>
      a.minhaReservaId
        ? api(`publico/turmas/${token}/cancelar`, {
            corpo: { telefone, reservaId: a.minhaReservaId },
          })
        : api(`publico/turmas/${token}/reservar`, {
            corpo: { telefone, turmaId: a.turmaId, dia: a.dia },
          }),
    onMutate: () => setErro(null),
    onError: (e) => setErro(e instanceof ErroApi ? e.message : 'Não foi possível agora.'),
    onSettled: () => cliente.invalidateQueries({ queryKey: chave }),
  });

  if (!valido)
    return (
      <Moldura>
        <EstadoVazio
          icone={SearchX}
          titulo="Este link não abre"
          texto="Peça o link das aulas à recepção."
        />
      </Moldura>
    );

  if (!telefone || aulas.isError)
    return (
      <Moldura>
        <h1 className="text-3xl font-bold">Reservar aula</h1>
        <form
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(digitado);
            setTelefone(digitado);
          }}
        >
          <Campo
            id="aulas-telefone"
            rotulo="Seu celular (o do cadastro)"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            value={digitado}
            onChange={(e) => setDigitado(e.target.value)}
          />
          {aulas.error && (
            <Aviso tom="erro">
              {aulas.error instanceof ErroApi ? aulas.error.message : 'Não foi possível agora.'}
            </Aviso>
          )}
          <Botao
            type="submit"
            carregando={aulas.isFetching}
            disabled={digitado.replace(/\D/g, '').length < 10}
          >
            Ver as aulas
          </Botao>
        </form>
      </Moldura>
    );

  const d = aulas.data;
  const dias = d ? [...new Set(d.aulas.map((a) => a.dia))] : [];
  return (
    <Moldura>
      <header className="flex flex-col gap-1">
        {d && (
          <p className="text-sm text-tinta-suave">
            {d.negocio} · {d.unidade}
          </p>
        )}
        <h1 className="text-3xl font-bold">{d ? `Olá, ${d.primeiroNome}` : 'Reservar aula'}</h1>
      </header>
      {d?.semReserva && <Aviso tom="aviso">{d.semReserva}</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {d && d.aulas.length === 0 && (
        <p className="text-tinta-suave">Nenhuma aula nos próximos 7 dias.</p>
      )}
      {dias.map((dia) => (
        <section key={dia} aria-label={nomeDoDia(dia)} className="flex flex-col gap-2">
          <h2 className="font-semibold">{nomeDoDia(dia)}</h2>
          <ul className="flex flex-col gap-2">
            {d!.aulas
              .filter((a) => a.dia === dia)
              .map((a) => (
                <li
                  key={a.turmaId + a.dia}
                  className={`flex items-center justify-between gap-3 rounded-lg border bg-superficie p-3 ${a.minhaReservaId ? 'border-acao' : 'border-borda'}`}
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <span className="font-denso tabular-nums">{a.horaInicio}</span> · {a.nome}
                    </p>
                    <p className="text-sm text-tinta-suave">
                      {a.minhaReservaId
                        ? 'Sua vaga está reservada'
                        : a.restam === 0
                          ? 'Lotada'
                          : `${a.restam} ${a.restam === 1 ? 'vaga' : 'vagas'}`}
                      {a.instrutor ? ` · ${a.instrutor}` : ''}
                    </p>
                  </div>
                  {a.minhaReservaId ? (
                    <Botao
                      variante="fantasma"
                      carregando={acao.isPending && acao.variables === a}
                      onClick={() => acao.mutate(a)}
                    >
                      Cancelar
                    </Botao>
                  ) : (
                    <Botao
                      variante="secundario"
                      disabled={!!d!.semReserva || a.restam === 0}
                      carregando={acao.isPending && acao.variables === a}
                      onClick={() => acao.mutate(a)}
                    >
                      Reservar
                    </Botao>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </Moldura>
  );
}
