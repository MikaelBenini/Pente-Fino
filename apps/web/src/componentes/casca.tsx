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
} from '@pente-fino/shared';
import { BotaoSuporte, PainelSuporte } from './chat-flutuante';
import { ConviteInstalar } from './instalar-app';
import { FaixaImplantacao, useImplantacao } from './implantacao';
import { Botao, Carregando, cn, EstadoVazio } from '@pente-fino/ui';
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
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useNomePapel } from '@/lib/vocabulario';
import { useAvisos, useBot, useConversas, useSituacaoConta } from '@/lib/consultas';
import { notificar, tocarAviso, usePreferenciasAvisos } from '@/lib/avisos';
import { FaixaAvisoGeral } from './faixa-aviso-geral';
import { usePushAparelho } from './notificacoes-aparelho';
import { useFilaOffline } from '@/lib/fila';
import {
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
import { abrirBusca, BuscaGlobal } from './busca-global';

/** Telas que qualquer papel abre, mesmo fora do menu. */
const LIVRES = ['/app', '/unidade', '/perfil', '/conhecer'];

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

  const contexto = useMemo<ContextoApp | null>(() => {
    if (!usuario.data || !unidades.data) return null;
    const ativa = resolverUnidade(usuario.data, unidades.data, guardada);
    if (ativa === null) return null;
    const papeis = papeisAtivos(usuario.data, ativa);
    const naConta = usuario.data.papeis.some((p) => p.unidadeId === null);
    // Licença (ADR 0015): o que ela não traz nem aparece com cadeado (Atendimento é o bot).
    // Funções da conta (pacotes...): desligada, a tela nem aparece.
    const completo = menuDasFuncoes(
      menuDaLicenca(menuPara(papeis), usuario.data.licenca, {
        agenda: usuario.data.agenda ?? true,
        funcoes: usuario.data.funcoes ?? [],
      }),
      usuario.data.funcoes ?? [],
    );
    // Plano Agenda: o que vem do Básico sai do menu; dono e gestor veem com cadeado.
    const menu = situacao
      ? menuDoPlano(
          completo,
          planoDosRecursos(situacao.plano, situacao.experimentaAte, new Date()),
          situacao.automacoes,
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

  if (!contexto) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Carregando />
      </div>
    );
  }

  const item = itemDaRota(pathname);
  const semAcesso =
    !!item && !LIVRES.includes(pathname) && !contexto.menu.some((i) => i.id === item.id);

  return (
    <Contexto value={contexto}>
      <div
        data-segmento={contexto.usuario.segmento}
        className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]"
      >
        <MenuLateral />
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
            {semAcesso ? (
              contexto.bloqueados?.some((i) => i.id === item.id) ? (
                <ConhecerBasico tela={item.id} />
              ) : (
                <SemAcesso />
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
    </Contexto>
  );
}

/** Em que plano está uma tela bloqueada (o que não está no mapa é do Básico). */
const planoDaTela = (id: string) => {
  const r = RECURSO_DA_TELA[id as keyof typeof RECURSO_DA_TELA];
  return r ? RECURSOS[r].desde : 'basico';
};

function SemAcesso() {
  const { menu } = useApp();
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
const idGrupo = (grupo: string) =>
  grupo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-');

const CHAVE_GRUPOS_ABERTOS = 'pf-menu-grupos';
const lerGruposAbertos = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_GRUPOS_ABERTOS) ?? '{}') as Record<
      string,
      boolean
    >;
  } catch {
    return {};
  }
};

/**
 * Menu do computador em grupos, como no celular (pedido do dono em 04/12/2026: "deixe mais
 * intuitivo o modo desktop, como fez com o celular"): cada grupo abre e fecha; o da tela atual
 * começa aberto e o que a pessoa abriu ou fechou fica lembrado neste aparelho. Grupo de uma tela
 * só vira o próprio link. Fechado, o grupo de Atendimento mostra quantos esperam atendente.
 */
function GruposDoMenu({ pathname, esperando }: { pathname: string; esperando: number }) {
  const c = useApp();
  const { bolinhas, fixos } = bolinhasDoMenu(c.menu, c.papeis);
  const atual = bolinhaDaRota(bolinhas, pathname);
  const [escolha, setEscolha] = useState<Record<string, boolean>>(() =>
    typeof window === 'undefined' ? {} : lerGruposAbertos(),
  );
  const alternar = (id: string, aberto: boolean) => {
    const nova = { ...escolha, [id]: !aberto };
    setEscolha(nova);
    try {
      localStorage.setItem(CHAVE_GRUPOS_ABERTOS, JSON.stringify(nova));
    } catch {
      // Sem armazenamento: vale só nesta página.
    }
  };
  const link = (item: ItemMenu) => {
    const Icone = ICONES_MENU[item.id];
    const ativoAqui = ativo(pathname, item);
    return (
      <Link
        href={item.rota}
        data-menu={item.id}
        aria-current={ativoAqui ? 'page' : undefined}
        className={cn(
          // Forma e cor do item ativo vêm do tipo de negócio (globals.css).
          'menu-item relative flex min-h-11 items-center gap-3 px-3 text-[0.95rem] font-medium transition-colors',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
          !ativoAqui && 'text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
        )}
      >
        {ativoAqui && (
          <span
            aria-hidden
            className="menu-marcador absolute inset-y-2 left-0 w-1 rounded-r-full bg-modulo"
          />
        )}
        <Icone aria-hidden className="menu-icone size-5" strokeWidth={1.75} />
        {item.rotulo}
        {item.id === 'conversas' && <Contador n={esperando} className="ml-auto" />}
      </Link>
    );
  };
  return (
    <>
      {bolinhas.map((b) => {
        if (b.itens.length === 1)
          return (
            <ul key={b.id} className="flex flex-col gap-0.5" aria-label={b.rotulo}>
              <li>{link(b.itens[0]!)}</li>
            </ul>
          );
        const Icone = ICONES_BOLINHA[b.id];
        const aberto = escolha[b.id] ?? atual?.id === b.id;
        const marcado = atual?.id === b.id;
        const temConversas = b.itens.some((i) => i.id === 'conversas');
        const idLista = `menu-${idGrupo(b.rotulo)}`;
        return (
          <div key={b.id} className="flex flex-col gap-0.5">
            <button
              type="button"
              aria-expanded={aberto}
              aria-controls={idLista}
              onClick={() => alternar(b.id, aberto)}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.95rem] font-semibold',
                'hover:bg-superficie-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
                marcado ? 'text-tinta' : 'text-tinta-suave',
              )}
            >
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-full',
                  marcado && 'bg-modulo text-sobre-modulo',
                )}
              >
                <Icone aria-hidden className="size-4" strokeWidth={marcado ? 2 : 1.75} />
              </span>
              {b.rotulo}
              {!aberto && temConversas && <Contador n={esperando} className="ml-auto" />}
              <ChevronDown
                aria-hidden
                className={cn(
                  'size-4 shrink-0 transition-transform motion-reduce:transition-none',
                  !(!aberto && temConversas && esperando > 0) && 'ml-auto',
                  aberto && 'rotate-180',
                )}
              />
            </button>
            <ul
              id={idLista}
              hidden={!aberto}
              aria-label={b.rotulo}
              className="ml-3 flex flex-col gap-0.5 border-l border-borda pl-2"
            >
              {b.itens.map((item) => (
                <li key={item.id}>{link(item)}</li>
              ))}
            </ul>
          </div>
        );
      })}
      {fixos.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {fixos.map((item) => (
            <li key={item.id}>{link(item)}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function MenuLateral() {
  const c = useApp();
  const pathname = usePathname();
  const esperando = useEsperandoAtendente();
  return (
    <aside className="menu-lateral sticky top-0 hidden h-dvh flex-col gap-6 border-r border-borda py-5 pl-[max(1rem,env(safe-area-inset-left))] pr-3 lg:flex">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/app"
          title={c.usuario.nomeConta}
          className="flex min-w-0 flex-1 rounded-md px-2 focus-visible:outline-2 focus-visible:outline-foco"
        >
          <MarcaDoNegocio nome={c.usuario.nomeConta} logoUrl={c.usuario.logoConta} />
        </Link>
        <div className="flex shrink-0 items-center">
          <BotaoSuporteDoPainel />
          <BotaoAvisos className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco" />
        </div>
      </div>
      <SeletorUnidade />
      <button
        type="button"
        onClick={abrirBusca}
        aria-keyshortcuts="Control+K Meta+K"
        className="-mt-3 flex min-h-11 items-center gap-3 rounded-md border border-borda px-3 text-[0.95rem] text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco"
      >
        <Search aria-hidden className="size-5" strokeWidth={1.75} />
        Procurar
        <kbd className="ml-auto rounded border border-borda px-1.5 font-sans text-xs text-tinta-fraca">
          Ctrl K
        </kbd>
      </button>
      <nav
        aria-label="Menu principal"
        className="-mr-3 flex flex-1 flex-col gap-4 overflow-y-auto pr-3"
      >
        <GruposDoMenu pathname={pathname} esperando={esperando} />
        {!!c.bloqueados?.length && (
          <div className="flex flex-col gap-1">
            <p
              id="menu-no-basico"
              className="px-3 text-[0.7rem] font-semibold uppercase tracking-wider text-tinta-fraca"
            >
              Em outros planos
            </p>
            <ul className="flex flex-col gap-0.5" aria-labelledby="menu-no-basico">
              {c.bloqueados.map((item) => {
                const Icone = ICONES_MENU[item.id];
                return (
                  <li key={item.id}>
                    <Link
                      href={`/conhecer?tela=${item.id}`}
                      className="flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.95rem] font-medium text-tinta-fraca hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco"
                    >
                      <Icone aria-hidden className="size-5" strokeWidth={1.75} />
                      {item.rotulo}
                      <Lock
                        aria-label={`no plano ${NOME_PLANO[planoDaTela(item.id)]}`}
                        className="ml-auto size-4"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>
      <OutrosNegocios />
      <BlocoUsuario />
    </aside>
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
          <span className="truncate">Trocar para {o.nome}</span>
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

function BlocoUsuario() {
  const nomePapel = useNomePapel();
  const c = useApp();
  const { sair, saindo } = useSair();
  const [tema, definirTema] = useTema();
  const claro = tema === 'claro';
  const botaoIcone =
    'grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco disabled:opacity-55';
  return (
    <div className="flex items-center gap-1 border-t border-borda pt-3">
      <div className="min-w-0 flex-1 pl-1">
        <p className="truncate font-semibold text-tinta">{c.usuario.nome}</p>
        <p className="truncate text-sm text-tinta-suave">
          {c.papeis.map((p) => nomePapel(p)).join(' · ')}
        </p>
      </div>
      <Link href="/perfil" aria-label="Meu perfil" title="Meu perfil" className={botaoIcone}>
        <CircleUserRound aria-hidden className="size-5" strokeWidth={1.75} />
      </Link>
      <button
        type="button"
        aria-label={claro ? 'Usar tema escuro' : 'Usar tema claro'}
        title={claro ? 'Usar tema escuro' : 'Usar tema claro'}
        onClick={() => definirTema(claro ? 'escuro' : 'claro')}
        className={botaoIcone}
      >
        {claro ? (
          <Moon aria-hidden className="size-5" strokeWidth={1.75} />
        ) : (
          <SunMedium aria-hidden className="size-5" strokeWidth={1.75} />
        )}
      </button>
      <button
        type="button"
        aria-label="Sair"
        title="Sair"
        onClick={sair}
        disabled={saindo}
        className={botaoIcone}
      >
        <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

/** Sino da central de avisos, com quantos ainda não foram lidos. */
function BotaoAvisos({ className }: { className: string }) {
  const n = useAvisos().data?.naoLidos ?? 0;
  const push = usePushAparelho();
  const rotulo = n > 0 ? `Avisos: ${n} não ${n === 1 ? 'lido' : 'lidos'}` : 'Avisos';
  return (
    <Link
      href="/avisos"
      title={rotulo}
      className={cn(className, 'relative')}
      // No primeiro toque no sino, o navegador pergunta se pode mandar notificações (precisa
      // ser num clique). Depois disso, o convite fica na tela de Avisos e no Perfil.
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
    </Link>
  );
}

// ─── Celular e tablet: barra no topo e menu inferior ──────────────────────

function BarraTopo() {
  const c = useApp();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-borda bg-fundo/95 pt-[env(safe-area-inset-top)] pr-[max(0.5rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] backdrop-blur lg:hidden">
      <Link href="/app" className="flex min-w-0 flex-1 py-2">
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
            const temConversas = b.itens.some((i) => i.id === 'conversas');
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
                    <Contador n={esperando} className="absolute -top-1 -right-0.5" />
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
  esperando: number;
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
                    {item.id === 'conversas' && <Contador n={esperando} className="ml-auto" />}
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
      <FolhaMais aberta={aberta} itens={fixos} esperando={0} onFechar={() => setAberta(false)} />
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
  esperando: number;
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
                      {item.id === 'conversas' && <Contador n={esperando} className="ml-auto" />}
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
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <MailCheck aria-hidden className="size-4 shrink-0 text-aviso-texto" />
        <span>
          Confirme seu e-mail (<strong>{usuario.email}</strong>) para liberar a agenda, os convites
          da equipe e o WhatsApp.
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

/** Quantos clientes esperam atendente no WhatsApp (só para quem atende as conversas). */
function useEsperandoAtendente(): number {
  const { menu, unidadeAtiva } = useApp();
  const atende = menu.some((i) => i.id === 'conversas');
  return useConversas(unidadeAtiva, atende).data?.aguardando ?? 0;
}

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
  const n = useEsperandoAtendente();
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
        n === 1
          ? '1 cliente está esperando no WhatsApp.'
          : `${n} clientes estão esperando no WhatsApp.`,
        '/conversas',
      );
  }, [n, preferencias]);
  if (n === 0 || pathname === '/conversas') return null;
  return (
    <div
      role="status"
      className="border-b border-borda bg-superficie-2 px-[max(1rem,env(safe-area-inset-left))] py-2 text-sm sm:px-8"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <MessagesSquare aria-hidden className="size-4 shrink-0 text-aviso-texto" />
        <span>
          {n === 1
            ? '1 cliente está esperando atendente no WhatsApp.'
            : `${n} clientes estão esperando atendente no WhatsApp.`}
        </span>
        <Link href="/conversas" className="font-semibold text-acao-texto underline">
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

/** O botão do chat ao lado do sino, fora do modo suporte (lá, a equipe já está na conta). */
function BotaoSuporteDoPainel() {
  if (useUsuario().data?.modoSuporte) return null;
  return (
    <BotaoSuporte className="grid size-11 shrink-0 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco" />
  );
}
