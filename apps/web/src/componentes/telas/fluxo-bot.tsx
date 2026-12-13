'use client';

// Respostas do bot vistas como fluxo (ADR 0025). O desenho se faz sozinho a partir do menu: cada
// menu é um balão com o que o cliente recebe, cada opção diz o que acontece, e o submenu desce
// logo abaixo da opção que o abre. Ninguém liga setas nem arrasta blocos: tocar edita.
import {
  ACOES_DA_AGENDA,
  CAMPOS_GUARDADOS,
  MAXIMO_BYTES_PDF_MENU,
  menusParaIr,
  NOME_CAMPO_GUARDADO,
  urlDaFoto,
  type AnexoOpcao,
  type CampoGuardado,
  type OpcaoMenu,
  adicionarOpcao,
  alterarMenuNo,
  alterarOpcao,
  chaveDoLugar,
  ESCOLHAS_DA_OPCAO,
  menuNoCaminho,
  moverOpcao,
  oQueFazDaOpcao,
  opcaoNoCaminho,
  podeTerSubmenu,
  preencher,
  problemasPorLugar,
  removerOpcao,
  trocarOQueFaz,
  MAXIMO_OPCOES,
  type CaminhoMenu,
  type MenuBot,
  type MenuNo,
  type OQueFazOpcao,
  type ProblemaMenu,
  type ValoresBot,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, cn, Dialogo, Selecao } from '@pente-fino/ui';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CalendarPlus,
  CornerDownRight,
  FileText,
  NotebookPen,
  Paperclip,
  Crown,
  Headset,
  ListTree,
  MapPin,
  MessageSquareText,
  Plus,
  Send,
  Tag,
  Trash2,
  TriangleAlert,
  Undo2,
  type LucideIcon,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { reduzirFoto } from '../site-barbearia/campo-foto';

const ICONE: Record<OQueFazOpcao, LucideIcon> = {
  texto: MessageSquareText,
  submenu: ListTree,
  perguntar: NotebookPen,
  ir_para: CornerDownRight,
  agendar: CalendarPlus,
  meus_horarios: CalendarClock,
  ver_precos: Tag,
  endereco: MapPin,
  falar_com_atendente: Headset,
  ver_clube: Crown,
  ver_aulas: Users,
  voltar_menu: Undo2,
};

/** As variáveis que fazem sentido no menu, com um exemplo para a prévia do balão. */
const VARIAVEIS_DO_MENU = [
  'cliente',
  'barbearia',
  'unidade',
  'endereco',
  'horario',
  'link',
] as const;

/** O que o bloco diz embaixo do nome: "leva a Encomendas › Bolos", "guarda o e-mail". */
export function resumoDaOpcao(menu: MenuBot, o: OpcaoMenu): string {
  const faz = oQueFazDaOpcao(o);
  if (faz === 'ir_para') {
    const destino = menusParaIr(menu).find((d) => d.id === o.irPara);
    return destino ? `leva a ${destino.nome}` : 'escolha o menu';
  }
  if (faz === 'perguntar' && o.guardar)
    return `pergunta e guarda: ${NOME_CAMPO_GUARDADO[o.guardar].toLowerCase()}`;
  return ESCOLHAS_DA_OPCAO.find((e) => e.valor === faz)?.resumo ?? '';
}

/** Lê o arquivo escolhido em base64 (sem o "data:...;base64,"). */
function emBase64(arquivo: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

/**
 * O que a etapa 3 do fluxo acrescenta à opção (ADR 0025): o que guardar, para qual menu ir e o
 * arquivo que sai junto. O painel do fluxo e a lista usam o mesmo, para gravar o mesmo menu.
 */
export function ExtrasDaOpcao({
  menu,
  opcao,
  prefixo,
  onChange,
}: {
  menu: MenuBot;
  opcao: OpcaoMenu;
  prefixo: string;
  onChange: (fn: (o: OpcaoMenu) => OpcaoMenu) => void;
}) {
  const faz = oQueFazDaOpcao(opcao);
  const destinos = menusParaIr(menu, opcao.id);
  return (
    <>
      {faz === 'perguntar' && (
        <Selecao
          id={`${prefixo}-guardar`}
          rotulo="O que guardar"
          value={opcao.guardar ?? 'nome'}
          onChange={(ev) => onChange((x) => ({ ...x, guardar: ev.target.value as CampoGuardado }))}
          opcoes={CAMPOS_GUARDADOS.map((c) => ({ valor: c, rotulo: NOME_CAMPO_GUARDADO[c] }))}
          dica="O bot confere a resposta (o CPF e o CNPJ, pelos dígitos) e pede de novo se não servir. Nome e e-mail atualizam a ficha do cliente; toda resposta fica nas anotações."
        />
      )}
      {faz === 'ir_para' && (
        <Selecao
          id={`${prefixo}-ir-para`}
          rotulo="Para qual menu"
          value={opcao.irPara ?? ''}
          onChange={(ev) => onChange((x) => ({ ...x, irPara: ev.target.value }))}
          opcoes={[
            { valor: '', rotulo: 'Escolha o menu' },
            ...destinos.map((d) => ({ valor: d.id, rotulo: d.nome })),
          ]}
          dica="Reaproveita um submenu que já existe, sem copiar: mudou lá, muda aqui."
        />
      )}
      {faz !== 'voltar_menu' && (
        <AnexoDaOpcao
          prefixo={prefixo}
          anexo={opcao.anexo ?? null}
          onChange={(anexo) => onChange((x) => ({ ...x, anexo }))}
        />
      )}
    </>
  );
}

/** Foto ou PDF que sai junto da resposta (cardápio, tabela). Vai para o rascunho como o resto. */
function AnexoDaOpcao({
  prefixo,
  anexo,
  onChange,
}: {
  prefixo: string;
  anexo: AnexoOpcao | null;
  onChange: (a: AnexoOpcao | null) => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Foto ou PDF junto (opcional)</legend>
      {anexo?.tipo === 'imagem' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={urlDaFoto(anexo.id, 640)}
          alt="Foto que vai junto da resposta"
          className="h-28 w-28 rounded-md border border-borda object-cover"
        />
      )}
      {anexo?.tipo === 'pdf' && (
        <p className="flex items-center gap-2">
          <FileText aria-hidden className="size-5 text-modulo-texto" />
          {anexo.nome}
        </p>
      )}
      {anexo?.tipo === 'imagem' && (
        <Campo
          id={`${prefixo}-legenda`}
          rotulo="Legenda da foto (opcional)"
          maxLength={80}
          value={anexo.nome}
          onChange={(ev) => onChange({ ...anexo, nome: ev.target.value })}
        />
      )}
      {!anexo && (
        <p className="text-sm text-tinta-suave">
          Sai depois do texto: um cardápio, uma tabela. Foto (JPG, PNG) ou PDF de até 4 MB.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borda-forte bg-superficie px-4 font-semibold focus-within:outline-2 focus-within:outline-foco">
          <Paperclip aria-hidden className="size-4" />
          {enviando ? 'Enviando…' : anexo ? 'Trocar o arquivo' : 'Anexar foto ou PDF'}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            disabled={enviando}
            onChange={async (e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = '';
              if (!arquivo) return;
              setErro(null);
              const pdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name);
              if (pdf && arquivo.size > MAXIMO_BYTES_PDF_MENU) {
                setErro('PDF grande demais: até 4 MB.');
                return;
              }
              setEnviando(true);
              try {
                const corpo = pdf
                  ? {
                      tipo: 'application/pdf',
                      nome: arquivo.name.replace(/\.pdf$/i, ''),
                      dados: await emBase64(arquivo),
                    }
                  : await reduzirFoto(arquivo);
                onChange(await api<AnexoOpcao>('bot/anexos', { corpo }));
              } catch (er) {
                setErro(
                  er instanceof ErroApi
                    ? er.message
                    : 'Não deu para abrir esse arquivo. Use uma foto JPG, PNG ou um PDF.',
                );
              } finally {
                setEnviando(false);
              }
            }}
          />
        </label>
        {anexo && (
          <Botao variante="fantasma" onClick={() => onChange(null)}>
            Tirar o arquivo
          </Botao>
        )}
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </fieldset>
  );
}

/** O que está aberto para editar: o texto de um menu ou uma opção. */
type Lugar = { alvo: 'menu' | 'opcao'; caminho: number[] };

const mesmoLugar = (a: Lugar | null, b: Lugar) =>
  !!a && a.alvo === b.alvo && a.caminho.join('.') === b.caminho.join('.');

/** Computador (painel ao lado) ou celular (painel em janela). */
function useTelaLarga(): boolean {
  const [larga, setLarga] = useState(false);
  useEffect(() => {
    const m = matchMedia('(min-width: 1024px)');
    const mudar = () => setLarga(m.matches);
    mudar();
    m.addEventListener('change', mudar);
    return () => m.removeEventListener('change', mudar);
  }, []);
  return larga;
}

export function EditorFluxo({
  menu,
  onChange,
  problemas,
  leitura,
  temAgenda,
  exemplo,
  novoId,
  onTestarDaqui,
}: {
  menu: MenuBot;
  onChange: (m: MenuBot) => void;
  problemas: readonly ProblemaMenu[];
  leitura: boolean;
  temAgenda: boolean;
  /** Valores de exemplo para a prévia ("Olá, Ana!"). */
  exemplo: ValoresBot;
  novoId: () => string;
  onTestarDaqui: (caminho: number[]) => void;
}) {
  const [aberto, setAberto] = useState<Lugar | null>(null);
  // Apagar tem desfazer: guarda o menu de antes até a próxima mudança.
  const [desfazer, setDesfazer] = useState<{ menu: MenuBot; nome: string } | null>(null);
  const larga = useTelaLarga();
  const porLugar = problemasPorLugar(problemas);

  const mudar = (m: MenuBot) => {
    setDesfazer(null);
    onChange(m);
  };
  const adicionar = (caminhoDoMenu: CaminhoMenu) => {
    const r = adicionarOpcao(menu, caminhoDoMenu, novoId());
    if (!r) return;
    mudar(r.menu);
    setAberto({ alvo: 'opcao', caminho: r.caminho });
  };

  const painel = aberto && !leitura && (
    <PainelDoLugar
      key={`${aberto.alvo}:${aberto.caminho.join('.')}`}
      menu={menu}
      lugar={aberto}
      problemas={porLugar.get(chaveDoLugar(aberto.alvo, aberto.caminho)) ?? []}
      temAgenda={temAgenda}
      novoId={novoId}
      onChange={mudar}
      onLugar={setAberto}
      onApagar={(nome) => {
        setDesfazer({ menu, nome });
        onChange(removerOpcao(menu, aberto.caminho));
        setAberto(null);
      }}
      onTestarDaqui={onTestarDaqui}
      onFechar={() => setAberto(null)}
    />
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        {desfazer && (
          <Aviso tom="info">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              Opção “{desfazer.nome || 'sem nome'}” apagada.
              <button
                type="button"
                className="min-h-11 font-semibold underline underline-offset-4"
                onClick={() => {
                  onChange(desfazer.menu);
                  setDesfazer(null);
                }}
              >
                Desfazer
              </button>
            </span>
          </Aviso>
        )}
        <BalaoDoMenu
          no={menu.menu}
          caminho={[]}
          menu={menu}
          exemplo={exemplo}
          porLugar={porLugar}
          aberto={aberto}
          leitura={leitura}
          onAbrir={setAberto}
          onAdicionar={adicionar}
        />
      </div>
      {larga ? (
        <aside
          aria-label="Editar o bloco escolhido"
          className="sticky top-4 hidden flex-col gap-4 rounded-lg border border-borda bg-superficie p-4 lg:flex"
        >
          {painel || (
            <p className="text-sm text-tinta-suave">
              {leitura
                ? 'Só o dono edita. Aqui você vê o caminho que o cliente faz.'
                : 'Toque num balão ou numa opção para editar. O desenho acompanha na hora.'}
            </p>
          )}
        </aside>
      ) : (
        <Dialogo
          aberto={!!painel}
          titulo={aberto?.alvo === 'menu' ? 'Texto do menu' : 'Opção'}
          onFechar={() => setAberto(null)}
        >
          {painel}
        </Dialogo>
      )}
    </div>
  );
}

function BalaoDoMenu({
  no,
  caminho,
  menu,
  exemplo,
  porLugar,
  aberto,
  leitura,
  onAbrir,
  onAdicionar,
}: {
  no: MenuNo;
  caminho: number[];
  menu: MenuBot;
  exemplo: ValoresBot;
  porLugar: Map<string, string[]>;
  aberto: Lugar | null;
  leitura: boolean;
  onAbrir: (l: Lugar) => void;
  onAdicionar: (caminhoDoMenu: number[]) => void;
}) {
  const lugarDoMenu: Lugar = { alvo: 'menu', caminho };
  const problemasDoMenu = porLugar.get(chaveDoLugar('menu', caminho)) ?? [];
  const principal = caminho.length === 0;
  const texto = preencher(no.texto, exemplo);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        className={cn(
          'flex flex-col gap-2 rounded-2xl rounded-tl-sm border bg-superficie p-3 shadow-sm',
          mesmoLugar(aberto, lugarDoMenu)
            ? 'border-modulo ring-2 ring-modulo/30'
            : problemasDoMenu.length
              ? 'border-aviso-texto/60'
              : 'border-borda',
        )}
      >
        <button
          type="button"
          disabled={leitura}
          onClick={() => onAbrir(lugarDoMenu)}
          className="flex flex-col items-start gap-1 rounded-md p-1 text-left hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco disabled:hover:bg-transparent"
        >
          <span className="text-xs font-medium text-tinta-suave">
            {principal ? 'Menu principal, depois das boas-vindas' : 'Submenu'}
          </span>
          <span className={cn('whitespace-pre-line', !texto && 'text-tinta-suave italic')}>
            {texto || 'Escreva o texto acima das opções'}
          </span>
          <span className="sr-only">Editar o texto</span>
        </button>
        <Problemas lista={problemasDoMenu} />
        <ol className="flex flex-col gap-1">
          {no.opcoes.map((o, i) => {
            const caminhoDaOpcao = [...caminho, i];
            const lugar: Lugar = { alvo: 'opcao', caminho: caminhoDaOpcao };
            const faz = oQueFazDaOpcao(o);
            const Icone = ICONE[faz];
            const resumo = resumoDaOpcao(menu, o);
            const prob = porLugar.get(chaveDoLugar('opcao', caminhoDaOpcao)) ?? [];
            const nome = preencher(o.rotulo, exemplo);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={leitura}
                  onClick={() => onAbrir(lugar)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-foco',
                    mesmoLugar(aberto, lugar)
                      ? 'border-modulo bg-superficie-2'
                      : prob.length
                        ? 'border-aviso-texto/60 hover:bg-superficie-2'
                        : 'border-transparent bg-superficie-2/60 hover:border-borda',
                  )}
                >
                  <span className="font-denso text-lg font-bold text-modulo-texto tabular-nums">
                    {i + 1}.
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn('font-medium', !nome && 'text-tinta-suave italic')}>
                      {nome || 'Sem nome'}
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-tinta-suave">
                      <Icone aria-hidden className="size-4 shrink-0" />
                      {resumo}
                      {o.anexo && (
                        <>
                          <Paperclip aria-hidden className="ml-1 size-4 shrink-0" />
                          {o.anexo.tipo === 'pdf' ? 'com PDF' : 'com foto'}
                        </>
                      )}
                    </span>
                  </span>
                  {prob.length > 0 && (
                    <TriangleAlert
                      aria-label={`${prob.length} ${prob.length === 1 ? 'coisa' : 'coisas'} para arrumar`}
                      className="size-5 shrink-0 text-aviso-texto"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {!principal && <p className="px-1 text-sm text-tinta-suave">Digite 0 para voltar</p>}
        {!leitura && no.opcoes.length < MAXIMO_OPCOES && (
          <Botao
            variante="fantasma"
            className="self-start"
            onClick={() => onAdicionar(caminho)}
            aria-label={`Adicionar opção ${principal ? 'no menu principal' : 'neste submenu'}`}
          >
            <Plus aria-hidden className="size-4" /> Adicionar opção
          </Botao>
        )}
      </div>
      {/* Os submenus descem logo abaixo, presos por uma linha à opção que os abre. */}
      {no.opcoes.map((o, i) =>
        o.submenu ? (
          <section
            key={o.id}
            aria-label={`Quando o cliente escolhe ${i + 1}. ${o.rotulo || 'sem nome'}`}
            className="ml-3 flex flex-col gap-2 border-l-2 border-borda-forte pl-4 sm:ml-6"
          >
            <p className="text-sm text-tinta-suave">
              Quando escolhe{' '}
              <span className="font-semibold text-tinta">
                {i + 1}. {preencher(o.rotulo, exemplo) || 'sem nome'}
              </span>
              {o.resposta.trim()
                ? `, o bot diz “${preencher(o.resposta, exemplo)}” e mostra:`
                : ':'}
            </p>
            <BalaoDoMenu
              no={o.submenu}
              caminho={[...caminho, i]}
              menu={menu}
              exemplo={exemplo}
              porLugar={porLugar}
              aberto={aberto}
              leitura={leitura}
              onAbrir={onAbrir}
              onAdicionar={onAdicionar}
            />
          </section>
        ) : null,
      )}
    </div>
  );
}

function Problemas({ lista }: { lista: readonly string[] }) {
  if (!lista.length) return null;
  return (
    <ul className="flex flex-col gap-0.5 px-1 text-sm text-aviso-texto">
      {lista.map((p) => (
        <li key={p} className="flex items-start gap-1.5">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {p}
        </li>
      ))}
    </ul>
  );
}

/** Botões que põem uma variável no fim do texto. */
function BotoesDeVariavel({ onInserir }: { onInserir: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pôr uma variável no texto">
      {VARIAVEIS_DO_MENU.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onInserir(`{${v}}`)}
          className="min-h-9 rounded-full border border-borda px-3 font-denso text-sm text-modulo-texto hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
        >
          {`{${v}}`}
        </button>
      ))}
    </div>
  );
}

function PainelDoLugar({
  menu,
  lugar,
  problemas,
  temAgenda,
  novoId,
  onChange,
  onLugar,
  onApagar,
  onTestarDaqui,
  onFechar,
}: {
  menu: MenuBot;
  lugar: Lugar;
  problemas: string[];
  temAgenda: boolean;
  novoId: () => string;
  onChange: (m: MenuBot) => void;
  onLugar: (l: Lugar) => void;
  onApagar: (nome: string) => void;
  onTestarDaqui: (caminho: number[]) => void;
  onFechar: () => void;
}) {
  const comTurmas = useApp().usuario.funcoes?.includes('turmas') ?? false;
  const nomeRef = useRef<HTMLInputElement>(null);
  // Opção nova abre com o cursor no nome.
  useEffect(() => {
    if (lugar.alvo === 'opcao' && !opcaoNoCaminho(menu, lugar.caminho)?.rotulo)
      nomeRef.current?.focus();
    // Só ao abrir o lugar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (lugar.alvo === 'menu') {
    const no = menuNoCaminho(menu, lugar.caminho);
    if (!no) return null;
    const mudarTexto = (texto: string) =>
      onChange(alterarMenuNo(menu, lugar.caminho, (x) => ({ ...x, texto })));
    return (
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold">
          {lugar.caminho.length ? 'Texto do submenu' : 'Texto do menu principal'}
        </h3>
        <Problemas lista={problemas} />
        <CampoTexto
          id="fluxo-menu-texto"
          rotulo="Texto acima das opções"
          dica="As opções numeradas vêm logo abaixo, sozinhas."
          rows={3}
          value={no.texto}
          onChange={(ev) => mudarTexto(ev.target.value)}
        />
        <BotoesDeVariavel onInserir={(v) => mudarTexto(`${no.texto}${v}`)} />
        <Botao variante="secundario" className="self-start" onClick={onFechar}>
          Pronto
        </Botao>
      </div>
    );
  }

  const o = opcaoNoCaminho(menu, lugar.caminho);
  if (!o) return null;
  const faz = oQueFazDaOpcao(o);
  const i = lugar.caminho.at(-1)!;
  const total = menuNoCaminho(menu, lugar.caminho.slice(0, -1))?.opcoes.length ?? 0;
  const mudarOpcao = (fn: Parameters<typeof alterarOpcao>[2]) =>
    onChange(alterarOpcao(menu, lugar.caminho, fn));
  // Sem a Agenda, marcar e ver horários não aparecem (a não ser que a opção já use).
  const escolhas = ESCOLHAS_DA_OPCAO.filter(
    (e) =>
      e.valor === faz ||
      ((e.valor !== 'submenu' || podeTerSubmenu(lugar.caminho)) &&
        (e.valor !== 'ir_para' || menusParaIr(menu, o.id).length > 0) &&
        (temAgenda || !(ACOES_DA_AGENDA as readonly string[]).includes(e.valor)) &&
        (comTurmas || e.valor !== 'ver_aulas')),
  );
  const mover = (d: -1 | 1) => {
    const r = moverOpcao(menu, lugar.caminho, d);
    onChange(r.menu);
    onLugar({ alvo: 'opcao', caminho: r.caminho });
  };

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold">Opção {i + 1}</h3>
      <Problemas lista={problemas} />
      <Campo
        ref={nomeRef}
        id="fluxo-opcao-nome"
        rotulo="Nome na lista"
        placeholder="Ex.: Ver preços"
        maxLength={60}
        value={o.rotulo}
        onChange={(ev) => mudarOpcao((x) => ({ ...x, rotulo: ev.target.value }))}
      />
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">
          O que acontece quando o cliente escolhe
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {escolhas.map((e) => {
            const Icone = ICONE[e.valor];
            return (
              <label
                key={e.valor}
                className={cn(
                  'flex min-h-14 cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco',
                  faz === e.valor ? 'border-modulo bg-superficie-2 font-semibold' : 'border-borda',
                )}
              >
                <input
                  type="radio"
                  name="fluxo-faz"
                  value={e.valor}
                  checked={faz === e.valor}
                  onChange={() => mudarOpcao((x) => trocarOQueFaz(x, e.valor, novoId))}
                  className="sr-only"
                />
                <Icone aria-hidden className="size-5 shrink-0 text-modulo-texto" />
                {e.nome}
              </label>
            );
          })}
        </div>
      </fieldset>
      {faz !== 'voltar_menu' && (
        <>
          <CampoTexto
            id="fluxo-opcao-resposta"
            rotulo={
              faz === 'submenu'
                ? 'Texto antes do submenu (opcional)'
                : faz === 'perguntar'
                  ? 'Pergunta que o bot faz'
                  : faz === 'texto'
                    ? 'Resposta'
                    : 'Texto antes (opcional)'
            }
            dica={
              faz === 'submenu'
                ? 'O submenu aparece no desenho, logo abaixo. Toque nele para editar.'
                : faz === 'ver_precos'
                  ? 'A tabela de preços vai logo depois, sozinha.'
                  : undefined
            }
            rows={3}
            value={o.resposta}
            onChange={(ev) => mudarOpcao((x) => ({ ...x, resposta: ev.target.value }))}
          />
          <BotoesDeVariavel
            onInserir={(v) => mudarOpcao((x) => ({ ...x, resposta: `${x.resposta}${v}` }))}
          />
        </>
      )}
      <ExtrasDaOpcao menu={menu} opcao={o} prefixo="fluxo-opcao" onChange={mudarOpcao} />
      <div className="flex flex-wrap gap-2 border-t border-borda pt-3">
        <Botao
          variante="fantasma"
          className="px-3"
          aria-label={`Subir a opção ${i + 1}`}
          disabled={i === 0}
          onClick={() => mover(-1)}
        >
          <ArrowUp aria-hidden className="size-4" />
        </Botao>
        <Botao
          variante="fantasma"
          className="px-3"
          aria-label={`Descer a opção ${i + 1}`}
          disabled={i >= total - 1}
          onClick={() => mover(1)}
        >
          <ArrowDown aria-hidden className="size-4" />
        </Botao>
        <Botao variante="fantasma" onClick={() => onTestarDaqui(lugar.caminho)}>
          <Send aria-hidden className="size-4" /> Testar daqui
        </Botao>
        <Botao variante="fantasma" onClick={() => onApagar(o.rotulo)}>
          <Trash2 aria-hidden className="size-4" /> Apagar
        </Botao>
      </div>
      <Botao variante="secundario" className="self-start" onClick={onFechar}>
        Pronto
      </Botao>
    </div>
  );
}
