'use client';

// Modo implantação (pedido do dono em 01/12/2026: "abro os menus e não sei o que fazer"). Na
// etapa 1 ("pronto para atender hoje"), uma faixa em toda tela diz o próximo passo; na tela do
// passo, ela explica o que fazer ali e quando fica pronto. Quando o passo se marca sozinho, avisa
// "Feito!" e mostra o próximo. Ao terminar a etapa 1, o roteiro do primeiro dia. A etapa 2 só
// aparece na tela do próprio passo e no cartão do Início (sem perseguir o dono).
import {
  definicaoPassos,
  implantacaoDaConta,
  passosDaConta,
  ROTEIRO_PRIMEIRO_DIA,
  type EstadoPrimeirosPassos,
  type PassoInicial,
} from '@pente-fino/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useVocabulario } from '@/lib/vocabulario';
import { useApp } from './contexto-app';

const CHAVE_PRONTA = 'pf-implantacao-roteiro-visto';
const CHAVE_DEPOIS = 'pf-implantacao-depois';

const ler = (armazem: 'local' | 'sessao', chave: string) => {
  try {
    return (armazem === 'local' ? localStorage : sessionStorage).getItem(chave) === '1';
  } catch {
    return false;
  }
};
const gravar = (armazem: 'local' | 'sessao', chave: string) => {
  try {
    (armazem === 'local' ? localStorage : sessionStorage).setItem(chave, '1');
  } catch {
    // Sem armazenamento: some só agora.
  }
};

/** O estado da implantação (mesma consulta do cartão do Início). null enquanto carrega ou sem acesso. */
export function useImplantacao() {
  const { papeis, usuario } = useApp();
  const gestao = papeis.some((p) => p === 'dono' || p === 'gestor');
  const passos = passosDaConta(usuario.licenca, usuario.funcoes ?? []);
  const estado = useQuery({
    queryKey: ['primeiros-passos'],
    queryFn: () => api<EstadoPrimeirosPassos>('conta/primeiros-passos'),
    enabled: gestao,
    // Enquanto implanta, confere de vez em quando para o "Feito!" aparecer sozinho.
    refetchInterval: 15_000,
    staleTime: 10_000,
  });
  return { gestao, estado, imp: estado.data ? implantacaoDaConta(estado.data, passos) : null };
}

export function FaixaImplantacao() {
  const v = useVocabulario();
  const pathname = usePathname();
  const { gestao, estado, imp } = useImplantacao();
  const [depois, setDepois] = useState(() => ler('sessao', CHAVE_DEPOIS));
  const [roteiroVisto, setRoteiroVisto] = useState(() => ler('local', CHAVE_PRONTA));
  const [feito, setFeito] = useState<PassoInicial | null>(null);
  const anterior = useRef<{ passo: PassoInicial | null; etapa: 1 | 2 | null } | null>(null);

  // O passo que estava em aberto se marcou: "Feito!".
  useEffect(() => {
    if (!imp) return;
    const antes = anterior.current;
    if (antes?.passo && antes.passo !== imp.passo) setFeito(antes.passo);
    anterior.current = { passo: imp.passo, etapa: imp.etapa };
  }, [imp?.passo, imp?.etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!gestao || !imp) return null;
  const d = definicaoPassos(v);

  // Etapa 1 acabou: uma vez, o roteiro do primeiro dia.
  if (imp.etapa !== 1 && !roteiroVisto && estado.data?.servicos) {
    return (
      <section
        aria-labelledby="implantacao-pronto"
        className="flex flex-col gap-3 border-b border-borda bg-superficie px-[max(1rem,env(safe-area-inset-left))] py-4 sm:px-8"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="implantacao-pronto" className="text-lg font-semibold">
              Pronto para atender! Como usar no primeiro dia
            </h2>
            <p className="text-sm text-tinta-suave">Na ordem do dia de trabalho:</p>
          </div>
          <button
            type="button"
            aria-label="Fechar o roteiro do primeiro dia"
            onClick={() => {
              gravar('local', CHAVE_PRONTA);
              setRoteiroVisto(true);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ROTEIRO_PRIMEIRO_DIA.map((r, i) => (
            <li key={r.titulo}>
              <Link
                href={r.rota}
                className="flex h-full flex-col gap-1 rounded-md border border-borda p-3 hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
              >
                <span className="font-semibold">
                  {i + 1}. {r.titulo}
                </span>
                <span className="text-sm text-tinta-suave">{r.texto}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  if (!imp.passo) return null;
  const passo = d[imp.passo];
  const naTelaDoPasso = pathname === passo.rota || pathname.startsWith(`${passo.rota}/`);
  // Etapa 2: só na tela do próprio passo. "Fazer depois" esconde a faixa até fechar o navegador.
  if (imp.etapa === 2 && !naTelaDoPasso) return null;
  if (depois && !naTelaDoPasso) return null;

  const rotuloEtapa =
    imp.etapa === 1
      ? `Para atender hoje: passo ${imp.numero} de ${imp.total}`
      : `Para tirar o máximo: passo ${imp.numero} de ${imp.total}`;
  return (
    <section
      aria-label="Implantação"
      className="flex flex-col gap-2 border-b border-modulo/40 bg-superficie px-[max(1rem,env(safe-area-inset-left))] py-3 sm:px-8"
    >
      {feito && (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-acao-texto">
          <Check aria-hidden className="size-4" /> Feito: {d[feito].titulo}.
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm text-tinta-suave">{rotuloEtapa}</p>
          <p className="font-semibold">{passo.titulo}</p>
        </div>
        {!naTelaDoPasso ? (
          // Uma linha e sem o verde: a ação principal é a da tela aberta (I2).
          <div className="flex shrink-0 items-center gap-1">
            <Link
              href={passo.rota}
              className="inline-flex min-h-11 items-center rounded-md border border-borda-forte px-4 font-semibold whitespace-nowrap hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
            >
              Fazer agora
            </Link>
            {imp.etapa === 1 && (
              <button
                type="button"
                aria-label="Fazer depois"
                onClick={() => {
                  gravar('sessao', CHAVE_DEPOIS);
                  setDepois(true);
                }}
                className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
              >
                <X aria-hidden className="size-5" />
              </button>
            )}
          </div>
        ) : (
          <Link
            href={`/ajuda?artigo=${passo.artigo}`}
            className="text-sm font-semibold underline underline-offset-4"
          >
            Ver o passo a passo
          </Link>
        )}
      </div>
      {naTelaDoPasso && (
        <div className="flex flex-col gap-0.5 text-sm">
          <p>
            <span className="font-semibold">Aqui:</span> {passo.faca}
          </p>
          <p className="text-tinta-suave">{passo.pronto} Ele se marca sozinho.</p>
        </div>
      )}
    </section>
  );
}
