'use client';

// Assistente do painel (Fase 4, IA5; ADR 0027): dono e gestor perguntam sobre os próprios números e
// pedem mudanças. Nada muda sem o botão de confirmar, com o antes e o depois na frente; o que mexe em
// dinheiro pede também a marcação de que os valores foram conferidos. Só aparece ligado pelo dono.
import {
  type AlteracaoDoAssistente,
  type AtalhoDoAssistente,
  type EstadoAgendaGoogle,
  HISTORICO_ASSISTENTE_PAINEL,
  PERGUNTA_ASSISTENTE_MAXIMO,
  type RespostaAssistente,
  type SituacaoAssistentePainel,
  sugestoesDoAssistente,
} from '@pente-fino/shared';
import { Botao, cn } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, SendHorizontal, Sparkles, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from './aviso';
import { useApp } from './contexto-app';

const ID = 'assistente-painel';
const CHAVE = ['assistente-painel'];

function useSituacao() {
  const { papeis, usuario } = useApp();
  const gestao = papeis.includes('dono') || papeis.includes('gestor');
  return useQuery({
    queryKey: CHAVE,
    queryFn: () => api<SituacaoAssistentePainel>('assistente-painel'),
    enabled: gestao && !usuario.modoSuporte,
    staleTime: 5 * 60_000,
  });
}

export const useAssistenteLigado = () => useSituacao().data?.disponivel ?? false;

/** Ao lado do sino, só para quem pode usar e com o assistente ligado. */
export function BotaoAssistente({ className }: { className: string }) {
  if (!useAssistenteLigado()) return null;
  return (
    <button
      type="button"
      popoverTarget={ID}
      aria-label="Perguntar ao assistente"
      className={className}
    >
      <Sparkles aria-hidden className="size-5" />
    </button>
  );
}

interface Fala {
  de: 'cliente' | 'bot';
  texto: string;
  propostas?: AlteracaoDoAssistente[];
  atalhos?: AtalhoDoAssistente[];
}

export function PainelAssistente() {
  const s = useSituacao();
  const { unidadeAtiva, papeis, menu } = useApp();
  // A conversa fica só nesta aba: fechar o painel não a perde, recarregar a página começa outra.
  const [falas, setFalas] = useState<Fala[]>([]);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (falas.length || pensando) fim.current?.scrollIntoView({ block: 'nearest' });
  }, [falas, pensando]);

  if (!s.data?.disponivel) return null;

  const perguntar = async (pergunta: string) => {
    const t = pergunta.trim();
    if (t.length < 2 || pensando) return;
    setErro(null);
    setTexto('');
    setPensando(true);
    const historico = falas.slice(-HISTORICO_ASSISTENTE_PAINEL).map((f) => ({
      de: f.de,
      // A IA só recebe texto: sem isto, não saberia o que já propôs.
      texto: [f.texto, ...(f.propostas ?? []).map((p) => `[proposta na tela: ${p.resumo}]`)]
        .join('\n')
        .slice(0, 4_000),
    }));
    setFalas((f) => [...f, { de: 'cliente', texto: t }]);
    try {
      const r = await api<RespostaAssistente>('assistente-painel/perguntas', {
        corpo: {
          texto: t,
          historico,
          telas: menu.map((i) => i.id),
          unidadeId: unidadeAtiva && unidadeAtiva !== 'todas' ? unidadeAtiva : null,
        },
      });
      setFalas((f) => [
        ...f,
        { de: 'bot', texto: r.texto, propostas: r.propostas, atalhos: r.atalhos },
      ]);
    } catch (e) {
      // A pergunta volta para o campo: nada do que foi escrito se perde.
      setFalas((f) => f.slice(0, -1));
      setTexto(t);
      setErro(e instanceof ErroApi ? e.message : 'Não consegui responder agora. Tente de novo.');
    } finally {
      setPensando(false);
    }
  };

  return (
    <div
      id={ID}
      popover="auto"
      role="dialog"
      aria-labelledby="titulo-assistente-painel"
      className="fixed inset-auto top-[calc(4rem+env(safe-area-inset-top))] right-2 m-0 max-h-[min(42rem,calc(100dvh-6rem))] w-[min(28rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-lg border border-borda bg-superficie p-4 text-tinta shadow-2xl lg:right-6"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="titulo-assistente-painel" className="text-lg font-semibold">
            Assistente
          </h2>
          <p className="text-sm text-tinta-suave">
            Responde, abre a tela certa e prepara mudanças. Só você confirma.
          </p>
        </div>
        <button
          type="button"
          popoverTarget={ID}
          popoverTargetAction="hide"
          aria-label="Fechar o assistente"
          className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>

      {falas.length === 0 ? (
        <ul className="flex flex-col gap-2">
          {sugestoesDoAssistente(
            papeis.includes('dono'),
            menu.some((i) => i.id === 'resultados'),
          ).map((p) => (
            <li key={p}>
              <button
                type="button"
                onClick={() => void perguntar(p)}
                className="min-h-11 w-full rounded-md border border-borda px-3 py-2 text-left hover:border-borda-forte hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
              >
                {p}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ol role="log" aria-label="Conversa com o assistente" className="flex flex-col gap-3">
          {falas.map((f, i) => (
            <li key={i} className="flex flex-col gap-2">
              <p
                className={cn(
                  'max-w-[90%] rounded-lg px-3 py-2 break-words whitespace-pre-line',
                  f.de === 'cliente' ? 'self-end bg-superficie-3' : 'self-start bg-superficie-2',
                )}
              >
                <span className="sr-only">{f.de === 'cliente' ? 'Você: ' : 'Assistente: '}</span>
                {f.texto}
              </p>
              {f.propostas?.map((p) => (
                <Alteracao key={p.id} inicial={p} />
              ))}
              {!!f.atalhos?.length && (
                <div className="flex flex-wrap gap-2">
                  {f.atalhos.map((x) => (
                    <BotaoAtalho key={x.id} atalho={x} />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-tinta-suave">
        {pensando ? 'Um instante, estou consultando o sistema…' : ''}
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}

      <form
        method="post"
        className="sticky -bottom-4 -mx-4 mt-2 -mb-4 flex items-end gap-2 border-t border-borda bg-superficie p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void perguntar(texto);
        }}
      >
        <label htmlFor="pergunta-assistente" className="sr-only">
          Sua pergunta
        </label>
        <textarea
          id="pergunta-assistente"
          rows={2}
          maxLength={PERGUNTA_ASSISTENTE_MAXIMO}
          placeholder="Pergunte ou peça uma mudança"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void perguntar(texto);
            }
          }}
          className="min-h-11 flex-1 resize-none rounded-md border border-borda-forte bg-fundo px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-foco"
        />
        <Botao
          type="submit"
          aria-label="Enviar pergunta"
          carregando={pensando}
          disabled={texto.trim().length < 2}
        >
          <SendHorizontal aria-hidden className="size-5" />
        </Botao>
      </form>
      <div ref={fim} />

      {falas.length === 0 && s.data.alteracoes.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold focus-visible:outline-2 focus-visible:outline-foco">
            Últimas mudanças feitas por aqui
          </summary>
          <ul className="flex flex-col gap-2">
            {s.data.alteracoes.map((a) => (
              <li key={`${a.id}-${a.estado}`}>
                <Alteracao inicial={a} comAutor />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Abre a tela certa. A Agenda Google vai direto ao login do Google, sem passar pelo Perfil. */
function BotaoAtalho({ atalho }: { atalho: AtalhoDoAssistente }) {
  const router = useRouter();
  const aqui = usePathname();
  const [indo, setIndo] = useState(false);
  const abrir = async () => {
    if (atalho.id === 'agenda_google') {
      setIndo(true);
      try {
        const g = await api<EstadoAgendaGoogle>('me/agenda-google');
        if (g.conectada?.status !== 'conectado') {
          const { url } = await api<{ url: string }>('me/agenda-google/entrar', { corpo: {} });
          window.location.assign(url);
          return;
        }
      } catch {
        // Sem o login, o Perfil mostra o motivo.
      }
      setIndo(false);
    }
    document.getElementById(ID)?.hidePopover();
    // Na mesma tela, a aba do endereço só vale ao carregar de novo.

    if (aqui === atalho.rota.split(/[?#]/)[0]) window.location.assign(atalho.rota);
    else router.push(atalho.rota);
  };
  return (
    <Botao type="button" variante="secundario" carregando={indo} onClick={() => void abrir()}>
      {atalho.rotulo}
    </Botao>
  );
}

const SITUACAO: Record<AlteracaoDoAssistente['estado'], string> = {
  pendente: 'Esperando você confirmar',
  executando: 'Gravando. Se demorar, confira na tela dela.',
  feita: 'Feito',
  desfeita: 'Desfeito: voltou ao que era',
  recusada: 'Nada mudou',
};

/** O quadro de uma alteração: antes e depois, confirmar, recusar, desfazer e refazer. */
function Alteracao({
  inicial,
  comAutor = false,
}: {
  inicial: AlteracaoDoAssistente;
  comAutor?: boolean;
}) {
  const cliente = useQueryClient();
  const [a, setA] = useState(inicial);
  const [conferido, setConferido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const agir = async (acao: 'confirmar' | 'desfazer' | 'refazer' | 'recusar') => {
    setErro(null);
    setOcupado(true);
    try {
      if (acao === 'recusar') {
        await api(`assistente-painel/alteracoes/${a.id}/recusar`, { metodo: 'POST' });
        setA({ ...a, estado: 'recusada' });
      } else {
        setA(
          await api<AlteracaoDoAssistente>(`assistente-painel/alteracoes/${a.id}/${acao}`, {
            corpo: { conferido },
          }),
        );
        setConferido(false);
        // O número mudou: qualquer tela aberta busca de novo.
        void cliente.invalidateQueries();
      }
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível gravar agora. Nada mudou.');
    } finally {
      setOcupado(false);
    }
  };
  const acao =
    a.estado === 'pendente'
      ? ('confirmar' as const)
      : a.estado === 'feita'
        ? ('desfazer' as const)
        : a.estado === 'desfeita'
          ? ('refazer' as const)
          : null;
  const podeAgir = a.minha && acao !== null && (acao === 'confirmar' || a.desfazivel);

  return (
    <section
      aria-label={a.resumo}
      className="flex flex-col gap-3 rounded-lg border border-borda-forte p-3"
    >
      <div>
        <h3 className="font-semibold">{a.resumo}</h3>
        <p role="status" className="text-sm text-tinta-suave">
          {SITUACAO[a.estado]}
          {comAutor && ` · ${a.quem}`}
        </p>
      </div>
      <dl className="flex max-h-60 flex-col gap-2 overflow-y-auto">
        {a.linhas.map((l) => (
          <div key={l.rotulo}>
            <dt className="text-sm text-tinta-suave">{l.rotulo}</dt>
            <dd className="flex flex-wrap items-center gap-x-2 font-medium tabular-nums">
              {l.antes !== null && (
                <>
                  <span className="text-tinta-suave line-through">
                    <span className="sr-only">antes: </span>
                    {l.antes}
                  </span>
                  <ArrowRight aria-hidden className="size-4 shrink-0 text-tinta-suave" />
                </>
              )}
              <span>
                <span className="sr-only">depois: </span>
                {l.depois}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {a.link && (
        <a
          href={a.link.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center self-start font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
        >
          {a.link.rotulo}
        </a>
      )}
      {podeAgir && acao === 'confirmar' && !a.desfazivel && (
        <p className="text-sm text-tinta-suave">
          Depois de confirmar, não dá para desfazer por aqui.
        </p>
      )}
      {podeAgir && a.reforcada && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={conferido}
            onChange={(e) => setConferido(e.target.checked)}
            className="size-5 accent-[var(--modulo)]"
          />
          Conferi tudo
        </label>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {podeAgir && (
        <div className="flex flex-wrap gap-2">
          <Botao
            type="button"
            variante={acao === 'confirmar' ? 'acao' : 'secundario'}
            carregando={ocupado}
            disabled={a.reforcada && !conferido}
            onClick={() => void agir(acao)}
          >
            {{ confirmar: 'Confirmar', desfazer: 'Desfazer', refazer: 'Refazer' }[acao]}
          </Botao>
          {acao === 'confirmar' && (
            <Botao
              type="button"
              variante="fantasma"
              disabled={ocupado}
              onClick={() => void agir('recusar')}
            >
              Não mudar
            </Botao>
          )}
        </div>
      )}
    </section>
  );
}
