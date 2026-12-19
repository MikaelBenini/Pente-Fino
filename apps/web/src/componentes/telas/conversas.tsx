'use client';

import {
  formatarHora,
  formatarTelefone,
  seloDoCliente,
  ROTULO_SITUACAO,
  type ConversaResumo,
  type ListaConversas,
  type SituacaoConversa,
} from '@pente-fino/shared';
import {
  Botao,
  CampoTexto,
  cn,
  EstadoVazio,
  Marcador,
  ModalConfirmacao,
  Selecao,
} from '@pente-fino/ui';
import {
  ArrowLeft,
  AtSign,
  Bot,
  Hand,
  MessageCircle,
  MessagesSquare,
  Send,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  notificacoesSuportadas,
  pedirPermissaoNotificacao,
  tocarAviso,
  usePreferenciasAvisos,
} from '@/lib/avisos';
import {
  chaveConversas,
  chaveEtiquetas,
  chavesOperacao,
  useAcao,
  useConversas,
  useEstadosConversa,
  useMensagensConversa,
  useTrocasDeResponsavel,
} from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { ListaMensagens } from '../lista-mensagens';
import { BuscaCliente, clienteParaApi, type ClienteEscolhido } from './busca-cliente';
import { FichaCliente } from './clientes';
import { CabecalhoPagina, Estado, Ficha } from '../pagina';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.';

/** "há 5 min", "há 2 h": quanto tempo o cliente está esperando. */
/**
 * A última resposta da equipe: "Diego respondeu há 5 min" ou "Respondida pelo celular há 5 min"
 * (sugestão aprovada em 16/11/2026: para ninguém responder em dobro).
 */
function textoEquipe(c: ConversaResumo): string | null {
  if (!c.equipe) return null;
  const quando = haQuanto(c.equipe.em);
  if (c.equipe.peloCelular) return `Respondida pelo celular ${quando}`;
  return `${c.equipe.quem ?? 'A equipe'} respondeu ${quando}`;
}

function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.max(0, Math.round((agora - Date.parse(iso)) / 60_000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h`;
}

const nomeDa = (c: ConversaResumo) =>
  c.cliente ??
  (c.canal === 'instagram'
    ? c.contatoNome
      ? `@${c.contatoNome}`
      : 'Contato do Instagram'
    : // Sem cadastro (bot só para uma etiqueta): o nome que a pessoa usa no WhatsApp.
      (c.contatoNome ?? formatarTelefone(c.telefone)));

/** Por onde a conversa chegou (ADR 0026): ícone e nome, para leitor de tela também. */
function IconeCanal({ c }: { c: ConversaResumo }) {
  const Icone = c.canal === 'instagram' ? AtSign : MessageCircle;
  const nome = c.canal === 'instagram' ? 'Instagram' : 'WhatsApp';
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-tinta-suave" title={nome}>
      <Icone aria-hidden className="size-3.5" />
      <span className={c.canal === 'instagram' ? undefined : 'sr-only'}>{nome}</span>
    </span>
  );
}

type FiltroCanal = 'todos' | 'whatsapp' | 'instagram';

/**
 * Agenda com o cliente e, se ele pediu algo no bot, os serviços, o profissional, o dia e o
 * horário já escolhidos (sugestão aprovada em 16/11/2026).
 */
function linkAgendar(c: ConversaResumo): string {
  const q = new URLSearchParams({ agendar: c.clienteId ?? '' });
  const p = c.pedidoDados;
  if (p) {
    if (p.servicoIds.length) q.set('servicos', p.servicoIds.join(','));
    if (p.profissionalId) q.set('profissional', p.profissionalId);
    if (p.dia) q.set('dia', p.dia);
    if (p.inicio) q.set('inicio', p.inicio);
  }
  return `/agenda?${q.toString()}`;
}

/** Chegou por anúncio (pedido do dono em 16/11/2026), com o título quando o WhatsApp manda. */
function FichaAnuncio({ c }: { c: ConversaResumo }) {
  return (
    <span title={c.anuncio?.titulo ?? undefined}>
      <Ficha tom="aviso">Veio de anúncio</Ficha>
    </span>
  );
}

/**
 * Quem é o cliente (pedido do dono em 08/12/2026): novo, já é cliente (quantos atendimentos, o
 * último e o próximo horário) ou já conversou antes, sem abrir a ficha.
 */
function QuemEoCliente({ c }: { c: ConversaResumo }) {
  const selo = seloDoCliente(c.historico, new Date(), { doAnuncio: !!c.anuncio });
  return (
    <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Ficha tom={selo.tipo === 'novo' ? 'acao' : 'neutro'}>{selo.titulo}</Ficha>
      {selo.detalhes.length > 0 && (
        <span className="text-tinta-suave">{selo.detalhes.join(' · ')}</span>
      )}
    </div>
  );
}

/**
 * Estado claro (testes de 19/11/2026): "Esperando agora" não dizia que o bot estava pausado.
 */
function FichaSituacao({ c }: { c: ConversaResumo }) {
  if (c.situacao === 'aguardando')
    return (
      <Ficha tom="aviso">
        {ROTULO_SITUACAO.aguardando}
        {c.aguardandoDesde && ` · ${haQuanto(c.aguardandoDesde)}`}
      </Ficha>
    );
  if (c.situacao === 'atendimento') return <Ficha tom="acao">{ROTULO_SITUACAO.atendimento}</Ficha>;
  if (c.canal === 'instagram')
    return !c.conectado ? (
      <Ficha tom="perigo">Instagram desconectado</Ficha>
    ) : c.instagram?.botModo === 'desligado' ? (
      <Ficha tom="neutro">Sem bot no Instagram: a equipe responde</Ficha>
    ) : (
      <Ficha tom="neutro">{ROTULO_SITUACAO.bot}</Ficha>
    );
  // O selo segue a conexão real da unidade: desconectado, o bot não responde ninguém.
  if (!c.conectado) return <Ficha tom="perigo">Bot parado: WhatsApp desconectado</Ficha>;
  if (c.semEtiqueta)
    return <Ficha tom="neutro">Sem a etiqueta {c.semEtiqueta.nome}: o bot não responde</Ficha>;
  return <Ficha tom="neutro">{ROTULO_SITUACAO.bot}</Ficha>;
}

/** Por que a conversa está assim: a última mudança, com quem e quando. */
function textoMotivo(c: ConversaResumo): string | null {
  const e = c.ultimoEstado;
  if (!e) return null;
  return `${e.origemTexto}${e.quem ? ` (${e.quem})` : ''} · ${haQuanto(e.em)}`;
}

const ROTULO_CURTO: Record<SituacaoConversa, string> = {
  bot: 'Bot respondendo',
  aguardando: 'Aguardando atendente',
  atendimento: 'Em atendimento humano',
};

/** O filtro "Quem atende" da carteira de clientes (ADR 0040). */
function daPessoa(c: ConversaResumo, quem: string, eu: string): boolean {
  if (quem === 'todas') return true;
  if (quem === 'sem') return !c.responsavel;
  return c.responsavel?.id === (quem === 'minhas' ? eu : quem);
}

/** Com quem está a conversa: "Com Ana" ou "Sem responsável". */
function FichaResponsavel({ c }: { c: ConversaResumo }) {
  return c.responsavel ? (
    <span className="inline-flex items-center gap-1 text-tinta">
      <UserRound aria-hidden className="size-3.5" />
      Com {c.responsavel.nome}
    </span>
  ) : (
    <span className="text-tinta-suave">Sem responsável</span>
  );
}

/**
 * Passar a conversa para outra pessoa (ADR 0040). Dono e gestor passam qualquer conversa e podem
 * deixá-la sem responsável; os demais só passam as suas. Abaixo, quem já respondeu por ela.
 */
function PassarConversa({
  c,
  carteira,
  gestao,
}: {
  c: ConversaResumo;
  carteira: NonNullable<ListaConversas['carteira']>;
  gestao: boolean;
}) {
  const [para, setPara] = useState(c.responsavel?.id ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const trocas = useTrocasDeResponsavel(c.id, aberto);
  const passar = useAcao(
    (usuarioId: string | null) => api(`conversas/${c.id}/responsavel`, { corpo: { usuarioId } }),
    [chaveConversas],
  );
  const opcoes = [
    ...(gestao ? [{ valor: '', rotulo: 'Sem responsável' }] : []),
    ...carteira.pessoas.map((p) => ({ valor: p.id, rotulo: p.nome })),
  ];
  const mudou = para !== (c.responsavel?.id ?? '');
  return (
    <div className="flex flex-col gap-3 rounded-md border border-borda bg-superficie px-3 py-3 text-sm">
      <p>
        <span className="font-semibold">Quem responde:</span>{' '}
        {c.responsavel ? c.responsavel.nome : 'ninguém ainda'}
      </p>
      {(gestao || c.responsavel) && carteira.pessoas.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-full max-w-56">
            <Selecao
              id={`passar-${c.id}`}
              rotulo="Passar para"
              value={para}
              onChange={(e) => setPara(e.target.value)}
              opcoes={
                c.responsavel || gestao ? opcoes : [{ valor: '', rotulo: 'Escolha' }, ...opcoes]
              }
            />
          </div>
          <Botao
            variante="secundario"
            disabled={!mudou}
            carregando={passar.isPending}
            onClick={async () => {
              setErro(null);
              try {
                await passar.mutateAsync(para || null);
              } catch (e) {
                setErro(mensagemDe(e));
              }
            }}
          >
            Passar
          </Botao>
        </div>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <details onToggle={(e) => setAberto(e.currentTarget.open)}>
        <summary className="cursor-pointer font-semibold">Quem já respondeu</summary>
        {(trocas.data ?? []).length === 0 ? (
          <p className="mt-2 text-tinta-suave">
            {trocas.isLoading ? 'Carregando…' : 'Nenhuma troca registrada ainda.'}
          </p>
        ) : (
          <ol className="mt-2 flex flex-col gap-1.5">
            {[...trocas.data!].reverse().map((t) => (
              <li key={t.id} className="flex flex-wrap gap-x-2">
                <time dateTime={t.em} className="font-denso tabular-nums text-tinta-suave">
                  {new Date(t.em).toLocaleString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
                <span>
                  {t.de ? `${t.de} → ` : ''}
                  <strong>{t.para ?? 'Sem responsável'}</strong>
                </span>
                <span className="text-tinta-suave">
                  {t.origemTexto}
                  {t.quem && ` · ${t.quem}`}
                </span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </div>
  );
}

/** Cada mudança de estado com horário, de, para e origem (testes de 19/11/2026). */
function HistoricoEstados({ id }: { id: string }) {
  const estados = useEstadosConversa(id);
  const lista = estados.data ?? [];
  return (
    <details className="rounded-md border border-borda bg-superficie px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold">
        Histórico do estado{lista.length > 0 && ` (${lista.length})`}
      </summary>
      {lista.length === 0 ? (
        <p className="mt-2 text-tinta-suave">Nenhuma mudança registrada ainda.</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-1.5">
          {[...lista].reverse().map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-2">
              <time dateTime={e.em} className="font-denso tabular-nums text-tinta-suave">
                {new Date(e.em).toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </time>
              <span>
                {e.de ? `${ROTULO_CURTO[e.de]} → ` : ''}
                <strong>{ROTULO_CURTO[e.para]}</strong>
              </span>
              <span className="text-tinta-suave">
                {e.origemTexto}
                {e.quem && ` · ${e.quem}`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

/**
 * Conversas do WhatsApp (e do Direct do Instagram, ADR 0026) da unidade. Quem pediu atendente
 * aparece primeiro; a equipe responde por aqui (o bot fica quieto) e devolve ao bot quando termina.
 */
export function TelaConversas() {
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina
        titulo="Conversas do bot"
        pergunta="Quem está esperando resposta?"
        acao={<AvisosDesteAparelho />}
      />
      <PainelConversas />
    </div>
  );
}

/**
 * A lista e a conversa aberta. Na aba Instagram (`canal="instagram"`) é o mesmo painel só com o
 * Direct: não é uma segunda tela de conversas, é esta filtrada.
 */
export function PainelConversas({ canal: soCanal }: { canal?: 'instagram' } = {}) {
  const { unidadeAtiva, unidades, papeis, usuario } = useApp();
  // Filtro da própria tela (pedido do dono em 16/11/2026): com "Todas as unidades" no alto,
  // escolher uma unidade aqui; e ver só quem veio de anúncio.
  const [filtroUnidade, setFiltroUnidade] = useState('todas');
  const [soAnuncio, setSoAnuncio] = useState(false);
  const [canal, setCanal] = useState<FiltroCanal>('todos');
  // Carteira de clientes (ADR 0040): todas, as minhas, sem responsável ou de uma pessoa.
  const [quem, setQuem] = useState('todas');
  // Vários números na unidade (ADR 0042): todos ou só as conversas de um deles.
  const [numero, setNumero] = useState('todos');
  const escolhida = unidadeAtiva === 'todas' ? filtroUnidade : unidadeAtiva;
  const lista = useConversas(
    escolhida,
    true,
    soCanal,
    numero === 'todos' || soCanal ? undefined : numero,
  );
  const ativas = unidades.filter((u) => u.ativa);
  const [aberta, setAberta] = useState<string | null>(null);
  const gestao = papeis.includes('dono') || papeis.includes('gestor');
  const nomeUnidade = (id: string) => unidades.find((u) => u.id === id)?.nome ?? '';

  return (
    <div className="flex flex-col gap-6">
      <Estado consulta={lista}>
        {() => {
          const { conectado, instagram } = lista.data!;
          const comDirect =
            !soCanal && (instagram || lista.data!.conversas.some((c) => c.canal === 'instagram'));
          const carteira = lista.data!.carteira?.ligada ? lista.data!.carteira : undefined;
          const numeros = (lista.data!.numeros ?? []).filter(
            (n) => escolhida === 'todas' || n.unidadeId === escolhida,
          );
          const conversas = lista.data!.conversas.filter(
            (c) =>
              (!soAnuncio || c.anuncio) &&
              (canal === 'todos' || c.canal === canal) &&
              (!carteira || daPessoa(c, quem, usuario.id)),
          );
          const atual = conversas.find((c) => c.id === aberta) ?? null;
          const esperando = conversas.filter((c) => c.situacao === 'aguardando');
          const outras = conversas.filter((c) => c.situacao !== 'aguardando');
          return (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-4">
                {unidadeAtiva === 'todas' && ativas.length > 1 && (
                  <div className="w-full max-w-xs">
                    <Selecao
                      id="conversas-unidade"
                      rotulo="Unidade"
                      value={filtroUnidade}
                      onChange={(e) => {
                        setFiltroUnidade(e.target.value);
                        setNumero('todos');
                        setAberta(null);
                      }}
                      opcoes={[
                        { valor: 'todas', rotulo: 'Todas as unidades' },
                        ...ativas.map((u) => ({ valor: u.id, rotulo: u.nome })),
                      ]}
                    />
                  </div>
                )}
                {comDirect && (
                  <div className="w-full max-w-48">
                    <Selecao
                      id="conversas-canal"
                      rotulo="Canal"
                      value={canal}
                      onChange={(e) => {
                        setCanal(e.target.value as FiltroCanal);
                        setAberta(null);
                      }}
                      opcoes={[
                        { valor: 'todos', rotulo: 'Todos' },
                        { valor: 'whatsapp', rotulo: 'WhatsApp' },
                        { valor: 'instagram', rotulo: 'Instagram' },
                      ]}
                    />
                  </div>
                )}
                {!soCanal && numeros.length > 1 && (
                  <div className="w-full max-w-56">
                    <Selecao
                      id="conversas-numero"
                      rotulo="Número"
                      value={numero}
                      onChange={(e) => {
                        setNumero(e.target.value);
                        setAberta(null);
                      }}
                      opcoes={[
                        { valor: 'todos', rotulo: 'Todos os números' },
                        ...numeros.map((n) => ({
                          valor: n.id,
                          rotulo:
                            escolhida === 'todas'
                              ? `${n.nome} (${nomeUnidade(n.unidadeId)})`
                              : n.nome,
                        })),
                      ]}
                    />
                  </div>
                )}
                {carteira?.veTodas && (
                  <div className="w-full max-w-56">
                    <Selecao
                      id="conversas-quem"
                      rotulo="Quem atende"
                      value={quem}
                      onChange={(e) => {
                        setQuem(e.target.value);
                        setAberta(null);
                      }}
                      opcoes={[
                        { valor: 'todas', rotulo: 'Todas as conversas' },
                        { valor: 'minhas', rotulo: 'As minhas' },
                        { valor: 'sem', rotulo: 'Sem responsável' },
                        ...carteira.pessoas
                          .filter((p) => p.id !== usuario.id)
                          .map((p) => ({ valor: p.id, rotulo: p.nome })),
                      ]}
                    />
                  </div>
                )}
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={soAnuncio}
                    onChange={(e) => setSoAnuncio(e.target.checked)}
                    className="size-5 accent-[var(--modulo)]"
                  />
                  Só quem veio de anúncio
                </label>
              </div>
              {!conectado &&
                !soCanal &&
                canal !== 'instagram' &&
                !(instagram && !lista.data!.conversas.some((c) => c.canal === 'whatsapp')) && (
                  <Aviso tom="aviso">
                    O WhatsApp {escolhida === 'todas' ? 'das unidades' : 'desta unidade'} não está
                    conectado: dá para ler as conversas, mas as respostas não saem.{' '}
                    {gestao && (
                      <Link href="/bot?aba=conexao" className="font-semibold underline">
                        Conectar
                      </Link>
                    )}
                  </Aviso>
                )}
              {conversas.length === 0 ? (
                <EstadoVazio
                  icone={MessagesSquare}
                  titulo={soAnuncio ? 'Nenhuma conversa de anúncio' : 'Nenhuma conversa ainda'}
                  texto={
                    soAnuncio
                      ? 'Quem chegar por um anúncio do Facebook ou do Instagram aparece aqui, marcado "Veio de anúncio".'
                      : soCanal
                        ? 'Quando alguém mandar mensagem no Direct do Instagram da unidade, a conversa aparece aqui. Quem espera resposta fica no topo.'
                        : comDirect
                          ? 'Quando um cliente mandar mensagem no WhatsApp ou no Direct do Instagram da unidade, a conversa aparece aqui. Quem espera resposta fica no topo.'
                          : 'Quando um cliente mandar mensagem no WhatsApp da unidade, a conversa aparece aqui. Quem pedir atendente fica no topo.'
                  }
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
                  <nav
                    aria-label="Conversas"
                    className={cn('flex min-w-0 flex-col gap-4', atual && 'hidden lg:flex')}
                  >
                    <GrupoConversas
                      titulo={`Esperando atendente (${esperando.length})`}
                      vazio="Ninguém esperando agora."
                      conversas={esperando}
                      aberta={aberta}
                      onAbrir={setAberta}
                      nomeUnidade={escolhida === 'todas' ? nomeUnidade : undefined}
                      carteira={!!carteira}
                    />
                    <GrupoConversas
                      titulo="Recentes"
                      vazio="Sem outras conversas."
                      conversas={outras}
                      aberta={aberta}
                      onAbrir={setAberta}
                      nomeUnidade={escolhida === 'todas' ? nomeUnidade : undefined}
                      carteira={!!carteira}
                    />
                  </nav>
                  {atual ? (
                    <Conversa
                      key={atual.id}
                      c={atual}
                      conectado={atual.conectado}
                      gestao={gestao}
                      carteira={carteira}
                      onVoltar={() => setAberta(null)}
                    />
                  ) : (
                    <div className="hidden items-center justify-center rounded-lg border border-dashed border-borda p-8 text-center text-tinta-suave lg:flex">
                      Escolha uma conversa para ler e responder.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        }}
      </Estado>
    </div>
  );
}

function GrupoConversas({
  titulo,
  vazio,
  conversas,
  aberta,
  onAbrir,
  nomeUnidade,
  carteira,
}: {
  titulo: string;
  vazio: string;
  conversas: ConversaResumo[];
  aberta: string | null;
  onAbrir: (id: string) => void;
  nomeUnidade?: (id: string) => string;
  carteira?: boolean;
}) {
  const id = `grupo-${titulo.split(' ')[0]!.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
        {titulo}
      </h2>
      {conversas.length === 0 ? (
        <p className="text-sm text-tinta-suave">{vazio}</p>
      ) : (
        <ul className="animar-escalonado flex flex-col gap-1.5">
          {conversas.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onAbrir(c.id)}
                aria-current={aberta === c.id ? 'true' : undefined}
                className={cn(
                  'toque flex w-full flex-col gap-1 rounded-md border px-3 py-2.5 text-left transition-colors',
                  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
                  aberta === c.id
                    ? 'border-acao-texto/40 bg-superficie-2'
                    : 'border-borda bg-superficie hover:bg-superficie-2',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <IconeCanal c={c} />
                    <span className="truncate font-semibold">{nomeDa(c)}</span>
                  </span>
                  {c.ultimaMensagem && (
                    <span className="shrink-0 text-xs text-tinta-suave">
                      {formatarHora(c.ultimaMensagem.criadoEm)}
                    </span>
                  )}
                </span>
                {c.ultimaMensagem && (
                  <span className="truncate text-sm text-tinta-suave">
                    {c.ultimaMensagem.direcao === 'saida' && 'Você: '}
                    {c.ultimaMensagem.texto || '(áudio, foto ou figurinha)'}
                  </span>
                )}
                {c.pedido && (
                  <span className="truncate text-sm font-medium text-tinta">Pediu: {c.pedido}</span>
                )}
                {c.situacao !== 'bot' && textoEquipe(c) && (
                  <span className="truncate text-xs text-tinta-suave">{textoEquipe(c)}</span>
                )}
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  <FichaSituacao c={c} />
                  {c.anuncio && <FichaAnuncio c={c} />}
                  {seloDoCliente(c.historico, new Date()).tipo === 'novo' && (
                    <Ficha tom="acao">Novo</Ficha>
                  )}
                  {carteira && <FichaResponsavel c={c} />}
                  {c.numero && <span className="text-tinta-suave">Número {c.numero.nome}</span>}
                  {nomeUnidade && (
                    <span className="text-tinta-suave">{nomeUnidade(c.unidadeId)}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Conversa({
  c,
  conectado,
  gestao,
  carteira,
  onVoltar,
}: {
  c: ConversaResumo;
  conectado: boolean;
  gestao: boolean;
  carteira?: NonNullable<ListaConversas['carteira']>;
  onVoltar: () => void;
}) {
  const mensagens = useMensagensConversa(c.id);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [devolver, setDevolver] = useState(false);
  const [gravado, setGravado] = useState<SituacaoConversa | null>(null);
  const responder = useAcao(
    (t: string) => api(`conversas/${c.id}/responder`, { corpo: { texto: t } }),
    [chaveConversas],
  );
  const assumir = useAcao(() => api(`conversas/${c.id}/assumir`, { corpo: {} }), [chaveConversas]);
  const devolverAoBot = useAcao(
    () =>
      api<{ ok: true; situacao: SituacaoConversa }>(`conversas/${c.id}/devolver`, { corpo: {} }),
    [chaveConversas],
  );

  const [fichaAberta, setFichaAberta] = useState(false);
  const [vinculando, setVinculando] = useState(false);
  const [escolhido, setEscolhido] = useState<ClienteEscolhido | null>(null);
  const vincular = useAcao(
    (e: ClienteEscolhido) => api(`conversas/${c.id}/vincular`, { corpo: clienteParaApi(e) }),
    [chaveConversas],
  );
  const cadastrar = useAcao(
    () =>
      api(`conversas/${c.id}/vincular`, {
        corpo: {
          clienteNovo: { nome: c.contatoNome ?? 'Cliente do WhatsApp', telefone: c.telefone },
        },
      }),
    [chaveConversas, chavesOperacao.clientes],
  );
  const instagram = c.canal === 'instagram';
  const botNoDirect = c.instagram?.botModo ?? 'desligado';
  const temBot = instagram ? c.conectado && botNoDirect !== 'desligado' : !c.semEtiqueta;
  // Contato que não está em Clientes, com o bot só para uma etiqueta: não há mensagem guardada.
  const semCadastro = !!c.semEtiqueta && !c.clienteId;
  const etiquetar = useAcao(
    () => api(`conversas/${c.id}/etiquetar`, { corpo: {} }),
    [chaveConversas, chaveEtiquetas, chavesOperacao.clientes],
  );
  const [pessoal, setPessoal] = useState(false);
  // WhatsApp sem cadastro: a unidade não põe em Clientes quem escreve (ADR 0029).
  const podeCadastrar = !instagram && !c.clienteId && !semCadastro;
  const soForaDoHorario = instagram && botNoDirect === 'fora_do_horario';
  // Regras da Meta (ADR 0026): a equipe só responde até 24 horas da última mensagem do cliente.
  const motivoJanela = instagram
    ? c.instagram?.podeResponder === false
      ? c.instagram.motivo
      : null
    : (c.foraDaJanela ?? null);
  const janelaFechada =
    motivoJanela !== null || (instagram && c.instagram?.podeResponder === false);
  const podeEscrever = conectado && !janelaFechada && !semCadastro;

  async function enviar() {
    if (!texto.trim()) return;
    setErro(null);
    try {
      await responder.mutateAsync(texto.trim());
      setTexto('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  return (
    <section aria-label={`Conversa com ${nomeDa(c)}`} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Botao
            variante="fantasma"
            className="px-3 lg:hidden"
            aria-label="Voltar para a lista"
            onClick={onVoltar}
          >
            <ArrowLeft aria-hidden className="size-5" />
          </Botao>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{nomeDa(c)}</h2>
            <p className="text-sm text-tinta-suave">
              {instagram ? 'Direct do Instagram' : formatarTelefone(c.telefone)}
              {c.numero && ` · pelo número ${c.numero.nome}`}
              {instagram && (
                <>
                  {' · '}
                  <button type="button" className="underline" onClick={() => setVinculando(true)}>
                    {c.clienteId ? 'Trocar o cliente' : 'Vincular a um cliente'}
                  </button>
                </>
              )}
              {podeCadastrar && (
                <>
                  {' · '}
                  <button
                    type="button"
                    className="underline"
                    disabled={cadastrar.isPending}
                    onClick={async () => {
                      setErro(null);
                      try {
                        await cadastrar.mutateAsync(undefined);
                      } catch (e) {
                        setErro(mensagemDe(e));
                      }
                    }}
                  >
                    Cadastrar em Clientes
                  </button>
                </>
              )}
              {c.clienteId && (
                <>
                  {' · '}
                  <button type="button" className="underline" onClick={() => setFichaAberta(true)}>
                    Ver cliente
                  </button>
                  {' · '}
                  <Link href={linkAgendar(c)} className="underline">
                    {c.pedidoDados ? 'Agendar o que pediu' : 'Agendar'}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        <QuemEoCliente c={c} />
        {c.clienteId && (
          <FichaCliente
            id={fichaAberta ? c.clienteId : null}
            onFechar={() => setFichaAberta(false)}
            semConversa
          />
        )}
        {c.pedido && (
          <p className="w-full text-sm">
            <span className="font-semibold">O que o cliente já pediu:</span> {c.pedido}
          </p>
        )}
        {textoEquipe(c) && <p className="w-full text-sm text-tinta-suave">{textoEquipe(c)}</p>}
        {c.situacao !== 'bot' && textoMotivo(c) && (
          <p className="w-full text-sm">
            <span className="font-semibold">Por que o bot está pausado:</span> {textoMotivo(c)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <FichaSituacao c={c} />
          {c.anuncio && <FichaAnuncio c={c} />}
          {!conectado && gestao && (
            <Link
              href={instagram ? '/instagram' : '/bot?aba=conexao'}
              className="text-sm font-semibold underline"
            >
              Conectar
            </Link>
          )}
          {c.situacao !== 'atendimento' && !semCadastro && (
            <Botao
              carregando={assumir.isPending}
              onClick={async () => {
                setErro(null);
                try {
                  await assumir.mutateAsync(undefined);
                } catch (e) {
                  setErro(mensagemDe(e));
                }
              }}
            >
              <Hand aria-hidden className="size-4" /> Assumir conversa
            </Botao>
          )}
          {c.situacao !== 'bot' && temBot && (
            <Botao variante="secundario" onClick={() => setDevolver(true)}>
              <Bot aria-hidden className="size-4" /> Devolver ao bot
            </Botao>
          )}
          {c.etiquetaPessoal && (
            <Botao variante="fantasma" onClick={() => setPessoal(true)}>
              É contato pessoal
            </Botao>
          )}
        </div>
      </div>
      {gravado && (
        <Aviso tom={gravado === 'bot' ? 'sucesso' : 'aviso'}>
          Estado gravado agora: {ROTULO_SITUACAO[gravado]}.
          {gravado === 'bot' &&
            (soForaDoHorario
              ? ' O bot responde a próxima mensagem que chegar fora do horário.'
              : instagram
                ? ' A próxima mensagem do cliente já é respondida pelo bot.'
                : ' A próxima mensagem do cliente já é respondida pelo bot (AGENDAR, por exemplo).')}
        </Aviso>
      )}
      {c.semEtiqueta && (
        <Aviso tom="info">
          <p>
            {semCadastro
              ? `O bot só responde a quem tem a etiqueta ${c.semEtiqueta.nome}. Este contato não está em Clientes: a mensagem dele não foi guardada e continua no seu celular.`
              : `O bot só responde a quem tem a etiqueta ${c.semEtiqueta.nome}, e este cliente não tem. A equipe pode responder por aqui.`}
          </p>
          <Botao
            variante="secundario"
            className="mt-2"
            carregando={etiquetar.isPending}
            onClick={async () => {
              setErro(null);
              try {
                await etiquetar.mutateAsync(undefined);
              } catch (e) {
                setErro(mensagemDe(e));
              }
            }}
          >
            {semCadastro ? 'Cadastrar e pôr a etiqueta' : 'Pôr a etiqueta'} {c.semEtiqueta.nome}
          </Botao>
        </Aviso>
      )}
      <Estado consulta={mensagens}>
        {() => (
          <ListaMensagens
            mensagens={mensagens.data!}
            className="h-[50dvh] min-h-64"
            rotulo={instagram ? 'Mensagens do Instagram' : 'Mensagens do WhatsApp'}
          />
        )}
      </Estado>
      {carteira && <PassarConversa c={c} carteira={carteira} gestao={gestao} />}
      <HistoricoEstados id={c.id} />
      {vinculando && (
        <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-3">
          <p className="text-sm">
            Quem é este contato? O Direct não traz telefone: escolha o cliente para a conversa
            aparecer na ficha dele.
          </p>
          <BuscaCliente id="vincular-cliente" valor={escolhido} onEscolher={setEscolhido} />
          <div className="flex gap-2">
            <Botao
              disabled={!escolhido}
              carregando={vincular.isPending}
              onClick={async () => {
                if (!escolhido) return;
                setErro(null);
                try {
                  await vincular.mutateAsync(escolhido);
                  setVinculando(false);
                  setEscolhido(null);
                } catch (e) {
                  setErro(mensagemDe(e));
                }
              }}
            >
              Vincular
            </Botao>
            <Botao variante="fantasma" onClick={() => setVinculando(false)}>
              Cancelar
            </Botao>
          </div>
        </div>
      )}
      {motivoJanela && <Aviso tom="aviso">{motivoJanela}</Aviso>}
      {!instagram && !motivoJanela && c.aguardaResposta && (
        <p role="status" className="text-sm text-tinta-suave">
          {c.aguardaResposta}
        </p>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <form
        method="post"
        noValidate
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <CampoTexto
          id="conversa-resposta"
          rotulo="Responder"
          rows={2}
          maxLength={1000}
          disabled={!podeEscrever}
          dica={
            instagram
              ? conectado
                ? `Pelo Direct do Instagram. A Meta deixa responder até 24 horas depois da última mensagem do cliente.${temBot ? ' Ao responder, o bot para de falar com este cliente até você devolver.' : ''} Ctrl + Enter envia.`
                : 'O Instagram desta unidade está desconectado: a resposta não sairia.'
              : conectado
                ? 'Ao responder, o bot para de falar com este cliente até você devolver (ou a conversa ficar parada no tempo escolhido em Bot). Ctrl + Enter envia.'
                : 'O WhatsApp está desconectado: a resposta não sairia.'
          }
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void enviar();
            }
          }}
        />
        <Botao
          type="submit"
          className="self-end"
          carregando={responder.isPending}
          disabled={!podeEscrever || !texto.trim()}
        >
          <Send aria-hidden className="size-4" /> Enviar
        </Botao>
      </form>
      <ModalConfirmacao
        aberto={pessoal}
        titulo={`${nomeDa(c)} é contato pessoal?`}
        descricao={`Ganha a etiqueta ${c.etiquetaPessoal?.nome ?? ''}: o bot não responde mais, esta conversa é apagada do sistema e as próximas mensagens ficam só no celular. Para desfazer, tire a etiqueta em Clientes; a conversa apagada não volta.`}
        textoConfirmar="Apagar e não responder mais"
        tom="perigo"
        carregando={etiquetar.isPending}
        onCancelar={() => setPessoal(false)}
        onConfirmar={async () => {
          setErro(null);
          try {
            await etiquetar.mutateAsync(undefined);
            onVoltar();
          } catch (e) {
            setErro(mensagemDe(e));
          }
          setPessoal(false);
        }}
      />
      <ModalConfirmacao
        aberto={devolver}
        titulo="Devolver a conversa ao bot?"
        descricao={
          soForaDoHorario
            ? 'No Instagram, o bot está ligado só fora do horário: com a unidade aberta, a próxima mensagem volta para a equipe. O cliente não recebe aviso.'
            : instagram
              ? 'O bot responde a partir da próxima mensagem do cliente. No Instagram, o cliente não recebe aviso.'
              : 'O cliente recebe a mensagem de encerramento e o bot volta a responder na hora, mesmo que ele mande AGENDAR antes de a mensagem chegar.'
        }
        textoConfirmar="Devolver ao bot"
        carregando={devolverAoBot.isPending}
        onCancelar={() => setDevolver(false)}
        onConfirmar={async () => {
          setErro(null);
          try {
            const r = await devolverAoBot.mutateAsync(undefined);
            setGravado(r.situacao);
          } catch (e) {
            setErro(mensagemDe(e));
          }
          setDevolver(false);
        }}
      />
    </section>
  );
}

/** Som e notificação quando um cliente passa a esperar atendente; valem só neste aparelho. */
function AvisosDesteAparelho() {
  const [p, mudar] = usePreferenciasAvisos();
  const [negada, setNegada] = useState(false);
  return (
    // Fechado: quem abre a tela veio pelas conversas, não pelo ajuste do som (I2).
    <details className="rounded-lg border border-borda bg-superficie px-4">
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-tinta-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco">
        Avisos neste aparelho
      </summary>
      <fieldset className="flex flex-col gap-1 pb-3">
        <legend className="sr-only">Avisos neste aparelho</legend>
        <Marcador
          id="aviso-som"
          rotulo="Tocar som"
          checked={p.som}
          onChange={(e) => {
            mudar({ ...p, som: e.target.checked });
            if (e.target.checked) tocarAviso();
          }}
        />
        <Marcador
          id="aviso-notificacao"
          rotulo="Notificação do navegador"
          checked={p.notificacao}
          disabled={!notificacoesSuportadas()}
          onChange={async (e) => {
            setNegada(false);
            if (!e.target.checked) return mudar({ ...p, notificacao: false });
            const permissao = await pedirPermissaoNotificacao();
            if (permissao === 'granted') mudar({ ...p, notificacao: true });
            else setNegada(true);
          }}
        />
        {negada && (
          <p className="max-w-64 text-xs text-aviso-texto">
            O navegador bloqueou as notificações. Libere no cadeado ao lado do endereço do site.
          </p>
        )}
      </fieldset>
    </details>
  );
}
