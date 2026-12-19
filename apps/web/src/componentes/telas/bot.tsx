'use client';

import { useTemRecurso } from '@/lib/plano';
import {
  ACOES_BOT,
  conflitosPalavrasChave,
  digitosDoCaminho,
  formatarData,
  formatarDataHora,
  formatarHora,
  formatarTelefone,
  MAXIMO_OPCOES,
  menuBotPadrao,
  NOME_ACAO_BOT,
  GRUPOS_MENSAGEM_BOT,
  mensagensBotPadrao,
  podeDesligarMensagem,
  SOBRE_MENSAGEM_BOT,
  sobreMensagemBot,
  temAgenda,
  TIPOS_MENSAGEM_BOT,
  validarMenu,
  vocabulario,
  VARIAVEIS_BOT,
  menusParaIr,
  TEMPOS_DEVOLVER_AO_BOT_MIN,
  textoDoTempo,
  oQueFazDaOpcao,
  trocarOQueFaz,
  type OQueFazOpcao,
  type AcaoBot,
  type ConexaoBot,
  type JanelaDaMeta,
  type TipoConexaoWhatsapp,
  type ProtecaoDoNumero,
  type EstadoBot,
  type GrupoPalavrasChave,
  type MensagensBot,
  type TipoMensagemBot,
  type MenuBot,
  type MenuNo,
  type OpcaoMenu,
  type DiagnosticoSimulacao,
  type FluxoAnuncioDoEscopo,
  type RespostaSimulacao,
  type SessaoBot,
  type TurnoBot,
  type UnidadeDoBot,
  MODOS_BOT_INSTAGRAM,
  ROTULO_MODO_BOT_INSTAGRAM,
  type ModoBotInstagram,
} from '@pente-fino/shared';
import {
  Abas,
  Botao,
  Campo,
  CampoTexto,
  cn,
  Marcador,
  ModalConfirmacao,
  Selecao,
} from '@pente-fino/ui';
import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  MessageSquareText,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chaveBot,
  useAcao,
  useBot,
  useConexaoBot,
  useEtiquetas,
  useUnidadesDetalhe,
  chaveEtiquetas,
} from '@/lib/consultas';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { ProntaParaAtender } from '../pronta-para-atender';
import { Automacoes } from './automacoes';
import { PrivacidadeDasConversas } from './bot-privacidade';
import { EtiquetasDoWhatsapp } from './bot-etiquetas-whatsapp';
import { ApiOficial, ComoConectar, PainelOficial } from './bot-oficial';
import { OutrosNumeros } from './bot-numeros';
import { QuemOBotResponde } from './bot-quem-responde';
import { MensagensDeAnuncio } from './mensagens-anuncio';
import { AssistenteIa } from './assistente-ia';
import { CabecalhoPagina, Estado, Ficha } from '../pagina';
import { useApp } from '../contexto-app';
import { EditorFluxo, ExtrasDaOpcao } from './fluxo-bot';
import { ConviteSeFaltar, SoNoPlano } from '../convite-plano';

/** "palavrasChave.2.palavras" → "Palavras-chave, grupo 3". */
function ondeNoMenu(campo: string): string {
  const grupo = /^palavrasChave\.(\d+)/.exec(campo);
  if (grupo) return `Palavras-chave, grupo ${Number(grupo[1]) + 1}`;
  const msg = /^mensagens\.(\w+)/.exec(campo);
  if (msg && msg[1]! in SOBRE_MENSAGEM_BOT)
    return SOBRE_MENSAGEM_BOT[msg[1] as keyof typeof SOBRE_MENSAGEM_BOT].nome;
  return campo.startsWith('menu') ? 'Menu' : '';
}

/**
 * O erro da API com o lugar e o motivo (pedido do dono em 16/11/2026: "Confira os campos
 * destacados" sem nenhum campo destacado).
 */
const mensagemDe = (e: unknown) => {
  if (!(e instanceof ErroApi)) return 'Não foi possível concluir. Tente de novo.';
  if (!e.campos.length) return e.message;
  return e.campos
    .slice(0, 3)
    .map((c) => {
      const onde = ondeNoMenu(c.campo);
      return onde ? `${onde}: ${c.mensagem}` : c.mensagem;
    })
    .join(' ');
};
const novoId = () => Math.random().toString(36).slice(2, 10);
const iguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** O que está sendo editado: "" (padrão da barbearia) ou "?unidadeId=…" nas chamadas. */
const EscopoCtx = createContext('');
const useEscopo = () => useContext(EscopoCtx);

/** Escopo do fluxo próprio do Instagram (pedido do dono em 11/12/2026). */
const ESCOPO_INSTAGRAM = 'instagram';

/** Fluxo de quem tem a etiqueta (ADR 0028): "etiqueta:" + o id. */
const PREFIXO_ETIQUETA = 'etiqueta:';
const etiquetaDoEscopo = (escopo: string | null) =>
  escopo?.startsWith(PREFIXO_ETIQUETA) ? escopo.slice(PREFIXO_ETIQUETA.length) : null;

export function TelaBot() {
  const params = useSearchParams();
  // Padrão da barbearia (null), uma unidade (decisão do dono em 16/11/2026) ou o fluxo do
  // Instagram ("Editar o fluxo do Instagram" na aba Instagram chega com ?escopo=instagram).
  const [escopo, setEscopo] = useState<string | null>(
    params.get('escopo') === ESCOPO_INSTAGRAM ? ESCOPO_INSTAGRAM : null,
  );
  const bot = useBot(true, escopo);
  const noInstagram = escopo === ESCOPO_INSTAGRAM;
  const etiquetaId = etiquetaDoEscopo(escopo);
  // O fluxo do Instagram e o da etiqueta só têm o menu; o resto é o do WhatsApp.
  const soFluxo = noInstagram || !!etiquetaId;
  // O aviso de queda no topo do painel abre direto na aba Conexão.
  const abaPedida = params.get('aba');
  const abaInicial =
    abaPedida === 'testar' || (abaPedida === 'conexao' && !noInstagram) ? abaPedida : 'respostas';
  const [aba, setAba] = useState(abaInicial);
  // Fora do editor: o editor é recriado quando a versão publicada muda e a confirmação continua.
  const [retorno, setRetorno] = useState<Retorno | null>(null);
  // "Testar daqui" no fluxo (ADR 0025): o Testar abre no rascunho e vai até a opção.
  const [roteiro, setRoteiro] = useState<Roteiro | null>(null);
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPagina
        titulo={noInstagram ? 'Bot do Instagram' : 'Bot do WhatsApp'}
        pergunta={
          noInstagram
            ? 'O que o bot responde no Direct? O menu que você escreve só para o Instagram.'
            : 'O que o bot responde, e quando? O menu que você escreve e, se quiser, um assistente com IA.'
        }
      />
      <ConviteSeFaltar recurso="bot" />
      <Estado consulta={bot}>
        {() => {
          const e = bot.data!;
          return (
            <EscopoCtx.Provider
              value={
                noInstagram
                  ? '?canal=instagram'
                  : etiquetaId
                    ? `?etiquetaId=${etiquetaId}`
                    : escopo
                      ? `?unidadeId=${escopo}`
                      : ''
              }
            >
              <div className="flex flex-col gap-6">
                <EscolhaDoEscopo
                  e={e}
                  escopo={escopo}
                  onEscopo={(novo) => {
                    setEscopo(novo);
                    setRoteiro(null);
                    // O fluxo do Instagram e o da etiqueta só têm Respostas e Testar.
                    if ((novo === ESCOPO_INSTAGRAM || etiquetaDoEscopo(novo)) && aba !== 'testar')
                      setAba('respostas');
                  }}
                />
                {/* Reorganizado em 16/11/2026 (pedido do dono): 4 abas na ordem de uso. */}
                <Abas
                  rotulo="Bot"
                  atual={aba}
                  onTrocar={setAba}
                  abas={[
                    // A conexão do Instagram fica na aba Instagram.
                    ...(soFluxo
                      ? []
                      : [{ id: 'conexao', rotulo: '1. Conexão', conteudo: <Conexao e={e} /> }]),
                    {
                      id: 'respostas',
                      rotulo: soFluxo ? '1. Respostas' : '2. Respostas',
                      conteudo: (
                        <SubAbas
                          rotulo="Respostas do bot"
                          abas={[
                            {
                              id: 'menu',
                              rotulo: 'Menu e palavras-chave',
                              conteudo: (
                                <EditorDoBot
                                  key={`${escopo ?? 'padrao'}:${e.publicado.publicadoEm ?? 'padrao'}`}
                                  e={e}
                                  retorno={retorno}
                                  onRetorno={setRetorno}
                                  onTestar={(digitos) => {
                                    if (digitos)
                                      setRoteiro({ id: Date.now(), digitos, versao: 'rascunho' });
                                    setAba('testar');
                                  }}
                                />
                              ),
                            },
                            // No fluxo do Instagram só o menu muda; o resto é o do WhatsApp.
                            ...(soFluxo
                              ? []
                              : [
                                  {
                                    id: 'mensagens',
                                    rotulo: 'Mensagens prontas',
                                    conteudo: <Mensagens key={escopo ?? 'padrao'} e={e} />,
                                  },
                                  {
                                    id: 'horario',
                                    rotulo: 'Horário do bot',
                                    conteudo: <Horarios e={e} />,
                                  },
                                  {
                                    id: 'ia',
                                    rotulo: 'Assistente com IA',
                                    conteudo: (
                                      <SoNoPlano recurso="automacoes">
                                        <AssistenteIa />
                                      </SoNoPlano>
                                    ),
                                  },
                                ]),
                          ]}
                        />
                      ),
                    },
                    // O Instagram não aceita mensagem que o cliente não pediu (regras da Meta).
                    ...(soFluxo
                      ? []
                      : [
                          {
                            id: 'automaticas',
                            rotulo: '3. Automáticas',
                            conteudo: (
                              <SubAbas
                                rotulo="Mensagens automáticas"
                                abas={[
                                  {
                                    id: 'anuncio',
                                    rotulo: 'Quem vem de anúncio',
                                    conteudo: (
                                      <MensagensDeAnuncio
                                        key={escopo ?? 'padrao'}
                                        podeEditar={e.podeEditar}
                                        unidadeId={escopo}
                                        nome={e.escopo.nome}
                                      />
                                    ),
                                  },
                                  {
                                    id: 'retorno',
                                    rotulo: 'Retorno, aniversário e clube',
                                    conteudo: (
                                      <SoNoPlano recurso="automacoes">
                                        <Automacoes podeEditar={e.podeEditar} />
                                      </SoNoPlano>
                                    ),
                                  },
                                ]}
                              />
                            ),
                          },
                        ]),
                    {
                      id: 'testar',
                      rotulo: soFluxo ? '2. Testar' : '4. Testar',
                      // Um roteiro novo do "Testar daqui" recomeça a conversa do zero.
                      conteudo: (
                        <Simulador
                          key={`${escopo}:${roteiro?.id ?? 'teste'}`}
                          e={e}
                          roteiro={roteiro}
                          noInstagram={noInstagram}
                          etiquetaId={etiquetaId}
                        />
                      ),
                    },
                  ]}
                />
              </div>
            </EscopoCtx.Provider>
          );
        }}
      </Estado>
    </div>
  );
}

/** Abas de segundo nível dentro de "Respostas" e "Automáticas", cada uma com o seu estado. */
function SubAbas({
  rotulo,
  abas,
}: {
  rotulo: string;
  abas: { id: string; rotulo: string; conteudo: React.ReactNode }[];
}) {
  const [atual, setAtual] = useState(abas[0]!.id);
  return <Abas rotulo={rotulo} atual={atual} onTrocar={setAtual} abas={abas} />;
}

/** Consultas do estado do bot (padrão e unidades), sem a conexão de cada unidade. */
const estadoDoBot = (q: { queryKey: readonly unknown[] }) =>
  q.queryKey[0] === chaveBot[0] && q.queryKey[1] !== 'conexao';

/**
 * Padrão da barbearia ou uma unidade (decisão do dono em 16/11/2026): a unidade usa o padrão até
 * personalizar; "Voltar ao padrão" apaga o que é só dela. Os avisos dizem o que faz o bot falhar.
 */
function EscolhaDoEscopo({
  e,
  escopo,
  onEscopo,
}: {
  e: EstadoBot;
  escopo: string | null;
  onEscopo: (id: string | null) => void;
}) {
  const v = useVocabulario();
  const [confirmar, setConfirmar] = useState(false);
  const usarPadrao = useAcao(
    () => api(`bot/unidade/${escopo}/personalizacao`, { metodo: 'DELETE' }),
    [chaveBot],
  );
  const noInstagram = escopo === ESCOPO_INSTAGRAM;
  const etiquetaId = etiquetaDoEscopo(escopo);
  const etiquetas = useEtiquetas();
  const [apagarFluxo, setApagarFluxo] = useState(false);
  const apagar = useAcao(
    () => api(`bot/menu/etiqueta/${etiquetaId}`, { metodo: 'DELETE' }),
    [chaveBot, chaveEtiquetas],
  );
  const daUnidade = !!escopo && !noInstagram && !etiquetaId;
  const soFluxo = noInstagram || !!etiquetaId;
  const fluxoProprio = e.fluxoInstagram === 'proprio';
  const personalizada =
    daUnidade && (e.escopo.menuProprio || e.escopo.mensagensProprias.length > 0);
  return (
    <div className="flex flex-col gap-3">
      {(e.unidades.length > 1 || fluxoProprio || soFluxo || !!etiquetas.data?.length) && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <Selecao
              id="bot-escopo"
              rotulo="Editando"
              value={escopo ?? ''}
              onChange={(ev) => onEscopo(ev.target.value || null)}
              opcoes={[
                {
                  valor: '',
                  rotulo:
                    e.unidades.length > 1
                      ? `Padrão ${v.doEstabelecimento} (todas as unidades)`
                      : 'Fluxo do WhatsApp',
                },
                ...(e.unidades.length > 1
                  ? e.unidades.map((u) => ({ valor: u.id, rotulo: `Só a ${u.nome}` }))
                  : []),
                ...(fluxoProprio || noInstagram
                  ? [{ valor: ESCOPO_INSTAGRAM, rotulo: 'Fluxo do Instagram' }]
                  : []),
                ...(etiquetas.data ?? []).map((x) => ({
                  valor: `${PREFIXO_ETIQUETA}${x.id}`,
                  rotulo: `Fluxo da etiqueta ${x.nome}${x.temFluxo ? '' : ' (usa o comum)'}`,
                })),
              ]}
            />
          </div>
          {personalizada && e.podeEditar && (
            <Botao variante="secundario" onClick={() => setConfirmar(true)}>
              Voltar ao padrão
            </Botao>
          )}
          {etiquetaId && e.escopo.menuProprio && e.podeEditar && (
            <Botao variante="secundario" onClick={() => setApagarFluxo(true)}>
              Apagar este fluxo
            </Botao>
          )}
        </div>
      )}
      {etiquetaId && (
        <Aviso tom="info">
          {e.escopo.menuProprio
            ? 'Depois de publicado, este fluxo responde no WhatsApp a quem tem a etiqueta, em todas as unidades. '
            : 'Quem tem esta etiqueta ainda usa o fluxo comum. Mude o que quiser e publique para ela ter um só dela. '}
          As mensagens prontas e o horário são os mesmos. Quem tem mais de uma etiqueta com fluxo
          recebe o da primeira em ordem alfabética.
        </Aviso>
      )}
      {noInstagram && (
        <Aviso tom="info">
          {fluxoProprio
            ? 'Este fluxo responde só no Direct do Instagram; o WhatsApp não muda. As mensagens prontas e o horário são os mesmos do WhatsApp, e para marcar o bot manda o link de agendamento. '
            : 'O Direct está usando o fluxo do WhatsApp: o que você publicar aqui só vale depois de escolher um fluxo diferente. '}
          <Link href="/instagram?aba=conta" className="font-semibold underline underline-offset-4">
            Escolher o fluxo na aba Instagram
          </Link>
        </Aviso>
      )}
      {daUnidade && !personalizada && (
        <Aviso tom="info">
          A {e.escopo.nome} usa o menu e as mensagens do padrão da conta. O que você salvar aqui
          vale só para ela; as outras unidades continuam com o padrão.
        </Aviso>
      )}
      {personalizada && (
        <Aviso tom="info">
          A {e.escopo.nome} tem {e.escopo.menuProprio ? 'menu próprio' : 'o menu do padrão'}
          {e.escopo.mensagensProprias.length
            ? ` e ${e.escopo.mensagensProprias.length} ${e.escopo.mensagensProprias.length === 1 ? 'mensagem própria' : 'mensagens próprias'}`
            : ''}
          ; o resto vem do padrão da barbearia.
        </Aviso>
      )}
      {/* Os avisos são do número do WhatsApp. */}
      {!soFluxo && e.avisos.length > 0 && (
        <Aviso tom="aviso">
          <p className="font-semibold">O que pode fazer o bot falhar:</p>
          <ul className="mt-1 list-disc pl-5">
            {e.avisos.map((a) => (
              <li key={`${a.unidadeId}:${a.mensagem}`}>
                {e.unidades.length > 1 ? `${a.unidade}: ` : ''}
                {a.mensagem}
              </li>
            ))}
          </ul>
        </Aviso>
      )}
      <ModalConfirmacao
        aberto={apagarFluxo}
        titulo="Apagar este fluxo?"
        descricao="Quem tem a etiqueta volta a receber o fluxo comum do WhatsApp. A etiqueta e os clientes continuam."
        textoConfirmar="Apagar o fluxo"
        tom="perigo"
        carregando={apagar.isPending}
        onCancelar={() => setApagarFluxo(false)}
        onConfirmar={async () => {
          await apagar.mutateAsync(undefined).catch(() => undefined);
          setApagarFluxo(false);
        }}
      />
      <ModalConfirmacao
        aberto={confirmar}
        titulo="Voltar ao padrão?"
        descricao={`O menu e as mensagens próprios da ${e.escopo.nome} serão apagados, e ela volta a usar o padrão ${v.doEstabelecimento}.`}
        textoConfirmar="Voltar ao padrão"
        carregando={usarPadrao.isPending}
        onCancelar={() => setConfirmar(false)}
        onConfirmar={async () => {
          await usarPadrao.mutateAsync(undefined).catch(() => undefined);
          setConfirmar(false);
        }}
      />
    </div>
  );
}

// ─── Editor do menu ───────────────────────────────────────────────────────

/** Alguma opção (em qualquer nível) ou palavra-chave leva a "Agendar". */
function usaAgendar(m: MenuBot): boolean {
  const noMenu = (menu: MenuBot['menu']): boolean =>
    menu.opcoes.some((o) => o.acao === 'agendar' || (o.submenu ? noMenu(o.submenu) : false));
  return noMenu(m.menu) || m.palavrasChave.some((g) => g.acao === 'agendar');
}

type OQueFaz = 'texto' | 'submenu' | AcaoBot;
/** Sem a função Turmas, "Aulas" só aparece se a opção já usa. */
const OPCOES_O_QUE_FAZ = (
  comSubmenu: boolean,
  comTurmas: boolean,
  atual: string,
  comClube = true,
) => [
  { valor: 'texto', rotulo: 'Responder com o texto abaixo' },
  ...ACOES_BOT.filter(
    (a) =>
      (a !== 'ver_aulas' || comTurmas || atual === a) &&
      (a !== 'ver_clube' || comClube || atual === a),
  ).map((a) => ({
    valor: a,
    rotulo: NOME_ACAO_BOT[a],
  })),
  ...(comSubmenu ? [{ valor: 'submenu', rotulo: 'Abrir outro menu' }] : []),
];
const DICA_ACAO: Record<AcaoBot, string> = {
  agendar:
    'O bot marca pela conversa (serviço, profissional, dia e horário); sem serviço com preço ou profissional, manda o link do site.',
  meus_horarios: 'O bot mostra os horários marcados do cliente e deixa remarcar ou cancelar.',
  ver_precos: 'O bot manda o texto e a tabela de preços vigente da unidade.',
  endereco: 'Use {endereco} e {horario} no texto.',
  falar_com_atendente: 'O bot avisa e fica quieto até a recepção devolver a conversa.',
  voltar_menu: 'Mostra o menu principal de novo.',
  ver_clube:
    'Para o assinante: o plano, quando renova e o que resta no mês. Para os outros: os planos da unidade (Clube → Planos).',
  ver_aulas:
    'O bot mostra as aulas dos próximos 7 dias e reserva a vaga de quem está com o plano em dia. Precisa da função Turmas ligada.',
};

interface Retorno {
  tom: 'erro' | 'sucesso';
  texto: string;
}

/** Testar a partir de uma opção: os números que o cliente digitaria, depois do "oi". */
interface Roteiro {
  id: number;
  digitos: string[];
  versao: 'rascunho' | 'publicado';
}

type Visao = 'fluxo' | 'lista';
const CHAVE_VISAO = 'pf-bot-visao';

/** Fluxo ou lista (ADR 0025): a última escolha de cada pessoa; quem nunca escolheu vê o fluxo. */
function useVisaoDoMenu(): [Visao, (v: Visao) => void] {
  // O editor só aparece no navegador, depois de carregar o bot: dá para ler a escolha já no início.
  const [visao, setVisao] = useState<Visao>(() => {
    try {
      return localStorage.getItem(CHAVE_VISAO) === 'lista' ? 'lista' : 'fluxo';
    } catch {
      return 'fluxo';
    }
  });
  return [
    visao,
    (v) => {
      setVisao(v);
      try {
        localStorage.setItem(CHAVE_VISAO, v);
      } catch {
        // Vale só nesta visita.
      }
    },
  ];
}

function EditorDoBot({
  e,
  retorno,
  onRetorno,
  onTestar,
}: {
  e: EstadoBot;
  retorno: Retorno | null;
  onRetorno: (r: Retorno | null) => void;
  onTestar: (digitos?: string[]) => void;
}) {
  const base = e.rascunho?.menu ?? e.publicado.menu;
  const { usuario } = useApp();
  const comAgenda = temAgenda(usuario.licenca, !!usuario.agenda);
  const [visao, setVisao] = useVisaoDoMenu();
  const [recomecar, setRecomecar] = useState(false);
  const [menu, setMenu] = useState<MenuBot>(() => structuredClone(base));
  const [restaurar, setRestaurar] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const leitura = !e.podeEditar;
  const naoSalvo = !iguais(menu, base);
  const problemas = validarMenu(menu);
  const conflitos = conflitosPalavrasChave(menu);
  // Painel A7: "Agendar" manda o link quando não dá para marcar pela conversa; desligado, o
  // cliente cai no atendente. Avisa quais unidades estão assim.
  const unidades = useUnidadesDetalhe();
  const semLink = usaAgendar(menu)
    ? (unidades.data ?? []).filter((u) => u.ativa && !u.agendamentoPublico)
    : [];
  const q = useEscopo();
  const salvar = useAcao(
    (m: MenuBot) => api(`bot/menu${q}`, { metodo: 'PUT', corpo: m }),
    [chaveBot],
  );
  const publicar = useAcao(
    async (m: MenuBot) => {
      await api(`bot/menu${q}`, { metodo: 'PUT', corpo: m });
      await api(`bot/menu/publicar${q}`, { corpo: {} });
    },
    [chaveBot],
  );
  const voltar = useAcao(() => api(`bot/menu/restaurar${q}`, { corpo: {} }), [chaveBot]);
  const jogarFora = useAcao(() => api(`bot/menu/rascunho${q}`, { metodo: 'DELETE' }), [chaveBot]);
  const executar = async (fn: () => Promise<unknown>, sucesso: string) => {
    onRetorno(null);
    try {
      await fn();
      onRetorno({ tom: 'sucesso', texto: sucesso });
    } catch (err) {
      onRetorno({ tom: 'erro', texto: mensagemDe(err) });
    }
  };
  const temRascunho = !!e.rascunho || naoSalvo;

  return (
    <div className="flex flex-col gap-6">
      {leitura && (
        <Aviso tom="info">
          Só o dono edita o menu. Você pode ver e testar como o bot responde.
        </Aviso>
      )}
      <div
        className={cn(
          'flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between',
          temRascunho ? 'border-aviso-texto/50 bg-superficie' : 'border-borda bg-superficie',
        )}
      >
        <p className="flex items-start gap-2">
          {temRascunho ? (
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-aviso-texto" />
          ) : (
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-acao-texto" />
          )}
          <span>
            {temRascunho ? (
              <>
                <span className="font-semibold">Alterações ainda não estão no WhatsApp.</span>{' '}
                <span className="text-tinta-suave">
                  {naoSalvo ? 'Há mudanças não salvas.' : 'O rascunho está salvo.'} Teste e publique
                  quando estiver pronto.
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold">Este é o menu que o bot usa.</span>{' '}
                <span className="text-tinta-suave">
                  {e.publicado.publicadoEm
                    ? `Publicado em ${formatarDataHora(e.publicado.publicadoEm)}${e.publicado.publicadoPor ? ` por ${e.publicado.publicadoPor}` : ''}.`
                    : 'Menu padrão do Pente Fino.'}
                </span>
              </>
            )}
          </span>
        </p>
        {!leitura && (
          <div className="flex flex-wrap gap-2">
            {naoSalvo && (
              <Botao
                variante="secundario"
                carregando={salvar.isPending}
                onClick={() => executar(() => salvar.mutateAsync(menu), 'Rascunho salvo.')}
              >
                Salvar rascunho
              </Botao>
            )}
            {temRascunho && (
              <Botao
                disabled={problemas.length > 0}
                carregando={publicar.isPending}
                onClick={() =>
                  executar(() => publicar.mutateAsync(menu), 'Publicado. O bot já responde assim.')
                }
              >
                Publicar
              </Botao>
            )}
            {temRascunho && (
              <Botao variante="fantasma" onClick={() => setDescartar(true)}>
                Descartar alterações
              </Botao>
            )}
            {!temRascunho && e.temAnterior && (
              <Botao variante="fantasma" onClick={() => setRestaurar(true)}>
                <RotateCcw aria-hidden className="size-4" /> Voltar à versão anterior
              </Botao>
            )}
            <Botao variante="fantasma" onClick={() => onTestar()}>
              <MessageSquareText aria-hidden className="size-4" /> Testar
            </Botao>
          </div>
        )}
      </div>
      {retorno && <Aviso tom={retorno.tom}>{retorno.texto}</Aviso>}
      {semLink.length > 0 && !leitura && (
        <Aviso tom="aviso">
          O link de agendamento está desligado em {semLink.map((u) => u.nome).join(', ')}. Quando o
          bot não consegue marcar pela conversa (sem serviço com preço ou profissional), “Agendar”
          manda o link; sem ele, o bot avisa que ainda não dá para marcar por ali.{' '}
          <Link href="/agendamento?aba=link" className="font-semibold underline">
            Ligar o link
          </Link>
        </Aviso>
      )}
      {/* Auditoria de 04/12/2026: o que falta em cada unidade, com o atalho para resolver. */}
      {!leitura && e.unidades.length > 1 && (
        <details className="rounded-lg border border-borda p-3">
          <summary className="cursor-pointer font-semibold">
            O que cada unidade precisa para o bot atender
          </summary>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {e.unidades.map((u) => (
              <li key={u.id} className="flex flex-col gap-2">
                <span className="font-semibold">{u.nome}</span>
                <ProntaParaAtender unidadeId={u.id} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {problemas.length > 0 && !leitura && (
        <Aviso tom="aviso">
          <p className="font-semibold">Corrija antes de publicar:</p>
          <ul className="mt-1 list-disc pl-5">
            {problemas.map((p) => (
              <li key={`${p.onde}${p.mensagem}`}>
                <span className="font-medium">{p.onde}:</span> {p.mensagem}
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      {/* Fora do fieldset: quem só vê (gestor) também troca entre fluxo e lista. */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="bot-menu" className="text-xl font-semibold">
            Menu principal
          </h2>
          <p className="text-tinta-suave">
            Vem logo depois da mensagem de boas-vindas. O cliente responde com o número.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Fluxo ou lista (ADR 0025): o mesmo menu, duas formas de ver. */}
          <div
            role="radiogroup"
            aria-label="Ver o menu como"
            className="inline-flex rounded-lg border border-borda p-0.5"
          >
            {(['fluxo', 'lista'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={visao === v}
                onClick={() => setVisao(v)}
                className={cn(
                  'min-h-10 rounded-md px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-foco',
                  visao === v ? 'bg-superficie-2 text-tinta shadow-sm' : 'text-tinta-suave',
                )}
              >
                {v === 'fluxo' ? 'Fluxo' : 'Lista'}
              </button>
            ))}
          </div>
          {!leitura && (
            <Botao variante="fantasma" onClick={() => setRecomecar(true)}>
              <RotateCcw aria-hidden className="size-4" /> Recomeçar do modelo
            </Botao>
          )}
        </div>
      </div>
      <fieldset disabled={leitura} className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby="bot-menu" className="flex flex-col gap-3">
          {visao === 'fluxo' ? (
            <EditorFluxo
              menu={menu}
              onChange={setMenu}
              problemas={problemas}
              leitura={leitura}
              temAgenda={comAgenda}
              novoId={novoId}
              exemplo={{
                cliente: 'Ana',
                barbearia: usuario.nomeConta,
                unidade: e.unidades[0]?.nome ?? usuario.nomeConta,
                endereco: 'Rua Exemplo, 100',
                horario: 'de segunda a sábado, das 9h às 19h',
                link: 'seupentefino.com.br/…',
              }}
              onTestarDaqui={async (caminho) => {
                // O Testar usa o rascunho salvo: salva antes o que mudou.
                if (naoSalvo)
                  try {
                    await salvar.mutateAsync(menu);
                  } catch (err) {
                    onRetorno({ tom: 'erro', texto: mensagemDe(err) });
                    return;
                  }
                onTestar(digitosDoCaminho(caminho));
              }}
            />
          ) : (
            <EditorMenu
              raiz={menu}
              menu={menu.menu}
              nivel={1}
              prefixo="menu"
              onChange={(m) => setMenu({ ...menu, menu: m })}
            />
          )}
        </section>

        <section aria-labelledby="bot-palavras" className="flex flex-col gap-3">
          <div>
            <h2 id="bot-palavras" className="text-xl font-semibold">
              Palavras-chave
            </h2>
            <p className="text-tinta-suave">
              Valem em qualquer ponto da conversa, sem diferença de acento e maiúscula. Ex.: quem
              escreve “quanto custa a barba?” recebe a tabela de preços. Quando a mensagem cita dois
              grupos, vale a frase mais longa: “horário de funcionamento” ganha de “horário”.
            </p>
          </div>
          <ul className="animar-escalonado flex flex-col gap-3">
            {menu.palavrasChave.map((g, i) => (
              <li key={g.id}>
                <EditorGrupo
                  grupo={g}
                  indice={i}
                  onChange={(novo) =>
                    setMenu({
                      ...menu,
                      palavrasChave: menu.palavrasChave.map((x) => (x.id === g.id ? novo : x)),
                    })
                  }
                  onRemover={() =>
                    setMenu({
                      ...menu,
                      palavrasChave: menu.palavrasChave.filter((x) => x.id !== g.id),
                    })
                  }
                />
              </li>
            ))}
          </ul>
          {conflitos.length > 0 && !leitura && (
            <Aviso tom="aviso">
              <ul className="flex flex-col gap-1">
                {conflitos.map((c) => (
                  <li key={c.mensagem}>{c.mensagem}</li>
                ))}
              </ul>
              <p className="mt-1 text-sm">
                O bot escolhe sempre a frase mais longa. Pode publicar assim, mas confira se é o que
                você quer.
              </p>
            </Aviso>
          )}
          {!leitura && (
            <Botao
              variante="secundario"
              className="self-start"
              onClick={() =>
                setMenu({
                  ...menu,
                  palavrasChave: [
                    ...menu.palavrasChave,
                    { id: novoId(), palavras: [], resposta: '', acao: null },
                  ],
                })
              }
            >
              <Plus aria-hidden className="size-4" /> Adicionar palavras-chave
            </Botao>
          )}
        </section>
      </fieldset>
      <Variaveis />

      <ModalConfirmacao
        aberto={recomecar}
        titulo="Recomeçar do modelo pronto?"
        descricao="O menu e as palavras-chave voltam ao modelo do seu tipo de negócio, só como rascunho. O que está publicado continua valendo até você publicar."
        textoConfirmar="Recomeçar"
        onCancelar={() => setRecomecar(false)}
        onConfirmar={() => {
          setMenu(menuBotPadrao(vocabulario(usuario.segmento), comAgenda));
          setRecomecar(false);
        }}
      />
      <ModalConfirmacao
        aberto={restaurar}
        titulo="Voltar à versão anterior?"
        descricao="O menu publicado antes deste volta a valer no WhatsApp na hora. O atual fica guardado."
        textoConfirmar="Usar a versão anterior"
        carregando={voltar.isPending}
        onCancelar={() => setRestaurar(false)}
        onConfirmar={async () => {
          await executar(() => voltar.mutateAsync(undefined), 'Versão anterior publicada.');
          setRestaurar(false);
        }}
      />
      <ModalConfirmacao
        aberto={descartar}
        titulo="Descartar as alterações?"
        descricao="O rascunho é apagado e o editor volta ao menu publicado."
        textoConfirmar="Descartar"
        tom="perigo"
        carregando={jogarFora.isPending}
        onCancelar={() => setDescartar(false)}
        onConfirmar={async () => {
          if (e.rascunho)
            await executar(() => jogarFora.mutateAsync(undefined), 'Alterações descartadas.');
          setMenu(structuredClone(e.publicado.menu));
          setDescartar(false);
        }}
      />
    </div>
  );
}

function EditorMenu({
  raiz,
  menu,
  nivel,
  prefixo,
  onChange,
}: {
  /** O menu inteiro: "Ir para um menu que já existe" escolhe entre todos os submenus. */
  raiz: MenuBot;
  menu: MenuNo;
  nivel: number;
  prefixo: string;
  onChange: (m: MenuNo) => void;
}) {
  const mover = (i: number, d: -1 | 1) => {
    const opcoes = [...menu.opcoes];
    const [o] = opcoes.splice(i, 1);
    opcoes.splice(i + d, 0, o!);
    onChange({ ...menu, opcoes });
  };
  return (
    <div className={cn('flex flex-col gap-3', nivel > 1 && 'border-l-2 border-borda-forte pl-4')}>
      <CampoTexto
        id={`${prefixo}-texto`}
        rotulo={nivel === 1 ? 'Texto acima das opções' : 'Texto do submenu'}
        rows={2}
        value={menu.texto}
        onChange={(ev) => onChange({ ...menu, texto: ev.target.value })}
      />
      <ol className="animar-escalonado flex flex-col gap-3">
        {menu.opcoes.map((o, i) => (
          <li key={o.id}>
            <EditorOpcao
              raiz={raiz}
              opcao={o}
              numero={i + 1}
              nivel={nivel}
              prefixo={`${prefixo}-${o.id}`}
              primeira={i === 0}
              ultima={i === menu.opcoes.length - 1}
              onMover={(d) => mover(i, d)}
              onChange={(nova) =>
                onChange({ ...menu, opcoes: menu.opcoes.map((x) => (x.id === o.id ? nova : x)) })
              }
              onRemover={() =>
                onChange({ ...menu, opcoes: menu.opcoes.filter((x) => x.id !== o.id) })
              }
            />
          </li>
        ))}
      </ol>
      <Botao
        variante="secundario"
        className="self-start"
        disabled={menu.opcoes.length >= MAXIMO_OPCOES}
        onClick={() =>
          onChange({
            ...menu,
            opcoes: [
              ...menu.opcoes,
              { id: novoId(), rotulo: '', resposta: '', acao: null, submenu: null },
            ],
          })
        }
      >
        <Plus aria-hidden className="size-4" />
        {menu.opcoes.length >= MAXIMO_OPCOES
          ? `Máximo de ${MAXIMO_OPCOES} opções`
          : 'Adicionar opção'}
      </Botao>
    </div>
  );
}

function EditorOpcao({
  raiz,
  opcao,
  numero,
  nivel,
  prefixo,
  primeira,
  ultima,
  onMover,
  onChange,
  onRemover,
}: {
  raiz: MenuBot;
  opcao: OpcaoMenu;
  numero: number;
  nivel: number;
  prefixo: string;
  primeira: boolean;
  ultima: boolean;
  onMover: (d: -1 | 1) => void;
  onChange: (o: OpcaoMenu) => void;
  onRemover: () => void;
}) {
  // As mesmas regras do fluxo (ADR 0025): trocar o que faz limpa o que não vale mais.
  const comTurmas = useApp().usuario.funcoes?.includes('turmas') ?? false;
  const comClube = useTemRecurso('clube') !== false;
  const oQueFaz = oQueFazDaOpcao(opcao);
  const mudarOQueFaz = (v: OQueFazOpcao) => onChange(trocarOQueFaz(opcao, v, novoId));
  const temDestino = menusParaIr(raiz, opcao.id).length > 0;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-denso text-2xl font-bold text-modulo-texto tabular-nums">
          {numero}.
        </span>
        <div className="flex gap-1">
          <Botao
            variante="fantasma"
            className="px-3"
            aria-label={`Subir a opção ${numero}`}
            disabled={primeira}
            onClick={() => onMover(-1)}
          >
            <ArrowUp aria-hidden className="size-4" />
          </Botao>
          <Botao
            variante="fantasma"
            className="px-3"
            aria-label={`Descer a opção ${numero}`}
            disabled={ultima}
            onClick={() => onMover(1)}
          >
            <ArrowDown aria-hidden className="size-4" />
          </Botao>
          <Botao
            variante="fantasma"
            className="px-3"
            aria-label={`Remover a opção ${numero}`}
            onClick={onRemover}
          >
            <Trash2 aria-hidden className="size-4" />
          </Botao>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Campo
          id={`${prefixo}-rotulo`}
          rotulo="Nome na lista"
          placeholder="Ex.: Ver preços"
          maxLength={60}
          value={opcao.rotulo}
          onChange={(ev) => onChange({ ...opcao, rotulo: ev.target.value })}
        />
        <Selecao
          id={`${prefixo}-faz`}
          rotulo="O que faz"
          value={oQueFaz}
          onChange={(ev) => mudarOQueFaz(ev.target.value as OQueFazOpcao)}
          opcoes={[
            ...OPCOES_O_QUE_FAZ(nivel < 3, comTurmas, oQueFaz, comClube),
            { valor: 'perguntar', rotulo: 'Perguntar e guardar na ficha' },
            ...(temDestino || oQueFaz === 'ir_para'
              ? [{ valor: 'ir_para', rotulo: 'Ir para um menu que já existe' }]
              : []),
          ]}
          dica={oQueFaz in DICA_ACAO ? DICA_ACAO[oQueFaz as AcaoBot] : undefined}
        />
      </div>
      {oQueFaz !== 'voltar_menu' && (
        <CampoTexto
          id={`${prefixo}-resposta`}
          rotulo={
            oQueFaz === 'submenu'
              ? 'Texto antes do submenu (opcional)'
              : oQueFaz === 'perguntar'
                ? 'Pergunta que o bot faz'
                : 'Resposta'
          }
          value={opcao.resposta}
          onChange={(ev) => onChange({ ...opcao, resposta: ev.target.value })}
        />
      )}
      <ExtrasDaOpcao
        menu={raiz}
        opcao={opcao}
        prefixo={prefixo}
        onChange={(fn) => onChange(fn(opcao))}
      />
      {opcao.submenu && (
        <EditorMenu
          raiz={raiz}
          menu={opcao.submenu}
          nivel={nivel + 1}
          prefixo={prefixo}
          onChange={(m) => onChange({ ...opcao, submenu: m })}
        />
      )}
    </div>
  );
}

function EditorGrupo({
  grupo,
  indice,
  onChange,
  onRemover,
}: {
  grupo: GrupoPalavrasChave;
  indice: number;
  onChange: (g: GrupoPalavrasChave) => void;
  onRemover: () => void;
}) {
  const [texto, setTexto] = useState(grupo.palavras.join(', '));
  const comTurmas = useApp().usuario.funcoes?.includes('turmas') ?? false;
  const comClube = useTemRecurso('clube') !== false;
  const oQueFaz: OQueFaz = grupo.acao ?? 'texto';
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start">
        <Campo
          id={`kw-${grupo.id}-palavras`}
          rotulo={`Grupo ${indice + 1}: palavras`}
          dica="Separe por vírgula."
          value={texto}
          onChange={(ev) => {
            setTexto(ev.target.value);
            onChange({
              ...grupo,
              palavras: ev.target.value
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean),
            });
          }}
        />
        <Selecao
          id={`kw-${grupo.id}-faz`}
          rotulo="O que faz"
          value={oQueFaz}
          onChange={(ev) => {
            const v = ev.target.value as OQueFaz;
            onChange({ ...grupo, acao: v === 'texto' ? null : (v as AcaoBot) });
          }}
          opcoes={OPCOES_O_QUE_FAZ(false, comTurmas, oQueFaz, comClube)}
        />
        <Botao
          variante="fantasma"
          className="px-3 md:mt-7"
          aria-label={`Remover o grupo ${indice + 1}`}
          onClick={onRemover}
        >
          <Trash2 aria-hidden className="size-4" />
        </Botao>
      </div>
      {oQueFaz !== 'voltar_menu' && (
        <CampoTexto
          id={`kw-${grupo.id}-resposta`}
          rotulo="Resposta"
          rows={2}
          value={grupo.resposta}
          onChange={(ev) => onChange({ ...grupo, resposta: ev.target.value })}
        />
      )}
    </div>
  );
}

function Variaveis() {
  return (
    <details className="rounded-lg border border-borda bg-superficie px-4">
      <summary className="min-h-11 cursor-pointer content-center font-medium">
        Variáveis que você pode usar nos textos
      </summary>
      <dl className="grid gap-2 pb-4 sm:grid-cols-2">
        {Object.entries(VARIAVEIS_BOT).map(([nome, sobre]) => (
          <div key={nome} className="flex flex-col">
            <dt className="font-denso text-lg font-semibold text-modulo-texto">{`{${nome}}`}</dt>
            <dd className="text-sm text-tinta-suave">{sobre}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

// ─── Mensagens prontas ────────────────────────────────────────────────────

function Mensagens({ e }: { e: EstadoBot }) {
  const v = useVocabulario();
  const comClube = useTemRecurso('clube') !== false;
  const sobre = sobreMensagemBot(v);
  const [textos, setTextos] = useState<MensagensBot>(e.mensagens);
  const [desligadas, setDesligadas] = useState<ReadonlySet<TipoMensagemBot>>(
    () => new Set(TIPOS_MENSAGEM_BOT.filter((t) => podeDesligarMensagem(t) && !e.mensagens[t])),
  );
  const ligar = (t: TipoMensagemBot, ligada: boolean) => {
    const nova = new Set(desligadas);
    if (ligada) nova.delete(t);
    else nova.add(t);
    setDesligadas(nova);
    // Ligar de novo traz o texto que estava salvo ou, sem ele, o de fábrica.
    setTextos({
      ...textos,
      [t]: ligada ? e.mensagens[t] || mensagensBotPadrao(v)[t] : '',
    });
  };
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const q = useEscopo();
  const salvar = useAcao(
    (m: MensagensBot) => api(`bot/mensagens${q}`, { metodo: 'PUT', corpo: { mensagens: m } }),
    [chaveBot],
  );
  const enviar = async (ev: FormEvent) => {
    ev.preventDefault();
    setErro(null);
    setOk(false);
    try {
      await salvar.mutateAsync(textos);
      setOk(true);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  };
  return (
    <form onSubmit={enviar} className="flex max-w-3xl flex-col gap-5">
      <FotosLigadas e={e} />
      <TempoDevolver e={e} />
      <PesquisaLigada e={e} />
      <p className="text-tinta-suave">
        Edite o texto ou desligue a mensagem. Os lembretes se desligam nas regras de agendamento;
        retorno, aniversário{comClube ? ' e clube' : ''}, em Automações.{' '}
        {e.escopo.unidadeId
          ? `Só na ${e.escopo.nome}: a mensagem igual à do padrão continua seguindo o padrão. `
          : `Padrão ${v.doEstabelecimento}: vale nas unidades que não personalizaram. `}
        Use {'{cliente}'}, {'{negocio}'}, {'{unidade}'}, {'{horario}'}, {'{endereco}'} e {'{link}'};
        na pesquisa, também {'{profissional}'}.
      </p>
      <fieldset disabled={!e.podeEditar} className="flex min-w-0 flex-col gap-5">
        {GRUPOS_MENSAGEM_BOT.map((g) => ({
          ...g,
          // Sem o Clube na conta (relatório de 16/12/2026), os avisos do clube não aparecem.
          tipos: g.tipos.filter((t) => comClube || (t !== 'aviso_clube' && t !== 'cobranca_clube')),
        })).map((g, i) => (
          <section
            key={g.nome}
            aria-labelledby={`grupo-msg-${i}`}
            className="flex min-w-0 flex-col gap-5 border-t border-borda pt-5"
          >
            <h3 id={`grupo-msg-${i}`} className="text-lg font-semibold">
              {g.nome}
            </h3>
            {g.tipos.map((t) => {
              // Pedido do dono (14/12/2026): ele decide o que o bot manda. Vazia = desligada.
              const ligada = !desligadas.has(t);
              return (
                <div key={t} className="flex flex-col gap-2">
                  {ligada ? (
                    <CampoTexto
                      id={`msg-${t}`}
                      rotulo={sobre[t].nome}
                      dica={sobre[t].quando}
                      rows={2}
                      value={textos[t]}
                      onChange={(ev) => setTextos({ ...textos, [t]: ev.target.value })}
                    />
                  ) : (
                    <div>
                      <p className="font-medium text-tinta-suave">{sobre[t].nome}</p>
                      <p className="text-sm text-tinta-suave">
                        Desligada: o bot não manda. {sobre[t].quando}
                      </p>
                    </div>
                  )}
                  {podeDesligarMensagem(t) && (
                    <Marcador
                      id={`ligar-${t}`}
                      rotulo="Mandar esta mensagem"
                      aria-label={`Mandar esta mensagem: ${sobre[t].nome}`}
                      checked={ligada}
                      onChange={(ev) => ligar(t, ev.target.checked)}
                    />
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </fieldset>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {ok && <Aviso tom="sucesso">Mensagens salvas. O bot já usa os textos novos.</Aviso>}
      {e.podeEditar && (
        <Botao
          type="submit"
          className="self-start"
          carregando={salvar.isPending}
          disabled={iguais(textos, e.mensagens)}
        >
          Salvar mensagens
        </Botao>
      )}
    </form>
  );
}

/** Foto do item: o bot manda quando o cliente pede (a foto vem do cadastro do item). */
function FotosLigadas({ e }: { e: EstadoBot }) {
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (ativa: boolean) => api('bot/fotos', { metodo: 'PUT', corpo: { ativa } }),
    [chaveBot],
  );
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <Marcador
        id="fotos-ativas"
        rotulo="Mandar a foto do item quando o cliente pedir"
        checked={e.fotosAtivas}
        disabled={!e.podeEditar || salvar.isPending}
        onChange={async (ev) => {
          setErro(null);
          try {
            await salvar.mutateAsync(ev.target.checked);
          } catch (err) {
            setErro(mensagemDe(err));
          }
        }}
      />
      <p className="text-sm text-tinta-suave">
        Só quando o cliente pergunta do item (&quot;tem foto do corte?&quot;, &quot;quanto custa a
        progressiva?&quot;) e o item tem foto. A foto se põe em Serviços, no cadastro do item.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/**
 * Em quanto tempo a conversa parada volta ao bot (pedido do dono em 08/12/2026): esperando
 * atendente sem resposta (o bot avisa o cliente) ou assumida e parada (volta sem mensagem).
 */
function TempoDevolver({ e }: { e: EstadoBot }) {
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (minutos: number) => api('bot/devolver', { metodo: 'PUT', corpo: { minutos } }),
    [chaveBot],
  );
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <Selecao
        id="tempo-devolver"
        rotulo="Devolver a conversa parada ao bot depois de"
        value={String(e.devolverMin)}
        disabled={!e.podeEditar || salvar.isPending}
        onChange={async (ev) => {
          setErro(null);
          try {
            await salvar.mutateAsync(Number(ev.target.value));
          } catch (err) {
            setErro(mensagemDe(err));
          }
        }}
        opcoes={TEMPOS_DEVOLVER_AO_BOT_MIN.map((m) => ({
          valor: String(m),
          rotulo: textoDoTempo(m),
        }))}
      />
      <p className="text-sm text-tinta-suave">
        Vale para o cliente que pediu atendente e ninguém respondeu (o bot volta e avisa) e para a
        conversa que a equipe assumiu e ficou sem mensagem dos dois lados (volta ao bot sem avisar).
        Se o cliente escrever depois disso, o bot responde.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** Pesquisa de 1 a 5 depois do atendimento: o dono liga e desliga para a conta toda. */
function PesquisaLigada({ e }: { e: EstadoBot }) {
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (ativa: boolean) => api('bot/pesquisa', { metodo: 'PUT', corpo: { ativa } }),
    [chaveBot],
  );
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <Marcador
        id="pesquisa-ativa"
        rotulo="Mandar a pesquisa de 1 a 5 depois do atendimento"
        checked={e.pesquisaAtiva}
        disabled={!e.podeEditar || salvar.isPending}
        onChange={async (ev) => {
          setErro(null);
          try {
            await salvar.mutateAsync(ev.target.checked);
          } catch (err) {
            setErro(mensagemDe(err));
          }
        }}
      />
      <p className="text-sm text-tinta-suave">
        Uma hora depois de fechar a comanda, para quem aceitou avisos e já conversou com o WhatsApp
        da barbearia; no máximo uma a cada 7 dias por cliente. As notas aparecem na ficha do
        profissional e em Métricas.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {e.unidades.map((u) => (
        <LinkGoogle key={u.id} unidade={u} varias={e.unidades.length > 1} />
      ))}
    </div>
  );
}

/** Link do Google da unidade: quem dá nota 5 recebe o convite para avaliar lá. */
function LinkGoogle({
  unidade,
  varias,
}: {
  unidade: EstadoBot['unidades'][number];
  varias: boolean;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const salvar = useAcao(
    (valor: string) => api(`bot/google/${unidade.id}`, { metodo: 'PUT', corpo: { link: valor } }),
    [chaveBot],
  );
  const valor = link ?? unidade.linkGoogle ?? '';
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-2 border-t border-borda pt-3"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setErro(null);
        setSalvo(false);
        try {
          await salvar.mutateAsync(valor.trim());
          setSalvo(true);
        } catch (er) {
          setErro(mensagemDe(er));
        }
      }}
    >
      <Campo
        id={`google-${unidade.id}`}
        rotulo={`Link para avaliar no Google${varias ? ` (${unidade.nome})` : ''}`}
        dica="Quem dá nota 5 recebe o convite com este link. Vazio = sem convite. No Google Meu Negócio, “Pedir avaliações” mostra o link."
        type="url"
        inputMode="url"
        placeholder="https://g.page/r/..."
        value={valor}
        onChange={(ev) => {
          setLink(ev.target.value);
          setSalvo(false);
        }}
      />
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {salvo && <p className="text-sm text-acao-texto">Link salvo.</p>}
      <Botao
        type="submit"
        variante="secundario"
        className="self-start"
        carregando={salvar.isPending}
      >
        Salvar link
      </Botao>
    </form>
  );
}

// ─── Horário ──────────────────────────────────────────────────────────────

const DIAS = [
  { dia: 1, nome: 'Segunda' },
  { dia: 2, nome: 'Terça' },
  { dia: 3, nome: 'Quarta' },
  { dia: 4, nome: 'Quinta' },
  { dia: 5, nome: 'Sexta' },
  { dia: 6, nome: 'Sábado' },
  { dia: 0, nome: 'Domingo' },
];
const paraHora = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const paraMin = (h: string) => {
  const [a, b] = h.split(':').map(Number);
  return (a ?? 0) * 60 + (b ?? 0);
};

function Horarios({ e }: { e: EstadoBot }) {
  return (
    <div className="animar-escalonado grid gap-4 xl:grid-cols-2">
      {e.unidades.map((u) => (
        <HorarioUnidade key={`${u.id}${JSON.stringify(u.horario)}`} u={u} />
      ))}
    </div>
  );
}

function HorarioUnidade({ u }: { u: UnidadeDoBot }) {
  const [proprio, setProprio] = useState(u.horario !== null);
  const [turnos, setTurnos] = useState<TurnoBot[]>(() => u.horario ?? u.expediente);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (t: TurnoBot[] | null) => api(`bot/horario/${u.id}`, { metodo: 'PUT', corpo: { turnos: t } }),
    [chaveBot],
  );
  const doDia = (d: number) => turnos.find((t) => t.diaSemana === d);
  const mudar = (d: number, t: TurnoBot | null) =>
    setTurnos([...turnos.filter((x) => x.diaSemana !== d), ...(t ? [t] : [])]);
  return (
    <section
      aria-labelledby={`horario-${u.id}`}
      className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`horario-${u.id}`} className="text-xl font-semibold">
            {u.nome}
          </h2>
          <p className="text-tinta-suave">Funciona {u.descricao}.</p>
        </div>
        <Ficha tom={u.aberto ? 'acao' : 'neutro'}>
          {u.aberto ? 'Aberto agora' : 'Fechado agora'}
        </Ficha>
      </div>
      <fieldset className="min-w-0">
        <legend className="sr-only">Horário do bot em {u.nome}</legend>
        <div className="flex flex-col gap-2">
          {[
            {
              v: false,
              t: 'Seguir o expediente da equipe',
              d: 'Da primeira pessoa da equipe que chega à última que sai, nos dias da unidade.',
            },
            {
              v: true,
              t: 'Horário próprio do bot',
              d: 'Para quando o balcão abre e fecha em outro horário.',
            },
          ].map((o) => (
            <label key={o.t} className="flex min-h-11 cursor-pointer items-start gap-3">
              <input
                type="radio"
                name={`modo-${u.id}`}
                checked={proprio === o.v}
                onChange={() => setProprio(o.v)}
                className="mt-1 size-5 accent-[var(--modulo)]"
              />
              <span>
                <span className="font-medium">{o.t}</span>
                <span className="block text-sm text-tinta-suave">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {proprio && (
        <ul className="flex flex-col divide-y divide-borda">
          {DIAS.map(({ dia, nome }) => {
            const t = doDia(dia);
            return (
              <li key={dia} className="flex flex-wrap items-center gap-3 py-2">
                <label className="flex min-h-11 w-32 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!t}
                    onChange={(ev) =>
                      mudar(
                        dia,
                        ev.target.checked ? { diaSemana: dia, inicioMin: 540, fimMin: 1140 } : null,
                      )
                    }
                    className="size-5 accent-[var(--modulo)]"
                  />
                  {nome}
                </label>
                {t ? (
                  <span className="flex items-center gap-2">
                    <input
                      type="time"
                      aria-label={`${nome}: abre às`}
                      value={paraHora(t.inicioMin)}
                      onChange={(ev) => mudar(dia, { ...t, inicioMin: paraMin(ev.target.value) })}
                      className="min-h-11 rounded-md border border-borda bg-superficie px-2"
                    />
                    <span className="text-tinta-suave">até</span>
                    <input
                      type="time"
                      aria-label={`${nome}: fecha às`}
                      value={paraHora(t.fimMin)}
                      onChange={(ev) => mudar(dia, { ...t, fimMin: paraMin(ev.target.value) })}
                      className="min-h-11 rounded-md border border-borda bg-superficie px-2"
                    />
                  </span>
                ) : (
                  <span className="text-tinta-fraca">Fechado</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao
        className="self-start"
        carregando={salvar.isPending}
        onClick={async () => {
          setErro(null);
          try {
            await salvar.mutateAsync(proprio ? turnos : null);
          } catch (err) {
            setErro(mensagemDe(err));
          }
        }}
      >
        Salvar horário
      </Botao>
    </section>
  );
}

// ─── Simulador ────────────────────────────────────────────────────────────

interface Fala {
  de: 'cliente' | 'bot';
  texto: string;
  nota?: string;
}
const NOTA_ACAO: Partial<Record<string, string>> = {
  falar_com_atendente: 'Aqui a conversa iria para a recepção, na tela Conversas.',
  agendar: 'O cliente abriria o link de agendamento.',
};

function Simulador({
  e,
  roteiro,
  noInstagram = false,
  etiquetaId = null,
}: {
  e: EstadoBot;
  roteiro?: Roteiro | null;
  /** Editando o fluxo do Instagram: o teste já abre como no Direct. */
  noInstagram?: boolean;
  /** Editando o fluxo de uma etiqueta: o teste conversa como quem a tem. */
  etiquetaId?: string | null;
}) {
  const v = useVocabulario();
  const [unidadeId, setUnidadeId] = useState(e.unidades[0]?.id ?? '');
  // Auditoria de 04/12/2026: abre no que os clientes recebem (o publicado); o rascunho é escolha.
  const [versao, setVersao] = useState<'rascunho' | 'publicado'>(roteiro?.versao ?? 'publicado');
  const [cliente, setCliente] = useState('João Silva');
  const [fechado, setFechado] = useState(false);
  const [doAnuncio, setDoAnuncio] = useState(false);
  // "Como no Instagram" (ADR 0026, I3): sem convite de avisos, foto e PDF como link.
  const [instagram, setInstagram] = useState(noInstagram);
  // Só dá para simular a chegada por anúncio com as mensagens de anúncio ligadas na unidade.
  const anuncio = useQuery({
    queryKey: [...chaveBot, 'anuncio', unidadeId || 'padrao'],
    queryFn: () => api<FluxoAnuncioDoEscopo>(`bot/anuncio?unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
  });
  const anuncioLigado = anuncio.data?.ativo === true;
  // De onde veio o menu do teste (lista do dono em 16/11: "rascunho sem opções").
  const [diagnostico, setDiagnostico] = useState<DiagnosticoSimulacao | null>(null);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [sessao, setSessao] = useState<SessaoBot | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const reiniciar = () => {
    setFalas([]);
    setSessao(null);
    setDiagnostico(null);
  };
  // Com `opc`, a conversa segue a sessão e a versão dadas (o roteiro do "Testar daqui" manda várias
  // mensagens seguidas, antes de o estado da tela atualizar). Devolve a sessão nova.
  const enviar = async (
    entrada: string,
    opc?: { sessao: SessaoBot | null; versao: 'rascunho' | 'publicado' },
  ): Promise<SessaoBot | null | undefined> => {
    if (!entrada.trim() || (enviando && !opc)) return;
    const sessaoAtual = opc ? opc.sessao : sessao;
    const versaoAtual = opc ? opc.versao : versao;
    setErro(null);
    setEnviando(true);
    setFalas((f) => [...f, { de: 'cliente', texto: entrada }]);
    setTexto('');
    try {
      const r = await api<RespostaSimulacao>('bot/simular', {
        corpo: {
          unidadeId,
          entrada,
          sessao: sessaoAtual,
          versao: versaoAtual,
          cliente: cliente.trim() || null,
          foraDoHorario: fechado,
          // Só a primeira mensagem chega "pelo anúncio"; as respostas seguem a conversa.
          doAnuncio: !instagram && anuncioLigado && doAnuncio && sessaoAtual === null,
          canal: instagram ? 'instagram' : 'whatsapp',
          ...(etiquetaId ? { etiquetaId } : {}),
        },
      });
      setSessao(r.sessao);
      setDiagnostico(r.diagnostico);
      // Foto ou PDF da opção (etapa 3 do fluxo) sai depois do texto, antes do "Digite 0".
      const respostas: Fala[] = [
        ...r.respostas,
        ...(r.anexos ?? []).map((a) =>
          a.tipo === 'pdf' ? `📄 ${a.nome}` : `📷 Foto${a.nome ? `: ${a.nome}` : ''}`,
        ),
        ...(r.respostasDepois ?? []),
      ].map((t) => ({ de: 'bot', texto: t }));
      const nota = r.dado
        ? `No WhatsApp, guardaria na ficha do cliente: ${r.dado.rotulo}: ${r.dado.valor}.`
        : r.consentimento === false
          ? 'O cliente deixaria de receber lembretes e avisos.'
          : r.consentimento === true
            ? 'O cliente voltaria a receber lembretes e avisos.'
            : r.acao
              ? NOTA_ACAO[r.acao]
              : undefined;
      if (respostas.length === 0)
        respostas.push({
          de: 'bot',
          texto: '',
          nota: 'O bot fica quieto: a conversa está com um atendente.',
        });
      else if (nota) respostas[respostas.length - 1]!.nota = nota;
      setFalas((f) => [...f, ...respostas]);
      return r.sessao;
    } catch (err) {
      setErro(mensagemDe(err));
    } finally {
      setEnviando(false);
    }
  };
  // "Testar daqui" (ADR 0025): começa a conversa e digita os números até a opção escolhida.
  const enviarRef = useRef(enviar);
  useEffect(() => {
    enviarRef.current = enviar;
  });
  const roteiroRodou = useRef(false);
  useEffect(() => {
    // Uma vez por roteiro (a tela é recriada a cada "Testar daqui").
    if (!roteiro || roteiroRodou.current) return;
    roteiroRodou.current = true;
    void (async () => {
      let s = await enviarRef.current('oi', { sessao: null, versao: roteiro.versao });
      for (const d of roteiro.digitos) {
        if (s === undefined) break;
        s = await enviarRef.current(d, { sessao: s, versao: roteiro.versao });
      }
    })();
  }, [roteiro]);
  // Atalhos: os números do último menu que o bot mandou.
  const ultimoBot = [...falas].reverse().find((f) => f.de === 'bot' && f.texto)?.texto ?? '';
  // O 0 vem numa linha à parte ("Digite 0 para voltar", opcaoZero): também vira atalho.
  const atalhos = [...ultimoBot.matchAll(/^(?:(\d)\. (.+)|Digite (\d) para (.+))$/gm)].map((m) => ({
    n: (m[1] ?? m[3])!,
    rotulo: m[2] ?? `${m[4]![0]!.toUpperCase()}${m[4]!.slice(1)}`,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <Selecao
          id="sim-unidade"
          rotulo="Unidade"
          value={unidadeId}
          onChange={(ev) => {
            setUnidadeId(ev.target.value);
            reiniciar();
          }}
          opcoes={e.unidades.map((u) => ({ valor: u.id, rotulo: u.nome }))}
        />
        <Selecao
          id="sim-versao"
          rotulo="Testar"
          value={versao}
          onChange={(ev) => {
            setVersao(ev.target.value as 'rascunho' | 'publicado');
            reiniciar();
          }}
          opcoes={[
            ...(e.rascunho
              ? [{ valor: 'rascunho', rotulo: 'O rascunho (ainda não publicado)' }]
              : []),
            { valor: 'publicado', rotulo: 'O menu publicado' },
          ]}
          dica={
            !e.rascunho
              ? 'Salve o rascunho no Menu para testá-lo aqui.'
              : versao === 'rascunho' && e.rascunho.menu.menu.opcoes.length === 0
                ? 'O rascunho está sem opções: escolha "O menu publicado" para testar o que os clientes recebem.'
                : versao === 'publicado'
                  ? 'É o menu que os clientes recebem agora.'
                  : 'Ainda não publicado: os clientes não veem isto.'
          }
        />
        <Campo
          id="sim-cliente"
          rotulo="Cliente cadastrado como"
          dica="Deixe vazio para testar com um número novo."
          value={cliente}
          onChange={(ev) => setCliente(ev.target.value)}
        />
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={fechado}
            onChange={(ev) => {
              setFechado(ev.target.checked);
              reiniciar();
            }}
            className="size-5 accent-[var(--modulo)]"
          />
          Simular fora do horário
        </label>
        {!etiquetaId && (noInstagram || e.unidades.some((u) => u.instagram)) && (
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={instagram}
              onChange={(ev) => {
                setInstagram(ev.target.checked);
                reiniciar();
              }}
              className="size-5 accent-[var(--modulo)]"
            />
            Como no Instagram
          </label>
        )}
        {instagram ? null : anuncioLigado ? (
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={doAnuncio}
              onChange={(ev) => {
                setDoAnuncio(ev.target.checked);
                reiniciar();
              }}
              className="size-5 accent-[var(--modulo)]"
            />
            Chegou por anúncio
          </label>
        ) : (
          <p className="text-sm text-tinta-suave">
            Para testar quem vem de anúncio, ligue as mensagens de anúncio desta unidade em
            Mensagens automáticas.
          </p>
        )}
        <Botao variante="secundario" onClick={reiniciar}>
          <RotateCcw aria-hidden className="size-4" /> Recomeçar conversa
        </Botao>
        {diagnostico && (
          <div className="flex flex-col gap-2 text-sm" aria-live="polite">
            <p className="text-tinta-suave">
              Menu usado: {diagnostico.versao === 'rascunho' ? 'rascunho' : 'publicado'}{' '}
              {diagnostico.deQuem === 'unidade'
                ? 'da unidade'
                : diagnostico.deQuem === 'instagram'
                  ? 'do fluxo do Instagram'
                  : diagnostico.deQuem === 'etiqueta'
                    ? 'do fluxo da etiqueta'
                    : `do padrão ${v.doEstabelecimento}`}
              {diagnostico.opcoes.length
                ? `, com ${diagnostico.opcoes.length} ${diagnostico.opcoes.length === 1 ? 'opção' : 'opções'}: ${diagnostico.opcoes.join(', ')}.`
                : ', sem opções.'}
            </p>
            {diagnostico.aviso && <Aviso tom="aviso">{diagnostico.aviso}</Aviso>}
          </div>
        )}
      </div>

      <div className="flex min-h-[28rem] flex-col overflow-hidden rounded-lg border border-borda bg-fundo">
        <div
          role="log"
          aria-live="polite"
          aria-label="Conversa de teste"
          className="flex flex-1 flex-col gap-2 overflow-y-auto p-4"
        >
          {falas.length === 0 && (
            <p className="m-auto max-w-xs text-center text-tinta-suave">
              Escreva como se fosse o cliente (“oi”, “quanto custa?”, “2”). Nada é enviado de
              verdade.
            </p>
          )}
          {falas.map((f, i) => (
            <div
              key={i}
              className={cn(
                'flex flex-col gap-1',
                f.de === 'cliente' ? 'items-end' : 'items-start',
              )}
            >
              {f.texto && (
                <p
                  className={cn(
                    'animar-entrada max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2',
                    f.de === 'cliente'
                      ? 'rounded-br-sm bg-acao/20 text-tinta'
                      : 'rounded-bl-sm border border-borda bg-superficie',
                  )}
                >
                  {f.texto}
                </p>
              )}
              {f.nota && (
                <p className="animar-entrada max-w-[85%] text-sm text-tinta-suave italic">
                  {f.nota}
                </p>
              )}
            </div>
          ))}
        </div>
        {atalhos.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2 border-t border-borda px-4 pt-3"
            aria-label="Respostas rápidas"
          >
            {/* Auditoria de 04/12/2026: a lista já está na mensagem do bot; aqui, só o número. */}
            <span className="text-sm text-tinta-suave">Responder:</span>
            {atalhos.map((a) => (
              <button
                key={a.n}
                type="button"
                onClick={() => enviar(a.n)}
                aria-label={`${a.n}: ${a.rotulo}`}
                title={a.rotulo}
                className="toque grid min-h-9 min-w-9 place-items-center rounded-full border border-borda-forte px-2 text-sm font-semibold tabular-nums hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
              >
                {a.n}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex gap-2 p-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            void enviar(texto);
          }}
        >
          <label htmlFor="sim-texto" className="sr-only">
            Mensagem do cliente
          </label>
          <input
            id="sim-texto"
            value={texto}
            maxLength={500}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder="Mensagem do cliente"
            className="min-h-11 flex-1 rounded-md border border-borda bg-superficie px-3"
          />
          <Botao type="submit" carregando={enviando} aria-label="Enviar">
            <Send aria-hidden className="size-4" />
          </Botao>
        </form>
        {erro && (
          <Aviso tom="erro" className="mx-4 mb-4">
            {erro}
          </Aviso>
        )}
      </div>
    </div>
  );
}

// ─── Conexão ──────────────────────────────────────────────────────────────

const NOME_STATUS: Record<ConexaoBot['status'], string> = {
  conectado: 'Conectado',
  aguardando_qr: 'Esperando o QR Code',
  desconectado: 'Desconectado',
};

/** Passo a passo para ler o QR Code (também serve para reconectar quando cai). */
export function PassosParaConectar() {
  return (
    <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
      <li>No celular da unidade, abra o WhatsApp do número dela.</li>
      <li>
        Toque em <strong>⋮</strong> (Android) ou em <strong>Configurações</strong> (iPhone) e depois
        em <strong>Aparelhos conectados</strong>.
      </li>
      <li>
        Toque em <strong>Conectar um aparelho</strong> e aponte a câmera para o QR Code.
      </li>
    </ol>
  );
}

/** O risco vem antes do QR Code: há relatos de bloqueio só de ler (dono, 14/12/2026; ADR 0006). */
export function RiscoDoNumero() {
  return (
    <Aviso tom="aviso">
      <p className="font-semibold">Antes de conectar: o WhatsApp pode bloquear o número.</p>
      <p className="mt-1">
        A conexão é por QR Code, não pela API oficial, e o WhatsApp não autoriza esse tipo de
        conexão. O Pente Fino toma cuidados que diminuem o risco, mas não acabam com ele.
      </p>
      <ul className="mt-1 list-disc pl-5">
        <li>Não conecte um número que você não pode perder, nem conta com selo verificado.</li>
        <li>Chip recém-comprado corre mais risco: use um número que já tenha algum uso.</li>
        <li>Antes, faça o backup das conversas no celular.</li>
      </ul>
    </Aviso>
  );
}

function Conexao({ e }: { e: EstadoBot }) {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="text-tinta-suave">
        Cada unidade usa um número de WhatsApp próprio
        {e.janelaOficial
          ? ', conectado por QR Code ou pela API oficial da Meta. '
          : ', conectado por QR Code como o WhatsApp Web. Sem custo por mensagem. '}
        O melhor é um número só da unidade; se for o seu pessoal, escolha abaixo a quem o bot
        responde.
      </p>
      <ul className="animar-escalonado flex flex-col gap-3">
        {e.unidades.map((u) => (
          <ConexaoUnidade key={u.id} u={u} podeEditar={e.podeEditar} janela={e.janelaOficial} />
        ))}
      </ul>
      {e.unidades.some((u) => u.conexao?.tipo !== 'oficial') && (
        <Aviso tom="info">
          Para diminuir o risco de bloqueio, o bot espaça as mensagens, respeita um limite por dia e
          nunca manda nada em massa.
        </Aviso>
      )}
      {e.unidades.some((u) => u.instagram) && (
        <p className="text-tinta-suave">
          O bot no Direct do Instagram se liga na aba{' '}
          <Link href="/instagram?aba=conta" className="font-semibold underline underline-offset-4">
            Instagram
          </Link>
          .
        </p>
      )}
    </div>
  );
}

const MOTIVO_PAUSA: Record<string, string> = {
  falhas: 'os envios estavam falhando seguidos',
  saidas: 'muitos clientes responderam SAIR hoje',
};

/**
 * Proteção do número (27/11/2026): quanto de mensagem automática já saiu hoje, o limite (que sobe
 * aos poucos num número novo) e a pausa por sinal de risco. O bot continua respondendo quem escreve.
 */
function ProtecaoDoNumeroBloco({ p, unidadeId }: { p: ProtecaoDoNumero; unidadeId: string }) {
  if (p.pausadoAte)
    return (
      <Aviso tom="aviso">
        <p className="font-semibold">
          Mensagens automáticas pausadas até {formatarDataHora(p.pausadoAte)}
        </p>
        <p className="mt-1">
          Para o WhatsApp não restringir o número:{' '}
          {MOTIVO_PAUSA[p.pausaMotivo ?? ''] ?? 'sinal de risco'}. Lembretes, retorno e aniversário
          voltam sozinhos depois; o bot continua respondendo quem escreve.
        </p>
        <RetomarAutomaticas unidadeId={unidadeId} />
      </Aviso>
    );
  return (
    <p className="text-sm text-tinta-suave">
      Mensagens automáticas hoje:{' '}
      <span className="font-denso tabular-nums text-tinta">
        {p.proativasHoje} de {p.limiteHoje}
      </span>
      .{' '}
      {p.aquecendoAte
        ? `Número novo: o limite sobe aos poucos até ${formatarData(p.aquecendoAte)}, para o WhatsApp não restringir.`
        : 'O que passar do limite sai no dia seguinte, para proteger o número.'}
    </p>
  );
}

/** "Retomar agora": o dono resolveu a causa (chip novo, celular com internet) e conta o que foi. */
function RetomarAutomaticas({ unidadeId }: { unidadeId: string }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const retomar = useAcao(
    () => api(`bot/conexao/${unidadeId}/retomar`, { metodo: 'POST', corpo: { motivo } }),
    [chaveBot],
  );
  if (!aberto)
    return (
      <Botao variante="secundario" className="mt-3" onClick={() => setAberto(true)}>
        Retomar agora
      </Botao>
    );
  return (
    <div className="mt-3 flex flex-col gap-2">
      <Campo
        id={`retomar-${unidadeId}`}
        rotulo="O que foi resolvido?"
        placeholder="Ex.: troquei o chip, o celular estava sem internet"
        maxLength={300}
        value={motivo}
        onChange={(ev) => setMotivo(ev.target.value)}
      />
      {retomar.error && <p className="text-sm text-perigo-texto">{mensagemDe(retomar.error)}</p>}
      <div className="flex flex-wrap gap-2">
        <Botao
          carregando={retomar.isPending}
          disabled={motivo.trim().length < 5}
          onClick={() => retomar.mutate(undefined)}
        >
          Retomar as automáticas
        </Botao>
        <Botao variante="secundario" onClick={() => setAberto(false)}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

/** Quantas vezes o QR que expira sem leitura é renovado sozinho (cada um vale ~1 minuto). */
const RENOVACOES_QR = 4;

function ConexaoUnidade({
  u,
  podeEditar,
  janela,
}: {
  u: UnidadeDoBot;
  podeEditar: boolean;
  janela: JanelaDaMeta | null;
}) {
  const [aberta, setAberta] = useState(
    u.conexao?.status === 'aguardando_qr' || u.conexao?.tipo === 'oficial',
  );
  const [jeito, setJeito] = useState<TipoConexaoWhatsapp>('qr');
  const [confirmar, setConfirmar] = useState(false);
  const consulta = useConexaoBot(u.id, aberta);
  const cliente = useQueryClient();
  const chave = [...chaveBot, 'conexao', u.id];
  const guardar = (c: ConexaoBot) => {
    cliente.setQueryData(chave, c);
    void cliente.invalidateQueries({ predicate: estadoDoBot });
  };
  // Sessão de conexão aberta pelo botão: o QR que expira sem leitura é renovado sozinho (até
  // RENOVACOES_QR vezes) e a tela nunca mostra "caiu" com a data de uma queda antiga.
  const [sessaoQr, setSessaoQr] = useState(u.conexao?.status === 'aguardando_qr');
  const [renovacoes, setRenovacoes] = useState(0);
  const conectar = useMutation<ConexaoBot, Error, { automatico: boolean }>({
    mutationFn: () => api<ConexaoBot>(`bot/conexao/${u.id}`, { metodo: 'POST' }),
    onMutate: (d) => setRenovacoes((n) => (d.automatico ? n + 1 : 0)),
    onSuccess: (c) => {
      setAberta(true);
      setSessaoQr(true);
      guardar(c);
    },
  });
  const gerarQr = () => conectar.mutate({ automatico: false });
  const desconectar = useMutation({
    mutationFn: () => api<ConexaoBot>(`bot/conexao/${u.id}`, { metodo: 'DELETE' }),
    // Quem desconecta encerra a sessão: o QR não se renova sozinho.
    onMutate: () => setSessaoQr(false),
    onSuccess: (c) => {
      setConfirmar(false);
      guardar(c);
    },
  });

  // O que a tela mostra: a consulta ao vivo (aberta) ou o último estado conhecido.
  const c: Pick<ConexaoBot, 'status' | 'numero' | 'caiuEm' | 'tipo'> & Partial<ConexaoBot> =
    consulta.data ??
    (u.conexao
      ? { ...u.conexao }
      : { status: 'desconectado', numero: null, caiuEm: null, tipo: 'qr' });
  const conectado = c.status === 'conectado';
  const oficial = c.tipo === 'oficial';
  /** Ligando pela Meta: o QR Code e os avisos dele saem da frente. */
  const pelaMeta = oficial || (jeito === 'oficial' && janela !== null && podeEditar);
  const emSessao = sessaoQr && !conectado;
  const caiu = !conectado && !!c.caiuEm && !emSessao;
  // Renovou as vezes que dava e ninguém leu: pede para gerar outro com o celular na mão.
  const expirou =
    emSessao && c.status === 'desconectado' && renovacoes >= RENOVACOES_QR && !conectar.isPending;
  // Conectou com o QR na tela: o resto do painel (estado das unidades) se atualiza.
  const status = consulta.data?.status;
  const statusAntes = useRef(status);
  useEffect(() => {
    if (status === 'conectado') void cliente.invalidateQueries({ predicate: estadoDoBot });
    // O QR expirou sem ser lido (o WhatsApp fecha a sessão depois de algumas trocas): gera outro.
    if (
      sessaoQr &&
      statusAntes.current === 'aguardando_qr' &&
      status === 'desconectado' &&
      renovacoes < RENOVACOES_QR
    )
      conectar.mutate({ automatico: true });
    statusAntes.current = status;
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <li className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">{u.nome}</span>
          <span className="text-sm text-tinta-suave tabular-nums">
            {c.numero ? formatarTelefone(c.numero) : 'Nenhum número conectado'}
          </span>
        </span>
        <Ficha
          tom={
            conectado ? 'acao' : caiu ? 'perigo' : c.status === 'aguardando_qr' ? 'aviso' : 'neutro'
          }
        >
          {caiu ? 'Caiu' : NOME_STATUS[c.status]}
        </Ficha>
      </div>

      {/* Testes da conta de QA (05/12/2026): de quando é o estado mostrado. */}
      {c.verificadoEm && !oficial && (
        <p className="-mt-2 text-xs text-tinta-suave">
          Conferido com o WhatsApp às {formatarHora(c.verificadoEm)}
        </p>
      )}

      {conectado && c.ultimaFalha && (
        <Aviso tom="erro">
          <p className="font-semibold">
            As mensagens não estão saindo desde {formatarDataHora(c.ultimaFalha.em)}.
          </p>
          <p className="mt-1">
            {c.ultimaFalha.motivo}
            {!oficial && ' Toque em “Desconectar” e conecte de novo com o QR Code.'}
          </p>
        </Aviso>
      )}

      {caiu && (
        <Aviso tom="erro">
          <p className="font-semibold">
            A conexão caiu em {formatarDataHora(c.caiuEm!)}. O bot não está respondendo.
          </p>
          <p className="mt-1">
            {oficial
              ? 'A Meta encerrou o acesso a este número. Conecte de novo ou volte para o QR Code.'
              : 'Toque em “Reconectar” e leia o QR Code de novo. Se o celular ficou sem internet ou desligado, ligue-o antes.'}
          </p>
        </Aviso>
      )}

      {oficial && c.oficial && (
        <PainelOficial o={c.oficial}>
          {conectado && c.oficial.tela && (
            <p className="text-sm text-tinta-suave">
              Marcar horário numa tela do WhatsApp: {c.oficial.tela.ligada ? 'ligada' : 'desligada'}
              . Fica em{' '}
              <Link
                href="/agendamento?aba=whatsapp"
                className="font-semibold underline underline-offset-4"
              >
                Agendamento online
              </Link>
              , junto com o link.
            </p>
          )}
        </PainelOficial>
      )}

      {conectado && c.protecao && !oficial && (
        <ProtecaoDoNumeroBloco p={c.protecao} unidadeId={u.id} />
      )}

      {!conectado && !oficial && podeEditar && janela && (
        <ComoConectar nome={`jeito-${u.id}`} valor={jeito} onTrocar={setJeito} />
      )}

      {!conectado && podeEditar && !pelaMeta && <RiscoDoNumero />}

      {!conectado && pelaMeta && podeEditar && janela && (
        <ApiOficial
          unidadeId={u.id}
          janela={janela}
          onConectar={(r) => {
            setSessaoQr(false);
            setJeito('qr');
            setAberta(true);
            guardar(r);
          }}
        />
      )}

      {c.status === 'aguardando_qr' && aberta && !pelaMeta && (
        <div className="flex flex-col items-start gap-4 sm:flex-row">
          <div className="grid size-56 shrink-0 place-items-center rounded-md border border-borda bg-white p-2">
            {c.qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL gerada pela API
              <img
                src={c.qr}
                alt={`QR Code para conectar o WhatsApp da ${u.nome}`}
                className="size-full"
              />
            ) : (
              <span className="text-sm text-tinta-suave">Gerando o QR Code…</span>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <PassosParaConectar />
            {renovacoes > 0 && (
              <p role="status" className="text-sm font-semibold">
                O QR Code expirou e já geramos outro. Leia este.
              </p>
            )}
            <p className="text-sm text-tinta-suave">
              O QR Code muda sozinho a cada 20 segundos. Se ninguém ler, geramos outro. Esta tela
              avisa quando conectar.
            </p>
            <p className="text-sm text-tinta-suave">
              Número que acabou de conectar começa com poucas mensagens automáticas por dia e vai
              subindo em duas semanas, para diminuir o risco de bloqueio.
            </p>
            {c.teste && (
              <Ficha tom="aviso">WhatsApp de teste: este QR Code não conecta de verdade</Ficha>
            )}
          </div>
        </div>
      )}

      {conectado && !oficial && conectar.isSuccess && (
        <Aviso tom="sucesso">
          <p className="font-semibold">Conectado! O bot já responde as mensagens deste número.</p>
          <p className="mt-1">
            Número novo começa devagar: nas primeiras duas semanas, as mensagens automáticas
            (lembretes, retorno, aniversário) têm um limite por dia que sobe aos poucos, para o
            WhatsApp não restringir o número. O que passar fica para o dia seguinte; o lembrete do
            horário marcado sempre tem prioridade.
          </p>
        </Aviso>
      )}

      {expirou && (
        <Aviso tom="aviso">
          Ninguém leu o QR Code a tempo. Pegue o celular com o WhatsApp do número e toque em “Gerar
          outro QR Code”.
        </Aviso>
      )}

      {/* Tropeço passageiro com o QR na tela: segue tentando, sem alarme. */}
      {c.erro && c.status === 'aguardando_qr' && emSessao && !conectar.error ? (
        <p role="status" className="text-sm text-tinta-suave">
          O serviço do WhatsApp demorou a responder. Tentando de novo…
        </p>
      ) : (
        (c.erro || conectar.error || desconectar.error) && (
          <Aviso tom="erro">{c.erro ?? mensagemDe(conectar.error ?? desconectar.error)}</Aviso>
        )
      )}

      <div className="flex flex-wrap gap-2">
        {!conectado && !pelaMeta && (
          <Botao carregando={conectar.isPending} onClick={gerarQr}>
            {expirou || c.status === 'aguardando_qr'
              ? 'Gerar outro QR Code'
              : caiu
                ? 'Reconectar'
                : 'Conectar pelo QR Code'}
          </Botao>
        )}
        {conectado && !aberta && !oficial && (
          <Botao variante="secundario" onClick={() => setAberta(true)}>
            Conferir conexão
          </Botao>
        )}
        {(conectado || oficial || c.status === 'aguardando_qr') && (
          <Botao variante="secundario" onClick={() => setConfirmar(true)}>
            {oficial && !conectado ? 'Voltar para o QR Code' : 'Desconectar'}
          </Botao>
        )}
      </div>

      {/* Números a mais (ADR 0042): depois que a unidade tem o principal. */}
<<<<<<< HEAD
      {u.conexao && <OutrosNumeros unidadeId={u.id} podeEditar={podeEditar} janela={janela} />}
=======
      {u.conexao && <OutrosNumeros unidadeId={u.id} podeEditar={podeEditar} />}
>>>>>>> origin/main

      <QuemOBotResponde u={u} podeEditar={podeEditar} />
      {conectado && !oficial && <EtiquetasDoWhatsapp u={u} podeEditar={podeEditar} />}
      <PrivacidadeDasConversas u={u} podeEditar={podeEditar} />

      <ModalConfirmacao
        aberto={confirmar}
        titulo={`Desconectar o WhatsApp da ${u.nome}?`}
        descricao={
          oficial
            ? 'O bot para de responder neste número até alguém conectar de novo. As conversas no celular não são apagadas, e o seu cadastro na Meta continua.'
            : 'O bot para de responder neste número até alguém conectar de novo pelo QR Code. As conversas no celular não são apagadas.'
        }
        textoConfirmar="Desconectar"
        tom="perigo"
        carregando={desconectar.isPending}
        onConfirmar={() => desconectar.mutate()}
        onCancelar={() => setConfirmar(false)}
      />
    </li>
  );
}
