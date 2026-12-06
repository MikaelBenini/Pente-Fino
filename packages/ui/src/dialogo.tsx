'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from './cn.js';

export interface DialogoProps {
  aberto: boolean;
  titulo: string;
  descricao?: ReactNode;
  onFechar: () => void;
  children: ReactNode;
  largura?: 'normal' | 'larga';
  /**
   * Fecha tocando fora da janela (guia ui-behaviors/light-dismiss-a-dialog). Só em janela sem
   * formulário: tocar fora sem querer apagaria o que foi digitado.
   */
  fecharTocandoFora?: boolean;
}

/** Devolve o foco a quem abriu a janela, se ele ainda está na tela. */
function devolverFoco(origem: { current: HTMLElement | null }) {
  const el = origem.current;
  origem.current = null;
  if (el?.isConnected) requestAnimationFrame(() => el.focus());
}

/** O que recebe foco dentro da janela, na ordem do Tab. */
const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Janela para formulários. No celular ocupa a largura toda e rola por dentro. O foco fica dentro
 * enquanto ela está aberta (auditoria de 04/12/2026, padrão de diálogo modal do W3C): Tab no
 * último volta ao primeiro e Shift+Tab no primeiro vai ao último.
 */
export function Dialogo({
  aberto,
  titulo,
  descricao,
  onFechar,
  children,
  largura = 'normal',
  fecharTocandoFora = false,
}: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Quem abriu a janela recebe o foco de volta ao fechar, também quando a tela tira a janela do
  // ar já fechada (auditoria de 06/12/2026: Escape no "Novo agendamento" deixava o foco perdido).
  const origem = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) {
      const ativo = document.activeElement;
      origem.current = ativo instanceof HTMLElement && !d.contains(ativo) ? ativo : null;
      d.showModal?.();
    }
    if (!aberto && d.open) d.close();
    if (!aberto) devolverFoco(origem);
  }, [aberto]);
  useEffect(() => () => devolverFoco(origem), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        // Visível: checkVisibility vale também para o que tem posição fixa (offsetParent nulo
        // tirava o Fechar da lista e o Shift+Tab escapava; reteste de 05/12/2026).
        const visivel = (el: HTMLElement) =>
          el === document.activeElement ||
          (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0);
        const itens = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(visivel);
        if (itens.length === 0) return;
        const posicao = itens.indexOf(document.activeElement as HTMLElement);
        // Do primeiro (ou de fora da lista) para trás vai ao último; do último para a frente, ao primeiro.
        if (e.shiftKey && posicao <= 0) {
          e.preventDefault();
          itens[itens.length - 1]!.focus();
        } else if (!e.shiftKey && (posicao === -1 || posicao === itens.length - 1)) {
          e.preventDefault();
          itens[0]!.focus();
        }
      }}
      // `closedby` ainda não está nos tipos do React; no Safari vale o plano B do onClick.
      {...(fecharTocandoFora ? { closedby: 'any' } : {})}
      onCancel={(e) => {
        e.preventDefault();
        onFechar();
      }}
      onClose={() => {
        if (aberto) onFechar();
      }}
      onClick={(e) => {
        // Plano B do guia para quem não tem `closedby`: o toque no fundo cai no próprio <dialog>.
        if (!fecharTocandoFora || 'closedBy' in HTMLDialogElement.prototype) return;
        const d = e.currentTarget;
        if (e.target !== d) return;
        const r = d.getBoundingClientRect();
        const dentro =
          r.top <= e.clientY &&
          e.clientY <= r.bottom &&
          r.left <= e.clientX &&
          e.clientX <= r.right;
        if (!dentro) onFechar();
      }}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-borda bg-superficie p-0 text-tinta backdrop:bg-black/70',
        largura === 'larga' ? 'max-w-3xl' : 'max-w-lg',
      )}
    >
      {aberto && (
        <div className="flex flex-col gap-5 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={`${id}-titulo`} className="text-xl font-semibold text-balance">
                {titulo}
              </h2>
              {descricao && <div className="text-sm text-tinta-suave">{descricao}</div>}
            </div>
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar"
              className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
