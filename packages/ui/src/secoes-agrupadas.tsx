'use client';

import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn.js';

export interface SecaoDoGrupo {
  id: string;
  rotulo: string;
  /** Uma linha dizendo o que tem ali (aparece no menu e no alto da seção). */
  descricao: string;
  conteudo: ReactNode;
}

export interface GrupoDeSecoes {
  titulo: string;
  secoes: SecaoDoGrupo[];
}

/**
 * Telas com muitas seções (Configurações, Perfil...): o menu separado por setores, no lado no
 * computador. No celular, um botão que diz onde a pessoa está e que há outras partes (a lista de
 * escolha fechada era fácil de ver e difícil de entender, dono em 15/12/2026), e no fim de cada
 * parte o caminho para a próxima.
 */
export function SecoesAgrupadas({
  grupos,
  atual,
  onTrocar,
  rotulo,
}: {
  grupos: GrupoDeSecoes[];
  atual: string;
  onTrocar: (id: string) => void;
  rotulo: string;
}) {
  const base = useId();
  const [aberto, setAberto] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const todas = grupos.flatMap((g) => g.secoes);
  const escolhida = todas.find((s) => s.id === atual) ?? todas[0];
  if (!escolhida) return null;
  const posicao = todas.indexOf(escolhida);
  const proxima = todas[posicao + 1];
  const escolher = (id: string, rolar: boolean) => {
    setAberto(false);
    onTrocar(id);
    // No celular, a parte nova começa no alto da tela, não onde a outra terminou.
    if (rolar) requestAnimationFrame(() => titulo.current?.scrollIntoView({ block: 'start' }));
  };
  const lista = (celular: boolean) =>
    grupos.map((g) => (
      <div key={g.titulo} className="flex flex-col gap-1">
        <h2 className="px-3 text-sm font-semibold text-tinta-suave">{g.titulo}</h2>
        <ul className="flex flex-col">
          {g.secoes.map((s) => {
            const ativa = s.id === escolhida.id;
            return (
              <li
                key={s.id}
                className={cn(
                  // A linha toda clica (o ::after do botão cobre o item); a descrição fica
                  // fora do botão, para o nome dele ser só o rótulo que aparece (axe 2.5.3).
                  'relative flex flex-col items-start rounded-md border-l-2 px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-foco',
                  celular && 'min-h-11 justify-center',
                  ativa
                    ? 'border-modulo bg-superficie-2 text-tinta'
                    : 'border-transparent text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
                )}
              >
                <button
                  type="button"
                  aria-current={ativa ? 'page' : undefined}
                  aria-controls={`${base}-secao`}
                  aria-describedby={`${base}-desc-${celular ? 'c' : 'd'}-${s.id}`}
                  onClick={() => escolher(s.id, celular)}
                  className="min-h-6 text-left font-semibold outline-none after:absolute after:inset-0 after:content-['']"
                >
                  {s.rotulo}
                </button>
                <span
                  id={`${base}-desc-${celular ? 'c' : 'd'}-${s.id}`}
                  className="text-sm leading-snug text-tinta-suave"
                >
                  {s.descricao}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    ));
  return (
    <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10">
      {/* Celular: onde está, quantas partes há e o botão que mostra todas. */}
      {todas.length > 1 && (
        <div className="flex flex-col rounded-lg border border-borda bg-superficie md:hidden">
          <button
            type="button"
            aria-expanded={aberto}
            aria-controls={`${base}-partes`}
            onClick={() => setAberto((a) => !a)}
            className="flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foco"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold text-tinta">{escolhida.rotulo}</span>
              <span className="text-sm font-semibold text-modulo-texto">
                {aberto ? 'Fechar a lista' : 'Ver as outras partes desta tela'}
              </span>
            </span>
            <span className="text-sm text-tinta-suave tabular-nums">
              {posicao + 1} de {todas.length}
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                'size-5 shrink-0 text-tinta-suave transition-transform motion-reduce:transition-none',
                aberto && 'rotate-180',
              )}
            />
          </button>
          <nav
            id={`${base}-partes`}
            aria-label={rotulo}
            hidden={!aberto}
            className="flex flex-col gap-4 border-t border-borda px-1 py-3"
          >
            {lista(true)}
          </nav>
        </div>
      )}

      {/* Computador: os setores um embaixo do outro, cada um com as suas seções. */}
      <nav aria-label={rotulo} className="hidden md:block">
        <div className="sticky top-4 flex flex-col gap-6">{lista(false)}</div>
      </nav>

      <section
        id={`${base}-secao`}
        aria-labelledby={`${base}-titulo`}
        className="flex min-w-0 flex-col gap-6"
      >
        <header className="flex flex-col gap-1 border-b border-borda pb-4">
          <h2 id={`${base}-titulo`} ref={titulo} className="scroll-mt-24 text-2xl font-semibold">
            {escolhida.rotulo}
          </h2>
          <p className="text-tinta-suave">{escolhida.descricao}</p>
        </header>
        <div key={escolhida.id} className="animar-entrada">
          {escolhida.conteudo}
        </div>
        {/* Celular: quem chega ao fim descobre que há mais partes. */}
        {proxima && (
          <button
            type="button"
            onClick={() => escolher(proxima.id, true)}
            className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-borda bg-superficie px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foco md:hidden"
          >
            <span className="flex flex-col">
              <span className="text-sm text-tinta-suave">Próxima parte</span>
              <span className="font-semibold text-tinta">{proxima.rotulo}</span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-tinta-suave" />
          </button>
        )}
      </section>
    </div>
  );
}
