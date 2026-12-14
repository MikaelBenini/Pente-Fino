'use client';

import { CLASSES_FONTES, FONTE_TITULO } from '@/componentes/site-barbearia/fontes';
import {
  dataLocal,
  formatarDiaPorExtenso,
  formatarHora,
  formatarMoeda,
  formatarTelefone,
  linkWhatsapp,
  NOMES_DIAS_CURTOS,
  arquivoCalendario,
  avisoDaTroca,
  textoTolerancia,
  trocarDeUnidade,
  type AgendamentoPublicoCriado,
  type ClienteDoLink,
  type EsperaPublicaCriada,
  type HorarioLivre,
  type UnidadePublica,
  linkDeAgendamento,
  fazOsServicos,
  urlDaFoto,
  type VisualAgendamentoPublico,
  conferirRespostasAgenda,
  perguntasDosServicos,
  type PerguntasAgendamento,
  type RespostasDadas,
} from '@pente-fino/shared';
import { Botao, Campo, Carregando, cn, EstadoVazio, Marcador } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  CircleCheck,
  ClipboardList,
  MapPin,
  MessageCircle,
  Phone,
  SearchX,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { guardarHorario } from '@/lib/meus-horarios';
import { InstalarNegocio, MeusHorarios } from './app-do-negocio';
import { IconeMarca } from '../marca';
import { CampoTelefone } from '../campos';
import { PerguntasDoLink } from '../perguntas-do-link';

export function proximosDias(n: number): string[] {
  const hoje = dataLocal(new Date());
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(`${hoje}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

export const chip = (ativo: boolean) =>
  cn(
    'min-h-11 rounded-md border px-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
    ativo
      ? 'border-modulo bg-modulo text-sobre-modulo'
      : 'border-borda bg-superficie hover:border-borda-forte',
  );

/** `slugDaRota` vem de `/b/<slug>` (painel P3); sem ele, lê o `?u=` antigo. */
export function TelaAgendar({ slugDaRota }: { slugDaRota?: string } = {}) {
  return (
    <Suspense fallback={<Carregando />}>
      <Agendar slugDaRota={slugDaRota} />
    </Suspense>
  );
}

function Agendar({ slugDaRota }: { slugDaRota?: string }) {
  const params = useSearchParams();
  // A unidade fica no estado (não só no endereço): trocar de unidade não recria a tela e o
  // cliente não perde o que já escolheu.
  const [slug, setSlug] = useState(slugDaRota ?? params.get('u') ?? '');
  const token = params.get('c') ?? '';
  const pagina = useQuery({
    queryKey: ['publico', slug],
    queryFn: () => api<UnidadePublica>(`publico/agendamento/${slug}`),
    enabled: /^[a-z0-9-]{3,60}$/.test(slug),
    retry: false,
  });
  // Lote 7d: link trocado pelo dono. Antes de dizer "não encontrada", procura o endereço novo e
  // leva até ele (com o resto do endereço, como o ?c= do bot).
  const novo = useQuery({
    queryKey: ['publico', 'endereco-antigo', slug],
    queryFn: () => api<{ slug: string }>(`publico/endereco-antigo/agendamento/${slug}`),
    enabled: pagina.isError,
    retry: false,
  });
  useEffect(() => {
    if (!novo.data) return;
    const resto = window.location.search;
    window.location.replace(`/b/${novo.data.slug}${resto}`);
  }, [novo.data]);

  if (pagina.isError && (novo.isPending || novo.data))
    return (
      <Moldura>
        <Carregando />
      </Moldura>
    );
  if (!/^[a-z0-9-]{3,60}$/.test(slug) || pagina.isError) {
    return (
      <Moldura>
        <EstadoVazio
          icone={SearchX}
          titulo="Página de agendamento não encontrada"
          texto="Confira o link com quem te enviou. Ele pode ter sido trocado ou desligado."
        />
      </Moldura>
    );
  }
  if (pagina.isPending)
    return (
      <Moldura>
        <Carregando />
      </Moldura>
    );
  return <Formulario slug={slug} u={pagina.data} token={token} onTrocouUnidade={setSlug} />;
}

// Pedido do dono em 15/11: com o visual ligado, a página inteira veste o tema (o escolhido ou o
// do site): as cores do app viram as da paleta, a fonte dos títulos e o canto dos botões também.
const RAIOS: Record<VisualAgendamentoPublico['botoes'], [string, string]> = {
  retos: ['0px', '0px'],
  arredondados: ['8px', '12px'],
  pilula: ['22px', '18px'],
};
const misturar = (a: string, b: string, pct: number) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;
/** Fundo escuro? (luminância do papel), para os textos de erro e aviso e os controles nativos. */
function papelEscuro(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 0.4;
}
function estiloDoVisual(v: VisualAgendamentoPublico): React.CSSProperties {
  const p = v.paleta;
  const escuro = papelEscuro(p.papel);
  const [raio, raioGrande] = RAIOS[v.botoes];
  return {
    colorScheme: escuro ? 'dark' : 'light',
    '--fundo': p.papel,
    '--superficie': p.cartao,
    '--superficie-2': misturar(p.tinta, p.cartao, 6),
    '--superficie-3': misturar(p.tinta, p.cartao, 12),
    '--borda': p.linha,
    '--borda-forte': misturar(p.tinta, p.linha, 35),
    '--tinta': p.tinta,
    '--tinta-suave': p.tintaSuave,
    '--tinta-fraca': p.tintaSuave,
    '--acao': v.cor,
    '--sobre-acao': p.escuro,
    '--acao-texto': p.realce,
    '--modulo': v.cor,
    '--modulo-texto': p.realce,
    '--sobre-modulo': p.escuro,
    '--foco': p.tinta,
    '--perigo-texto': escuro ? '#ff8b7c' : '#b0261a',
    '--aviso-texto': escuro ? '#f8b25c' : '#934f00',
    // Os tokens do Tailwind são "inline": troca a fonte por baixo de font-denso.
    '--font-barlow-condensed': FONTE_TITULO[v.fonte],
    '--radius-md': raio,
    '--radius-lg': raioGrande,
  } as React.CSSProperties;
}

export function Moldura({
  children,
  u,
}: {
  children: React.ReactNode;
  u?: {
    nome: string;
    barbearia: string;
    endereco: string | null;
    visual?: VisualAgendamentoPublico | null;
  };
}) {
  const visual = u?.visual ?? null;
  const estilo = visual ? estiloDoVisual(visual) : undefined;
  return (
    <div
      style={estilo}
      className={`${visual ? CLASSES_FONTES : ''} isolate mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-[max(1rem,env(safe-area-inset-left))] pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-10`}
    >
      {/* O fundo do tema cobre a tela toda, não só a coluna do meio. */}
      {visual && <div aria-hidden className="fixed inset-0 -z-20 bg-fundo" />}
      {visual?.capa && visual.capaNoFundo && (
        // Pedido do dono em 14/11: a foto da unidade no fundo, com uma camada escura por cima.
        <div aria-hidden className="fixed inset-0 -z-10">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto já reduzida, em WebP */}
          <img
            src={urlDaFoto(visual.capa, 1600)}
            srcSet={`${urlDaFoto(visual.capa, 640)} 640w, ${urlDaFoto(visual.capa, 1600)} 1600w`}
            sizes="100vw"
            alt=""
            fetchPriority="high"
            className="size-full object-cover"
          />
          <div className="absolute inset-0 bg-fundo/85" />
        </div>
      )}
      {visual?.capa && !visual.capaNoFundo && (
        // eslint-disable-next-line @next/next/no-img-element -- foto já reduzida, em WebP
        <img
          src={urlDaFoto(visual.capa, 1600)}
          srcSet={`${urlDaFoto(visual.capa, 640)} 640w, ${urlDaFoto(visual.capa, 1600)} 1600w`}
          sizes="(min-width: 640px) 576px, 100vw"
          alt=""
          fetchPriority="high"
          className="aspect-[16/7] w-full rounded-lg object-cover"
        />
      )}
      {u && (
        <header className="flex flex-col gap-1">
          {visual?.logo ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- logotipo já reduzido */}
              <img
                src={urlDaFoto(visual.logo, 640)}
                alt=""
                className="h-14 w-auto max-w-[160px] object-contain"
              />
              <p className="text-sm font-semibold uppercase tracking-wider text-modulo-texto">
                {u.nome}
              </p>
            </div>
          ) : (
            <p className="text-sm font-semibold uppercase tracking-wider text-modulo-texto">
              {u.nome}
            </p>
          )}
          <h1 className="font-denso text-4xl font-bold uppercase leading-none">{u.barbearia}</h1>
          {visual?.titulo && <p className="text-xl font-semibold">{visual.titulo}</p>}
          {visual?.texto && <p className="whitespace-pre-line text-tinta-suave">{visual.texto}</p>}
          {u.endereco && (
            <p className="flex items-center gap-1.5 text-tinta-suave">
              <MapPin aria-hidden className="size-4 shrink-0" /> {u.endereco}
            </p>
          )}
          {visual?.site && (
            <a href={visual.site} className="self-start font-semibold underline underline-offset-4">
              Ver o site
            </a>
          )}
        </header>
      )}
      <main className="flex flex-1 flex-col gap-6">{children}</main>
      {visual?.marcaPenteFino !== false && (
        <footer className="flex items-center gap-2 text-sm text-tinta-fraca">
          <IconeMarca className="size-5" /> Agendamento pelo Pente Fino
        </footer>
      )}
    </div>
  );
}

/**
 * Unidade sem serviço com preço ou sem barbeiro (painel A7): em vez de um formulário que não
 * agenda, o jeito de falar com a barbearia.
 */
function SemAgendamentoOnline({ u }: { u: UnidadePublica }) {
  const whatsapp =
    u.linkWhatsappAgendar ?? linkWhatsapp(u.whatsapp, `Olá! Quero marcar um horário na ${u.nome}.`);
  const mapa = u.mapa;
  const classeLink =
    'inline-flex min-h-11 items-center gap-2 font-semibold text-modulo-texto underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco';
  return (
    <section
      aria-labelledby="sem-agendamento"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <h2 id="sem-agendamento" className="text-lg font-semibold">
        Agendamento online indisponível
      </h2>
      <p className="text-tinta-suave">Fale com a gente para marcar o seu horário:</p>
      <ul className="flex flex-col gap-1">
        {whatsapp && (
          <li>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={classeLink}>
              <MessageCircle aria-hidden className="size-5" /> WhatsApp
            </a>
          </li>
        )}
        {u.telefone && (
          <li>
            <a href={`tel:${u.telefone.replace(/\D/g, '')}`} className={classeLink}>
              <Phone aria-hidden className="size-5" /> {formatarTelefone(u.telefone)}
            </a>
          </li>
        )}
        {mapa && (
          <li>
            <a href={mapa} target="_blank" rel="noopener noreferrer" className={classeLink}>
              <MapPin aria-hidden className="size-5" /> Ver no mapa
            </a>
          </li>
        )}
      </ul>
      {!whatsapp && !u.telefone && !mapa && (
        <p className="text-tinta-suave">Ainda não há um contato cadastrado.</p>
      )}
    </section>
  );
}

function Formulario({
  slug,
  u,
  token,
  onTrocouUnidade,
}: {
  slug: string;
  u: UnidadePublica;
  token: string;
  onTrocouUnidade: (slug: string) => void;
}) {
  // Veio pelo link do bot: nome e telefone já preenchidos (o telefone vem do token).
  const doLink = useQuery({
    queryKey: ['publico', slug, 'cliente', token],
    queryFn: () => api<ClienteDoLink>(`publico/agendamento/${slug}/cliente?c=${token}`),
    enabled: /^[A-Za-z0-9_-]{10,20}$/.test(token),
    retry: false,
    staleTime: Infinity,
  });
  const [usarLink, setUsarLink] = useState(true);
  const cliente = usarLink ? doLink.data : undefined;
  // Veio do site com o serviço ou o barbeiro escolhido (?servico=, ?profissional=): já vem
  // marcado, e os horários saem pela duração dele (revisão de 16/11/2026).
  const params = useSearchParams();
  const [servicos, setServicos] = useState<string[]>(() =>
    (params.get('servico') ?? '').split(',').filter((id) => u.servicos.some((s) => s.id === id)),
  );
  const [profissional, setProfissional] = useState<string>(() => {
    const id = params.get('profissional') ?? '';
    return u.profissionais.some((p) => p.id === id) ? id : '';
  });
  const [dia, setDia] = useState(dataLocal(new Date()));
  const [horario, setHorario] = useState<{ inicio: string; profissionalId: string } | null>(null);
  const [nomeDigitado, setNome] = useState<string | null>(null);
  const nome = nomeDigitado ?? cliente?.nome ?? '';
  const [telefone, setTelefone] = useState('');
  // Perguntas do dono antes de marcar (ADR 0031): as dos serviços escolhidos.
  const configPerguntas: PerguntasAgendamento = {
    onde: 'link',
    abertura: '',
    perguntas: u.perguntas ?? [],
  };
  const perguntas = servicos.length ? perguntasDosServicos(configPerguntas, servicos) : [];
  const [respostas, setRespostas] = useState<RespostasDadas>({});
  const blocoPerguntas = useRef<HTMLFieldSetElement>(null);
  // Quem atende sozinho (14/12/2026): não há o que escolher, como já era na conversa do bot.
  const umSoAtende = u.profissionais.length === 1;
  const passo = (n: number) => n + (perguntas.length ? 1 : 0) - (umSoAtende && n > 2 ? 1 : 0);
  const [lembretes, setLembretes] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const quando = useRef<HTMLFieldSetElement>(null);
  const [horarioTomado, setHorarioTomado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<AgendamentoPublicoCriado | null>(null);
  const dias = useMemo(() => proximosDias(14), []);
  const consultas = useQueryClient();
  const [avisoTroca, setAvisoTroca] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);

  /**
   * Troca de unidade sem perder o que o cliente já fez: carrega a unidade nova antes de mudar o
   * endereço (o formulário não some), mantém os serviços que ela faz e os dados digitados e
   * avisa o que mudou. O barbeiro é de cada unidade; o código do link do bot também.
   */
  async function trocarUnidade(novo: string) {
    setTrocando(true);
    setErro(null);
    try {
      const nova = await consultas.fetchQuery({
        queryKey: ['publico', novo],
        queryFn: () => api<UnidadePublica>(`publico/agendamento/${novo}`),
      });
      const t = trocarDeUnidade(servicos, u.servicos, nova.servicos);
      setServicos(t.mantidos);
      setAvisoTroca(avisoDaTroca(t, nova.nome, profissional !== '', formatarMoeda));
      setProfissional('');
      setHorario(null);
      if (cliente) {
        setNome(nome);
        setTelefone(formatarTelefone(cliente.telefone));
        setUsarLink(false);
      }
      onTrocouUnidade(novo);
      window.history.replaceState(null, '', linkDeAgendamento('', novo));
    } catch {
      setErro('Não foi possível abrir a outra unidade. Tente de novo.');
    } finally {
      setTrocando(false);
    }
  }

  const livres = useQuery({
    queryKey: ['publico', slug, 'horarios', servicos.join(','), dia, profissional],
    queryFn: () =>
      api<HorarioLivre[]>(
        `publico/agendamento/${slug}/horarios?data=${dia}&servicoIds=${servicos.join(',')}${profissional ? `&profissionalId=${profissional}` : ''}`,
      ),
    enabled: servicos.length > 0,
  });
  // "Sem preferência": cada horário com o primeiro barbeiro livre nele.
  const opcoes = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of livres.data ?? [])
      for (const i of l.inicios) if (!m.has(i)) m.set(i, l.profissionalId);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [livres.data]);
  // Preço por barbeiro: o do escolhido (ou o do horário, em "sem preferência"); senão, o da unidade.
  const barbeiro = u.profissionais.find((p) => p.id === (horario?.profissionalId || profissional));
  const precoDe = (s: { id: string; preco: number | null }) => barbeiro?.precos[s.id] ?? s.preco;
  const total = servicos.reduce((soma, id) => {
    const s = u.servicos.find((x) => x.id === id);
    return soma + (s ? (precoDe(s) ?? 0) : 0);
  }, 0);
  const duracao = servicos.reduce(
    (s, id) => s + (u.servicos.find((x) => x.id === id)?.duracaoMin ?? 0),
    0,
  );

  if (feito) {
    return (
      <Moldura u={u}>
        <section
          className="flex flex-col gap-4 rounded-lg border-2 border-acao bg-superficie p-5"
          aria-live="polite"
        >
          <CircleCheck aria-hidden className="size-10 text-acao-texto" strokeWidth={1.75} />
          <h2 className="text-2xl font-semibold">Horário marcado</h2>
          <p className="text-lg first-letter:uppercase">
            {formatarDiaPorExtenso(feito.inicio)}, às{' '}
            <strong className="font-denso tabular-nums">{formatarHora(feito.inicio)}</strong>, com{' '}
            {feito.profissional}
          </p>
          <p className="text-tinta-suave">
            {feito.servicos.join(' + ')} · {formatarMoeda(feito.total)}
          </p>
          {textoTolerancia(feito.toleranciaMin) && (
            <p className="text-sm text-tinta-suave">{textoTolerancia(feito.toleranciaMin)}</p>
          )}
          {feito.lembretes === 'ativar' && feito.linkLembretes && (
            <div className="flex flex-col gap-2 rounded-md border border-borda bg-fundo p-4">
              <p className="font-semibold">Falta um passo para os lembretes</p>
              <p className="text-sm text-tinta-suave">
                O WhatsApp só deixa a gente te escrever depois que você manda a primeira mensagem.
                Toque no botão e envie o texto que já vem pronto.
              </p>
              <a
                href={feito.linkLembretes}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-acao px-4 text-lg font-semibold text-sobre-acao focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              >
                <BellRing aria-hidden className="size-5" /> Ativar lembretes no WhatsApp
              </a>
            </div>
          )}
          {feito.linkFicha && (
            <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
              <p className="font-semibold">Falta só responder umas perguntas</p>
              <p className="text-tinta-suave">Leva uns 2 minutos e agiliza o seu atendimento.</p>
              <a
                href={feito.linkFicha}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-acao px-4 text-lg font-semibold text-sobre-acao focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              >
                <ClipboardList aria-hidden className="size-5" /> Responder agora
              </a>
            </div>
          )}
          {feito.podeAntecipar && <AvisarAntes token={feito.linkGerenciar.split('t=')[1] ?? ''} />}
          {feito.lembretes === 'ligados' && (
            <p className="flex items-center gap-2 text-tinta-suave">
              <BellRing aria-hidden className="size-5 shrink-0" /> Você vai receber o lembrete pelo
              WhatsApp.
            </p>
          )}
          {feito.linkWhatsapp && feito.lembretes !== 'ativar' && (
            <a
              href={feito.linkWhatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-acao px-4 text-lg font-semibold text-sobre-acao focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            >
              <MessageCircle aria-hidden className="size-5" /> Confirmar pelo WhatsApp
            </a>
          )}
          <a
            href={feito.linkGerenciar}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-borda-forte bg-superficie px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
          >
            <CalendarClock aria-hidden className="size-5" /> Ver, remarcar ou cancelar
          </a>
          {/* Painel P6: o celular abre o arquivo direto na agenda, com lembrete 1 h antes. */}
          <a
            href={`data:text/calendar;charset=utf-8,${encodeURIComponent(
              arquivoCalendario({
                id: feito.linkGerenciar.split('t=')[1] ?? feito.inicio,
                inicio: feito.inicio,
                duracaoMin: duracao,
                titulo: `${feito.servicos.join(' + ')} · ${u.barbearia}`,
                local: u.endereco,
                descricao: `Com ${feito.profissional}. Ver, remarcar ou cancelar: ${
                  typeof window === 'undefined'
                    ? feito.linkGerenciar
                    : new URL(feito.linkGerenciar, window.location.origin).toString()
                }`,
              }),
            )}`}
            download="horario.ics"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-borda-forte bg-superficie px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
          >
            <CalendarPlus aria-hidden className="size-5" /> Adicionar ao calendário
          </a>
          <p className="text-sm text-tinta-suave">
            Guarde este link: é por ele que você muda o horário sem precisar ligar
            {u.telefone ? ` (ou fale com a gente: ${formatarTelefone(u.telefone)})` : ''}.
          </p>
        </section>
        <InstalarNegocio nome={u.barbearia} />
      </Moldura>
    );
  }

  return (
    <Moldura u={u}>
      <MeusHorarios key={slug} slug={slug} />
      {/* Quem veio pela conversa do WhatsApp já está na unidade que quer: nada a escolher. */}
      {u.outrasUnidades.length > 0 && !token && (
        <EscolherUnidade
          outras={u.outrasUnidades}
          trocando={trocando}
          onTrocar={(novo) => void trocarUnidade(novo)}
        />
      )}
      {avisoTroca && <Aviso tom="info">{avisoTroca}</Aviso>}
      {u.servicos.length === 0 || u.profissionais.length === 0 ? (
        <SemAgendamentoOnline u={u} />
      ) : (
        <>
          {u.linkWhatsappAgendar && (
            <a
              href={u.linkWhatsappAgendar}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-modulo-texto underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            >
              <MessageCircle aria-hidden className="size-5" /> Prefere marcar pelo WhatsApp?
            </a>
          )}
          <form
            method="post"
            noValidate
            className="flex flex-col gap-8"
            onSubmit={async (e) => {
              e.preventDefault();
              setErro(null);
              if (!horario) return setErro('Escolha um horário.');
              const falta = conferirRespostasAgenda(configPerguntas, servicos, respostas).erros[0];
              if (falta) {
                setErro(falta.mensagem);
                blocoPerguntas.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                return;
              }
              setEnviando(true);
              try {
                const criado = await api<AgendamentoPublicoCriado>(`publico/agendamento/${slug}`, {
                  corpo: {
                    nome,
                    telefone,
                    servicoIds: servicos,
                    profissionalId: horario.profissionalId,
                    inicio: horario.inicio,
                    lembretes: u.lembretesWhatsapp && lembretes,
                    ...(perguntas.length
                      ? {
                          respostas: Object.fromEntries(
                            perguntas.flatMap((p) =>
                              respostas[p.id] === undefined ? [] : [[p.id, respostas[p.id]!]],
                            ),
                          ),
                        }
                      : {}),
                    ...(cliente ? { c: token } : {}),
                  },
                });
                guardarHorario({
                  slug,
                  token: criado.linkGerenciar.split('t=')[1] ?? '',
                  inicio: criado.inicio,
                });
                setFeito(criado);
              } catch (er) {
                // Reteste de 07/12/2026: outra pessoa pegou o horário e o "Agendar 14h" continuava
                // ativo. Tira a escolha, atualiza a lista (sem o horário ocupado) e leva até ela.
                if (er instanceof ErroApi && er.status === 409) {
                  setHorario(null);
                  setHorarioTomado(`${er.message} A lista foi atualizada: escolha outro horário.`);
                  await livres.refetch();
                  quando.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  return;
                }
                setErro(
                  er instanceof ErroApi
                    ? (er.campos[0]?.mensagem ?? er.message)
                    : 'Não foi possível agendar. Tente de novo.',
                );
                void livres.refetch();
              } finally {
                setEnviando(false);
              }
            }}
          >
            <fieldset className="min-w-0">
              <legend className="mb-2 text-lg font-semibold">1. O que você vai fazer?</legend>
              <div className="flex flex-col gap-2">
                {u.servicos.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-borda bg-superficie px-3"
                  >
                    <Marcador
                      id={`servico-${s.id}`}
                      rotulo={`${s.nome} · ${s.duracaoMin} min`}
                      checked={servicos.includes(s.id)}
                      onChange={(e) => {
                        setHorario(null);
                        const novos = e.target.checked
                          ? [...servicos, s.id]
                          : servicos.filter((x) => x !== s.id);
                        setServicos(novos);
                        // P5: o barbeiro escolhido não faz o serviço novo? Volta a "Sem preferência".
                        const escolhido = u.profissionais.find((p) => p.id === profissional);
                        if (escolhido && !fazOsServicos(escolhido.servicoIds ?? [], novos))
                          setProfissional('');
                      }}
                    />
                    <span className="font-denso text-lg tabular-nums">
                      {precoDe(s) !== null ? formatarMoeda(precoDe(s)!) : ''}
                    </span>
                  </div>
                ))}
              </div>
            </fieldset>

            {perguntas.length > 0 && (
              <fieldset ref={blocoPerguntas} className="min-w-0 scroll-mt-24">
                <legend className="mb-2 text-lg font-semibold">2. Responda antes de marcar</legend>
                <PerguntasDoLink
                  perguntas={perguntas}
                  respostas={respostas}
                  onMudar={(r) => {
                    setErro(null);
                    setRespostas(r);
                  }}
                />
              </fieldset>
            )}

            {!umSoAtende && (
              <fieldset className="min-w-0">
                <legend className="mb-2 text-lg font-semibold">{passo(2)}. Com quem?</legend>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: '', nome: 'Sem preferência' },
                      // P5: só quem faz todos os serviços escolhidos.
                      ...u.profissionais.filter((p) => fazOsServicos(p.servicoIds ?? [], servicos)),
                    ].map((p) => (
                      <button
                        key={p.id || 'qualquer'}
                        type="button"
                        aria-pressed={profissional === p.id}
                        className={chip(profissional === p.id)}
                        onClick={() => {
                          setProfissional(p.id);
                          setHorario(null);
                        }}
                      >
                        <span className="inline-flex items-center gap-2">
                          {'foto' in p && p.foto && (
                            // eslint-disable-next-line @next/next/no-img-element -- foto já reduzida
                            <img
                              src={urlDaFoto(p.foto, 640)}
                              alt=""
                              className="size-8 rounded-full object-cover"
                            />
                          )}
                          {p.nome}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </fieldset>
            )}

            <fieldset ref={quando} className="min-w-0 scroll-mt-24">
              <legend className="mb-2 text-lg font-semibold">{passo(3)}. Quando?</legend>
              {horarioTomado && (
                <div className="mb-3">
                  <Aviso tom="aviso">{horarioTomado}</Aviso>
                </div>
              )}
              <div className="flex flex-col gap-3">
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                  {dias.map((d) => {
                    const x = new Date(`${d}T12:00:00Z`);
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={dia === d}
                        aria-label={formatarDiaPorExtenso(`${d}T12:00:00Z`)}
                        className={cn(
                          chip(dia === d),
                          'flex min-w-14 shrink-0 flex-col items-center py-1 leading-tight',
                        )}
                        onClick={() => {
                          setDia(d);
                          setHorario(null);
                        }}
                      >
                        <span className="text-xs uppercase">
                          {NOMES_DIAS_CURTOS[x.getUTCDay()]}
                        </span>
                        <span className="font-denso text-xl tabular-nums">{x.getUTCDate()}</span>
                      </button>
                    );
                  })}
                </div>
                {servicos.length === 0 ? (
                  <p className="text-tinta-suave">Escolha o serviço para ver os horários.</p>
                ) : livres.isPending ? (
                  <p className="text-tinta-suave">Procurando horários…</p>
                ) : opcoes.length === 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="flex items-center gap-2 text-tinta-suave">
                      <CalendarCheck aria-hidden className="size-5" /> Sem horário livre neste dia.
                      Tente outro dia{profissional ? ' ou outra pessoa da equipe' : ''}
                      {u.listaEspera ? ', ou peça para ser avisado.' : '.'}
                    </p>
                    {u.listaEspera && (
                      <AvisarSeVagar
                        slug={slug}
                        corpo={{
                          nome: cliente?.nome ?? nome,
                          telefone: cliente?.telefone ?? telefone,
                          servicoIds: servicos,
                          profissionalId: profissional || null,
                          dia,
                          ...(cliente ? { c: token } : {}),
                        }}
                      />
                    )}
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label={`Horários livres (${duracao} min)`}
                  >
                    {opcoes.map(([inicio, profissionalId]) => (
                      <button
                        key={inicio}
                        type="button"
                        aria-pressed={horario?.inicio === inicio}
                        className={cn(
                          chip(horario?.inicio === inicio),
                          'min-w-18 font-denso text-lg tabular-nums',
                        )}
                        onClick={() => {
                          setHorario({ inicio, profissionalId });
                          setHorarioTomado(null);
                        }}
                      >
                        {formatarHora(inicio)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </fieldset>

            <fieldset className="min-w-0">
              <legend className="mb-2 text-lg font-semibold">{passo(4)}. Seus dados</legend>
              <div className="flex flex-col gap-4">
                <Campo
                  id="agendar-nome"
                  rotulo="Nome"
                  autoComplete="name"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
                {cliente ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium">WhatsApp</p>
                    <p className="flex flex-wrap items-center gap-x-3 font-denso text-lg tabular-nums">
                      {formatarTelefone(cliente.telefone)}
                      <button
                        type="button"
                        className="min-h-11 font-sans text-sm font-semibold text-modulo-texto underline-offset-4 hover:underline"
                        onClick={() => {
                          setUsarLink(false);
                          setNome('');
                        }}
                      >
                        Não é você?
                      </button>
                    </p>
                  </div>
                ) : (
                  <CampoTelefone
                    id="agendar-telefone"
                    rotulo="WhatsApp"
                    obrigatorio
                    dica="Com DDD. Usamos para confirmar o horário."
                    valor={telefone}
                    onValor={setTelefone}
                  />
                )}
                {u.lembretesWhatsapp && (
                  <Marcador
                    id="agendar-lembretes"
                    rotulo="Quero receber lembrete do horário pelo WhatsApp"
                    checked={lembretes}
                    onChange={(e) => setLembretes(e.target.checked)}
                  />
                )}
              </div>
            </fieldset>

            {erro && <Aviso tom="erro">{erro}</Aviso>}
            <Botao
              type="submit"
              larguraTotal
              className="min-h-12 text-lg"
              carregando={enviando}
              disabled={
                !horario ||
                nome.trim().length < 2 ||
                (!cliente && telefone.replace(/\D/g, '').length < 10)
              }
            >
              {horario
                ? `Agendar ${formatarHora(horario.inicio)} · ${formatarMoeda(total)}`
                : 'Agendar'}
            </Botao>
          </form>
          <InstalarNegocio nome={u.barbearia} />
        </>
      )}
    </Moldura>
  );
}

/**
 * Saída discreta para outra unidade da barbearia (em geral, em outra cidade): o link já é da
 * unidade certa na maioria das vezes, então o cliente não precisa decidir nada para agendar.
 */
function EscolherUnidade({
  outras,
  trocando,
  onTrocar,
}: {
  outras: UnidadePublica['outrasUnidades'];
  trocando: boolean;
  onTrocar: (slug: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <section aria-label="Outras unidades" className="-mt-3 flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls="outras-unidades"
        onClick={() => setAberto(!aberto)}
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-tinta-suave underline-offset-4 hover:text-tinta hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
      >
        Agendar em outra unidade
        <ChevronDown
          aria-hidden
          className={cn('size-4 transition-transform', aberto && 'rotate-180')}
        />
      </button>
      {aberto && (
        <ul id="outras-unidades" className="flex flex-col gap-2" aria-label="Outras unidades">
          {outras.map((o) => (
            <li key={o.slug}>
              <button
                type="button"
                disabled={trocando}
                onClick={() => {
                  setAberto(false);
                  onTrocar(o.slug);
                }}
                className="flex min-h-11 w-full flex-col items-start rounded-md border border-borda bg-superficie px-3 py-2 text-left hover:border-borda-forte focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:opacity-60"
              >
                <span className="font-semibold">{o.nome}</span>
                {o.endereco && (
                  <span className="flex items-center gap-1 text-sm text-tinta-suave">
                    <MapPin aria-hidden className="size-3.5 shrink-0" /> {o.endereco}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ativar os avisos: ligados já, ou o botão que abre a conversa com o bot. */
function ResultadoDoAviso({ r, texto }: { r: EsperaPublicaCriada; texto: string }) {
  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <p className="flex items-center gap-2 text-acao-texto">
        <BellRing aria-hidden className="size-5 shrink-0" /> {texto}
      </p>
      {r.lembretes === 'ativar' && r.linkLembretes && (
        <a
          href={r.linkLembretes}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-md bg-acao px-4 font-semibold text-sobre-acao focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
        >
          <MessageCircle aria-hidden className="size-5" /> Ativar avisos no WhatsApp
        </a>
      )}
    </div>
  );
}

/** Dia sem horário livre: entra na lista de espera do dia pelo site. */
function AvisarSeVagar({ slug, corpo }: { slug: string; corpo: Record<string, unknown> }) {
  const [r, setR] = useState<EsperaPublicaCriada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (r)
    return (
      <ResultadoDoAviso
        r={r}
        texto="Combinado! Se vagar um horário nesse dia, avisamos pelo WhatsApp."
      />
    );
  return (
    <div className="flex flex-col gap-2">
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao
        type="button"
        variante="secundario"
        className="self-start"
        carregando={enviando}
        onClick={async () => {
          setErro(null);
          setEnviando(true);
          try {
            setR(await api<EsperaPublicaCriada>(`publico/agendamento/${slug}/espera`, { corpo }));
          } catch (e) {
            setErro(
              e instanceof ErroApi
                ? (e.campos[0]?.mensagem ?? e.message)
                : 'Não deu certo. Tente de novo.',
            );
          } finally {
            setEnviando(false);
          }
        }}
      >
        <BellRing aria-hidden className="size-5" /> Avise-me se vagar neste dia
      </Botao>
      <p className="text-sm text-tinta-suave">Preencha seu nome e WhatsApp lá embaixo antes.</p>
    </div>
  );
}

/** Confirmação: foi empurrado para depois; oferece avisar se vagar antes. */
function AvisarAntes({ token }: { token: string }) {
  const [r, setR] = useState<EsperaPublicaCriada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (r)
    return (
      <ResultadoDoAviso r={r} texto="Combinado! Se vagar um horário antes do seu, avisamos." />
    );
  return (
    <div className="flex flex-col gap-2 rounded-md border border-borda p-4">
      <p className="font-semibold">Queria mais cedo?</p>
      <p className="text-sm text-tinta-suave">
        Os horários antes deste estavam ocupados. Se algum vagar, avisamos pelo WhatsApp e você
        troca respondendo 1.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao
        type="button"
        variante="secundario"
        className="self-start"
        carregando={enviando}
        onClick={async () => {
          setErro(null);
          setEnviando(true);
          try {
            setR(
              await api<EsperaPublicaCriada>(`publico/horario/${token}/antecipar`, { corpo: {} }),
            );
          } catch (e) {
            setErro(e instanceof ErroApi ? e.message : 'Não deu certo. Tente de novo.');
          } finally {
            setEnviando(false);
          }
        }}
      >
        <BellRing aria-hidden className="size-5" /> Me avise se vagar antes
      </Botao>
    </div>
  );
}
