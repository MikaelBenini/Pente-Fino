'use client';

import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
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
 * Telas com muitas seções (Configurações): o menu separado por setores, no lado no computador e
 * numa lista de escolha no celular. Só a seção escolhida aparece, com o título e a descrição.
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
  const todas = grupos.flatMap((g) => g.secoes);
  const escolhida = todas.find((s) => s.id === atual) ?? todas[0];
  if (!escolhida) return null;
  return (
    <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10">
      {/* Celular: a escolha nativa, com os setores como grupos. */}
      <div className="relative md:hidden">
        <label htmlFor={`${base}-escolha`} className="sr-only">
          {rotulo}
        </label>
        <select
          id={`${base}-escolha`}
          value={escolhida.id}
          onChange={(e) => onTrocar(e.target.value)}
          className="min-h-11 w-full appearance-none rounded-md border border-borda bg-superficie pr-10 pl-3 text-base font-semibold text-tinta focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foco"
        >
          {grupos.map((g) => (
            <optgroup key={g.titulo} label={g.titulo}>
              {g.secoes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.rotulo}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-tinta-suave"
        />
      </div>

      {/* Computador: os setores um embaixo do outro, cada um com as suas seções. */}
      <nav aria-label={rotulo} className="hidden md:block">
        <div className="sticky top-4 flex flex-col gap-6">
          {grupos.map((g) => (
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
                        ativa
                          ? 'border-modulo bg-superficie-2 text-tinta'
                          : 'border-transparent text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
                      )}
                    >
                      <button
                        type="button"
                        aria-current={ativa ? 'page' : undefined}
                        aria-controls={`${base}-secao`}
                        aria-describedby={`${base}-desc-${s.id}`}
                        onClick={() => onTrocar(s.id)}
                        className="min-h-6 text-left font-semibold outline-none after:absolute after:inset-0 after:content-['']"
                      >
                        {s.rotulo}
                      </button>
                      <span
                        id={`${base}-desc-${s.id}`}
                        className="text-sm leading-snug text-tinta-suave"
                      >
                        {s.descricao}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <section
        id={`${base}-secao`}
        aria-labelledby={`${base}-titulo`}
        className="flex min-w-0 flex-col gap-6"
      >
        <header className="flex flex-col gap-1 border-b border-borda pb-4">
          <h2 id={`${base}-titulo`} className="text-2xl font-semibold">
            {escolhida.rotulo}
          </h2>
          <p className="text-tinta-suave">{escolhida.descricao}</p>
        </header>
        <div key={escolhida.id} className="animar-entrada">
          {escolhida.conteudo}
        </div>
      </section>
    </div>
  );
}
