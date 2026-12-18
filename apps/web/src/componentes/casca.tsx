'use client';

import {
  itemDaRota,
  menuDoPlano,
  bolinhaDaRota,
  bolinhasDoMenu,
  type Bolinha,
  menuDaLicenca,
  menuDasFuncoes,
  menuPara,
  planoDosRecursos,
  type AvisoGeral as AvisoGeralTipo,
  type ItemMenu,
  NOME_PLANO,
  RECURSO_DA_TELA,
  RECURSOS,
  FUNCAO_DA_TELA,
  FUNCOES,
  NOME_PRODUTO,
  produtoDaConta,
} from '@pente-fino/shared';
import { BotaoAssistente, PainelAssistente, useAssistenteLigado } from './assistente-painel';
import { BotaoSuporte, PainelSuporte } from './chat-flutuante';
import { ConviteInstalar } from './instalar-app';
import { FaixaImplantacao, useImplantacao } from './implantacao';
import { Botao, cn, EstadoVazio } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronsUpDown,
  Bell,
  CircleSlash,
  CircleUserRound,
  CloudOff,
  LogOut,
  MessageCircleOff,
  MessagesSquare,
  Lock,
  MailCheck,
  Moon,
  Search,
  SunMedium,
  X,
  ArrowLeftRight,
  Plus,
  ChevronDown,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { api } from '@/lib/api';
import { useNomePapel } from '@/lib/vocabulario';
import { useAvisos, useBot, useConversas, useSituacaoConta } from '@/lib/consultas';
import { notificar, tocarAviso, usePreferenciasAvisos } from '@/lib/avisos';
import { FaixaAvisoGeral } from './faixa-aviso-geral';
import { usePushAparelho } from './notificacoes-aparelho';
import { useFilaOffline } from '@/lib/fila';
import {
  aoTrocarNegocioEmOutraAba,
  escolherUnidade,
  lerUnidade,
  papeisAtivos,
  resolverUnidade,
  useUnidadeGuardada,
  useUnidades,
  useUsuario,
  trocarDeNegocio,
} from '@/lib/sessao';
import { useTema } from '@/lib/tema';
import { Contexto, nomeDaUnidade, useApp, type ContextoApp } from './contexto-app';
import { ICONES_BOLINHA, ICONES_MENU } from './icones-menu';
import { MarcaDoNegocio } from './marca';
import { ConhecerBasico } from './telas/conhecer-basico';
import { CHAVE_TROCANDO, TelaCarregando } from './tela-carregando';
import { ConteudoPainelAvisos } from './telas/avisos';
import { abrirBusca, BuscaGlobal } from './busca-global';

/** Telas que qualquer papel abre, mesmo fora do menu. */
const LIVRES = ['/app', '/unidade', '/perfil', '/perfil/google', '/conhecer'];

/** Admin F5: a equipe do Pente Fino está vendo o painel com a permissão do dono, só para ler. */
function FaixaSuporte({ nome, ate }: { nome: string; ate: string }) {
  const hora = new Date(ate).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
  return (
    <div
      role="status"
      className="border-b border-modulo/50 bg-modulo/15 px-4 py-2 text-sm font-medium text-tinta"
    >
      Modo suporte: {nome}, do Pente Fino, está vendo o painel com a permissão do dono. Só leitura,
      até {hora}. Telefones de clientes e conversas do bot ficam escondidos.
    </div>
  );
}

/**
 * Quem tem mais de um negócio no mesmo login (sugestão aprovada em 27/11/2026): o nome do negócio
 * atual sempre à vista, para ninguém lançar uma comanda no negócio errado.
 */
function FaixaNegocio({ nome }: { nome: string }) {
  return (
    <div className="border-b border-borda bg-superficie-2 px-4 py-1.5 text-sm text-tinta-suave">
      Você está em <span className="font-semibold text-tinta">{nome}</span>. Para trocar de negócio,
      use o menu.
    </div>
  );
}

export function Casca({ children }: { children: ReactNode }) {
  const usuario = useUsuario();
  const unidades = useUnidades(usuario.isSuccess);
  const guardada = useUnidadeGuardada();
  const pathname = usePathname();
  const router = useRouter();
  // Plano Agenda: o menu esconde o que vem do Básico em diante (comanda, caixa, resultados...).
  const situacao = useSituacaoConta(usuario.isSuccess).data;
  // Link com ?unidade= (um aviso, por exemplo): abre naquela unidade, se a pessoa tem acesso a
  // ela (a lista vem da API, que confere de novo cada consulta). Depois sai do endereço, para não
  // desfazer uma troca de unidade feita à mão (revisão de 16/11/2026).
  useEffect(() => {
    if (!unidades.data) return;
    const url = new URL(window.location.href);
    const pedida = url.searchParams.get('unidade');
    if (!pedida) return;
    if (unidades.data.some((u) => u.id === pedida) && pedida !== lerUnidade())
      escolherUnidade(pedida);
    url.searchParams.delete('unidade');
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [pathname, unidades.data]);

  // Negócio trocado em outra aba: esta recarrega já no negócio da sessão.
  const contaDaSessao = usuario.data?.contaId;
  useEffect(() => {
    if (!contaDaSessao) return;
    return aoTrocarNegocioEmOutraAba(contaDaSessao, () => window.location.reload());
  }, [contaDaSessao]);

  const contexto = useMemo<ContextoApp | null>(() => {
    if (!usuario.data || !unidades.data) return null;
    const ativa = resolverUnidade(usuario.data, unidades.data, guardada);
    if (ativa === null) return null;
    const papeis = papeisAtivos(usuario.data, ativa);
    const naConta = usuario.data.papeis.some((p) => p.unidadeId === null);
    // Licença (ADR 0015): o que ela não traz nem aparece com cadeado (Atendimento é o bot).
    // Funções da conta (pacotes...): desligada, a tela nem aparece.
    const completo = menuDasFuncoes(
      menuDaLicenca(
        menuPara(papeis, { atendeConversas: usuario.data.atendeConversas }),
        usuario.data.licenca,
        {
          agenda: usuario.data.agenda ?? true,
          funcoes: usuario.data.funcoes ?? [],
        },
      ),
      usuario.data.funcoes ?? [],
    );
    // Plano Agenda: o que vem do Básico sai do menu; dono e gestor veem com cadeado.
    const menu = situacao
      ? menuDoPlano(
          completo,
          planoDosRecursos(situacao.plano, situacao.experimentaAte, new Date()),
          situacao.automacoes,
          {
            conectado: situacao.instagram,
            directEm: situacao.directEm,
            gestao: papeis.some((p) => p === 'dono' || p === 'gestor'),
          },
        )
      : completo;
    const gestao = papeis.some((p) => p === 'dono' || p === 'gestor');
    return {
      usuario: usuario.data,
      unidades: unidades.data,
      unidadeAtiva: ativa,
      papeis,
      menu,
      bloqueados: gestao ? completo.filter((i) => !menu.includes(i)) : [],
      podeTrocarUnidade: unidades.data.length + (naConta ? 1 : 0) > 1,
    };
  }, [usuario.data, unidades.data, guardada, situacao]);

  const precisaEscolher = !!usuario.data && !!unidades.data && contexto === null;
  useEffect(() => {
    if (precisaEscolher && pathname !== '/unidade') router.replace('/unidade');
  }, [precisaEscolher, pathname, router]);

  if (usuario.isError || unidades.isError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <EstadoVazio
          icone={CloudOff}
          titulo="Não deu para carregar"
          texto="O servidor não respondeu. Confira a internet e tente de novo."
          acao={<Botao onClick={() => window.location.reload()}>Tentar de novo</Botao>}
        />
      </div>
    );
  }

  if (precisaEscolher && pathname === '/unidade' && usuario.data && unidades.data) {
    // Escolha de unidade sem casca: ainda não há menu.
    return (
      <Contexto
        value={{
          usuario: usuario.data,
          unidades: unidades.data,
          unidadeAtiva: '',
          papeis: [],
          menu: [],
          podeTrocarUnidade: true,
        }}
      >
        <main className="mx-auto max-w-lg px-[max(1rem,env(safe-area-inset-left))] py-10">
          {children}
        </main>
      </Contexto>
    );
  }

  if (!contexto) return <TelaCarregando />;

  // A troca de negócio terminou: o nome guardado para a tela de carregamento sai.
  try {
    sessionStorage.removeItem(CHAVE_TROCANDO);
  } catch {
    // Sem armazenamento: nada a limpar.
  }
  const item = itemDaRota(pathname);
  const semAcesso =
    !!item && !LIVRES.includes(pathname) && !contexto.menu.some((i) => i.id === item.id);

  return (
    <Contexto value={contexto}>
      <div data-segmento={contexto.usuario.segmento} className="min-h-dvh">
        <TopoComputador />
        <div className="flex min-w-0 flex-col">
          <BarraTopo />
          {usuario.data?.modoSuporte && <FaixaSuporte {...usuario.data.modoSuporte} />}
          {!!usuario.data?.outrasContas?.length && <FaixaNegocio nome={usuario.data.nomeConta} />}
          <AvisoConexao />
          <AvisoGeral />
          {/* Modo implantação: o próximo passo em toda tela até o negócio estar pronto. */}
          <FaixaImplantacao />
          <AvisoMenuNovo />
          <AvisoConfirmarEmail />
          <AvisoAssinatura />
          <AvisoWhatsapp />
          {/* Fase 2 (I2): o convite fica na tela de entrada e no Perfil, não em todas as telas. */}
          {(pathname === contexto.menu[0]?.rota || pathname === '/perfil') && <ConviteInstalar />}
          {/* As conversas do bot ficam fechadas no modo suporte (admin F5). */}
          {!usuario.data?.modoSuporte && <AvisoConversas />}
          <main
            id="conteudo"
            className="mx-auto w-full max-w-6xl flex-1 px-[max(1rem,env(safe-area-inset-left))] pt-6 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-8 lg:pb-12"
          >
            {semAcesso && item.id === 'comandas' ? (
              <Suspense fallback={null}>
                <SemComandas bloqueada={!!contexto.bloqueados?.some((i) => i.id === item.id)} />
              </Suspense>
            ) : semAcesso ? (
              contexto.bloqueados?.some((i) => i.id === item.id) ? (
                <ConhecerBasico tela={item.id} />
              ) : (
                <SemAcesso tela={item.id} />
              )
            ) : (
              children
            )}
          </main>
        </div>
        <MenuInferior />
      </div>
      <BuscaGlobal />
      {/* Admin F6: o painel do chat com o suporte (no modo suporte, a equipe já está na conta). */}
      {!usuario.data?.modoSuporte && <PainelSuporte />}
      {/* IA5: perguntar sobre os números; só existe com o assistente do painel ligado. */}
      <PainelAssistente />
      <PainelAvisos />
    </Contexto>
  );
}

/** Em que plano está uma tela bloqueada (o que não está no mapa é do Básico). */
const planoDaTela = (id: string) => {
  const r = RECURSO_DA_TELA[id as keyof typeof RECURSO_DA_TELA];
  return r ? RECURSOS[r].desde : 'basico';
};

/**
 * Sem a tela Comandas (Plano Agenda, Bot com a Agenda), o link de uma comanda abre o horário na
 * Agenda (balcão) ou em Hoje (quem atende): Clientes, busca e link guardado.
 */
function SemComandas({ bloqueada }: { bloqueada: boolean }) {
  const { menu } = useApp();
  const router = useRouter();
  const id = useSearchParams().get('id');
  const rota = menu.find((i) => i.id === 'agenda' || i.id === 'hoje')?.rota;
  const destino = id && rota ? `${rota}?horario=${encodeURIComponent(id)}` : null;
  useEffect(() => {
    if (destino) router.replace(destino);
  }, [destino, router]);
  if (destino) return null;
  return bloqueada ? <ConhecerBasico tela="comandas" /> : <SemAcesso tela="comandas" />;
}

function SemAcesso({ tela }: { tela: ItemMenu['id'] }) {
  const { menu, papeis, usuario } = useApp();
  const funcao = FUNCAO_DA_TELA[tela];
  // Função desligada não é falta de acesso: o dono descobre onde liga (I2).
  if (
    funcao &&
    papeis.includes('dono') &&
    usuario.licenca !== 'atendimento' &&
    !(usuario.funcoes ?? []).includes(funcao)
  )
    return (
      <EstadoVazio
        icone={CircleSlash}
        titulo="Esta função está desligada"
        texto={`“${FUNCOES[funcao]}” vem desligada. Ligue em Configurações, no bloco Funções, e a tela aparece no menu.`}
        acao={
          <Link
            href="/configuracoes"
            className="font-semibold text-tinta underline underline-offset-4 hover:decoration-modulo"
          >
            Abrir Configurações
          </Link>
        }
      />
    );
  return (
    <EstadoVazio
      icone={CircleSlash}
      titulo="Esta tela não faz parte do seu acesso"
      texto="O menu mostra tudo o que o seu papel usa nesta unidade. Se precisar desta tela, fale com o dono da conta."
      acao={
        menu[0] && (
          <Link
            href={menu[0].rota}
            className="font-semibold text-tinta underline underline-offset-4 hover:decoration-modulo"
          >
            Ir para {menu[0].rotulo}
          </Link>
        )
      }
    />
  );
}

function ativo(pathname: string, item: ItemMenu) {
  return pathname === item.rota || pathname.startsWith(`${item.rota}/`);
}

// ─── Computador: menu lateral ─────────────────────────────────────────────

/** "Dia a dia" → "dia-a-dia": id válido para aria-labelledby (sem espaço nem acento). */

/**
 * Computador em abas no topo (pedido do dono em 04/12/2026: "não notei mudança para o cliente
 * entender"; escolheu as abas): os mesmos grupos do celular viram abas grandes e as telas do grupo
 * aparecem logo abaixo. Grupo de uma tela só é o próprio link. A troca de negócio fica no nome do
 * negócio (antes, "Seus outros negócios" ocupava a barra lateral).
 */
const semInscricao = () => () => {};

function TopoComputador() {
  const c = useApp();
  const pathname = usePathname();
  const esperando = useEsperandoAtendente();
  const { bolinhas, fixos } = bolinhasDoMenu(c.menu, c.papeis);
  const atual = bolinhaDaRota(bolinhas, pathname);
  const bloqueados = c.bloqueados ?? [];
  // "Em outros planos" é a última aba, aberta quando a tela é uma das bloqueadas.
  const naBloqueada =
    pathname.startsWith('/conhecer') || bloqueados.some((i) => ativo(pathname, i));
  const [verBloqueados, setVerBloqueados] = useState(false);
  const abaBloqueados = naBloqueada || verBloqueados;
  // /conhecer?tela=metas: a tela apresentada. Lida do endereço no navegador (sem Suspense na
  // casca) e atualizada no clique, já que trocar só o ?tela= não muda o pathname.
  const telaDoEndereco = useSyncExternalStore(
    semInscricao,
    () => new URLSearchParams(window.location.search).get('tela'),
    () => null,
  );
  const [telaClicada, setTelaClicada] = useState<string | null>(null);
  const telaApresentada = pathname.startsWith('/conhecer') ? (telaClicada ?? telaDoEndereco) : null;
  const linkTela = (item: ItemMenu, dataMenu = true) => {
    const Icone = ICONES_MENU[item.id];
    const ativoAqui = ativo(pathname, item);
    return (
      <Link
        href={item.rota}
        {...(dataMenu ? { 'data-menu': item.id } : {})}
        aria-current={ativoAqui ? 'page' : undefined}
        className={cn(
          'menu-item relative flex min-h-11 items-center gap-2 px-3 text-[0.95rem] font-medium whitespace-nowrap transition-colors',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
          !ativoAqui && 'text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
        )}
      >
        <Icone aria-hidden className="menu-icone size-[1.125rem]" strokeWidth={1.75} />
        {item.rotulo}
        <Contador n={esperandoNaTela(esperando, item.id)} />
      </Link>
    );
  };
  const classeAba = (marcada: boolean) =>
    cn(
      'menu-aba flex min-h-12 items-center gap-2.5 rounded-lg px-4 text-base font-semibold whitespace-nowrap',
      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
      marcada ? 'text-tinta' : 'text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
    );
  return (
    <header className="menu-topo relative z-30 hidden border-b border-borda lg:block">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-6">
        <TrocaDeNegocio />
        <SeletorUnidade compacto />
        <button
          type="button"
          onClick={abrirBusca}
          aria-keyshortcuts="Control+K Meta+K"
          className="ml-auto flex min-h-11 w-full max-w-sm items-center gap-3 rounded-md border border-borda bg-fundo px-3 text-[0.95rem] text-tinta-suave hover:border-borda-forte hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
        >
          <Search aria-hidden className="size-5" strokeWidth={1.75} />
          Procurar
          <kbd className="ml-auto rounded border border-borda px-1.5 font-sans text-xs text-tinta-fraca">
            Ctrl K
          </kbd>
        </button>
        <div className="flex shrink-0 items-center">
          <BotaoAssistente className={CLASSE_BOTAO_TOPO} />
          <BotaoSuporteDoPainel />
          <BotaoAvisos className="relative grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco" />
          <MenuDaConta fixos={fixos} />
        </div>
      </div>
      <nav aria-label="Menu principal" className="mx-auto max-w-7xl px-6">
        <ul className="flex flex-wrap items-center gap-1 pb-2" aria-label="Grupos">
          {bolinhas.map((b) => {
            const Icone = ICONES_BOLINHA[b.id];
            const marcada = !abaBloqueados && atual?.id === b.id;
            const temConversas = b.itens.some((i) => i.id === 'conversas' || i.id === 'instagram');
            const primeiro = b.itens[0]!;
            return (
              <li key={b.id}>
                <Link
                  href={primeiro.rota}
                  {...(b.itens.length === 1 ? { 'data-menu': primeiro.id } : {})}
                  data-bolinha-topo={b.id}
                  aria-current={marcada ? 'true' : undefined}
                  onClick={() => {
                    setVerBloqueados(false);
                    setTelaClicada(null);
                  }}
                  className={classeAba(marcada)}
                >
                  <span
                    className={cn(
                      'relative grid h-8 w-10 place-items-center rounded-full',
                      marcada && 'bg-modulo text-sobre-modulo',
                    )}
                  >
                    <Icone aria-hidden className="size-5" strokeWidth={marcada ? 2 : 1.75} />
                    {temConversas && (
                      <Contador n={esperando.total} className="absolute -top-1.5 -right-1.5" />
                    )}
                  </span>
                  {b.rotulo}
                </Link>
              </li>
            );
          })}
          {bloqueados.length > 0 && (
            <li className="ml-auto">
              <button
                type="button"
                aria-expanded={abaBloqueados}
                aria-controls="menu-no-basico"
                onClick={() => setVerBloqueados((v) => !v)}
                className={classeAba(abaBloqueados)}
              >
                <Lock aria-hidden className="size-4" />
                Em outros planos
              </button>
            </li>
          )}
        </ul>
        {/* As telas do grupo da tela atual (as dos outros grupos ficam escondidas). */}
        {bolinhas
          .filter((b) => b.itens.length > 1)
          .map((b) => (
            <ul
              key={b.id}
              aria-label={b.rotulo}
              hidden={abaBloqueados || atual?.id !== b.id}
              className="-mx-1 flex gap-1 overflow-x-auto border-t border-borda py-2"
            >
              {b.itens.map((item) => (
                <li key={item.id}>{linkTela(item)}</li>
              ))}
            </ul>
          ))}
        {bloqueados.length > 0 && (
          <ul
            id="menu-no-basico"
            aria-label="Em outros planos"
            hidden={!abaBloqueados}
            className="-mx-1 flex gap-1 overflow-x-auto border-t border-borda py-2"
          >
            {/* Testes da conta de QA (05/12/2026): abrir uma tela de outro plano pelo endereço trocava
                o menu sem dizer por quê. A faixa diz o que é e marca a tela aberta. */}
            <li className="flex min-h-11 items-center px-3 text-sm text-tinta-suave">
              Apresentação das telas que vêm em outros planos:
            </li>
            {bloqueados.map((item) => {
              const Icone = ICONES_MENU[item.id];
              const aberta = ativo(pathname, item) || telaApresentada === item.id;
              return (
                <li key={item.id}>
                  <Link
                    href={`/conhecer?tela=${item.id}`}
                    aria-current={aberta ? 'page' : undefined}
                    onClick={() => setTelaClicada(item.id)}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-md px-3 text-[0.95rem] font-medium whitespace-nowrap hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
                      aberta ? 'bg-superficie-2 text-tinta' : 'text-tinta-fraca',
                    )}
                  >
                    <Icone aria-hidden className="size-[1.125rem]" strokeWidth={1.75} />
                    {item.rotulo}
                    <Lock
                      aria-label={`no plano ${NOME_PLANO[planoDaTela(item.id)]}`}
                      className="size-3.5"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </header>
  );
}

/**
 * O nome do negócio abre a troca (pedido do dono em 04/12/2026: "a aba seus outros negócios
 * atrapalha no desktop"): os outros negócios do mesmo login e "Abrir outro negócio".
 */
function TrocaDeNegocio() {
  const c = useApp();
  const dono = c.papeis.includes('dono');
  const temOutros = !!c.usuario.outrasContas?.length;
  const marca = <MarcaDoNegocio nome={c.usuario.nomeConta} logoUrl={c.usuario.logoConta} />;
  if (!temOutros && !dono)
    return (
      <Link
        href="/app"
        title={c.usuario.nomeConta}
        className="flex max-w-60 min-w-0 rounded-md px-1 focus-visible:outline-2 focus-visible:outline-foco"
      >
        {marca}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        popoverTarget="troca-negocio"
        title={`${c.usuario.nomeConta}: trocar de negócio`}
        className="flex max-w-64 min-w-0 items-center gap-1 rounded-md px-1 py-1 hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
      >
        {marca}
        <span className="sr-only"> (trocar de negócio)</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-tinta-suave" />
      </button>
      <div
        id="troca-negocio"
        popover="auto"
        className="fixed top-16 left-6 m-0 w-80 rounded-lg border border-borda bg-superficie p-2 text-tinta shadow-xl"
      >
        <OutrosNegocios
          aoTrocar={() => document.getElementById('troca-negocio')?.hidePopover?.()}
        />
      </div>
    </>
  );
}

/** Conta no computador: perfil, tema, ajuda e sair, num menu que abre no nome. */
function MenuDaConta({ fixos }: { fixos: ItemMenu[] }) {
  const c = useApp();
  const nomePapel = useNomePapel();
  const { sair, saindo } = useSair();
  const [tema, definirTema] = useTema();
  const claro = tema === 'claro';
  const fechar = () => document.getElementById('menu-conta')?.hidePopover?.();
  const classe =
    'flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left font-medium hover:bg-superficie-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco';
  return (
    <>
      <button
        type="button"
        popoverTarget="menu-conta"
        className="ml-1 flex min-h-11 items-center gap-2 rounded-md px-2 text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
      >
        <CircleUserRound aria-hidden className="size-5" strokeWidth={1.75} />
        <span className="max-w-36 truncate font-semibold text-tinta">
          {c.usuario.nome.split(' ')[0]}
        </span>
        <span className="sr-only"> (sua conta)</span>
        <ChevronDown aria-hidden className="size-4" />
      </button>
      <div
        id="menu-conta"
        popover="auto"
        className="fixed top-16 right-6 left-auto m-0 w-72 rounded-lg border border-borda bg-superficie p-2 text-tinta shadow-xl"
      >
        <div className="border-b border-borda px-3 pt-1 pb-2">
          <p className="truncate font-semibold">{c.usuario.nome}</p>
          <p className="truncate text-sm text-tinta-suave">
            {c.papeis.map((p) => nomePapel(p)).join(' · ')}
          </p>
        </div>
        <ul className="flex flex-col py-1">
          <li>
            <Link href="/perfil" onClick={fechar} className={classe}>
              <CircleUserRound aria-hidden className="size-5" strokeWidth={1.75} />
              Meu perfil
            </Link>
          </li>
          {fixos.map((item) => {
            const Icone = ICONES_MENU[item.id];
            return (
              <li key={item.id}>
                <Link href={item.rota} data-menu={item.id} onClick={fechar} className={classe}>
                  <Icone aria-hidden className="size-5" strokeWidth={1.75} />
                  {item.rotulo}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => definirTema(claro ? 'escuro' : 'claro')}
              className={classe}
            >
              {claro ? (
                <Moon aria-hidden className="size-5" strokeWidth={1.75} />
              ) : (
                <SunMedium aria-hidden className="size-5" strokeWidth={1.75} />
              )}
              {claro ? 'Usar tema escuro' : 'Usar tema claro'}
            </button>
          </li>
          <li>
            <button type="button" onClick={sair} disabled={saindo} className={classe}>
              <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
              Sair
            </button>
          </li>
        </ul>
      </div>
    </>
  );
}

function SeletorUnidade({ compacto = false }: { compacto?: boolean }) {
  const c = useApp();
  const nome = nomeDaUnidade(c);
  const conteudo = (
    <>
      <span className="flex min-w-0 flex-col items-start">
        {!compacto && (
          <span className="text-xs font-semibold uppercase tracking-wider text-tinta-fraca">
            Unidade
          </span>
        )}
        <span className="max-w-full truncate font-semibold text-tinta">{nome}</span>
      </span>
      {c.podeTrocarUnidade && (
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-tinta-suave" />
      )}
    </>
  );
  const classe = cn(
    'flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md text-left',
    compacto ? 'px-2 text-sm' : 'border border-borda bg-fundo px-3 py-1.5',
  );
  if (!c.podeTrocarUnidade) return <div className={classe}>{conteudo}</div>;
  return (
    <Link
      href="/unidade"
      className={cn(
        classe,
        'hover:border-borda-forte focus-visible:outline-2 focus-visible:outline-foco',
      )}
    >
      {conteudo}
      <span className="sr-only"> (trocar unidade)</span>
    </Link>
  );
}

/**
 * Duas contas, um login (ADR 0015): os outros negócios do mesmo e-mail, para trocar sem digitar a
 * senha, e "Abrir outro negócio" para o dono (20% de desconto na segunda conta).
 */
function OutrosNegocios({ aoTrocar }: { aoTrocar?: () => void }) {
  const c = useApp();
  const [trocando, setTrocando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const dono = c.papeis.includes('dono');
  const outras = c.usuario.outrasContas ?? [];
  if (!outras.length && !dono) return null;
  const trocar = async (contaId: string) => {
    setErro(null);
    setTrocando(contaId);
    try {
      aoTrocar?.();
      try {
        sessionStorage.setItem(
          CHAVE_TROCANDO,
          outras.find((o) => o.contaId === contaId)?.nome ?? 'o negócio',
        );
      } catch {
        // Sem armazenamento: a tela de carregamento diz só "Abrindo o seu painel".
      }
      await trocarDeNegocio(contaId);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível trocar agora.');
      setTrocando(null);
    }
  };
  return (
    <div className="flex flex-col gap-1 border-t border-borda py-2">
      {outras.length > 0 && (
        <p className="px-3 text-xs font-semibold text-tinta-suave">Seus outros negócios</p>
      )}
      {outras.map((o) => (
        <Botao
          key={o.contaId}
          variante="fantasma"
          className="min-h-11 justify-start gap-3 px-3 font-medium"
          carregando={trocando === o.contaId}
          onClick={() => trocar(o.contaId)}
        >
          {trocando !== o.contaId && (
            <ArrowLeftRight aria-hidden className="size-5 text-tinta-suave" strokeWidth={1.75} />
          )}
          <span className="flex min-w-0 flex-col items-start">
            <span className="max-w-full truncate">Trocar para {o.nome}</span>
            {o.segmento && (
              <span className="max-w-full truncate text-xs font-normal text-tinta-suave">
                {NOME_PRODUTO[produtoDaConta(o.licenca, o.segmento)]}
                {o.plano && o.licenca !== 'atendimento' ? ` · ${NOME_PLANO[o.plano]}` : ''}
              </span>
            )}
          </span>
        </Botao>
      ))}
      {dono && (
        <Link
          href="/outro-negocio"
          onClick={aoTrocar}
          className="flex min-h-11 items-center gap-3 rounded-md px-3 font-medium text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
        >
          <Plus aria-hidden className="size-5" strokeWidth={1.75} />
          Abrir outro negócio
        </Link>
      )}
      {erro && <p className="px-3 text-sm text-perigo-texto">{erro}</p>}
    </div>
  );
}

function useSair() {
  const cliente = useQueryClient();
  const [saindo, setSaindo] = useState(false);
  return {
    saindo,
    sair: async () => {
      setSaindo(true);
      await api('auth/sair', { corpo: {} }).catch(() => undefined);
      cliente.clear();
      // Telas guardadas para abrir sem internet ficam para a próxima pessoa: apaga.
      if ('caches' in window)
        await caches
          .keys()
          .then((chaves) => Promise.all(chaves.map((c) => caches.delete(c))))
          .catch(() => undefined);
      // Recarga completa de propósito: nada da sessão anterior fica na memória da página.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/entrar');
    },
  };
}

function BotaoTema() {
  const [tema, definir] = useTema();
  const claro = tema === 'claro';
  return (
    <Botao
      variante="fantasma"
      className="min-h-12 justify-start gap-3 px-3 font-medium"
      aria-pressed={claro}
      onClick={() => definir(claro ? 'escuro' : 'claro')}
    >
      {claro ? (
        <Moon aria-hidden className="size-5" strokeWidth={1.75} />
      ) : (
        <SunMedium aria-hidden className="size-5" strokeWidth={1.75} />
      )}
      {claro ? 'Usar tema escuro' : 'Usar tema claro'}
    </Botao>
  );
}

/** Sino da central de avisos, com quantos ainda não foram lidos. */
function BotaoAvisos({ className }: { className: string }) {
  const n = useAvisos().data?.naoLidos ?? 0;
  const push = usePushAparelho();
  const rotulo = n > 0 ? `Avisos: ${n} não ${n === 1 ? 'lido' : 'lidos'}` : 'Avisos';
  return (
    <button
      type="button"
      popoverTarget={ID_PAINEL_AVISOS}
      title={rotulo}
      className={cn(className, 'relative')}
      // No primeiro toque no sino, o navegador pergunta se pode mandar notificações (precisa
      // ser num clique). Depois disso, o convite fica no painel de Avisos e no Perfil.
      onClick={() => {
        if (push.podePerguntar && !push.jaPerguntou()) void push.ligar();
      }}
    >
      <Bell aria-hidden className="size-5" strokeWidth={1.75} />
      <span className="sr-only">{rotulo}</span>
      {n > 0 && (
        <span
          aria-hidden
          className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-aviso px-1 text-[0.625rem] font-bold text-fundo tabular-nums"
        >
          {n > 9 ? '9+' : n}
        </span>
      )}
    </button>
  );
}

const ID_PAINEL_AVISOS = 'painel-avisos';

/** Os avisos num painel por cima da tela, como o chat do suporte (pedido do dono em 04/12/2026). */
function PainelAvisos() {
  const [aberto, setAberto] = useState(false);
  const fechar = () => document.getElementById(ID_PAINEL_AVISOS)?.hidePopover?.();
  return (
    <div
      id={ID_PAINEL_AVISOS}
      popover="auto"
      role="dialog"
      aria-labelledby="titulo-painel-avisos"
      onToggle={(e) => setAberto((e as unknown as ToggleEvent).newState === 'open')}
      className="fixed inset-auto top-[calc(4rem+env(safe-area-inset-top))] right-2 m-0 max-h-[min(40rem,calc(100dvh-6rem))] w-[min(26rem,calc(100vw-1rem))] overflow-y-auto rounded-lg border border-borda bg-superficie p-4 text-tinta shadow-2xl lg:right-6"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 id="titulo-painel-avisos" className="text-lg font-semibold">
          Avisos
        </h2>
        <button
          type="button"
          popoverTarget={ID_PAINEL_AVISOS}
          popoverTargetAction="hide"
          aria-label="Fechar os avisos"
          className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {aberto && <ConteudoPainelAvisos onFechar={fechar} />}
    </div>
  );
}

// ─── Celular e tablet: barra no topo e menu inferior ──────────────────────

function BarraTopo() {
  const c = useApp();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-borda bg-fundo/95 pt-[env(safe-area-inset-top)] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] backdrop-blur lg:hidden">
      <Link href="/app" className="flex min-w-10 flex-1 py-2">
        <MarcaDoNegocio nome={c.usuario.nomeConta} logoUrl={c.usuario.logoConta} compacta />
      </Link>
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          onClick={abrirBusca}
          aria-label="Procurar"
          className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
        >
          <Search aria-hidden className="size-5" />
        </button>
        <BotaoAssistente className={CLASSE_BOTAO_TOPO} />
        <BotaoSuporteDoPainel />
        <BotaoAvisos className="relative grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco" />
        <SeletorUnidade compacto />
        <BotaoConta />
      </div>
    </header>
  );
}

/**
 * Celular (Fase 2): uma bolinha por grupo na barra de baixo. A bolinha com uma tela só vai
 * direto; as outras abrem a folha com as telas dela (no máximo 2 toques até qualquer tela).
 */
function MenuInferior() {
  const c = useApp();
  const pathname = usePathname();
  const esperando = useEsperandoAtendente();
  const { bolinhas } = bolinhasDoMenu(c.menu, c.papeis);
  const [aberta, setAberta] = useState<Bolinha | null>(null);
  const atual = bolinhaDaRota(bolinhas, pathname);

  const classeItem = (marcada: boolean) =>
    cn(
      'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-[0.72rem] font-semibold leading-tight',
      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
      marcada ? 'text-tinta' : 'text-tinta-suave',
    );

  return (
    <>
      <nav
        aria-label="Menu rápido"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-superficie/95 pr-[max(0.25rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] pl-[max(0.25rem,env(safe-area-inset-left))] backdrop-blur lg:hidden"
      >
        <ul className="flex">
          {bolinhas.map((b) => {
            const Icone = ICONES_BOLINHA[b.id];
            const marcada = atual?.id === b.id;
            const temConversas = b.itens.some((i) => i.id === 'conversas' || i.id === 'instagram');
            const conteudo = (
              <>
                <span
                  className={cn(
                    'relative grid h-7 w-12 place-items-center rounded-full',
                    marcada && 'bg-modulo text-sobre-modulo',
                  )}
                >
                  <Icone aria-hidden className="size-5" strokeWidth={marcada ? 2 : 1.75} />
                  {temConversas && (
                    <Contador n={esperando.total} className="absolute -top-1 -right-0.5" />
                  )}
                </span>
                <span className="max-w-full truncate">{b.rotulo}</span>
              </>
            );
            return (
              <li key={b.id} className="flex flex-1">
                {b.itens.length === 1 ? (
                  <Link
                    href={b.itens[0]!.rota}
                    data-menu={b.itens[0]!.id}
                    aria-current={marcada ? 'page' : undefined}
                    className={classeItem(marcada)}
                  >
                    {conteudo}
                  </Link>
                ) : (
                  <button
                    type="button"
                    data-bolinha={b.id}
                    data-rotulo={b.rotulo}
                    aria-haspopup="dialog"
                    aria-expanded={aberta?.id === b.id}
                    onClick={() => setAberta(b)}
                    className={classeItem(marcada)}
                  >
                    {conteudo}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <FolhaBolinha bolinha={aberta} esperando={esperando} onFechar={() => setAberta(null)} />
    </>
  );
}

/** As telas de uma bolinha, numa folha que sobe de baixo. */
function FolhaBolinha({
  bolinha,
  esperando,
  onFechar,
}: {
  bolinha: Bolinha | null;
  esperando: { conversas: number; instagram: number };
  onFechar: () => void;
}) {
  const pathname = usePathname();
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (bolinha && !d.open) d.showModal?.();
    if (!bolinha && d.open) d.close();
  }, [bolinha]);
  return (
    <dialog
      ref={dialogo}
      aria-label={bolinha?.rotulo ?? 'Menu'}
      onClose={onFechar}
      onClick={(e) => e.target === e.currentTarget && onFechar()}
      className="mt-auto mb-0 w-full max-w-none rounded-t-xl border-t border-borda bg-superficie p-0 text-tinta backdrop:bg-black/60 lg:hidden"
    >
      {bolinha && (
        <div className="flex flex-col gap-2 px-[max(1rem,env(safe-area-inset-left))] pt-3 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <p className="text-lg font-semibold">{bolinha.rotulo}</p>
            <Botao variante="fantasma" aria-label="Fechar" onClick={onFechar} className="px-3">
              <X aria-hidden className="size-5" />
            </Botao>
          </div>
          <ul className="flex flex-col">
            {bolinha.itens.map((item) => {
              const Icone = ICONES_MENU[item.id];
              const atual = ativo(pathname, item);
              return (
                <li key={item.id}>
                  <Link
                    href={item.rota}
                    data-menu={item.id}
                    onClick={onFechar}
                    aria-current={atual ? 'page' : undefined}
                    className={cn(
                      // A mesma forma e cor do menu lateral (tipo de negócio, globals.css).
                      'menu-item flex min-h-12 items-center gap-3 px-3 font-medium text-tinta focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
                      !atual && 'hover:bg-superficie-2',
                    )}
                  >
                    <Icone
                      aria-hidden
                      className={cn('menu-icone size-5', !atual && 'text-tinta-suave')}
                      strokeWidth={1.75}
                    />
                    {item.rotulo}
                    <Contador n={esperandoNaTela(esperando, item.id)} className="ml-auto" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </dialog>
  );
}

/** Celular: a conta (perfil, ajuda, outros negócios, tema e sair), pelo botão do topo. */
function BotaoConta() {
  const c = useApp();
  const [aberta, setAberta] = useState(false);
  const { fixos } = bolinhasDoMenu(c.menu, c.papeis);
  return (
    <>
      <button
        type="button"
        aria-label="Sua conta"
        aria-haspopup="dialog"
        aria-expanded={aberta}
        onClick={() => setAberta(true)}
        className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
      >
        <CircleUserRound aria-hidden className="size-5" />
      </button>
      <FolhaMais
        aberta={aberta}
        itens={fixos}
        esperando={{ conversas: 0, instagram: 0 }}
        onFechar={() => setAberta(false)}
      />
    </>
  );
}

function FolhaMais({
  aberta,
  itens,
  esperando,
  onFechar,
}: {
  aberta: boolean;
  itens: ItemMenu[];
  esperando: { conversas: number; instagram: number };
  onFechar: () => void;
}) {
  const nomePapel = useNomePapel();
  const c = useApp();
  const pathname = usePathname();
  const dialogo = useRef<HTMLDialogElement>(null);
  const { sair, saindo } = useSair();

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal?.();
    if (!aberta && d.open) d.close();
  }, [aberta]);

  const classeLink =
    'flex min-h-12 items-center gap-3 rounded-md px-3 font-medium text-tinta hover:bg-superficie-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco';

  return (
    <dialog
      ref={dialogo}
      aria-label="Sua conta"
      onClose={onFechar}
      onClick={(e) => e.target === e.currentTarget && onFechar()}
      className="mt-auto mb-0 w-full max-w-none rounded-t-xl border-t border-borda bg-superficie p-0 text-tinta backdrop:bg-black/60 lg:hidden"
    >
      <div className="flex flex-col gap-2 px-[max(1rem,env(safe-area-inset-left))] pt-3 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="truncate font-semibold">{c.usuario.nome}</p>
            <p className="text-sm text-tinta-suave">
              {c.papeis.map((p) => nomePapel(p)).join(' · ')} · {nomeDaUnidade(c)}
            </p>
          </div>
          <Botao variante="fantasma" aria-label="Fechar" onClick={onFechar} className="px-3">
            <X aria-hidden className="size-5" />
          </Botao>
        </div>
        {itens.length > 0 && (
          <nav aria-label="Mais telas">
            <ul className="flex flex-col">
              {itens.map((item) => {
                const Icone = ICONES_MENU[item.id];
                const atual = ativo(pathname, item);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.rota}
                      data-menu={item.id}
                      onClick={onFechar}
                      aria-current={atual ? 'page' : undefined}
                      className={cn(classeLink, atual && 'bg-superficie-2')}
                    >
                      <Icone
                        aria-hidden
                        className={cn('size-5', atual ? 'text-modulo-texto' : 'text-tinta-suave')}
                        strokeWidth={1.75}
                      />
                      {item.rotulo}
                      <Contador n={esperandoNaTela(esperando, item.id)} className="ml-auto" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        <div className="flex flex-col border-t border-borda pt-2">
          {!c.menu.some((i) => i.id === 'perfil') && (
            <Link href="/perfil" onClick={onFechar} className={classeLink}>
              <CircleUserRound aria-hidden className="size-5 text-tinta-suave" strokeWidth={1.75} />
              Meu perfil
            </Link>
          )}
          <OutrosNegocios aoTrocar={onFechar} />
          <BotaoTema />
          <Botao
            variante="fantasma"
            className="min-h-12 justify-start gap-3 px-3 font-medium"
            onClick={sair}
            carregando={saindo}
          >
            {!saindo && <LogOut aria-hidden className="size-5" strokeWidth={1.75} />}
            Sair
          </Botao>
        </div>
      </div>
    </dialog>
  );
}

// ─── Conexão ──────────────────────────────────────────────────────────────

/** Dono e gestor: o WhatsApp de uma unidade caiu e o bot parou de responder. */
/**
 * Assinatura pedindo atenção: teste nos últimos 3 dias, terminado, fatura atrasada ou conta
 * só para consulta. O dono vai direto para a aba Assinatura; a equipe é orientada a falar com ele.
 */
/** Aviso da administração do sistema para todas as barbearias (manutenção, novidade). */
const CHAVE_MENU_NOVO = 'pf-menu-bolinhas-visto';

/** Fase 2: na primeira vez neste aparelho, conta que o menu mudou (e que nada mudou de endereço). */
function AvisoMenuNovo() {
  // Quem ainda está na etapa 1 da implantação nunca viu o menu antigo: o aviso só atrapalha.
  const { imp } = useImplantacao();
  // A casca só aparece no navegador (depois de carregar a sessão): dá para ler o aparelho já.
  const [visto, setVisto] = useState(() => {
    try {
      return typeof window === 'undefined' || localStorage.getItem(CHAVE_MENU_NOVO) === '1';
    } catch {
      return true;
    }
  });
  if (visto || imp?.etapa === 1) return null;
  const fechar = () => {
    try {
      localStorage.setItem(CHAVE_MENU_NOVO, '1');
    } catch {
      // Sem armazenamento (janela anônima): só esconde agora.
    }
    setVisto(true);
  };
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 border-b border-borda bg-superficie px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p>
        <span className="font-semibold">Menu novo:</span> as telas agora ficam agrupadas por assunto
        (Lançar o dia, Atendimento, Financeiro…). Os endereços continuam os mesmos.
      </p>
      <Botao variante="fantasma" onClick={fechar} className="shrink-0 px-3">
        Entendi
      </Botao>
    </div>
  );
}

function AvisoGeral() {
  const aviso = useQuery({
    queryKey: ['sistema', 'aviso'],
    queryFn: () => api<{ aviso: AvisoGeralTipo | null }>('sistema/aviso'),
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  }).data?.aviso;
  if (!aviso) return null;
  return <FaixaAvisoGeral aviso={aviso} />;
}

/** Cadastro pelo site sem e-mail confirmado: o que fica travado e o botão de reenviar o link. */
function AvisoConfirmarEmail() {
  const usuario = useUsuario().data;
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'enviado' | 'erro'>('parado');
  if (!usuario || usuario.emailConfirmado !== false) return null;
  return (
    <div
      role="status"
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <div className="flex items-start gap-3">
        <MailCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-aviso-texto" />
        <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            Confirme seu e-mail (<strong>{usuario.email}</strong>) para liberar a agenda, os
            convites da equipe e o WhatsApp.
          </span>
          {estado === 'enviado' ? (
            <span className="text-acao-texto">
              Link enviado. Confira a caixa de entrada e o spam.
            </span>
          ) : (
            <button
              type="button"
              disabled={estado === 'enviando'}
              onClick={async () => {
                setEstado('enviando');
                try {
                  await api('auth/reenviar-confirmacao', { corpo: {} });
                  setEstado('enviado');
                } catch {
                  setEstado('erro');
                }
              }}
              className="min-h-9 font-semibold underline underline-offset-4 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco disabled:opacity-60"
            >
              {estado === 'enviando'
                ? 'Enviando…'
                : estado === 'erro'
                  ? 'Tentar de novo'
                  : 'Reenviar e-mail'}
            </button>
          )}
        </p>
      </div>
    </div>
  );
}

function AvisoAssinatura() {
  const { papeis } = useApp();
  const pathname = usePathname();
  const situacao = useSituacaoConta().data;
  if (!situacao) return null;
  const mostrar =
    situacao.somenteLeitura ||
    situacao.situacao === 'em_atraso' ||
    (situacao.situacao === 'teste' && (situacao.diasRestantesTeste ?? 99) <= 3);
  if (!mostrar) return null;
  const dono = papeis.includes('dono');
  return (
    <div
      role={situacao.somenteLeitura ? 'alert' : 'status'}
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Lock
          aria-hidden
          className={cn(
            'size-4 shrink-0',
            situacao.somenteLeitura ? 'text-perigo-texto' : 'text-aviso-texto',
          )}
        />
        <span>{situacao.mensagem}</span>
        {dono ? (
          pathname !== '/configuracoes' && (
            <Link
              href="/configuracoes?aba=assinatura"
              className="font-semibold text-acao-texto underline"
            >
              Ver assinatura
            </Link>
          )
        ) : (
          <span className="text-tinta-suave">Fale com o dono da conta.</span>
        )}
      </p>
    </div>
  );
}

/**
 * Quantos clientes esperam resposta, por tela: Conversas (WhatsApp e, se o dono quis, o Direct) e
 * a aba Instagram (só quando o Direct fica só lá; senão já conta em Conversas).
 */
function useEsperandoAtendente(): { total: number; conversas: number; instagram: number } {
  const { menu, unidadeAtiva } = useApp();
  const situacao = useSituacaoConta().data;
  const atende = menu.some((i) => i.id === 'conversas');
  const soNaAba = situacao?.directEm === 'instagram' && menu.some((i) => i.id === 'instagram');
  const conversas = useConversas(unidadeAtiva, atende).data?.aguardando ?? 0;
  // A aba Instagram guarda a mesma lista: sem conferir soNaAba, a conversa contaria duas vezes.
  const doInstagram = useConversas(unidadeAtiva, soNaAba, 'instagram').data?.aguardando ?? 0;
  const instagram = soNaAba ? doInstagram : 0;
  return { total: conversas + instagram, conversas, instagram };
}

/** O contador de uma tela do menu (Conversas ou Instagram). */
const esperandoNaTela = (e: { conversas: number; instagram: number }, id: string) =>
  id === 'conversas' ? e.conversas : id === 'instagram' ? e.instagram : 0;

function Contador({ n, className }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return (
    <span
      aria-label={`${n} esperando atendente`}
      className={cn(
        'grid h-5 min-w-5 place-items-center rounded-full bg-aviso px-1.5 text-xs font-bold text-fundo tabular-nums',
        className,
      )}
    >
      {n > 9 ? '9+' : n}
    </span>
  );
}

/** Cliente pediu atendente: faixa em qualquer tela até alguém abrir as Conversas. */
function AvisoConversas() {
  const pathname = usePathname();
  const e = useEsperandoAtendente();
  const n = e.total;
  // Só o Direct esperando (e ele fica só na aba Instagram): o aviso leva para lá.
  const destino = e.conversas === 0 && e.instagram > 0 ? '/instagram' : '/conversas';
  const [preferencias] = usePreferenciasAvisos();
  // Som e notificação só quando aumenta (alguém novo esperando), nunca ao abrir a página.
  const anterior = useRef<number | null>(null);
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = n;
    if (antes === null || n <= antes) return;
    if (preferencias.som) tocarAviso();
    if (preferencias.notificacao)
      notificar(
        'Cliente esperando atendente',
        n === 1 ? '1 cliente está esperando resposta.' : `${n} clientes estão esperando resposta.`,
        destino,
      );
  }, [n, preferencias, destino]);
  if (n === 0 || pathname === destino) return null;
  return (
    <div
      role="status"
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <MessagesSquare aria-hidden className="size-4 shrink-0 text-aviso-texto" />
        <span>
          {n === 1
            ? '1 cliente está esperando resposta.'
            : `${n} clientes estão esperando resposta.`}
        </span>
        <Link href={destino} className="font-semibold text-acao-texto underline">
          Abrir conversas
        </Link>
      </p>
    </div>
  );
}

function AvisoWhatsapp() {
  const { papeis } = useApp();
  const pathname = usePathname();
  const gestao = papeis.includes('dono') || papeis.includes('gestor');
  const bot = useBot(gestao);
  const caidas = (bot.data?.unidades ?? []).filter(
    (u) => u.conexao?.caiuEm && u.conexao.status !== 'conectado',
  );
  if (!gestao || caidas.length === 0 || pathname === '/bot') return null;
  const nomes = caidas.map((u) => u.nome).join(', ');
  return (
    <div
      role="alert"
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <MessageCircleOff aria-hidden className="size-4 shrink-0 text-perigo-texto" />
        <span>
          O WhatsApp {caidas.length === 1 ? 'da' : 'das unidades'} {nomes} desconectou e o bot não
          está respondendo.
        </span>
        <Link
          href="/bot?aba=conexao"
          className="inline-flex min-h-11 items-center font-semibold text-acao-texto underline"
        >
          Ver como reconectar
        </Link>
      </p>
    </div>
  );
}

function AvisoConexao() {
  const { online, pendentes, recusados } = useFilaOffline();
  if (online && pendentes.length === 0 && recusados.length === 0) return null;
  const n = pendentes.length;
  return (
    <div
      role="status"
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p className="flex items-center gap-2">
        <CloudOff aria-hidden className="size-4 shrink-0 text-aviso-texto" />
        {!online
          ? `Sem internet. ${n > 0 ? `${n} ${n === 1 ? 'lançamento aguarda' : 'lançamentos aguardam'} envio; ` : ''}o que você lançar fica guardado neste aparelho e sobe quando o sinal voltar.`
          : n > 0
            ? `Enviando ${n} ${n === 1 ? 'lançamento feito' : 'lançamentos feitos'} sem internet…`
            : `${recusados.length} ${recusados.length === 1 ? 'lançamento foi recusado' : 'lançamentos foram recusados'}. Confira em Comandas.`}
      </p>
    </div>
  );
}

const CLASSE_BOTAO_TOPO =
  'grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco';

/** O botão do chat ao lado do sino, fora do modo suporte (lá, a equipe já está na conta). */
function BotaoSuporteDoPainel() {
  const assistente = useAssistenteLigado();
  if (useUsuario().data?.modoSuporte) return null;
  // No celular cabem quatro ícones: com o assistente ligado, o chat fica só na tela Ajuda.
  return <BotaoSuporte className={cn(CLASSE_BOTAO_TOPO, assistente && 'max-sm:hidden')} />;
}
