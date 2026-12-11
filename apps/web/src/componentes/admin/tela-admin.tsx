'use client';

import {
  formatarData,
  formatarDataHora,
  NOME_PAPEL_PLATAFORMA,
  ETAPAS_FUNIL,
  faixaDaSaude,
  NOME_PRODUTO,
  produtoDaConta,
  NOME_PLANO,
  nomeDoPlano,
  PLANOS,
  TOTAL_PASSOS_ATIVACAO,
  SEM_ORIGEM,
  type ContaNaPlataforma,
  type RespostaEntrarAdmin,
  type UsuarioPlataformaSessao,
  type VendasDoVendedor,
  ABAS_DO_PAPEL,
  type ConfigNotaFiscal,
} from '@pente-fino/shared';
import { Botao, Campo, cn, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { Marca } from '../marca';
import { Estado, Ficha, Tabela, td, th } from '../pagina';
import { adminApi, CHAVE_SESSAO_ADMIN_EXPIROU, EVENTO_SESSAO_ADMIN_EXPIROU } from './admin-api';
import { NotaFiscalAdmin } from './nota-fiscal-admin';
import { AuditoriaAdmin, EquipeAdmin } from './equipe-admin';
import { FichaConta } from './ficha-conta';
import { CobrancaAdmin, InicioAdmin } from './inicio-admin';
import { ConfiguracoesAdmin, SaudeAdmin } from './config-admin';
import { ChatAdmin, useAvisosDoChat } from './chat-admin';
import { NovaVenda, VendasPorOrigemAdmin, VendasPorVendedor } from './nova-venda';
import { VisitasSiteAdmin } from './visitas-admin';
import { IndicacoesAdmin } from './indicacoes-admin';
import { DepoimentosAdmin } from './depoimentos-admin';

const CHAVE_EU = ['admin', 'eu'] as const;
const NOME_STATUS: Record<ContaNaPlataforma['status'], string> = {
  teste: 'Em teste',
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  cancelada: 'Cancelada',
};
const TOM_STATUS: Record<ContaNaPlataforma['status'], 'acao' | 'aviso' | 'neutro' | 'perigo'> = {
  teste: 'aviso',
  ativa: 'acao',
  suspensa: 'perigo',
  cancelada: 'neutro',
};

/** Administração do sistema: login próprio com segundo fator e, depois, o painel. */
export function TelaAdmin() {
  const eu = useQuery({
    queryKey: CHAVE_EU,
    queryFn: () => adminApi<UsuarioPlataformaSessao>('eu'),
    retry: false,
  });
  const clienteQuery = useQueryClient();
  // Sessão expirada no meio do uso: volta ao login (o endereço guarda a aba para depois).
  useEffect(() => {
    const expirou = () => clienteQuery.setQueryData(CHAVE_EU, null);
    window.addEventListener(EVENTO_SESSAO_ADMIN_EXPIROU, expirou);
    return () => window.removeEventListener(EVENTO_SESSAO_ADMIN_EXPIROU, expirou);
  }, [clienteQuery]);
  if (eu.isPending) return null;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-[max(1rem,env(safe-area-inset-left))] py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Marca />
          <span className="rounded-sm border border-modulo px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-modulo-texto">
            Administração
          </span>
        </div>
        {eu.data && <Sair u={eu.data} />}
      </header>
      {eu.data ? <Painel u={eu.data} /> : <Entrar />}
    </div>
  );
}

function Sair({ u }: { u: UsuarioPlataformaSessao }) {
  const cliente = useQueryClient();
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-tinta-suave">
        {u.nome} · {NOME_PAPEL_PLATAFORMA[u.papel]}
      </span>
      <Botao
        variante="secundario"
        onClick={async () => {
          await adminApi('auth/sair', { corpo: {} }).catch(() => undefined);
          // Refaz tudo da administração: sem sessão, a tela volta ao login.
          await cliente.resetQueries({ queryKey: ['admin'] });
        }}
      >
        Sair
      </Botao>
    </div>
  );
}

function QrDoAutenticador({ otpauth }: { otpauth: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void QRCode.toDataURL(otpauth, { margin: 1, width: 220 }).then((u) => vivo && setSrc(u));
    return () => {
      vivo = false;
    };
  }, [otpauth]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="QR code para o aplicativo autenticador"
      width={220}
      height={220}
      className="rounded-md bg-white p-2"
    />
  ) : null;
}

function Entrar() {
  const cliente = useQueryClient();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [etapa, setEtapa] = useState<RespostaEntrarAdmin | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const pedeCodigo = etapa?.etapa === 'codigo' || etapa?.etapa === 'configurar';
  const [expirou] = useState(() => {
    try {
      return sessionStorage.getItem(CHAVE_SESSAO_ADMIN_EXPIROU) === '1';
    } catch {
      return false;
    }
  });

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">Entrar na administração</h1>
        {expirou && (
          <Aviso tom="aviso">
            Sua sessão expirou. Entre de novo e você volta para a mesma tela.
          </Aviso>
        )}
        <p className="text-tinta-suave">
          Acesso de quem opera o Pente Fino. Senha e código do autenticador.
        </p>
      </div>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setEnviando(true);
          try {
            const r = await adminApi<RespostaEntrarAdmin>('auth/entrar', {
              corpo: { email, senha, ...(pedeCodigo && codigo ? { codigo } : {}) },
            });
            if (r.etapa === 'pronto') {
              setSenha('');
              try {
                sessionStorage.removeItem(CHAVE_SESSAO_ADMIN_EXPIROU);
              } catch {
                // Sem armazenamento: nada a limpar.
              }
              await cliente.invalidateQueries({ queryKey: CHAVE_EU });
            } else setEtapa(r);
          } catch (er) {
            setErro(er instanceof ErroApi ? er.message : 'Não foi possível entrar.');
            setCodigo('');
          } finally {
            setEnviando(false);
          }
        }}
      >
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Campo
          id="admin-email"
          rotulo="E-mail"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pedeCodigo}
        />
        <Campo
          id="admin-senha"
          rotulo="Senha"
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          disabled={pedeCodigo}
        />
        {etapa?.etapa === 'configurar' && (
          <section
            aria-labelledby="titulo-configurar"
            className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
          >
            <h2 id="titulo-configurar" className="flex items-center gap-2 font-semibold">
              <ShieldCheck aria-hidden className="size-5 text-acao-texto" /> Configure o segundo
              fator
            </h2>
            <p className="text-sm text-tinta-suave">
              Leia o QR code no aplicativo autenticador (Google Authenticator, Microsoft
              Authenticator, 1Password…) e digite o código de 6 dígitos que aparecer.
            </p>
            <QrDoAutenticador otpauth={etapa.otpauth} />
            <p className="text-sm text-tinta-suave">
              Sem câmera? Digite a chave:{' '}
              <code className="break-all font-denso text-tinta">{etapa.segredo}</code>
            </p>
          </section>
        )}
        {pedeCodigo && (
          <Campo
            id="admin-codigo"
            rotulo="Código do autenticador"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            autoFocus
          />
        )}
        <Botao type="submit" carregando={enviando}>
          {pedeCodigo ? 'Confirmar código' : 'Continuar'}
        </Botao>
      </form>
    </main>
  );
}

/** O menu da administração em grupos, na ordem do dia a dia. */
const GRUPOS_ADMIN: readonly { titulo: string; ids: readonly string[] }[] = [
  { titulo: 'Atendimento', ids: ['inicio', 'chat', 'contas'] },
  { titulo: 'Dinheiro', ids: ['cobranca', 'vendas'] },
  { titulo: 'Sistema', ids: ['equipe', 'auditoria', 'configuracoes', 'saude'] },
];

/** Título e frase das telas que não têm título próprio. */
const DESCRICAO_ADMIN: Readonly<Record<string, string>> = {
  vendas: 'De onde vêm as contas: visitas do site, indicações, depoimentos e vendedores.',
  configuracoes: 'Preços, cupons, teste grátis, e-mails, aviso geral e nota fiscal.',
  saude: 'Servidor, filas, WhatsApp, backup e erros recentes.',
};

/** Painel: menu por assunto; a ficha da conta e a nova venda abrem de qualquer tela. */
function Painel({ u }: { u: UsuarioPlataformaSessao }) {
  // A aba fica no endereço (#contas), para voltar nela ao recarregar. O painel só monta no
  // navegador (depois de conferir a sessão), então dá para ler o endereço aqui.
  const [aba, setAbaEstado] = useState(() =>
    typeof window === 'undefined' ? 'inicio' : window.location.hash.slice(1) || 'inicio',
  );
  const [aberta, setAberta] = useState<string | null>(null);
  const [vender, setVender] = useState(false);
  const setAba = (id: string) => {
    setAbaEstado(id);
    window.history.replaceState(null, '', `#${id}`);
  };
  // Admin R10: trocar o endereço com a página aberta (link, voltar do navegador, digitar
  // /admin#contas) também troca a aba; antes, só valia ao carregar a página.
  useEffect(() => {
    const seguirEndereco = () => setAbaEstado(window.location.hash.slice(1) || 'inicio');
    window.addEventListener('hashchange', seguirEndereco);
    return () => window.removeEventListener('hashchange', seguirEndereco);
  }, []);
  // Admin U1: o endereço pode levar um filtro (#contas?situacao=teste), vindo dos cartões.
  const abaId = aba.split('?')[0]!;
  // Admin F6: avisos do chat em qualquer aba (bipe, notificação e o número esperando).
  const esperandoChat = useAvisosDoChat(ABAS_DO_PAPEL[u.papel].includes('chat'));
  const abas = [
    {
      id: 'inicio',
      rotulo: 'Início',
      conteudo: <InicioAdmin u={u} onAbrirConta={setAberta} onIrPara={setAba} />,
    },
    // Admin F6: o chat do site com os visitantes (com o número de conversas esperando).
    {
      id: 'chat',
      rotulo: esperandoChat ? `Chat (${esperandoChat})` : 'Chat',
      conteudo: <ChatAdmin u={u} onAbrirConta={setAberta} />,
    },
    {
      id: 'contas',
      rotulo: 'Contas',
      conteudo: <ContasAdmin key={aba} u={u} onAbrirConta={setAberta} />,
    },
    {
      id: 'cobranca',
      rotulo: 'Cobrança',
      conteudo: (
        <div className="flex flex-col gap-8">
          <CobrancaAdmin onAbrirConta={setAberta} />
          {/* Admin U6: o financeiro cuida da nota fiscal aqui (sem as outras configurações). */}
          {u.papel === 'financeiro' && <NotaFiscalDoFinanceiro />}
        </div>
      ),
    },
    {
      id: 'vendas',
      rotulo: 'Vendas e site',
      conteudo: (
        <div className="flex flex-col gap-8">
          <VisitasSiteAdmin />
          <IndicacoesAdmin />
          <DepoimentosAdmin />
          <VendasPorOrigemAdmin />
          <VendasPorVendedor />
        </div>
      ),
    },
    { id: 'equipe', rotulo: 'Equipe', conteudo: <EquipeAdmin u={u} /> },
    {
      id: 'auditoria',
      rotulo: 'Auditoria',
      conteudo: <AuditoriaAdmin key={aba} onAbrirConta={setAberta} />,
    },
    {
      id: 'configuracoes',
      rotulo: 'Configurações',
      conteudo: <ConfiguracoesAdmin onIrPara={setAba} />,
    },
    { id: 'saude', rotulo: 'Saúde do sistema', conteudo: <SaudeAdmin /> },
  ].filter((x) => ABAS_DO_PAPEL[u.papel].includes(x.id));
  const atual = abas.find((x) => x.id === abaId) ?? abas[0]!;
  const grupos = GRUPOS_ADMIN.map((g) => ({
    ...g,
    itens: g.ids.map((id) => abas.find((x) => x.id === id)).filter((x) => !!x),
  })).filter((g) => g.itens.length > 0);
  return (
    <main className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start">
      {/* Organizado por assunto (pedido do dono em 28/11/2026: "organize o admin"). */}
      <nav aria-label="Administração" className="flex flex-col gap-4 lg:sticky lg:top-4">
        {(u.papel === 'admin' || u.papel === 'vendedor') && (
          <Botao onClick={() => setVender(true)}>Nova venda</Botao>
        )}
        <div className="lg:hidden">
          <Selecao
            id="admin-ir-para"
            rotulo="Ir para"
            value={atual.id}
            onChange={(e) => setAba(e.target.value)}
            opcoes={grupos.flatMap((g) =>
              g.itens.map((x) => ({ valor: x.id, rotulo: `${g.titulo} · ${x.rotulo}` })),
            )}
          />
        </div>
        <div className="hidden flex-col gap-4 lg:flex">
          {grupos.map((g) => (
            <div key={g.titulo} className="flex flex-col gap-1">
              <p className="px-3 text-xs font-semibold text-tinta-suave">{g.titulo}</p>
              {g.itens.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  aria-current={x.id === atual.id ? 'page' : undefined}
                  onClick={() => setAba(x.id)}
                  className={cn(
                    'min-h-10 rounded-md px-3 text-left font-medium hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco',
                    x.id === atual.id ? 'bg-superficie-2 text-tinta' : 'text-tinta-suave',
                  )}
                >
                  {x.rotulo}
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>
      <section aria-label={atual.rotulo} className="flex min-w-0 flex-col gap-6">
        {/* As telas sem título próprio ganham título e uma frase; as outras já têm os seus. */}
        {DESCRICAO_ADMIN[atual.id] && (
          <header className="flex flex-col gap-1">
            <h1 id="titulo-tela-admin" className="text-3xl font-semibold">
              {atual.rotulo}
            </h1>
            <p className="text-tinta-suave">{DESCRICAO_ADMIN[atual.id]}</p>
          </header>
        )}
        {atual.conteudo}
      </section>
      <FichaConta
        id={aberta}
        onFechar={() => setAberta(null)}
        papel={u.papel}
        onAbrirConta={setAberta}
      />
      <NovaVenda aberto={vender} onFechar={() => setVender(false)} onAbrirConta={setAberta} />
    </main>
  );
}

/** Nota fiscal das mensalidades para o financeiro (sem as outras configurações). */
function NotaFiscalDoFinanceiro() {
  const config = useQuery({
    queryKey: ['admin', 'nota-fiscal'],
    queryFn: () => adminApi<ConfigNotaFiscal>('configuracoes/nota-fiscal'),
  });
  return <Estado consulta={config}>{() => <NotaFiscalAdmin atual={config.data!} />}</Estado>;
}

type Ordem = 'criada' | 'nome' | 'acesso' | 'fechadas' | 'teste' | 'ativacao' | 'risco';
const ORDENAR: Record<Ordem, (a: ContaNaPlataforma, b: ContaNaPlataforma) => number> = {
  criada: (a, b) => b.criadaEm.localeCompare(a.criadaEm),
  nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR'),
  acesso: (a, b) => (a.ultimoAcessoEm ?? '').localeCompare(b.ultimoAcessoEm ?? ''),
  fechadas: (a, b) => b.fechadas7Dias - a.fechadas7Dias,
  teste: (a, b) => (a.testeAte ?? '9').localeCompare(b.testeAte ?? '9'),
  ativacao: (a, b) => a.ativacao - b.ativacao || b.criadaEm.localeCompare(a.criadaEm),
  // Admin F4: menor nota primeiro; conta sem nota (cancelada) por último.
  risco: (a, b) => (a.saude?.nota ?? 101) - (b.saude?.nota ?? 101),
};

const TOM_SAUDE = { boa: 'acao', atencao: 'aviso', risco: 'perigo' } as const;

/** Primeira coluna presa ao rolar a tabela para o lado (admin U2). */
const FIXA = 'sticky left-0 z-10 bg-superficie';

/** Planilha (CSV com ponto e vírgula, abre direto no Excel em português). */
function baixarCsv(contas: ContaNaPlataforma[]) {
  const campo = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = [
    [
      'Conta',
      'Produto',
      'Plano',
      'Ciclo',
      'Situação',
      'Criada',
      'Teste até',
      'Unidades',
      'Profissionais',
      'WhatsApp',
      'Instagram',
      'Fechadas 7 dias',
      'Último acesso',
      'Cobrança',
      'Conta interna',
      'Origem',
      'Ativação',
      'Saúde',
      'O que tira pontos',
    ],
    ...contas.map((c) => [
      c.nome,
      NOME_PRODUTO[produtoDaConta(c.licenca, c.segmento)],
      nomeDoPlano(c.plano, c.licenca),
      c.ciclo,
      NOME_STATUS[c.status],
      formatarData(c.criadaEm),
      c.testeAte ? formatarData(c.testeAte) : '',
      c.unidades,
      c.profissionais,
      c.whatsappConectado ? 'Conectado' : 'Não',
      c.instagramContas,
      c.fechadas7Dias,
      c.ultimoAcessoEm ? formatarDataHora(c.ultimoAcessoEm) : '',
      c.cobrancaAutomatica ? 'Asaas' : 'Manual',
      c.interna ? 'Sim' : 'Não',
      c.origem ?? SEM_ORIGEM,
      `${c.ativacao}/${TOTAL_PASSOS_ATIVACAO}`,
      c.saude?.nota ?? '',
      c.saude?.motivos.join(', ') ?? '',
    ]),
  ];
  const texto = '\ufeff' + linhas.map((l) => l.map(campo).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `contas-pente-fino-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function ContasAdmin({
  u,
  onAbrirConta,
}: {
  u: UsuarioPlataformaSessao;
  onAbrirConta: (id: string) => void;
}) {
  const contas = useQuery({
    queryKey: ['admin', 'contas'],
    queryFn: () => adminApi<ContaNaPlataforma[]>('contas'),
  });
  const [ordem, setOrdem] = useState<Ordem>('criada');
  const [busca, setBusca] = useState('');
  const [plano, setPlano] = useState('');
  // Filtro vindo do endereço (#contas?situacao=teste), pelos cartões do Início.
  const [situacao, setSituacao] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('situacao') ?? ''),
  );
  const [vendedor, setVendedor] = useState('');
  // Admin F1c: contas paradas numa etapa do funil (ex.: "parou no 1º agendamento").
  const [etapa, setEtapa] = useState('');
  const vendas = useQuery({
    queryKey: ['admin', 'vendas'],
    queryFn: () => adminApi<VendasDoVendedor[]>('vendas'),
    enabled: u.papel === 'admin',
  });
  const termo = busca.trim().toLowerCase();
  const filtradas = (contas.data ?? [])
    .filter(
      (c) =>
        (!termo || c.nome.toLowerCase().includes(termo)) &&
        (!plano || c.plano === plano) &&
        (!situacao || (situacao === 'interna' ? c.interna : c.status === situacao && !c.interna)) &&
        (!vendedor || (vendedor === 'site' ? c.vendedorId === null : c.vendedorId === vendedor)) &&
        (!etapa || (etapa === 'completo' ? c.etapaFunil === null : c.etapaFunil === etapa)),
    )
    .sort(ORDENAR[ordem]);
  // Negócios do mesmo dono ficam juntos (pedido do dono em 04/12/2026): o grupo entra na posição
  // do primeiro que aparece na ordem escolhida, com o principal na frente.
  const nomePorId = new Map((contas.data ?? []).map((c) => [c.id, c.nome]));
  const grupos = new Map<string, ContaNaPlataforma[]>();
  for (const c of filtradas) grupos.set(c.grupoId, [...(grupos.get(c.grupoId) ?? []), c]);
  const agrupadas = [...grupos.values()].flatMap((g) =>
    g.sort((a, b) =>
      a.id === a.grupoId ? -1 : b.id === b.grupoId ? 1 : a.criadaEm.localeCompare(b.criadaEm),
    ),
  );
  // Pedido do dono em 04/12/2026: "junte as contas se tiver mais de uma": uma linha por dono,
  // e os outros negócios aparecem ao abrir o grupo (a busca e os filtros abrem sozinhos).
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const filtrando = !!termo || !!plano || !!situacao || !!vendedor || !!etapa;
  const grupoAberto = (id: string) => filtrando || abertos.has(id);
  const alternarGrupo = (id: string) =>
    setAbertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const principalVisivel = new Set(filtradas.filter((c) => c.id === c.grupoId).map((c) => c.id));
  const tamanhoDoGrupo = new Map<string, number>();
  for (const c of contas.data ?? [])
    tamanhoDoGrupo.set(c.grupoId, (tamanhoDoGrupo.get(c.grupoId) ?? 0) + 1);
  return (
    <section aria-labelledby="titulo-contas" className="flex flex-col gap-4">
      <h1 id="titulo-contas" className="text-3xl font-semibold">
        Contas
      </h1>
      <p className="text-sm text-tinta-suave">
        Plano, situação, datas e uso. Dados de clientes, comandas e conversas das barbearias não
        aparecem aqui.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs">
          <Campo
            id="busca-conta"
            rotulo="Buscar negócio pelo nome"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Selecao
          id="filtro-plano"
          rotulo="Plano"
          value={plano}
          onChange={(e) => setPlano(e.target.value)}
          opcoes={[
            { valor: '', rotulo: 'Todos' },
            ...PLANOS.map((p) => ({ valor: p, rotulo: NOME_PLANO[p] })),
          ]}
        />
        <Selecao
          id="filtro-situacao"
          rotulo="Situação"
          value={situacao}
          onChange={(e) => setSituacao(e.target.value)}
          opcoes={[
            { valor: '', rotulo: 'Todas' },
            ...(Object.keys(NOME_STATUS) as ContaNaPlataforma['status'][]).map((s) => ({
              valor: s,
              rotulo: NOME_STATUS[s],
            })),
            { valor: 'interna', rotulo: 'Conta interna' },
          ]}
        />
        {u.papel === 'admin' && (
          <Selecao
            id="filtro-vendedor"
            rotulo="Vendedor"
            value={vendedor}
            onChange={(e) => setVendedor(e.target.value)}
            opcoes={[
              { valor: '', rotulo: 'Todos' },
              { valor: 'site', rotulo: 'Cadastro pelo site' },
              ...(vendas.data ?? []).map((v) => ({ valor: v.vendedorId, rotulo: v.nome })),
            ]}
          />
        )}
        <Selecao
          id="filtro-etapa"
          rotulo="Parou em"
          value={etapa}
          onChange={(e) => setEtapa(e.target.value)}
          opcoes={[
            { valor: '', rotulo: 'Qualquer etapa' },
            ...ETAPAS_FUNIL.filter((x) => x.etapa !== 'cadastro').map((x) => ({
              valor: x.etapa,
              rotulo: x.nome,
            })),
            { valor: 'completo', rotulo: 'Funil completo' },
          ]}
        />
        <Selecao
          id="ordem-contas"
          rotulo="Ordenar por"
          value={ordem}
          onChange={(e) => setOrdem(e.target.value as Ordem)}
          opcoes={[
            { valor: 'criada', rotulo: 'Mais novas' },
            { valor: 'nome', rotulo: 'Nome' },
            { valor: 'teste', rotulo: 'Teste acabando' },
            { valor: 'acesso', rotulo: 'Sem acesso há mais tempo' },
            { valor: 'fechadas', rotulo: 'Mais comandas na semana' },
            { valor: 'ativacao', rotulo: 'Menos configuradas' },
            { valor: 'risco', rotulo: 'Risco de cancelamento' },
          ]}
        />
        <Botao
          variante="secundario"
          disabled={!filtradas.length}
          onClick={() => baixarCsv(filtradas)}
        >
          Exportar planilha
        </Botao>
      </div>
      <p className="text-sm text-tinta-suave" aria-live="polite">
        {filtradas.length} de {contas.data?.length ?? 0} contas
      </p>
      <Estado consulta={contas}>
        {() =>
          filtradas.length === 0 && (contas.data?.length ?? 0) > 0 ? (
            // Auditoria de 04/12/2026: busca sem resultado diz o que fazer.
            <div className="flex flex-col items-start gap-3 rounded-lg border border-borda bg-superficie p-5">
              <p className="font-semibold">Nenhuma conta corresponde à busca e aos filtros.</p>
              <p className="text-sm text-tinta-suave">
                A busca olha só o nome do negócio (parte dele já basta). Confira a grafia, tire um
                filtro ou limpe tudo para ver as contas de novo.
              </p>
              <Botao
                variante="secundario"
                onClick={() => {
                  setBusca('');
                  setPlano('');
                  setSituacao('');
                  setVendedor('');
                  setEtapa('');
                }}
              >
                Limpar busca e filtros
              </Botao>
            </div>
          ) : (
            <Tabela rotulo="Contas das barbearias" rolavel>
              <thead>
                <tr className="border-b border-borda">
                  {[
                    'Barbearia',
                    'Plano',
                    'Situação',
                    'Saúde',
                    'Ativação',
                    'Origem',
                    'Criada',
                    'Unidades',
                    'Profissionais',
                    'WhatsApp',
                    'Instagram',
                    'Fechadas (7 dias)',
                    'Última fechada',
                    'Último acesso',
                  ].map((c, i) => (
                    <th key={c} scope="col" className={i === 0 ? `${th} ${FIXA}` : th}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {agrupadas.map((c) => {
                  const outro = c.id !== c.grupoId;
                  const doGrupo = tamanhoDoGrupo.get(c.grupoId) ?? 1;
                  // Fechado, o grupo mostra só a conta principal.
                  if (outro && principalVisivel.has(c.grupoId) && !grupoAberto(c.grupoId))
                    return null;
                  return (
                    <tr
                      key={c.id}
                      className={`border-b border-borda ${outro ? 'bg-superficie-2/40' : ''}`}
                    >
                      <th scope="row" className={`${td} ${FIXA} font-semibold`}>
                        <span
                          className={`flex flex-col ${outro ? 'border-l-2 border-modulo/60 pl-3' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => onAbrirConta(c.id)}
                            className="text-left underline decoration-borda-forte underline-offset-4 hover:decoration-modulo focus-visible:outline-2 focus-visible:outline-foco"
                          >
                            {c.nome}
                          </button>
                          {outro ? (
                            <span className="text-xs font-normal text-tinta-suave">
                              Outro negócio de {nomePorId.get(c.grupoId) ?? 'mesmo dono'}
                            </span>
                          ) : (
                            doGrupo > 1 && (
                              <button
                                type="button"
                                aria-expanded={grupoAberto(c.id)}
                                onClick={() => alternarGrupo(c.id)}
                                disabled={filtrando}
                                className="mt-1 inline-flex min-h-8 w-fit items-center gap-1 rounded-md border border-borda px-2 text-xs font-semibold text-tinta-suave hover:border-borda-forte hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco disabled:opacity-70"
                              >
                                {grupoAberto(c.id)
                                  ? `Esconder os outros ${doGrupo - 1}`
                                  : `+ ${doGrupo - 1} ${doGrupo - 1 === 1 ? 'negócio' : 'negócios'} do mesmo dono`}
                              </button>
                            )
                          )}
                        </span>
                      </th>
                      <td className={td}>
                        {nomeDoPlano(c.plano, c.licenca)} · {c.ciclo}
                        {c.licenca !== 'barbearia' && (
                          <span className="block text-xs text-tinta-suave">
                            {NOME_PRODUTO[produtoDaConta(c.licenca, c.segmento)]}
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        <Ficha tom={TOM_STATUS[c.status]}>{NOME_STATUS[c.status]}</Ficha>
                        {c.interna && (
                          <span className="ml-1">
                            <Ficha tom="neutro">Interna</Ficha>
                          </span>
                        )}
                        {c.status === 'teste' && c.testeAte && (
                          <span className="block text-xs text-tinta-suave">
                            até {formatarData(c.testeAte)}
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        {/* Admin F4: nota de 0 a 100; o que tira pontos aparece embaixo. */}
                        {c.saude ? (
                          <>
                            <Ficha tom={TOM_SAUDE[faixaDaSaude(c.saude.nota)]}>
                              {c.saude.nota}
                              <span className="sr-only"> de 100</span>
                            </Ficha>
                            {c.saude.motivos[0] && (
                              <span className="block max-w-48 text-xs text-tinta-suave">
                                {c.saude.motivos[0]}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-tinta-suave">—</span>
                        )}
                      </td>
                      <td className={`${td} tabular-nums whitespace-nowrap`}>
                        {c.ativacao}/{TOTAL_PASSOS_ATIVACAO}
                        <span className="sr-only"> primeiros passos feitos</span>
                      </td>
                      <td className={`${td} text-sm`}>
                        {c.origem ?? <span className="text-tinta-suave">{SEM_ORIGEM}</span>}
                      </td>
                      <td className={`${td} tabular-nums`}>{formatarData(c.criadaEm)}</td>
                      <td className={`${td} tabular-nums`}>{c.unidades}</td>
                      <td className={`${td} tabular-nums`}>{c.profissionais}</td>
                      <td className={td}>{c.whatsappConectado ? 'Conectado' : 'Não'}</td>
                      <td className={`${td} tabular-nums`}>
                        {c.instagramContas || <span className="text-tinta-suave">—</span>}
                      </td>
                      <td className={`${td} tabular-nums`}>{c.fechadas7Dias}</td>
                      <td className={`${td} tabular-nums`}>
                        {c.ultimaFechadaEm ? formatarDataHora(c.ultimaFechadaEm) : '—'}
                      </td>
                      <td className={`${td} tabular-nums`}>
                        {c.ultimoAcessoEm ? formatarDataHora(c.ultimoAcessoEm) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Tabela>
          )
        }
      </Estado>
    </section>
  );
}
