'use client';

import { Botao, Carregando, cn, EstadoVazio } from '@pente-fino/ui';
import { CloudOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { ErroApi } from '@/lib/api';
import { nomeDaUnidade, useApp } from './contexto-app';

export function CabecalhoPagina({
  titulo,
  pergunta,
  acao,
}: {
  titulo: string;
  pergunta?: string;
  acao?: ReactNode;
}) {
  const contexto = useApp();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-semibold uppercase tracking-wider text-modulo-texto">
          {nomeDaUnidade(contexto)}
        </p>
        <h1 className="text-3xl font-semibold sm:text-4xl">{titulo}</h1>
        {pergunta && <p className="text-lg text-tinta-suave">{pergunta}</p>}
      </div>
      {acao && <div className="flex flex-wrap gap-2">{acao}</div>}
    </header>
  );
}

/** Carregando, erro ou conteúdo de uma consulta. */
export function Estado({
  consulta,
  children,
}: {
  consulta: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  children: () => ReactNode;
}) {
  if (consulta.isPending) return <Carregando />;
  if (consulta.isError) {
    const msg =
      consulta.error instanceof ErroApi ? consulta.error.message : 'Não deu para carregar.';
    return (
      <EstadoVazio
        icone={CloudOff}
        titulo="Não deu para carregar"
        texto={msg}
        acao={
          <Botao variante="secundario" onClick={() => consulta.refetch()}>
            Tentar de novo
          </Botao>
        }
      />
    );
  }
  return <>{children()}</>;
}

/** Tabela de dados com rolagem própria (a página nunca rola de lado). */
export function Tabela({
  rotulo,
  children,
  className,
  rolavel = false,
}: {
  rotulo: string;
  children: ReactNode;
  className?: string;
  /**
   * Tabela larga (auditoria de 04/12/2026: contas do admin a 320 px): a rolagem vira uma região
   * com nome, alcançável pelo teclado, e no celular aparece a dica de arrastar.
   */
  rolavel?: boolean;
}) {
  // `relative`: o texto só para leitor de tela (sr-only, absoluto) fica preso aqui dentro; sem
  // isso ele escapa da rolagem e alarga a página no celular (painel A8: /servicos com 748 px).
  const tabela = (
    <div
      {...(rolavel
        ? { role: 'region', 'aria-label': `${rotulo} (role para o lado)`, tabIndex: 0 }
        : {})}
      className={cn(
        'relative overflow-x-auto rounded-lg border border-borda bg-superficie',
        rolavel && 'focus-visible:outline-2 focus-visible:outline-foco',
        className,
      )}
    >
      <table className="tabela-dados w-full border-collapse text-left">
        <caption className="sr-only">{rotulo}</caption>
        {children}
      </table>
    </div>
  );
  if (!rolavel) return tabela;
  return (
    <div className="flex flex-col gap-1">
      <p aria-hidden className="text-xs text-tinta-suave md:hidden">
        Arraste a tabela para o lado para ver todas as colunas.
      </p>
      {tabela}
    </div>
  );
}

export const th =
  'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-tinta-suave whitespace-nowrap';
export const td = 'px-4 py-3 align-middle';

/** Ficha de situação com texto (nunca só cor). */
export function Ficha({
  tom,
  children,
}: {
  tom: 'acao' | 'aviso' | 'neutro' | 'perigo';
  children: ReactNode;
}) {
  const classe = {
    acao: 'border-acao-texto/60 text-acao-texto',
    aviso: 'border-aviso-texto/60 text-aviso-texto',
    neutro: 'border-borda-forte text-tinta-suave',
    perigo: 'border-perigo-texto/60 text-perigo-texto',
  }[tom];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 font-denso text-sm font-semibold uppercase tracking-wide whitespace-nowrap',
        classe,
      )}
    >
      {children}
    </span>
  );
}

export interface AcaoSecundaria {
  rotulo: string;
  icone?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  onClick?: () => void;
  href?: string;
  /** Link que abre em outra aba (arquivo, impressão). */
  novaAba?: boolean;
  desabilitada?: boolean;
}

/**
 * Ações de uma tela (Fase 2, I2: uma ação principal por tela). No computador, as secundárias
 * ficam em linha, discretas, antes da principal; no celular aparece só a principal, e as outras
 * ficam em "Mais".
 */
export function AcoesDaTela({
  principal,
  secundarias = [],
}: {
  principal?: ReactNode;
  secundarias?: AcaoSecundaria[];
}) {
  const classe =
    'inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco aria-disabled:pointer-events-none aria-disabled:opacity-40';
  const item = (a: AcaoSecundaria, extra = '') => {
    const conteudo = (
      <>
        {a.icone && <a.icone aria-hidden className="size-5" />}
        {a.rotulo}
      </>
    );
    return a.href ? (
      <a
        key={a.rotulo}
        href={a.desabilitada ? undefined : a.href}
        aria-disabled={a.desabilitada || undefined}
        {...(a.novaAba ? { target: '_blank', rel: 'noopener' } : {})}
        className={cn(classe, extra)}
      >
        {conteudo}
      </a>
    ) : (
      <button
        key={a.rotulo}
        type="button"
        disabled={a.desabilitada}
        onClick={a.onClick}
        className={cn(classe, 'disabled:opacity-40', extra)}
      >
        {conteudo}
      </button>
    );
  };
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <div className="hidden flex-wrap items-center gap-1 sm:flex">
        {secundarias.map((a) => item(a))}
      </div>
      {secundarias.length > 0 && (
        <MaisAcoes>{secundarias.map((a) => item(a, 'justify-start'))}</MaisAcoes>
      )}
      {principal}
    </div>
  );
}

/**
 * "Mais ações" no celular (reteste de 07/12/2026: depois da Lista de espera o menu ficava aberto
 * por cima da agenda, e tocar em "Próximo" abria "Bloquear horário"). Escolher uma ação, tocar
 * fora ou apertar Esc recolhe o menu; o Esc devolve o foco ao botão.
 */
function MaisAcoes({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Ouvintes fixos, conferindo `open` na hora: o evento toggle chega depois do clique, e um Esc
  // logo após abrir escapava enquanto os ouvintes ainda não estavam registrados.
  useEffect(() => {
    const fora = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !ref.current?.open) return;
      ref.current.open = false;
      ref.current.querySelector('summary')?.focus();
    };
    // Escolher uma ação recolhe o menu antes de abrir a janela dela.
    const escolheu = (e: MouseEvent) => {
      const alvo = e.target as HTMLElement;
      if (
        !ref.current?.open ||
        !ref.current.contains(alvo) ||
        alvo.closest('summary') ||
        !alvo.closest('a,button')
      )
        return;
      ref.current.open = false;
      // O item some com o menu; o foco fica no botão, e a janela aberta o devolve para ele.
      ref.current.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    // Na captura: antes do clique chegar ao React, que abre a janela e guarda quem tem o foco.
    document.addEventListener('click', escolheu, true);
    return () => {
      document.removeEventListener('click', escolheu, true);
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, []);
  return (
    <details ref={ref} className="relative sm:hidden">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-md border border-borda px-3 font-semibold focus-visible:outline-2 focus-visible:outline-foco">
        Mais ações
      </summary>
      <div className="absolute right-0 z-20 mt-1 flex min-w-56 flex-col rounded-md border border-borda bg-superficie p-1 shadow-lg">
        {children}
      </div>
    </details>
  );
}

/**
 * Arquivos para baixar de uma tela (relatório, planilha do contador). Ação de apoio, então fica
 * discreta e numa linha só, também no celular.
 */
export function BaixarArquivos({
  rotulo,
  arquivos,
}: {
  rotulo: string;
  arquivos: { rotulo: string; href: string; icone: ComponentType<{ className?: string }> }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      <span className="text-tinta-suave">{rotulo}</span>
      {arquivos.map((a) => (
        <a
          key={a.href}
          href={a.href}
          download
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 font-semibold underline-offset-4 hover:bg-superficie-2 hover:underline focus-visible:outline-2 focus-visible:outline-foco"
        >
          <a.icone aria-hidden className="size-4" />
          {a.rotulo}
        </a>
      ))}
    </div>
  );
}

/**
 * Próximo passo de um estado vazio que depende de outra tela ("Cadastre a equipe em Equipe"):
 * vira um botão para lá, só para quem tem essa tela no menu.
 */
export function IrPara({ rota, children }: { rota: `/${string}`; children: ReactNode }) {
  const { menu } = useApp();
  if (!menu.some((i) => rota === i.rota || rota.startsWith(`${i.rota}?`))) return null;
  return (
    <Link
      href={rota}
      className="inline-flex min-h-11 items-center rounded-md bg-acao px-4 font-semibold text-sobre-acao hover:brightness-95 focus-visible:outline-2 focus-visible:outline-foco"
    >
      {children}
    </Link>
  );
}
