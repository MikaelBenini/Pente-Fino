'use client';

import {
  formatarData,
  formatarDataHora,
  formatarMoeda,
  formatarTelefone,
  NOME_CLIENTE_REMOVIDO,
  NOME_MOTIVO_RECUPERAR,
  NOME_SITUACAO_PACOTE,
  type AdesaoDetalhe,
  type FrequenciaDoAluno,
  type PacoteDoCliente,
  type FichaAberta,
  type FichaResumo,
  type FotoClienteResumo,
  type Funcao,
  type MomentoFoto,
  MOMENTOS_FOTO,
  NOME_MOMENTO_FOTO,
  type Pergunta,
  type Respostas,
  type ClienteParaRecuperar,
  type ClienteDetalhe,
  type ClienteResumo,
} from '@pente-fino/shared';
import { Abas, type Aba, Botao, Campo, Dialogo, EstadoVazio, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarPlus,
  Contact,
  Crown,
  HeartHandshake,
  MessageCircle,
  Plus,
  Tag,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useDeferredValue, useEffect, useState, type ReactNode } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chavesOperacao,
  useAcao,
  useCliente,
  useClientes,
  useEtiquetas,
  useMensagensCliente,
} from '@/lib/consultas';
import { Aviso } from '../aviso';
import { ListaDeRespostas } from '../respostas-do-cliente';
import { EtiquetasDoCliente, GerirEtiquetas } from '../etiquetas';
import { DadosClienteLgpd } from '../dados-cliente-lgpd';
import { ListaMensagens } from '../lista-mensagens';
import { MandarMensagem } from '../mandar-mensagem';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado, Ficha, Tabela, td, th } from '../pagina';
import { CampoTelefone } from '../campos';
import { VenderPacote } from './pacotes';
import { useModelosFicha } from './fichas';
import { FormularioFicha } from '../formulario-ficha';
import { reduzirFoto } from '../site-barbearia/campo-foto';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';

export function TelaClientes() {
  const { papeis } = useApp();
  const balcao = papeis.some((p) => p !== 'profissional');
  const busca = useSearchParams();
  // A Saúde dos clientes (Resultados) leva direto a quem sumiu: /clientes?aba=recuperar.
  const [aba, setAba] = useState(busca.get('aba') === 'recuperar' ? 'recuperar' : 'todos');
  // "Ver cliente" das Conversas abre a ficha direto (/clientes?id=).
  const idDoLink = busca.get('id');
  const [aberto, setAberto] = useState<string | null>(idDoLink);
  // A busca global (Ctrl+K) troca o ?id= com a tela já aberta: abre a ficha do novo link.
  const [linkVisto, setLinkVisto] = useState(idDoLink);
  if (idDoLink !== linkVisto) {
    setLinkVisto(idDoLink);
    if (idDoLink) setAberto(idDoLink);
  }
  const [novo, setNovo] = useState(false);
  const lista = <ListaClientes onAbrir={setAberto} balcao={balcao} />;

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina
        titulo="Clientes"
        pergunta={balcao ? 'Quem volta e quem sumiu?' : 'Clientes que você atendeu'}
        acao={
          balcao && (
            <Botao onClick={() => setNovo(true)}>
              <Plus aria-hidden className="size-5" /> Novo cliente
            </Botao>
          )
        }
      />
      {balcao ? (
        <Abas
          rotulo="Clientes"
          atual={aba}
          onTrocar={setAba}
          abas={[
            { id: 'todos', rotulo: 'Todos', conteudo: lista },
            {
              id: 'recuperar',
              rotulo: 'Para recuperar',
              conteudo: <ParaRecuperar onAbrir={setAberto} />,
            },
          ]}
        />
      ) : (
        lista
      )}
      <FichaCliente id={aberto} onFechar={() => setAberto(null)} />
      <NovoCliente aberto={novo} onFechar={() => setNovo(false)} />
    </div>
  );
}

function ListaClientes({ onAbrir, balcao }: { onAbrir: (id: string) => void; balcao: boolean }) {
  const [busca, setBusca] = useState('');
  const [etiquetaId, setEtiquetaId] = useState('');
  const [gerindo, setGerindo] = useState(false);
  const etiquetas = useEtiquetas(balcao);
  const termo = useDeferredValue(busca.trim());
  const clientes = useClientes(termo, etiquetaId);
  const setAberto = onAbrir;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-md">
          <Campo
            id="clientes-busca"
            rotulo="Buscar"
            type="search"
            placeholder="Nome ou telefone"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        {!!etiquetas.data?.length && (
          <Selecao
            id="clientes-etiqueta"
            rotulo="Etiqueta"
            className="min-w-44"
            value={etiquetaId}
            onChange={(e) => setEtiquetaId(e.target.value)}
            opcoes={[
              { valor: '', rotulo: 'Todas' },
              ...etiquetas.data.map((e) => ({ valor: e.id, rotulo: e.nome })),
            ]}
          />
        )}
        {balcao && (
          <Botao variante="fantasma" onClick={() => setGerindo(true)}>
            <Tag aria-hidden className="size-4" />{' '}
            {etiquetas.data?.length ? 'Editar etiquetas' : 'Criar etiquetas'}
          </Botao>
        )}
      </div>
      <GerirEtiquetas
        aberto={gerindo}
        onFechar={() => {
          setGerindo(false);
          // A etiqueta filtrada pode ter sido apagada: sem isto a lista ficaria vazia sem motivo.
          if (!etiquetas.data?.some((e) => e.id === etiquetaId)) setEtiquetaId('');
        }}
      />
      <Estado consulta={clientes}>
        {() =>
          clientes.data!.length === 0 ? (
            <EstadoVazio
              icone={Contact}
              titulo={
                termo || etiquetaId ? 'Nenhum cliente encontrado' : 'Seus clientes aparecem aqui'
              }
              texto={
                etiquetaId
                  ? 'Ninguém com esta etiqueta nesta busca. A etiqueta se põe na ficha do cliente.'
                  : termo
                    ? 'Confira a grafia ou busque pelo telefone.'
                    : 'Cada cliente atendido entra com telefone, histórico e anotações.'
              }
            />
          ) : (
            <>
              {/* Celular (Fase 2, I2): uma linha por cliente, a linha toda abre a ficha. */}
              <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie sm:hidden">
                {clientes.data!.map((c: ClienteResumo) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setAberto(c.id)}
                      className="flex min-h-14 w-full flex-col items-start gap-0.5 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco"
                    >
                      <span className="font-semibold">{c.nome}</span>
                      <span className="text-sm text-tinta-suave tabular-nums">
                        {[
                          c.telefone ? formatarTelefone(c.telefone) : null,
                          `${c.visitas} ${c.visitas === 1 ? 'visita' : 'visitas'}`,
                          c.ultimaVisita
                            ? `última em ${formatarData(c.ultimaVisita)}`
                            : 'nunca veio',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <NomesDasEtiquetas c={c} />
                    </button>
                  </li>
                ))}
              </ul>
              <Tabela rotulo="Clientes" className="hidden sm:block">
                <thead className="bg-superficie-2">
                  <tr>
                    <th className={th}>Nome</th>
                    <th className={th}>Telefone</th>
                    <th className={`${th} text-right`}>Visitas</th>
                    <th className={th}>Última visita</th>
                  </tr>
                </thead>
                <tbody>
                  {clientes.data!.map((c: ClienteResumo) => (
                    <tr key={c.id} className="border-t border-borda">
                      <td className={td}>
                        <button
                          type="button"
                          onClick={() => setAberto(c.id)}
                          className="min-h-11 text-left font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foco"
                        >
                          {c.nome}
                        </button>
                        <NomesDasEtiquetas c={c} />
                      </td>
                      <td className={`${td} font-denso tabular-nums text-tinta-suave`}>
                        {c.telefone ? formatarTelefone(c.telefone) : '—'}
                      </td>
                      <td className={`${td} text-right font-denso tabular-nums`}>{c.visitas}</td>
                      <td className={`${td} text-tinta-suave`}>
                        {c.ultimaVisita ? formatarData(c.ultimaVisita) : 'Nunca'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </>
          )
        }
      </Estado>
    </div>
  );
}

function NomesDasEtiquetas({ c }: { c: ClienteResumo }) {
  if (!c.etiquetas.length) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {c.etiquetas.map((e) => (
        <Ficha key={e.id} tom="neutro">
          {e.nome}
        </Ficha>
      ))}
    </span>
  );
}

/**
 * Para recuperar: nota baixa sem resolver, faltou e não voltou, passou do tempo de costume.
 * Cada linha diz o motivo e leva à ficha (mandar mensagem) ou ao novo agendamento.
 */
function ParaRecuperar({ onAbrir }: { onAbrir: (id: string) => void }) {
  const lista = useQuery({
    queryKey: ['clientes', 'recuperar'],
    queryFn: () => api<ClienteParaRecuperar[]>('clientes/recuperar'),
  });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-tinta-suave">
        Quem deu nota baixa e ainda não foi resolvida, quem faltou e não voltou nos últimos 90 dias,
        e quem passou do tempo de costume entre uma visita e outra sem horário marcado.
      </p>
      <Estado consulta={lista}>
        {() =>
          lista.data!.length === 0 ? (
            <EstadoVazio
              icone={HeartHandshake}
              titulo="Ninguém para recuperar agora"
              texto="Quando alguém sumir, faltar ou der nota baixa, aparece aqui."
            />
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Clientes para recuperar">
              {lista.data!.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onAbrir(c.id)}
                      className="min-h-11 text-left text-lg font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foco"
                    >
                      {c.nome}
                    </button>
                    <span className="flex flex-wrap gap-1">
                      {c.motivos.map((m) => (
                        <Ficha key={m} tom={m === 'nota_baixa' ? 'perigo' : 'aviso'}>
                          {NOME_MOTIVO_RECUPERAR[m]}
                        </Ficha>
                      ))}
                    </span>
                  </div>
                  <p className="text-sm text-tinta-suave">
                    {[
                      c.ultimaVisita
                        ? `Última visita ${formatarData(c.ultimaVisita)} (${c.diasSemVir} dias)`
                        : 'Nunca foi atendido',
                      c.intervaloDias ? `costuma voltar a cada ${c.intervaloDias} dias` : null,
                      c.conviteRetornoEm
                        ? `convite de retorno em ${formatarData(c.conviteRetornoEm)}`
                        : null,
                      c.telefone ? formatarTelefone(c.telefone) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {c.notaBaixa && (
                    <p className="text-sm">
                      Nota {c.notaBaixa.nota}
                      {c.notaBaixa.comentario ? `: “${c.notaBaixa.comentario}”` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Botao variante="secundario" onClick={() => onAbrir(c.id)}>
                      <MessageCircle aria-hidden className="size-5" /> Abrir ficha
                    </Botao>
                    <Link
                      href={`/agenda?agendar=${c.id}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold text-modulo-texto underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foco"
                    >
                      <CalendarPlus aria-hidden className="size-5" /> Agendar
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </Estado>
    </div>
  );
}

/**
 * O cadastro da lista não abriu (auditoria de 06/12/2026: "Cliente não encontrado" ao voltar para
 * Clientes, e abriu depois de recarregar). Se a sessão já é de outro negócio, recarrega no negócio
 * certo; se não, a lista estava velha: atualiza e diz o que fazer, sem sugerir que o cadastro sumiu.
 */
function CadastroNaoEncontrado({ onFechar }: { onFechar: () => void }) {
  const { usuario } = useApp();
  const consultas = useQueryClient();
  useEffect(() => {
    void consultas.invalidateQueries({ queryKey: chavesOperacao.clientes });
    api<{ contaId: string }>('auth/eu')
      .then((eu) => {
        if (eu.contaId !== usuario.contaId) window.location.reload();
      })
      .catch(() => undefined);
  }, [consultas, usuario.contaId]);
  return (
    <div className="flex flex-col items-start gap-3">
      <p>
        Este cadastro não abriu agora. A lista foi atualizada: procure o cliente de novo pelo nome
        ou telefone antes de cadastrar outro.
      </p>
      <Botao variante="secundario" onClick={onFechar}>
        Voltar para a lista
      </Botao>
    </div>
  );
}

/**
 * Ficha do cliente num diálogo. Em Conversas (08/12/2026) abre por cima da conversa, sem sair dela:
 * `semConversa` esconde a conversa do WhatsApp, que já está aberta atrás.
 */
export function FichaCliente({
  id,
  onFechar,
  semConversa = false,
}: {
  id: string | null;
  onFechar: () => void;
  semConversa?: boolean;
}) {
  const cliente = useCliente(id);
  const c = cliente.data;
  const sumiu = cliente.error instanceof ErroApi && cliente.error.status === 404;
  return (
    <Dialogo
      aberto={id !== null}
      titulo={c?.nome ?? 'Cliente'}
      fecharTocandoFora
      descricao={
        c
          ? `${c.visitas} ${c.visitas === 1 ? 'visita' : 'visitas'}${c.ultimaVisita ? ` · última em ${formatarData(c.ultimaVisita)}` : ''}`
          : undefined
      }
      onFechar={onFechar}
      largura="larga"
    >
      {sumiu ? (
        <CadastroNaoEncontrado onFechar={onFechar} />
      ) : (
        <Estado consulta={cliente}>
          {/* Com a chave, outro cliente começa no Resumo e sem a anotação do anterior. */}
          {() => (
            <SecoesDaFicha key={c!.id} cliente={c!} semConversa={semConversa} onFechar={onFechar} />
          )}
        </Estado>
      )}
    </Dialogo>
  );
}

/**
 * A ficha por assunto (revisão das telas de 14/12/2026): contato e edição sempre no topo, e as
 * mesmas seções em todos os negócios. Some só a que a conta não usa ou a pessoa não pode ver.
 */
function SecoesDaFicha({
  cliente: c,
  semConversa,
  onFechar,
}: {
  cliente: ClienteDetalhe;
  semConversa: boolean;
  onFechar: () => void;
}) {
  const { usuario, papeis } = useApp();
  const balcao = papeis.some((p) => p !== 'profissional');
  const tem = (funcao: Funcao) => usuario.funcoes?.includes(funcao) ?? false;
  const [aba, setAba] = useState('resumo');
  const [editando, setEditando] = useState(false);
  const [mandando, setMandando] = useState(false);
  // Fica aqui, e não na seção: trocar de seção não apaga o que já foi escrito.
  const [nota, setNota] = useState('');
  const respostas = c.respostasDoCliente ?? [];
  const formularios = tem('anamnese') || respostas.length > 0;
  const fotos = tem('fotos');
  const soBot = usuario.licenca === 'atendimento';

  const abas: Aba[] = [
    {
      id: 'resumo',
      rotulo: 'Resumo',
      conteudo: (
        <div className="flex flex-col gap-6">
          <ClubeDoCliente clienteId={c.id} />
          <FrequenciaDoCliente clienteId={c.id} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Dado rotulo="Aniversário">
              {c.aniversario ? formatarData(`${c.aniversario}T12:00:00Z`).slice(0, 5) : '—'}
            </Dado>
            <Dado rotulo="Origem">
              {c.origemLead === 'bot'
                ? 'WhatsApp (bot)'
                : c.origemLead === 'anuncio'
                  ? 'Anúncio (WhatsApp)'
                  : (c.origemLead ?? '—')}
            </Dado>
            <Dado rotulo="Avisos pelo WhatsApp">
              {c.consentimentoMsg
                ? 'Recebe'
                : c.consentimentoEm
                  ? 'Não recebe'
                  : 'Ainda não escolheu'}
              {c.consentimentoEm && (
                <span className="block text-sm text-tinta-suave">
                  desde {formatarData(c.consentimentoEm)}
                </span>
              )}
            </Dado>
          </dl>
          {balcao && <EtiquetasDoCliente cliente={c} />}
          <AnotacoesDoCliente cliente={c} nota={nota} onNota={setNota} />
        </div>
      ),
    },
  ];
  if (!soBot || usuario.agenda !== false || c.historico.length > 0)
    abas.push({
      id: 'historico',
      rotulo: 'Histórico',
      conteudo: <HistoricoDoCliente historico={c.historico} abreComanda={!soBot} />,
    });
  if (tem('pacotes'))
    abas.push({
      id: 'pacotes',
      rotulo: 'Pacotes',
      conteudo: <PacotesDoCliente clienteId={c.id} />,
    });
  if (formularios || fotos)
    abas.push({
      id: 'formularios',
      rotulo: formularios ? (fotos ? 'Formulários e fotos' : 'Formulários') : 'Fotos',
      conteudo: (
        <div className="flex flex-col gap-6">
          <FichasDoCliente cliente={c} />
          {respostas.length > 0 && <RespostasAntesDeMarcar respostas={respostas} />}
          <FotosDoCliente clienteId={c.id} />
        </div>
      ),
    });
  if (balcao && !semConversa)
    abas.push({
      id: 'conversa',
      rotulo: 'Conversa',
      conteudo: <ConversaWhatsapp clienteId={c.id} />,
    });
  if (papeis.includes('dono') && c.nome !== NOME_CLIENTE_REMOVIDO)
    abas.push({
      id: 'privacidade',
      rotulo: 'Privacidade',
      conteudo: <DadosClienteLgpd clienteId={c.id} nome={c.nome} onApagado={onFechar} />,
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-denso text-xl tabular-nums">
          <span className="sr-only">Telefone: </span>
          {c.telefoneOculto
            ? 'Telefone oculto'
            : c.telefone
              ? formatarTelefone(c.telefone)
              : 'Sem telefone'}
        </p>
        {balcao && (
          <div className="flex flex-wrap gap-2">
            {!semConversa && (
              <Botao variante="secundario" onClick={() => setMandando(true)}>
                <MessageCircle aria-hidden className="size-4" /> Mandar mensagem
              </Botao>
            )}
            <Botao variante="secundario" onClick={() => setEditando(true)}>
              Editar dados
            </Botao>
          </div>
        )}
      </div>
      {tem('pacotes') && (
        <SaldoDosPacotes clienteId={c.id} onVer={() => setAba('pacotes')} aberta={aba} />
      )}
      <Abas rotulo="Ficha do cliente" atual={aba} onTrocar={setAba} abas={abas} />
      {editando && <EditarCliente cliente={c} onFechar={() => setEditando(false)} />}
      <MandarMensagem
        aberto={mandando}
        onFechar={() => setMandando(false)}
        clienteId={c.id}
        nome={c.nome}
        telefone={c.telefone ?? null}
        textoInicial={`Olá, ${c.nome.split(' ')[0]}! `}
      />
    </div>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** No topo da ficha: quanto resta e até quando vale, sem precisar abrir a seção Pacotes. */
function SaldoDosPacotes({
  clienteId,
  aberta,
  onVer,
}: {
  clienteId: string;
  aberta: string;
  onVer: () => void;
}) {
  const pacotes = usePacotesDoCliente(clienteId, true);
  const ativos = (pacotes.data ?? []).filter((p) => p.situacao === 'ativo');
  if (ativos.length === 0 || aberta === 'pacotes') return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-acao-texto/50 px-3 py-1">
      <ul aria-label="Saldo dos pacotes" className="flex flex-col py-1">
        {ativos.map((p) => (
          <li key={p.id}>
            <span className="font-semibold">{p.nome}:</span> {textoDoSaldo(p)}
          </li>
        ))}
      </ul>
      <Botao variante="fantasma" onClick={onVer}>
        Ver pacotes
      </Botao>
    </div>
  );
}

function AnotacoesDoCliente({
  cliente,
  nota,
  onNota,
}: {
  cliente: ClienteDetalhe;
  nota: string;
  onNota: (texto: string) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const anotar = useAcao(
    (texto: string) => api(`clientes/${cliente.id}/notas`, { corpo: { texto } }),
    [chavesOperacao.clientes],
  );
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-semibold">Anotações</h3>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          if (nota.trim().length < 2) return;
          try {
            await anotar.mutateAsync(nota.trim());
            onNota('');
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        <div className="flex-1">
          <Campo
            id="cliente-nota"
            rotulo="Nova anotação"
            placeholder="Uma preferência, um cuidado…"
            value={nota}
            onChange={(e) => onNota(e.target.value)}
          />
        </div>
        <Botao type="submit" variante="secundario" carregando={anotar.isPending}>
          Anotar
        </Botao>
      </form>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ul className="flex flex-col gap-2">
        {cliente.notas.map((n) => (
          <li key={n.id} className="rounded-md border border-borda px-3 py-2">
            <p>{n.texto}</p>
            <p className="text-sm text-tinta-suave">
              {n.autor ?? 'Equipe'} · {formatarDataHora(n.criadoEm)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RespostasAntesDeMarcar({
  respostas,
}: {
  respostas: ClienteDetalhe['respostasDoCliente'];
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-semibold">Respostas antes de marcar</h3>
      <ul className="flex flex-col gap-2">
        {respostas.map((r) => (
          <li key={r.inicio} className="rounded-md border border-borda px-3 py-2">
            <p className="mb-2 text-sm font-semibold">Horário de {formatarDataHora(r.inicio)}</p>
            <ListaDeRespostas respostas={r.respostas} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Os atendimentos fechados. `abreComanda` só onde a conta tem a tela de Comandas. */
function HistoricoDoCliente({
  historico,
  abreComanda,
}: {
  historico: ClienteDetalhe['historico'];
  abreComanda: boolean;
}) {
  if (historico.length === 0)
    return <p className="text-tinta-suave">Nenhum atendimento fechado ainda.</p>;
  const classe = 'flex flex-wrap items-center justify-between gap-2 px-3 py-2';
  return (
    <ul
      aria-label="Atendimentos do cliente"
      className="flex flex-col divide-y divide-borda rounded-md border border-borda"
    >
      {historico.map((h) => {
        const linha = (
          <>
            <span>
              <span className="block font-semibold">{h.servicos.join(' + ') || 'Atendimento'}</span>
              <span className="block text-sm text-tinta-suave">
                {formatarData(h.fechadaEm)} · {h.profissional} · {h.unidade}
              </span>
            </span>
            <span className="font-denso text-lg tabular-nums">{formatarMoeda(h.total)}</span>
          </>
        );
        return (
          <li key={h.comandaId}>
            {abreComanda ? (
              <Link
                href={`/comandas?id=${h.comandaId}`}
                className={`${classe} hover:bg-superficie-2`}
              >
                {linha}
              </Link>
            ) : (
              <div className={classe}>{linha}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Conversa do WhatsApp com o cliente, como no celular: cliente à esquerda, equipe à direita. */
function ConversaWhatsapp({ clienteId }: { clienteId: string }) {
  const mensagens = useMensagensCliente(clienteId, true);
  return (
    <Estado consulta={mensagens}>
      {() =>
        mensagens.data!.length === 0 ? (
          <p className="text-tinta-suave">Nenhuma conversa pelo WhatsApp ainda.</p>
        ) : (
          <ListaMensagens mensagens={mensagens.data!} className="max-h-80" />
        )
      }
    </Estado>
  );
}

/**
 * Corrigir ou completar os dados do cliente (pedido do dono em 13/11): quem chega pelo bot vem só
 * com nome e WhatsApp, e o aniversário (que dispara a mensagem de aniversário) ficava sem como pôr.
 */
function EditarCliente({ cliente, onFechar }: { cliente: ClienteDetalhe; onFechar: () => void }) {
  const [f, setF] = useState({
    nome: cliente.nome,
    telefone: cliente.telefone ? formatarTelefone(cliente.telefone) : '',
    email: cliente.email ?? '',
    aniversario: cliente.aniversario ?? '',
  });
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: object) => api(`clientes/${cliente.id}`, { metodo: 'PATCH', corpo }),
    [chavesOperacao.clientes],
  );
  const telefoneAntes = cliente.telefone ? formatarTelefone(cliente.telefone) : '';
  return (
    <Dialogo aberto titulo={`Editar ${cliente.nome}`} onFechar={onFechar}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          try {
            await salvar.mutateAsync({
              nome: f.nome,
              // Telefone oculto (barbeiro) ou sem mudança: não mexe.
              ...(cliente.telefoneOculto || f.telefone === telefoneAntes
                ? {}
                : { telefone: f.telefone || undefined }),
              email: f.email,
              aniversario: f.aniversario || null,
            });
            onFechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Campo
          id="editar-cliente-nome"
          rotulo="Nome"
          value={f.nome}
          onChange={(e) => setF({ ...f, nome: e.target.value })}
        />
        {!cliente.telefoneOculto && (
          <CampoTelefone
            id="editar-cliente-telefone"
            rotulo="WhatsApp"
            valor={f.telefone}
            onValor={(v) => setF({ ...f, telefone: v })}
          />
        )}
        <Campo
          id="editar-cliente-email"
          rotulo="E-mail (opcional)"
          type="email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <Campo
          id="editar-cliente-aniversario"
          rotulo="Aniversário (opcional)"
          type="date"
          dica="Com a data, o cliente recebe a mensagem de aniversário, se ela estiver ligada em Automações."
          value={f.aniversario}
          onChange={(e) => setF({ ...f, aniversario: e.target.value })}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={onFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvar.isPending}>
            Salvar dados
          </Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function NovoCliente({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const [f, setF] = useState({ nome: '', telefone: '', email: '', aniversario: '' });
  const [erro, setErro] = useState<string | null>(null);
  const criar = useAcao((corpo: object) => api('clientes', { corpo }), [chavesOperacao.clientes]);
  function fechar() {
    setF({ nome: '', telefone: '', email: '', aniversario: '' });
    setErro(null);
    onFechar();
  }
  return (
    <Dialogo aberto={aberto} titulo="Novo cliente" onFechar={fechar}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          try {
            await criar.mutateAsync({
              nome: f.nome,
              telefone: f.telefone || undefined,
              email: f.email,
              aniversario: f.aniversario || null,
              consentimentoMsg: true,
            });
            fechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Campo
          id="cliente-nome"
          rotulo="Nome"
          value={f.nome}
          onChange={(e) => setF({ ...f, nome: e.target.value })}
        />
        <CampoTelefone
          id="cliente-telefone"
          rotulo="WhatsApp"
          valor={f.telefone}
          onValor={(v) => setF({ ...f, telefone: v })}
        />
        <Campo
          id="cliente-email"
          rotulo="E-mail (opcional)"
          type="email"
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <Campo
          id="cliente-aniversario"
          rotulo="Aniversário (opcional)"
          type="date"
          value={f.aniversario}
          onChange={(e) => setF({ ...f, aniversario: e.target.value })}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={fechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={criar.isPending}>
            Cadastrar
          </Botao>
        </div>
      </form>
    </Dialogo>
  );
}

/** Na ficha: o plano do clube, o vencimento e o que resta no mês. */
function ClubeDoCliente({ clienteId }: { clienteId: string }) {
  const clube = useQuery({
    queryKey: ['clube', 'cliente', clienteId],
    queryFn: () => api<{ adesao: AdesaoDetalhe | null }>(`clube/cliente/${clienteId}`),
  });
  const a = clube.data?.adesao;
  if (!a) return null;
  return (
    <div
      className={`flex flex-col gap-1 rounded-md border p-3 ${a.situacao === 'ativa' ? 'border-acao-texto/50' : 'border-aviso-texto/50'}`}
    >
      <p className="flex items-center gap-2 font-semibold">
        <Crown aria-hidden className="size-4" /> Clube: {a.plano.nome}
      </p>
      <p className="text-sm text-tinta-suave">
        {a.situacao === 'ativa' ? 'Renova em' : 'Vencido desde'} {formatarData(a.vencimento)}
        {a.situacao === 'ativa' &&
          a.restantes.length > 0 &&
          ` · ${a.restantes.map((r) => (r.restam === null ? `${r.servico} à vontade` : `${r.servico}: restam ${r.restam}`)).join(' · ')}`}
      </p>
    </div>
  );
}

/**
 * Na ficha: a frequência do aluno pelo check-in (Fase 1c, A3). Só com a função ligada e para o
 * balcão; as 8 barras são as últimas 8 semanas, da mais antiga à desta.
 */
function FrequenciaDoCliente({ clienteId }: { clienteId: string }) {
  const { usuario, papeis } = useApp();
  const ligada =
    (usuario.funcoes?.includes('checkin') ?? false) && papeis.some((p) => p !== 'profissional');
  const f = useQuery({
    queryKey: ['checkins', 'cliente', clienteId],
    queryFn: () => api<FrequenciaDoAluno>(`checkins/cliente/${clienteId}`),
    enabled: ligada,
  });
  if (!ligada || !f.data) return null;
  const d = f.data;
  const maior = Math.max(1, ...d.semanas);
  return (
    <section
      aria-labelledby={`freq-${clienteId}`}
      className="flex flex-col gap-2 rounded-md border border-borda p-3"
    >
      <p id={`freq-${clienteId}`} className="font-semibold">
        Frequência
      </p>
      {d.ultimaEntrada === null ? (
        <p className="text-sm text-tinta-suave">Ainda não fez check-in.</p>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="text-sm">
            <span className="font-semibold tabular-nums">{d.ultimos30}</span>{' '}
            {d.ultimos30 === 1 ? 'entrada' : 'entradas'} em 30 dias ·{' '}
            <span className="tabular-nums">{d.porSemana.toLocaleString('pt-BR')}</span> por semana
            <br />
            <span className="text-tinta-suave">
              {d.diasSemVir === 0
                ? 'Entrou hoje'
                : d.diasSemVir === 1
                  ? 'Última entrada ontem'
                  : `Última entrada há ${d.diasSemVir} dias`}
            </span>
          </p>
          <ol aria-label="Entradas nas últimas 8 semanas" className="flex h-10 items-end gap-1">
            {d.semanas.map((n, i) => (
              <li
                key={i}
                aria-label={`${i === 7 ? 'Esta semana' : `${7 - i} ${7 - i === 1 ? 'semana' : 'semanas'} atrás`}: ${n}`}
                className="w-3 rounded-sm bg-modulo"
                style={{ height: `${Math.max(8, (n / maior) * 100)}%`, opacity: n ? 1 : 0.25 }}
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

const usePacotesDoCliente = (clienteId: string, ligada: boolean) =>
  useQuery({
    queryKey: ['pacotes-cliente', clienteId],
    queryFn: () => api<PacoteDoCliente[]>(`pacotes/cliente/${clienteId}`),
    enabled: ligada,
  });

const textoDoSaldo = (p: PacoteDoCliente) =>
  `restam ${p.saldo} de ${p.sessoes} · vale até ${formatarData(p.validoAte)}`;

/**
 * Na ficha: os pacotes de sessões do cliente com o saldo (Fase 1d). Só com a função ligada; o
 * balcão vende dali e cancela com motivo.
 */
function PacotesDoCliente({ clienteId }: { clienteId: string }) {
  const { papeis } = useApp();
  const balcao = papeis.some((p) => p !== 'profissional');
  const [vendendo, setVendendo] = useState(false);
  const [cancelando, setCancelando] = useState<PacoteDoCliente | null>(null);
  const lista = usePacotesDoCliente(clienteId, true);
  const pacotes = lista.data ?? [];
  return (
    <div className="flex flex-col gap-3">
      {balcao && (
        <Botao variante="secundario" className="self-start" onClick={() => setVendendo(true)}>
          Vender pacote
        </Botao>
      )}
      {lista.isError && <Aviso tom="erro">{mensagemDe(lista.error)}</Aviso>}
      {pacotes.length === 0 ? (
        lista.isSuccess && <p className="text-tinta-suave">Nenhum pacote comprado.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Pacotes do cliente">
          {pacotes.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <span className="font-semibold">{p.nome}</span>
                {p.situacao === 'ativo'
                  ? ` · ${textoDoSaldo(p)}`
                  : ` · ${p.usadas} de ${p.sessoes} usadas`}
              </span>
              <span className="flex items-center gap-2">
                <Ficha tom={p.situacao === 'ativo' ? 'acao' : 'neutro'}>
                  {NOME_SITUACAO_PACOTE[p.situacao]}
                </Ficha>
                {balcao && p.situacao === 'ativo' && (
                  <Botao variante="fantasma" onClick={() => setCancelando(p)}>
                    Cancelar
                  </Botao>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {vendendo && <VenderPacote clienteId={clienteId} onFechar={() => setVendendo(false)} />}
      {cancelando && <CancelarPacote pacote={cancelando} onFechar={() => setCancelando(null)} />}
    </div>
  );
}

function CancelarPacote({ pacote, onFechar }: { pacote: PacoteDoCliente; onFechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const cancelar = useAcao(
    () => api(`pacotes/vendidos/${pacote.id}/cancelar`, { corpo: { motivo } }),
    [['pacotes-cliente'], ['pacotes']],
  );
  return (
    <Dialogo
      aberto
      titulo={`Cancelar ${pacote.nome}`}
      descricao={`Restam ${pacote.saldo} sessões. O que foi pago continua no mês da venda; se devolver dinheiro, lance como despesa.`}
      onFechar={onFechar}
    >
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          try {
            await cancelar.mutateAsync(undefined);
            onFechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        <Campo
          id="pacote-motivo"
          rotulo="Motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Botao type="submit" variante="perigo" carregando={cancelar.isPending}>
          Cancelar o pacote
        </Botao>
      </form>
    </Dialogo>
  );
}

/**
 * Na ficha do cliente: as fichas e anamneses (Fase 1d). A lista mostra só nome e data; abrir as
 * respostas pede a permissão "ver ficha clínica" e fica registrado. A recepção preenche com o
 * cliente ou manda o link para ele responder sozinho antes do atendimento.
 */
function FichasDoCliente({ cliente }: { cliente: ClienteDetalhe }) {
  const { usuario, papeis } = useApp();
  const ligada = usuario.funcoes?.includes('anamnese') ?? false;
  const balcao = papeis.some((p) => p !== 'profissional');
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [preenchendo, setPreenchendo] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const modelos = useModelosFicha();
  const lista = useQuery({
    queryKey: ['fichas-cliente', cliente.id],
    queryFn: () => api<{ fichas: FichaResumo[]; podeVer: boolean }>(`fichas/cliente/${cliente.id}`),
    enabled: ligada,
  });
  const gerarLink = useAcao(
    (modeloId: string) =>
      api<{ link: string }>('fichas/link', { corpo: { clienteId: cliente.id, modeloId } }),
    [],
  );
  if (!ligada) return null;
  const fichas = lista.data?.fichas ?? [];
  const ativos = (modelos.data ?? []).filter((m) => m.ativo);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Fichas</h3>
        {balcao && ativos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => setPreenchendo(true)}>
              Preencher agora
            </Botao>
            <Botao
              variante="secundario"
              carregando={gerarLink.isPending}
              onClick={async () => {
                setErroLink(null);
                try {
                  setLink((await gerarLink.mutateAsync(ativos[0]!.id)).link);
                } catch (e) {
                  setErroLink(mensagemDe(e));
                }
              }}
            >
              Mandar link
            </Botao>
          </div>
        )}
      </div>
      {balcao && ativos.length === 0 && (
        <p className="text-sm text-tinta-suave">Monte a ficha em Fichas para usar aqui.</p>
      )}
      {erroLink && <Aviso tom="erro">{erroLink}</Aviso>}
      {fichas.length === 0 ? (
        <p className="text-sm text-tinta-suave">Nenhuma ficha respondida.</p>
      ) : (
        <ul className="flex flex-col gap-1" aria-label="Fichas do cliente">
          {fichas.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <span className="font-semibold">{f.nome}</span> · {formatarDataHora(f.preenchidaEm)}
                {f.preenchidaPor && ` · ${f.preenchidaPor}`}
              </span>
              {lista.data?.podeVer && (
                <Botao variante="fantasma" onClick={() => setAbrindo(f.id)}>
                  Abrir
                </Botao>
              )}
            </li>
          ))}
        </ul>
      )}
      {fichas.length > 0 && !lista.data?.podeVer && (
        <p className="text-sm text-tinta-suave">Para ver as respostas, peça a permissão ao dono.</p>
      )}
      {abrindo && <AbrirFicha id={abrindo} onFechar={() => setAbrindo(null)} />}
      {preenchendo && (
        <PreencherFicha
          clienteId={cliente.id}
          modelos={ativos}
          onFechar={() => setPreenchendo(false)}
        />
      )}
      {link && (
        <MandarMensagem
          aberto
          onFechar={() => setLink(null)}
          clienteId={cliente.id}
          nome={cliente.nome}
          telefone={cliente.telefone}
          textoInicial={`Olá, ${cliente.nome.split(' ')[0]}! Para agilizar o seu atendimento, responda estas perguntas rapidinho (vale por 7 dias): ${link}`}
        />
      )}
    </section>
  );
}

function AbrirFicha({ id, onFechar }: { id: string; onFechar: () => void }) {
  const f = useQuery({
    queryKey: ['ficha', id],
    queryFn: () => api<FichaAberta>(`fichas/${id}`),
    gcTime: 0,
  });
  const resposta = (r: Respostas[string] | undefined) =>
    r === undefined ? '—' : r === true ? 'Sim' : r === false ? 'Não' : r;
  return (
    <Dialogo aberto titulo={f.data?.nome ?? 'Ficha'} onFechar={onFechar}>
      <Estado consulta={f}>
        {() => (
          <div className="flex flex-col gap-3">
            {f.data!.alertas.length > 0 && (
              <Aviso tom="aviso">Atenção: {f.data!.alertas.join(' · ')}</Aviso>
            )}
            <dl className="flex flex-col gap-2">
              {f.data!.perguntas.map((p) => (
                <div key={p.id}>
                  <dt className="text-sm text-tinta-suave">{p.texto}</dt>
                  <dd className="font-semibold">{resposta(f.data!.respostas[p.id])}</dd>
                </div>
              ))}
            </dl>
            {f.data!.termo && (
              <details className="rounded-md border border-borda p-3 text-sm">
                <summary className="cursor-pointer font-semibold">
                  Termo aceito em {formatarDataHora(f.data!.termo.aceitoEm)}
                </summary>
                <p className="mt-2 whitespace-pre-line">{f.data!.termo.texto}</p>
                <p className="mt-2 text-tinta-suave">
                  Código do texto: {f.data!.termo.hash.slice(0, 16)}
                </p>
              </details>
            )}
            <p className="text-sm text-tinta-suave">
              Respondida em {formatarDataHora(f.data!.preenchidaEm)}
              {f.data!.preenchidaPor && ` · ${f.data!.preenchidaPor}`}. Esta abertura fica
              registrada.
            </p>
          </div>
        )}
      </Estado>
    </Dialogo>
  );
}

function PreencherFicha({
  clienteId,
  modelos,
  onFechar,
}: {
  clienteId: string;
  modelos: { id: string; nome: string; perguntas: Pergunta[]; termo?: string | null }[];
  onFechar: () => void;
}) {
  const [modeloId, setModeloId] = useState(modelos[0]?.id ?? '');
  const modelo = modelos.find((m) => m.id === modeloId);
  const enviar = useAcao(
    (d: { respostas: Respostas; aceitouTermo: boolean }) =>
      api(`fichas/cliente/${clienteId}`, { corpo: { modeloId, ...d } }),
    [['fichas-cliente', clienteId]],
  );
  return (
    <Dialogo aberto titulo="Preencher ficha" onFechar={onFechar} largura="larga">
      <div className="flex flex-col gap-4">
        {modelos.length > 1 && (
          <Selecao
            id="preencher-modelo"
            rotulo="Ficha"
            value={modeloId}
            onChange={(e) => setModeloId(e.target.value)}
            opcoes={modelos.map((m) => ({ valor: m.id, rotulo: m.nome }))}
          />
        )}
        {modelo && (
          <FormularioFicha
            key={modelo.id}
            id="preencher"
            perguntas={modelo.perguntas}
            termo={modelo.termo}
            enviando={enviar.isPending}
            rotuloEnviar="Salvar ficha"
            onEnviar={async (respostas, aceitouTermo) => {
              try {
                await enviar.mutateAsync({ respostas, aceitouTermo });
                onFechar();
              } catch (e) {
                throw new Error(mensagemDe(e));
              }
            }}
          />
        )}
      </div>
    </Dialogo>
  );
}

/**
 * Na ficha do cliente: fotos de antes e depois (Fase 1d, E3). Quem atende envia; ver pede a
 * permissão "ver ficha clínica" (as fotos vêm cifradas do servidor, sem cópia no navegador).
 */
function FotosDoCliente({ clienteId }: { clienteId: string }) {
  const { usuario, papeis } = useApp();
  const ligada = usuario.funcoes?.includes('fotos') ?? false;
  const dono = papeis.includes('dono');
  const [momento, setMomento] = useState<MomentoFoto>('antes');
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<FotoClienteResumo | null>(null);
  const lista = useQuery({
    queryKey: ['fotos-cliente', clienteId],
    queryFn: () =>
      api<{ fotos: FotoClienteResumo[]; podeVer: boolean }>(`fotos-cliente/cliente/${clienteId}`),
    enabled: ligada,
  });
  const enviar = useAcao(
    (d: { tipo: string; dados: string }) =>
      api(`fotos-cliente/cliente/${clienteId}`, { corpo: { ...d, momento } }),
    [['fotos-cliente', clienteId]],
  );
  const apagar = useAcao(
    (id: string) => api(`fotos-cliente/${id}`, { metodo: 'DELETE' }),
    [['fotos-cliente', clienteId]],
  );
  if (!ligada) return null;
  const fotos = lista.data?.fotos ?? [];
  const podeVer = lista.data?.podeVer ?? false;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-lg font-semibold">Fotos</h3>
        <div className="flex flex-wrap items-end gap-2">
          <Selecao
            id={`foto-momento-${clienteId}`}
            rotulo="Momento"
            value={momento}
            onChange={(e) => setMomento(e.target.value as MomentoFoto)}
            opcoes={MOMENTOS_FOTO.map((m) => ({ valor: m, rotulo: NOME_MOMENTO_FOTO[m] }))}
          />
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borda-forte bg-superficie px-4 font-semibold focus-within:outline-2 focus-within:outline-foco">
            {enviar.isPending ? 'Enviando…' : 'Enviar foto'}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={enviar.isPending}
              onChange={async (e) => {
                const arquivo = e.target.files?.[0];
                e.target.value = '';
                if (!arquivo) return;
                setErro(null);
                try {
                  await enviar.mutateAsync(await reduzirFoto(arquivo));
                } catch (er) {
                  setErro(
                    er instanceof ErroApi
                      ? er.message
                      : 'Não deu para abrir essa imagem. Use uma foto JPG, PNG ou WebP.',
                  );
                }
              }}
            />
          </label>
        </div>
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {fotos.length === 0 ? (
        <p className="text-sm text-tinta-suave">Nenhuma foto ainda.</p>
      ) : podeVer ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Fotos do cliente">
          {fotos.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => setAberta(f)}
                className="flex w-full flex-col gap-1 text-left text-xs"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, pela API */}
                <img
                  src={`/api/fotos-cliente/${f.id}/640`}
                  alt={`${NOME_MOMENTO_FOTO[f.momento]}, ${formatarDataHora(f.enviadaEm)}`}
                  className="aspect-square w-full rounded-md object-cover"
                  loading="lazy"
                />
                <span>
                  {NOME_MOMENTO_FOTO[f.momento]} · {formatarData(f.enviadaEm)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta-suave">
          {fotos.length} {fotos.length === 1 ? 'foto' : 'fotos'}. Para ver, peça a permissão ao
          dono.
        </p>
      )}
      {aberta && (
        <Dialogo
          aberto
          titulo={`${NOME_MOMENTO_FOTO[aberta.momento]} · ${formatarDataHora(aberta.enviadaEm)}`}
          descricao="Esta abertura fica registrada."
          onFechar={() => setAberta(null)}
          largura="larga"
        >
          <div className="flex flex-col gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, pela API */}
            <img
              src={`/api/fotos-cliente/${aberta.id}/1600`}
              alt={NOME_MOMENTO_FOTO[aberta.momento]}
              className="max-h-[70dvh] w-full rounded-md object-contain"
            />
            {aberta.enviadaPor && (
              <p className="text-sm text-tinta-suave">Enviada por {aberta.enviadaPor}</p>
            )}
            {dono && (
              <Botao
                variante="perigo"
                className="self-start"
                carregando={apagar.isPending}
                onClick={async () => {
                  await apagar.mutateAsync(aberta.id);
                  setAberta(null);
                }}
              >
                Apagar foto
              </Botao>
            )}
          </div>
        </Dialogo>
      )}
    </section>
  );
}
