'use client';

// Aba Postagens (ADR 0026, I4): escrever a postagem vendo como fica no feed, publicar agora,
// agendar ou guardar. Quem publica é o worker; a lista se atualiza sozinha enquanto algo está saindo.
import {
  contarHashtags,
  erroDaLegenda,
  erroDoHorarioDaPostagem,
  formatarDataHora,
  ANTECEDENCIA_POSTAGEM_MIN,
  MAXIMO_FOTOS_POSTAGEM,
  MAXIMO_HASHTAGS_INSTAGRAM,
  MAXIMO_LEGENDA_INSTAGRAM,
  type AcaoPostagem,
  type FotoPostagem,
  type PostagemInstagram,
  type PostagensInstagram as Dados,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, EstadoVazio, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, AtSign, ExternalLink, ImagePlus, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { deCampoSeguro, paraCampo } from '@/lib/campo-data-hora';
import { Aviso } from '../aviso';
import { Estado } from '../pagina';
import { reduzirFoto } from '../site-barbearia/campo-foto';

const CHAVE = ['instagram', 'postagens'];
/** O lado maior antes de enviar: em pé, sobra mais de 1.080 de largura depois do corte. */
const LADO_POSTAGEM = 2000;
const mensagemDe = (e: unknown, padrao: string) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : padrao;

export function PostagensInstagram() {
  const q = useQuery({
    queryKey: CHAVE,
    queryFn: () => api<Dados>('instagram/postagens'),
    // Saindo agora: confere a cada 5 segundos; senão, de minuto em minuto (as agendadas mudam).
    refetchInterval: (c) =>
      c.state.data?.postagens.some(
        (p) =>
          p.status === 'publicando' ||
          (p.status === 'agendada' && new Date(p.agendadaPara!).getTime() <= Date.now()),
      )
        ? 5_000
        : 60_000,
  });
  const [editando, setEditando] = useState<PostagemInstagram | null>(null);
  // Muda a cada postagem guardada ou aberta: o formulário recomeça.
  const [vez, setVez] = useState(0);
  const [feito, setFeito] = useState<string | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  const abrir = (p: PostagemInstagram | null) => {
    setEditando(p);
    setVez((v) => v + 1);
    setFeito(null);
    topo.current?.scrollIntoView({ block: 'start' });
    topo.current?.focus({ preventScroll: true });
  };

  return (
    <Estado consulta={q}>
      {() => {
        const d = q.data!;
        if (d.contas.length === 0 && d.postagens.length === 0)
          return (
            <EstadoVazio
              icone={AtSign}
              titulo="Conecte o Instagram para postar por aqui"
              texto="Com a conta conectada em Conta e bot (só o dono conecta), você publica fotos e agenda as próximas sem sair do painel."
            />
          );
        return (
          <div className="flex flex-col gap-10">
            <div ref={topo} tabIndex={-1} className="scroll-mt-20 outline-none">
              {feito && (
                <Aviso tom="sucesso" className="mb-5">
                  {feito}
                </Aviso>
              )}
              <FormularioPostagem
                key={vez}
                contas={d.contas}
                inicial={editando}
                onSalvo={(texto) => {
                  abrir(null);
                  setFeito(texto);
                }}
                onCancelar={() => abrir(null)}
              />
            </div>
            <Listas dados={d} onEditar={abrir} />
          </div>
        );
      }}
    </Estado>
  );
}

const FEITO: Record<AcaoPostagem, string> = {
  agora: 'Postagem a caminho do Instagram. Ela aparece em Publicadas em instantes.',
  agendar: 'Postagem agendada.',
  rascunho: 'Rascunho guardado.',
};

function FormularioPostagem({
  contas,
  inicial,
  onSalvo,
  onCancelar,
}: {
  contas: Dados['contas'];
  inicial: PostagemInstagram | null;
  onSalvo: (texto: string) => void;
  onCancelar: () => void;
}) {
  const id = useId();
  const cliente = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [unidadeId, setUnidadeId] = useState(
    inicial?.unidadeId ?? contas.find((c) => c.conectado)?.unidadeId ?? contas[0]?.unidadeId ?? '',
  );
  const [fotos, setFotos] = useState<FotoPostagem[]>(inicial?.fotos ?? []);
  const [legenda, setLegenda] = useState(inicial?.legenda ?? '');
  const [agendar, setAgendar] = useState(inicial?.status === 'agendada');
  const [quando, setQuando] = useState(
    inicial?.status === 'agendada' && inicial.agendadaPara ? paraCampo(inicial.agendadaPara) : '',
  );
  const [primeiroHorario] = useState(() =>
    paraCampo(new Date(Date.now() + (ANTECEDENCIA_POSTAGEM_MIN + 1) * 60_000).toISOString()),
  );
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [salvando, setSalvando] = useState<AcaoPostagem | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroHorario, setErroHorario] = useState<string | null>(null);

  const conta = contas.find((c) => c.unidadeId === unidadeId);
  const erroLegenda = erroDaLegenda(legenda.trim());
  const ocupado = enviandoFoto || salvando !== null;

  async function escolherFotos(arquivos: FileList | null) {
    const lista = [...(arquivos ?? [])];
    if (!lista.length) return;
    setErro(null);
    const cabem = MAXIMO_FOTOS_POSTAGEM - fotos.length;
    setEnviandoFoto(true);
    try {
      for (const arquivo of lista.slice(0, cabem)) {
        const corpo = await reduzirFoto(arquivo, LADO_POSTAGEM).catch(() => {
          throw new ErroApi(
            400,
            'foto_invalida',
            `Não deu para abrir "${arquivo.name}". Use uma foto JPG, PNG ou WebP.`,
          );
        });
        const f = await api<FotoPostagem>('instagram/postagens/fotos', { corpo });
        setFotos((atual) => [...atual, f]);
      }
      if (lista.length > cabem)
        setErro(`Cabem ${MAXIMO_FOTOS_POSTAGEM} fotos por postagem: as demais ficaram de fora.`);
    } catch (e) {
      setErro(mensagemDe(e, 'Não deu para enviar a foto. Tente de novo.'));
    } finally {
      setEnviandoFoto(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  const mover = (de: number, para: number) =>
    setFotos((atual) => {
      const nova = [...atual];
      const [f] = nova.splice(de, 1);
      nova.splice(para, 0, f!);
      return nova;
    });

  async function salvar(acao: AcaoPostagem) {
    setErro(null);
    setErroHorario(null);
    if (erroLegenda) return;
    if (acao !== 'rascunho' && fotos.length === 0) {
      setErro('Escolha pelo menos uma foto.');
      return;
    }
    const iso = acao === 'agendar' ? deCampoSeguro(quando) : null;
    if (acao === 'agendar') {
      const e = erroDoHorarioDaPostagem(new Date(iso ?? NaN), new Date());
      if (e) {
        setErroHorario(e);
        return;
      }
    }
    setSalvando(acao);
    try {
      const r = await api<Dados>(`instagram/postagens${inicial ? `/${inicial.id}` : ''}`, {
        metodo: inicial ? 'PUT' : 'POST',
        corpo: {
          unidadeId,
          legenda,
          fotos: fotos.map((f) => f.id),
          acao,
          ...(iso ? { agendadaPara: iso } : {}),
        },
      });
      cliente.setQueryData(CHAVE, r);
      onSalvo(iso ? `Postagem agendada para ${formatarDataHora(iso)}.` : FEITO[acao]);
    } catch (e) {
      setErro(mensagemDe(e, 'Não deu para guardar. Tente de novo.'));
      setConfirmar(false);
      setSalvando(null);
    }
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="flex flex-col gap-5">
      <h2 id={`${id}-titulo`} className="text-xl font-semibold">
        {inicial ? 'Mudar postagem' : 'Nova postagem'}
      </h2>
      {conta && !conta.conectado && (
        <Aviso tom="aviso">
          O Instagram @{conta.usuario} está desconectado. Dá para guardar rascunho; para publicar,
          conecte de novo em Conta e bot.
        </Aviso>
      )}
      {!conta && (
        <Aviso tom="aviso">
          Esta unidade está sem Instagram conectado. Dá para guardar rascunho; para publicar,
          conecte em Conta e bot.
        </Aviso>
      )}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-5">
          {contas.length > 1 && (
            <Selecao
              id={`${id}-conta`}
              rotulo="Publicar em"
              value={unidadeId}
              onChange={(e) => setUnidadeId(e.target.value)}
              opcoes={contas.map((c) => ({
                valor: c.unidadeId,
                rotulo: `@${c.usuario} (${c.unidade})`,
              }))}
            />
          )}
          <div className="flex flex-col gap-2">
            <p id={`${id}-fotos`} className="text-sm font-medium">
              Fotos ({fotos.length} de {MAXIMO_FOTOS_POSTAGEM})
            </p>
            {fotos.length > 0 && (
              <ol aria-labelledby={`${id}-fotos`} className="flex flex-wrap gap-3">
                {fotos.map((f, i) => (
                  <li key={f.id} className="flex w-24 flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- endereço assinado */}
                    <img
                      src={f.url}
                      alt={`Foto ${i + 1}`}
                      className="aspect-square w-full rounded-md border border-borda object-cover"
                    />
                    <div className="flex">
                      <BotaoDaFoto
                        rotulo={`Passar a foto ${i + 1} para antes`}
                        desligado={i === 0 || ocupado}
                        onClick={() => mover(i, i - 1)}
                      >
                        <ArrowLeft aria-hidden className="size-4" />
                      </BotaoDaFoto>
                      <BotaoDaFoto
                        rotulo={`Passar a foto ${i + 1} para depois`}
                        desligado={i === fotos.length - 1 || ocupado}
                        onClick={() => mover(i, i + 1)}
                      >
                        <ArrowRight aria-hidden className="size-4" />
                      </BotaoDaFoto>
                      <BotaoDaFoto
                        rotulo={`Tirar a foto ${i + 1}`}
                        desligado={ocupado}
                        onClick={() => setFotos((a) => a.filter((x) => x.id !== f.id))}
                      >
                        <X aria-hidden className="size-4" />
                      </BotaoDaFoto>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <input
              ref={entrada}
              type="file"
              multiple
              tabIndex={-1}
              accept="image/jpeg,image/png,image/webp"
              aria-label="Fotos da postagem"
              className="sr-only"
              onChange={(e) => void escolherFotos(e.target.files)}
            />
            <Botao
              variante="secundario"
              className="self-start"
              carregando={enviandoFoto}
              disabled={fotos.length >= MAXIMO_FOTOS_POSTAGEM || salvando !== null}
              onClick={() => entrada.current?.click()}
            >
              <ImagePlus aria-hidden className="size-5" />
              {fotos.length ? 'Pôr mais fotos' : 'Escolher fotos'}
            </Botao>
            {fotos.length > 1 && (
              <p className="text-sm text-tinta-suave">
                No carrossel, todas saem na proporção da primeira foto.
              </p>
            )}
          </div>
          <CampoTexto
            id={`${id}-legenda`}
            rotulo="Legenda"
            rows={5}
            value={legenda}
            onChange={(e) => setLegenda(e.target.value)}
            erro={erroLegenda ?? undefined}
            dica={`${legenda.length.toLocaleString('pt-BR')} de ${MAXIMO_LEGENDA_INSTAGRAM.toLocaleString('pt-BR')} letras, ${contarHashtags(legenda)} de ${MAXIMO_HASHTAGS_INSTAGRAM} hashtags`}
          />
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium">Quando publicar</legend>
            {(
              [
                [false, 'Agora'],
                [true, 'Escolher dia e hora'],
              ] as const
            ).map(([valor, rotulo]) => (
              <label key={rotulo} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name={`${id}-quando`}
                  className="size-5 accent-[var(--modulo)]"
                  checked={agendar === valor}
                  onChange={() => {
                    setAgendar(valor);
                    setErroHorario(null);
                  }}
                />
                {rotulo}
              </label>
            ))}
            {agendar && (
              <div className="max-w-xs">
                <Campo
                  id={`${id}-hora`}
                  rotulo="Dia e hora"
                  type="datetime-local"
                  dica="Horário de Brasília"
                  min={primeiroHorario}
                  value={quando}
                  erro={erroHorario ?? undefined}
                  onChange={(e) => {
                    setQuando(e.target.value);
                    setErroHorario(null);
                  }}
                />
              </div>
            )}
          </fieldset>
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          <div className="flex flex-wrap gap-3">
            <Botao
              carregando={salvando === 'agora' || salvando === 'agendar'}
              disabled={ocupado || !conta?.conectado}
              onClick={() => {
                if (agendar) return void salvar('agendar');
                if (erroLegenda) return;
                if (fotos.length === 0) return setErro('Escolha pelo menos uma foto.');
                setErro(null);
                setConfirmar(true);
              }}
            >
              {agendar ? 'Agendar postagem' : 'Publicar agora'}
            </Botao>
            <Botao
              variante="secundario"
              carregando={salvando === 'rascunho'}
              disabled={ocupado}
              onClick={() => void salvar('rascunho')}
            >
              Guardar rascunho
            </Botao>
            {inicial && (
              <Botao variante="fantasma" disabled={ocupado} onClick={onCancelar}>
                Cancelar mudança
              </Botao>
            )}
          </div>
        </div>
        <PreviaDoFeed usuario={conta?.usuario ?? 'seu.instagram'} fotos={fotos} legenda={legenda} />
      </div>
      <ModalConfirmacao
        aberto={confirmar}
        titulo="Publicar agora?"
        descricao={`Sai no perfil @${conta?.usuario ?? ''} em instantes. Depois de publicada, só dá para mudar ou apagar pelo aplicativo do Instagram.`}
        textoConfirmar="Publicar"
        carregando={salvando === 'agora'}
        onConfirmar={() => void salvar('agora')}
        onCancelar={() => setConfirmar(false)}
      />
    </section>
  );
}

function BotaoDaFoto({
  rotulo,
  desligado,
  onClick,
  children,
}: {
  rotulo: string;
  desligado: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      disabled={desligado}
      onClick={onClick}
      className="grid min-h-11 flex-1 place-items-center rounded-md text-tinta-suave hover:bg-superficie-2 hover:text-tinta focus-visible:outline-2 focus-visible:outline-foco disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** No feed, a legenda aparece cortada por volta daqui, com "mais". */
const CORTE_LEGENDA = 125;

/** Como fica no feed: proporção da primeira foto, carrossel que desliza e a legenda cortada. */
function PreviaDoFeed({
  usuario,
  fotos,
  legenda,
}: {
  usuario: string;
  fotos: FotoPostagem[];
  legenda: string;
}) {
  const [inteira, setInteira] = useState(false);
  const texto = legenda.trim();
  const cortada = texto.length > CORTE_LEGENDA && !inteira;
  const primeira = fotos[0];
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-medium">Como fica no feed</figcaption>
      <div className="overflow-hidden rounded-lg border border-borda bg-superficie">
        <p className="flex items-center gap-2 px-3 py-2.5 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-full bg-superficie-3" aria-hidden>
            <AtSign className="size-4" />
          </span>
          <span className="truncate">{usuario}</span>
        </p>
        {primeira ? (
          <div
            role="group"
            aria-label={fotos.length > 1 ? 'Fotos do carrossel, deslize para ver' : 'Foto'}
            tabIndex={fotos.length > 1 ? 0 : undefined}
            className="flex snap-x snap-mandatory overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco"
            style={{ aspectRatio: `${primeira.largura} / ${primeira.altura}` }}
          >
            {fotos.map((f, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- endereço assinado da foto
              <img
                key={f.id}
                src={f.url}
                alt={`Foto ${i + 1} de ${fotos.length}`}
                className="h-full w-full shrink-0 snap-center object-cover"
              />
            ))}
          </div>
        ) : (
          <p className="grid aspect-[2/1] place-items-center lg:aspect-[4/5] bg-superficie-2 p-6 text-center text-sm text-tinta-suave">
            A primeira foto aparece aqui
          </p>
        )}
        <div className="px-3 py-3 text-sm">
          {texto ? (
            <p className="break-words whitespace-pre-line">
              <strong>{usuario}</strong>{' '}
              {cortada ? `${texto.slice(0, CORTE_LEGENDA).trimEnd()}... ` : texto}
              {cortada && (
                <button
                  type="button"
                  onClick={() => setInteira(true)}
                  className="text-tinta-suave underline underline-offset-4"
                >
                  mais
                </button>
              )}
            </p>
          ) : (
            <p className="text-tinta-suave">Sem legenda</p>
          )}
        </div>
      </div>
    </figure>
  );
}

function Listas({ dados, onEditar }: { dados: Dados; onEditar: (p: PostagemInstagram) => void }) {
  const cliente = useQueryClient();
  const [apagar, setApagar] = useState<PostagemInstagram | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const de = (...s: PostagemInstagram['status'][]) =>
    dados.postagens.filter((p) => s.includes(p.status));
  const usuarioDe = (p: PostagemInstagram) =>
    dados.contas.length > 1
      ? dados.contas.find((c) => c.unidadeId === p.unidadeId)?.usuario
      : undefined;
  const publicadas = de('publicada');
  const grupos = [
    { titulo: 'Não saíram', itens: de('falhou') },
    { titulo: 'Agendadas', itens: de('agendada', 'publicando') },
    { titulo: 'Rascunhos', itens: de('rascunho') },
  ].filter((g) => g.itens.length > 0 || g.titulo === 'Agendadas');

  async function confirmarApagar() {
    if (!apagar) return;
    setApagando(true);
    setErro(null);
    try {
      cliente.setQueryData(
        CHAVE,
        await api<Dados>(`instagram/postagens/${apagar.id}`, { metodo: 'DELETE' }),
      );
    } catch (e) {
      setErro(mensagemDe(e, 'Não deu para apagar. Tente de novo.'));
    } finally {
      setApagando(false);
      setApagar(null);
    }
  }

  return (
    <>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {grupos.map((g) => (
        <section key={g.titulo} aria-label={g.titulo} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{g.titulo}</h2>
          {g.itens.length === 0 ? (
            <p className="text-tinta-suave">
              Nada agendado. Escolha dia e hora na postagem para ela sair sozinha.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
              {g.itens.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
                  <Miniatura p={p} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="line-clamp-2 font-medium break-words">
                      {p.legenda || 'Sem legenda'}
                    </p>
                    <p className="text-sm text-tinta-suave">
                      {usuarioDe(p) && `@${usuarioDe(p)}, `}
                      {quandoSai(p)}
                    </p>
                    {p.erro && (
                      <p
                        className={`text-sm ${p.status === 'falhou' ? 'text-perigo-texto' : 'text-aviso-texto'}`}
                      >
                        {p.erro}
                      </p>
                    )}
                  </div>
                  {p.status !== 'publicando' && (
                    <div className="flex gap-2">
                      <Botao
                        variante="secundario"
                        aria-label={`${p.status === 'falhou' ? 'Tentar de novo' : 'Mudar'}: ${p.legenda.slice(0, 40) || 'sem legenda'}`}
                        onClick={() => onEditar(p)}
                      >
                        {p.status === 'falhou' ? 'Tentar de novo' : 'Mudar'}
                      </Botao>
                      <Botao
                        variante="fantasma"
                        aria-label={`Apagar: ${p.legenda.slice(0, 40) || 'sem legenda'}`}
                        onClick={() => setApagar(p)}
                      >
                        Apagar
                      </Botao>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <section aria-label="Publicadas" className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Publicadas</h2>
        {publicadas.length === 0 ? (
          <p className="text-tinta-suave">O que você publicar por aqui aparece nesta lista.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {publicadas.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 text-sm">
                <Miniatura p={p} grande />
                <p className="line-clamp-2 break-words">{p.legenda || 'Sem legenda'}</p>
                <p className="text-tinta-suave">
                  {usuarioDe(p) && `@${usuarioDe(p)}, `}
                  {p.publicadaEm && formatarDataHora(p.publicadaEm)}
                </p>
                {p.link && (
                  <a
                    href={p.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4"
                  >
                    Ver no Instagram
                    <ExternalLink aria-hidden className="size-4" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ModalConfirmacao
        aberto={apagar !== null}
        titulo="Apagar esta postagem?"
        descricao={
          apagar?.status === 'agendada'
            ? 'Ela não vai mais sair no Instagram, e as fotos são apagadas daqui.'
            : 'A legenda e as fotos são apagadas daqui.'
        }
        textoConfirmar="Apagar"
        tom="perigo"
        carregando={apagando}
        onConfirmar={() => void confirmarApagar()}
        onCancelar={() => setApagar(null)}
      />
    </>
  );
}

function quandoSai(p: PostagemInstagram): string {
  if (p.status === 'publicando') return 'Saindo agora';
  if (p.status === 'rascunho') return `${p.fotos.length} foto${p.fotos.length === 1 ? '' : 's'}`;
  if (!p.agendadaPara) return '';
  // "Publicar agora": a hora já chegou e nada pediu para esperar.
  if (p.status === 'agendada' && !p.erro && new Date(p.agendadaPara) <= new Date())
    return 'Saindo agora';
  const quando = formatarDataHora(p.agendadaPara);
  return p.status === 'falhou' ? `Era para ${quando}` : `Sai em ${quando}`;
}

function Miniatura({ p, grande = false }: { p: PostagemInstagram; grande?: boolean }) {
  const f = p.fotos[0];
  const tamanho = grande ? 'aspect-square w-full' : 'size-16 shrink-0';
  if (!f)
    return (
      <span
        aria-hidden
        className={`grid place-items-center rounded-md border border-dashed border-borda-forte text-tinta-suave ${tamanho}`}
      >
        <ImagePlus className="size-5" />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- endereço assinado da foto
    <img
      src={f.url}
      alt=""
      loading="lazy"
      className={`rounded-md border border-borda object-cover ${tamanho}`}
    />
  );
}
