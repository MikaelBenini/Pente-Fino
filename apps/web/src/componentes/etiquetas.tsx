'use client';

// Etiquetas de cliente (ADR 0028): na ficha, na lista de Clientes e na escolha de quem o bot responde.
import type { ClienteDetalhe, Etiqueta, EtiquetaDetalhe } from '@pente-fino/shared';
import { Botao, Campo, Dialogo, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chaveBot,
  chaveConversas,
  chaveEtiquetas,
  chavesOperacao,
  useAcao,
  useEtiquetas,
} from '@/lib/consultas';
import { Aviso } from './aviso';
import { useApp } from './contexto-app';
import { Estado } from './pagina';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';

const NOVA = 'nova';

/** Nome da etiqueta nova, com Criar e Cancelar. Devolve a etiqueta criada. */
export function NovaEtiqueta({
  id,
  inicial = '',
  onCriada,
  onCancelar,
}: {
  id: string;
  /** Nome já sugerido no campo. */
  inicial?: string;
  onCriada: (e: Etiqueta) => Promise<unknown> | void;
  onCancelar?: () => void;
}) {
  const [nome, setNome] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const criar = useAcao(
    (n: string) => api<Etiqueta>('etiquetas', { corpo: { nome: n } }),
    [chaveEtiquetas],
  );
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setErro(null);
    try {
      const nova = await criar.mutateAsync(nome);
      setNome('');
      await onCriada(nova);
    } catch (er) {
      setErro(mensagemDe(er));
    }
  };
  return (
    <form method="post" noValidate onSubmit={enviar} className="flex flex-wrap items-end gap-2">
      <div className="min-w-48 flex-1">
        <Campo
          id={id}
          rotulo="Nome da etiqueta"
          placeholder="Cliente, VIP, Atacado…"
          maxLength={30}
          value={nome}
          erro={erro ?? undefined}
          onChange={(e) => setNome(e.target.value)}
        />
      </div>
      <Botao type="submit" variante="secundario" carregando={criar.isPending}>
        Criar etiqueta
      </Botao>
      {onCancelar && (
        <Botao type="button" variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Botao>
      )}
    </form>
  );
}

/** Na ficha do cliente: as etiquetas dele, com tirar e pôr. */
export function EtiquetasDoCliente({ cliente }: { cliente: ClienteDetalhe }) {
  const etiquetas = useEtiquetas();
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (etiquetaIds: string[]) =>
      api(`clientes/${cliente.id}/etiquetas`, { metodo: 'PUT', corpo: { etiquetaIds } }),
    [chavesOperacao.clientes, chaveEtiquetas, chaveConversas],
  );
  const atuais = cliente.etiquetas.map((e) => e.id);
  const trocar = async (ids: string[]) => {
    setErro(null);
    try {
      await salvar.mutateAsync(ids);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  const livres = (etiquetas.data ?? []).filter((e) => !atuais.includes(e.id));
  return (
    <section aria-labelledby="cliente-etiquetas" className="flex flex-col gap-2">
      <h3
        id="cliente-etiquetas"
        className="text-xs font-semibold uppercase tracking-wider text-tinta-suave"
      >
        Etiquetas
      </h3>
      {cliente.etiquetas.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {cliente.etiquetas.map((e) => (
            <li
              key={e.id}
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-borda bg-superficie-2 pl-3 text-sm font-semibold"
            >
              {e.nome}
              <button
                type="button"
                aria-label={`Tirar a etiqueta ${e.nome}`}
                disabled={salvar.isPending}
                onClick={() => void trocar(atuais.filter((x) => x !== e.id))}
                className="grid size-11 place-items-center rounded-md text-tinta-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {criando ? (
        <NovaEtiqueta
          id="cliente-etiqueta-nova"
          onCancelar={() => setCriando(false)}
          onCriada={async (e) => {
            setCriando(false);
            await trocar([...atuais, e.id]);
          }}
        />
      ) : (
        <Selecao
          id="cliente-etiqueta"
          rotulo="Pôr etiqueta"
          className="max-w-xs"
          value=""
          disabled={salvar.isPending || !etiquetas.data}
          onChange={(ev) => {
            if (ev.target.value === NOVA) setCriando(true);
            else if (ev.target.value) void trocar([...atuais, ev.target.value]);
          }}
          opcoes={[
            { valor: '', rotulo: 'Escolha…' },
            ...livres.map((e) => ({ valor: e.id, rotulo: e.nome })),
            { valor: NOVA, rotulo: 'Criar outra etiqueta…' },
          ]}
        />
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </section>
  );
}

/** Onde a etiqueta muda alguma coisa, para ninguém apagar sem saber. */
function usoDaEtiqueta(e: EtiquetaDetalhe): string {
  return [
    `${e.clientes} ${e.clientes === 1 ? 'cliente' : 'clientes'}`,
    e.unidades.length ? `o bot só responde a ela em ${e.unidades.join(', ')}` : null,
    e.unidadesExceto.length ? `o bot não responde a ela em ${e.unidadesExceto.join(', ')}` : null,
    e.temFluxo ? 'tem fluxo próprio no bot' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** Em Clientes: criar, renomear e apagar. */
export function GerirEtiquetas({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const etiquetas = useEtiquetas(aberto);
  const { papeis } = useApp();
  const gestao = papeis.some((p) => p === 'dono' || p === 'gestor');
  return (
    <Dialogo
      aberto={aberto}
      titulo="Etiquetas"
      descricao="Servem para separar os clientes e para dizer a quem o bot responde."
      onFechar={onFechar}
    >
      <div className="flex flex-col gap-4">
        <NovaEtiqueta id="etiqueta-nova" onCriada={() => undefined} />
        <Estado consulta={etiquetas}>
          {() =>
            etiquetas.data!.length === 0 ? (
              <p className="text-tinta-suave">Nenhuma etiqueta ainda.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda">
                {etiquetas.data!.map((e) => (
                  <LinhaEtiqueta key={e.id} e={e} gestao={gestao} />
                ))}
              </ul>
            )
          }
        </Estado>
      </div>
    </Dialogo>
  );
}

function LinhaEtiqueta({ e, gestao }: { e: EtiquetaDetalhe; gestao: boolean }) {
  const [editando, setEditando] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [nome, setNome] = useState(e.nome);
  const [erro, setErro] = useState<string | null>(null);
  const chaves = [chaveEtiquetas, chavesOperacao.clientes, chaveConversas, chaveBot];
  const renomear = useAcao(
    (n: string) => api(`etiquetas/${e.id}`, { metodo: 'PATCH', corpo: { nome: n } }),
    chaves,
  );
  const apagar = useAcao(() => api(`etiquetas/${e.id}`, { metodo: 'DELETE' }), chaves);
  return (
    <li className="flex flex-col gap-2 p-3">
      {editando ? (
        <form
          method="post"
          noValidate
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setErro(null);
            try {
              await renomear.mutateAsync(nome);
              setEditando(false);
            } catch (er) {
              setErro(mensagemDe(er));
            }
          }}
        >
          <div className="min-w-40 flex-1">
            <Campo
              id={`etiqueta-${e.id}`}
              rotulo="Nome da etiqueta"
              maxLength={30}
              value={nome}
              onChange={(ev) => setNome(ev.target.value)}
            />
          </div>
          <Botao type="submit" carregando={renomear.isPending}>
            Salvar
          </Botao>
          <Botao type="button" variante="fantasma" onClick={() => setEditando(false)}>
            Cancelar
          </Botao>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="block font-semibold">{e.nome}</span>
            <span className="text-sm text-tinta-suave">{usoDaEtiqueta(e)}</span>
          </span>
          {gestao && (
            <span className="flex gap-1">
              <Botao
                variante="fantasma"
                aria-label={`Renomear ${e.nome}`}
                onClick={() => {
                  setNome(e.nome);
                  setEditando(true);
                }}
              >
                Renomear
              </Botao>
              <Botao
                variante="fantasma"
                aria-label={`Apagar ${e.nome}`}
                onClick={() => setApagando(true)}
              >
                Apagar
              </Botao>
            </span>
          )}
        </div>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ModalConfirmacao
        aberto={apagando}
        titulo={`Apagar a etiqueta ${e.nome}?`}
        descricao={`${e.clientes === 0 ? 'Nenhum cliente tem esta etiqueta.' : `Ela sai de ${e.clientes} ${e.clientes === 1 ? 'cliente' : 'clientes'}.`} Os clientes continuam no cadastro.`}
        textoConfirmar="Apagar"
        tom="perigo"
        carregando={apagar.isPending}
        onCancelar={() => setApagando(false)}
        onConfirmar={async () => {
          setErro(null);
          try {
            await apagar.mutateAsync(undefined);
          } catch (er) {
            setErro(mensagemDe(er));
          }
          setApagando(false);
        }}
      />
    </li>
  );
}
