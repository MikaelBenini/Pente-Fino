'use client';

import { cn, Selecao } from '@pente-fino/ui';
import { useState, useSyncExternalStore } from 'react';
import { useApp } from './contexto-app';

/** A escolha vale entre Agenda, Comandas e Caixa enquanto a aba estiver aberta. */
const CHAVE = 'pente-fino:unidade-trabalho';

function lerEscolha(): string | null {
  try {
    return sessionStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

const semAvisos = () => () => undefined;

function guardarEscolha(id: string) {
  try {
    sessionStorage.setItem(CHAVE, id);
  } catch {
    // Sem armazenamento (aba privada): a escolha vale só nesta tela.
  }
}

/**
 * Telas do dia a dia (agenda, comandas, caixa) trabalham numa unidade. Com
 * "Todas as unidades" ativa, mostra um seletor; senão usa a unidade ativa.
 * Revisão de 16/11/2026: com "Todas as unidades" no alto, o seletor diz qual unidade a tela
 * mostra e onde o agendamento, a comanda ou o caixa ficam registrados.
 */
export function useUnidadeTrabalho(): { unidadeId: string | null; seletor: React.ReactNode } {
  const { unidades, unidadeAtiva } = useApp();
  const ativas = unidades.filter((u) => u.ativa);
  // A escolhida nesta tela vale; antes de escolher, a guardada na aba (no servidor, nenhuma).
  const guardada = useSyncExternalStore(semAvisos, lerEscolha, () => null);
  const [escolhaDaTela, setEscolhida] = useState<string | null>(null);
  const escolhida = escolhaDaTela ?? guardada;
  if (unidadeAtiva !== 'todas') return { unidadeId: unidadeAtiva, seletor: null };
  const unidadeId =
    (escolhida && ativas.some((u) => u.id === escolhida) ? escolhida : null) ??
    ativas[0]?.id ??
    null;
  const nome = ativas.find((u) => u.id === unidadeId)?.nome ?? '';
  // Fase 2 (I2): uma faixa compacta no lugar do campo grande com explicação longa. Diz a mesma
  // coisa (qual unidade a tela mostra e onde o lançamento fica) em uma linha.
  const escolher = (id: string) => {
    setEscolhida(id);
    guardarEscolha(id);
  };
  return {
    unidadeId,
    seletor:
      ativas.length < 2 ? null : ativas.length <= 4 ? (
        <div
          role="radiogroup"
          aria-label="Unidade desta tela"
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span className="text-tinta-suave">Nesta tela:</span>
          {ativas.map((u) => (
            <button
              key={u.id}
              type="button"
              role="radio"
              aria-checked={u.id === unidadeId}
              onClick={() => escolher(u.id)}
              className={cn(
                'min-h-9 rounded-full border px-3 font-semibold focus-visible:outline-2 focus-visible:outline-foco',
                u.id === unidadeId
                  ? 'border-modulo bg-modulo text-sobre-modulo'
                  : 'border-borda-forte text-tinta-suave hover:text-tinta',
              )}
            >
              {u.nome}
            </button>
          ))}
          <span className="sr-only">O que você lançar aqui fica na {nome}.</span>
        </div>
      ) : (
        <div className="w-full max-w-xs">
          <Selecao
            id="unidade-trabalho"
            rotulo="Unidade desta tela"
            dica={`O que você lançar aqui fica na ${nome}.`}
            value={unidadeId ?? ''}
            onChange={(e) => escolher(e.target.value)}
            opcoes={ativas.map((u) => ({ valor: u.id, rotulo: u.nome }))}
          />
        </div>
      ),
  };
}
