'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  contaSchema,
  dataLocal,
  diasRestantesTeste,
  formatarData,
  formatarTelefone,
  FUNCOES,
  FUNCOES_SO_DO_BOT,
  type Funcao,
  mapaPodeErrar,
  NOME_PRODUTO,
  produtoDaConta,
  NOME_PLANO,
  nomeDoPlano,
  NOMES_DIAS,
  NOMES_DIAS_CURTOS,
  podeNaUnidade,
  unidadeSchema,
  type ContaEntrada,
  type UnidadeDetalhe,
} from '@pente-fino/shared';
import { mascararTelefone } from '@pente-fino/shared';
import {
  Botao,
  Campo,
  CampoQuantidade,
  Dialogo,
  EstadoVazio,
  Marcador,
  SecoesAgrupadas,
  Selecao,
  type GrupoDeSecoes,
} from '@pente-fino/ui';
import { CalendarOff, MapPin, Phone, Plus, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AcessoSuporte } from './acesso-suporte';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ProntaParaAtender } from '../pronta-para-atender';
import { z } from 'zod';
import { api, ErroApi } from '@/lib/api';
import { MarcaDoNegocio } from '../marca';
import { reduzirFoto } from '../site-barbearia/campo-foto';
import { chaves, useAcao, useCalendario, useConta, useUnidadesDetalhe } from '@/lib/consultas';
import { aplicarErroDaApi } from '@/lib/formularios';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado, Ficha } from '../pagina';
import { Assinatura } from './assinatura';
import { BaixarDados } from './baixar-dados';
import { IndiqueConta } from './indique-conta';
import { PerguntasAntesDeMarcar } from './perguntas-agendamento';
import { RegrasDeAgendamento } from './regras-agendamento';
import { ImportarPlanilha, LinkAgendamento } from './link-e-importacao';
import { HorarioFuncionamentoDialogo } from '../horario-funcionamento';
import { CopiarConfiguracoes } from '../copiar-configuracoes';

export function TelaConfiguracoes() {
  const { papeis } = useApp();
  const v = useVocabulario();
  const router = useRouter();
  // Avisos do painel e a busca abrem direto na seção (?aba=assinatura, ?aba=link, ?aba=unidades...).
  // "agendamento" (as regras) agora fica junto do link, numa seção só (pedido do dono em 20/11/2026).
  const abaDoLink = useSearchParams().get('aba');
  const ehDono = papeis.includes('dono');
  // O Instagram ganhou aba própria no menu (ADR 0026): links antigos vão para lá.
  useEffect(() => {
    if (abaDoLink === 'instagram') router.replace('/instagram?aba=conta');
  }, [abaDoLink, router]);
  const [aba, setAba] = useState(() => {
    const pedida = abaDoLink === 'agendamento' ? 'link' : abaDoLink;
    if (pedida && ABAS_DO_DONO.includes(pedida)) return ehDono ? pedida : 'barbearia';
    return pedida && ABAS_DE_TODOS.includes(pedida) ? pedida : 'barbearia';
  });
  // Separado por setores (pedido do dono em 11/12/2026: as abas lado a lado confundiam).
  const grupos: GrupoDeSecoes[] = [
    {
      titulo: 'O negócio',
      secoes: [
        {
          id: 'barbearia',
          rotulo: v.Estabelecimento,
          descricao: 'Nome, logotipo, plano e as funções extras que você liga.',
          conteudo: <Barbearia />,
        },
        {
          id: 'unidades',
          rotulo: 'Unidades',
          descricao: 'Endereço, telefone e horário de funcionamento de cada unidade.',
          conteudo: <Unidades />,
        },
        {
          id: 'calendario',
          rotulo: 'Folgas e feriados',
          descricao: 'Dias em que a agenda fecha, para ninguém marcar.',
          conteudo: <Calendario />,
        },
      ],
    },
    {
      titulo: 'Agendamento online',
      secoes: [
        {
          id: 'link',
          rotulo: 'Link e regras',
          descricao: 'O link para o cliente marcar sozinho, como a página aparece e as regras.',
          conteudo: <LinkEAgendamento />,
        },
      ],
    },
    ...(ehDono
      ? [
          {
            titulo: 'Sua conta',
            secoes: [
              {
                id: 'assinatura',
                rotulo: 'Assinatura',
                descricao: 'Plano, valor, adicionais, forma de pagamento e faturas.',
                conteudo: <Assinatura />,
              },
              {
                id: 'importar',
                rotulo: 'Importar planilha',
                descricao: 'Traga clientes e serviços de uma planilha ou de outro sistema.',
                conteudo: <ImportarPlanilha />,
              },
              {
                id: 'exportar',
                rotulo: 'Baixar meus dados',
                descricao: 'Uma cópia de tudo: clientes, agenda, comandas, despesas e o resto.',
                conteudo: <BaixarDados />,
              },
              {
                id: 'indique',
                rotulo: 'Indique e ganhe',
                descricao: 'Indique outro negócio e ganhe em dinheiro ou em mensalidades.',
                conteudo: <IndiqueConta />,
              },
              {
                id: 'suporte',
                rotulo: 'Acesso do suporte',
                descricao: 'Libere o suporte para ver o seu painel, sem passar a senha.',
                conteudo: <AcessoSuporte />,
              },
            ],
          },
        ]
      : []),
  ];
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPagina titulo="Configurações" pergunta={`Como ${v.oEstabelecimento} funciona?`} />
      <SecoesAgrupadas rotulo="Configurações" atual={aba} onTrocar={setAba} grupos={grupos} />
    </div>
  );
}

// O editor da página é grande: só baixa para quem usa.
const AparenciaDoAgendamento = dynamic(() =>
  import('./minha-pagina').then((m) => m.AparenciaDoAgendamento),
);

const ABAS_DE_TODOS = ['barbearia', 'unidades', 'calendario', 'link'];
const ABAS_DO_DONO = ['importar', 'exportar', 'assinatura', 'indique', 'suporte'];

/**
 * Tudo do agendamento pelo cliente num lugar só (pedido do dono em 20/11/2026: o link ficava
 * "desfalcado" numa aba, as regras em outra e a aparência da página na Minha página): o link de
 * cada unidade, como a página aparece e as regras.
 */
function LinkEAgendamento() {
  const { menu } = useApp();
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="titulo-link" className="flex flex-col gap-3">
        <h2 id="titulo-link" className="text-xl font-semibold">
          Link de agendamento
        </h2>
        <LinkAgendamento />
      </section>
      {menu.some((i) => i.id === 'pagina') ? (
        <section
          aria-labelledby="titulo-aparencia"
          className="flex max-w-3xl flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
        >
          <h2 id="titulo-aparencia" className="text-lg font-semibold">
            Como a página aparece
          </h2>
          <p className="text-tinta-suave">
            Cor, logotipo, capa e mensagem de boas-vindas da página de agendamento, e a prévia que
            aparece quando o link é enviado no WhatsApp e nas redes.
          </p>
          <Link
            href="/pagina?secao=agendamento"
            className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-modulo-texto underline-offset-4 hover:underline"
          >
            Personalizar a página de agendamento
          </Link>
        </section>
      ) : (
        <section aria-labelledby="titulo-aparencia" className="flex flex-col gap-3">
          <h2 id="titulo-aparencia" className="text-xl font-semibold">
            Como a página aparece
          </h2>
          <AparenciaDoAgendamento />
        </section>
      )}
      <section aria-labelledby="titulo-perguntas" className="flex flex-col gap-3">
        <h2 id="titulo-perguntas" className="text-xl font-semibold">
          Perguntas antes de marcar
        </h2>
        <PerguntasAntesDeMarcar />
      </section>
      <section aria-labelledby="titulo-regras" className="flex flex-col gap-3">
        <h2 id="titulo-regras" className="text-xl font-semibold">
          Regras do agendamento
        </h2>
        <RegrasDeAgendamento />
      </section>
    </div>
  );
}

// ─── Barbearia ────────────────────────────────────────────────────────────

function Barbearia() {
  const conta = useConta();
  const { papeis } = useApp();
  const ehDono = papeis.includes('dono');
  return (
    <Estado consulta={conta}>
      {() => {
        const c = conta.data!;
        const limite = (uso: number, max: number | null) =>
          max === null ? `${uso} (sem limite)` : `${uso} de ${max}`;
        return (
          <div className="grid max-w-3xl gap-8 md:grid-cols-[minmax(0,1fr)_16rem]">
            {ehDono ? (
              <div className="flex flex-col gap-8">
                <NomeConta nome={c.nome} />
                <LogoDoNegocio nome={c.nome} />
                <FuncoesDaConta ligadas={c.funcoes} carenciaDias={c.checkinCarenciaDias} />
              </div>
            ) : (
              <p className="text-xl font-semibold">{c.nome}</p>
            )}
            <dl className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Produto
                </dt>
                <dd className="text-xl font-semibold">
                  {NOME_PRODUTO[produtoDaConta(c.licenca, c.segmento)]}
                </dd>
                <dd className="text-sm text-tinta-suave">Para trocar, fale com o suporte.</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Plano
                </dt>
                <dd className="text-xl font-semibold">
                  {nomeDoPlano(c.plano, c.licenca)}{' '}
                  <span className="text-base font-normal text-tinta-suave">
                    · {c.ciclo === 'anual' ? 'anual' : 'mensal'}
                  </span>
                </dd>
              </div>
              {c.status === 'teste' && c.testeAte && <AvisoTeste ate={c.testeAte} />}
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Unidades ativas
                </dt>
                <dd className="font-denso text-lg tabular-nums">
                  {limite(c.uso.unidades, c.limites.unidades)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Profissionais ativos
                </dt>
                <dd className="font-denso text-lg tabular-nums">
                  {limite(c.uso.profissionais, c.limites.profissionais)}
                </dd>
              </div>
            </dl>
          </div>
        );
      }}
    </Estado>
  );
}

/**
 * Funções que o dono liga ou desliga (ADR 0014): só as que já existem. Negócio misto (barbearia
 * que vende pacotes) liga sem trocar de produto.
 */
const FUNCOES_PRONTAS: readonly Funcao[] = ['pacotes', 'anamnese', 'fotos', 'checkin', 'turmas'];
const DICA_FUNCAO: Partial<Record<Funcao, string>> = {
  catalogo:
    'A tela Serviços volta ao menu: cadastre o que vende com o preço, e o bot mostra a tabela quando o cliente pergunta.',
  equipe: 'A tela Equipe volta ao menu: convide mais pessoas para responder as conversas.',
  pacotes: 'O cliente paga antes um número de sessões; a comanda desconta do saldo.',
  anamnese: 'Perguntas antes do atendimento, respondidas na recepção ou pelo link.',
  fotos: 'Fotos do resultado, guardadas protegidas na ficha do cliente.',
  checkin: 'Entrada conferida contra o plano de acesso (mensalidade) cadastrado no Clube.',
  turmas:
    'Aulas em grupo com horário e vagas; o aluno reserva pelo link e a presença fica na lista.',
};

/** Fase 1c (A5): dias depois do vencimento em que o aluno ainda entra. */
function CarenciaCheckin({ atual }: { atual: number }) {
  const [dias, setDias] = useState(String(atual));
  const [feito, setFeito] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (carenciaDias: number) => api('conta/checkin', { metodo: 'PUT', corpo: { carenciaDias } }),
    [chaves.conta],
  );
  return (
    <div className="ml-8 flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <Campo
          id="checkin-carencia"
          rotulo="Tolerância depois do vencimento (dias)"
          dica="0 = a entrada para no dia em que a mensalidade vence. Na tolerância, a recepção vê o aviso para cobrar."
          inputMode="numeric"
          className="w-40"
          value={dias}
          onChange={(e) => {
            setFeito(false);
            setDias(e.target.value.replace(/\D/g, '').slice(0, 2));
          }}
        />
        <Botao
          variante="secundario"
          carregando={salvar.isPending}
          disabled={dias === '' || Number(dias) === atual}
          onClick={async () => {
            setErro(null);
            try {
              await salvar.mutateAsync(Number(dias));
              setFeito(true);
            } catch (e) {
              setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar agora.');
            }
          }}
        >
          Salvar tolerância
        </Botao>
      </div>
      {feito && <Aviso tom="sucesso">Tolerância salva.</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

function FuncoesDaConta({ ligadas, carenciaDias }: { ligadas: Funcao[]; carenciaDias: number }) {
  const { usuario } = useApp();
  // Bot sem a Agenda (ADR 0021): só as telas opcionais do bot; as demais pedem comanda e agenda.
  const lista: readonly Funcao[] =
    usuario.licenca === 'atendimento' ? (usuario.agenda ? [] : FUNCOES_SO_DO_BOT) : FUNCOES_PRONTAS;
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (funcoes: Funcao[]) => api('conta/funcoes', { metodo: 'PUT', corpo: { funcoes } }),
    [chaves.conta, ['auth', 'eu']],
  );
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-lg font-semibold">Funções</legend>
      {lista.length === 0 && (
        <p className="text-sm text-tinta-suave">
          Com a Agenda, Serviços e Equipe já estão no menu.
        </p>
      )}
      {lista.map((f) => (
        <Marcador
          key={f}
          id={`funcao-${f}`}
          rotulo={`${FUNCOES[f]}: ${DICA_FUNCAO[f] ?? ''}`}
          checked={ligadas.includes(f)}
          disabled={salvar.isPending}
          onChange={async (e) => {
            setErro(null);
            const nova = e.target.checked ? [...ligadas, f] : ligadas.filter((x) => x !== f);
            try {
              await salvar.mutateAsync(nova);
            } catch {
              setErro('Não foi possível salvar agora. Tente de novo.');
            }
          }}
        />
      ))}
      {ligadas.includes('checkin') && <CarenciaCheckin atual={carenciaDias} />}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </fieldset>
  );
}

/** A logo do negócio no topo do menu (no lugar da inicial na cor do negócio). */
function LogoDoNegocio({ nome }: { nome: string }) {
  const { usuario } = useApp();
  const [erro, setErro] = useState<string | null>(null);
  const enviar = useAcao(
    (d: { tipo: string; dados: string }) => api('conta/logo', { corpo: d }),
    [['auth', 'eu']],
  );
  const tirar = useAcao(() => api('conta/logo', { metodo: 'DELETE' }), [['auth', 'eu']]);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-lg font-semibold">Logo</legend>
      <p className="text-sm text-tinta-suave">
        Aparece no topo do menu. Sem logo, fica a inicial na cor do seu tipo de negócio.
      </p>
      <MarcaDoNegocio nome={nome} logoUrl={usuario.logoConta} />
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-borda-forte bg-superficie px-4 font-semibold focus-within:outline-2 focus-within:outline-foco">
          {enviar.isPending ? 'Enviando…' : usuario.logoConta ? 'Trocar a logo' : 'Enviar logo'}
          <input
            type="file"
            accept="image/*"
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
        {usuario.logoConta && (
          <Botao
            variante="fantasma"
            carregando={tirar.isPending}
            onClick={() => tirar.mutate(undefined)}
          >
            Tirar a logo
          </Botao>
        )}
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </fieldset>
  );
}

/** Dias que faltam do teste grátis, contados pelo calendário de São Paulo. */
function AvisoTeste({ ate }: { ate: string }) {
  const dias = diasRestantesTeste(new Date(ate), new Date());
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
        Teste grátis
      </dt>
      <dd className={dias <= 3 ? 'font-semibold text-aviso-texto' : 'font-semibold'}>
        {dias > 1
          ? `Faltam ${dias} dias`
          : dias === 1
            ? 'Termina amanhã'
            : dias === 0
              ? 'Termina hoje'
              : 'Terminou'}
        <span className="block text-sm font-normal text-tinta-suave">até {formatarData(ate)}</span>
      </dd>
    </div>
  );
}

/**
 * Tipo de negócio (Fase 1a, ADR 0014): muda os nomes que o sistema mostra (barbeiro,
 * esteticista, instrutor...) e as funções que vêm ligadas. Os dados ficam como estão.
 */
function NomeConta({ nome }: { nome: string }) {
  const v = useVocabulario();
  const [ok, setOk] = useState(false);
  const salvar = useAcao(
    (d: ContaEntrada) => api('conta', { metodo: 'PATCH', corpo: d }),
    [chaves.conta],
  );
  const { register, handleSubmit, setError, formState } = useForm<ContaEntrada>({
    resolver: zodResolver(contaSchema),
    values: { nome },
  });
  const enviar = handleSubmit(async (d) => {
    setOk(false);
    try {
      await salvar.mutateAsync(d);
      setOk(true);
    } catch (e) {
      aplicarErroDaApi(e, setError);
    }
  });
  return (
    <form method="post" noValidate onSubmit={enviar} className="flex flex-col gap-4">
      <Campo
        id="conta-nome"
        rotulo={`Nome ${v.doEstabelecimento}`}
        erro={formState.errors.nome?.message}
        {...register('nome')}
      />
      {ok && <Aviso tom="sucesso">Nome salvo.</Aviso>}
      <Botao type="submit" className="self-start" carregando={formState.isSubmitting}>
        Salvar nome
      </Botao>
    </form>
  );
}

// ─── Unidades ─────────────────────────────────────────────────────────────

function Unidades() {
  const unidades = useUnidadesDetalhe();
  const { papeis } = useApp();
  const ehDono = papeis.includes('dono');
  const ehGestao = ehDono || papeis.includes('gestor');
  const [editando, setEditando] = useState<UnidadeDetalhe | 'nova' | null>(null);
  const [horarioDe, setHorarioDe] = useState<UnidadeDetalhe | null>(null);
  const [copiarPara, setCopiarPara] = useState<UnidadeDetalhe | null>(null);
  return (
    <Estado consulta={unidades}>
      {() => (
        <div className="flex flex-col gap-4">
          {ehDono && (
            <Botao className="self-start" onClick={() => setEditando('nova')}>
              <Plus aria-hidden className="size-5" /> Nova unidade
            </Botao>
          )}
          <ul className="grid gap-3 md:grid-cols-2">
            {unidades.data!.map((u) => (
              <li
                key={u.id}
                className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-xl font-semibold">
                    <Store aria-hidden className="size-5 text-modulo-texto" strokeWidth={1.75} />
                    {u.nome}
                  </h2>
                  {!u.ativa && <Ficha tom="neutro">Desativada</Ficha>}
                </div>
                <div className="flex flex-col gap-1 text-sm text-tinta-suave">
                  {u.endereco && (
                    <span className="flex items-center gap-2">
                      <MapPin aria-hidden className="size-4" /> {u.endereco}
                    </span>
                  )}
                  {u.telefone && (
                    <span className="flex items-center gap-2">
                      <Phone aria-hidden className="size-4" /> {formatarTelefone(u.telefone)}
                    </span>
                  )}
                </div>
                <p
                  className="flex flex-wrap gap-1"
                  aria-label={`Abre: ${u.diasTrabalho.map((d) => NOMES_DIAS[d]).join(', ')}`}
                >
                  {NOMES_DIAS_CURTOS.map((d, i) => (
                    <span
                      key={d}
                      aria-hidden
                      className={`rounded-sm px-2 py-0.5 font-denso text-sm font-semibold ${u.diasTrabalho.includes(i) ? 'bg-superficie-3 text-tinta' : 'text-tinta-fraca line-through'}`}
                    >
                      {d}
                    </span>
                  ))}
                </p>
                <p className="text-sm text-tinta-suave">
                  {u.capacidade === 1
                    ? '1 profissional atendendo por vez'
                    : `Até ${u.capacidade} profissionais atendendo ao mesmo tempo`}
                </p>
                {u.ativa && <ProntaParaAtender unidadeId={u.id} />}
                <div className="flex flex-wrap gap-2">
                  {ehDono && (
                    <Botao variante="secundario" onClick={() => setEditando(u)}>
                      Editar unidade
                    </Botao>
                  )}
                  {ehGestao && (
                    <Botao variante="secundario" onClick={() => setHorarioDe(u)}>
                      Horário de funcionamento
                    </Botao>
                  )}
                  {ehDono && unidades.data!.length > 1 && (
                    <Botao variante="secundario" onClick={() => setCopiarPara(u)}>
                      Copiar de outra unidade
                    </Botao>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <FormularioUnidade unidade={editando} onFechar={() => setEditando(null)} />
          {copiarPara && (
            <CopiarConfiguracoes
              destino={copiarPara}
              unidades={unidades.data!}
              onFechar={() => setCopiarPara(null)}
            />
          )}
          {horarioDe && (
            <HorarioFuncionamentoDialogo
              unidadeId={horarioDe.id}
              nome={horarioDe.nome}
              onFechar={() => setHorarioDe(null)}
            />
          )}
        </div>
      )}
    </Estado>
  );
}

const formUnidade = unidadeSchema.extend({
  telefone: z.string().optional(),
  // UF e link do mapa: a API confere (o erro volta no campo).
  uf: z.string().optional(),
  linkMapa: z.string().optional(),
  ativa: z.boolean().optional(),
});
type FormUnidade = z.input<typeof formUnidade>;

function FormularioUnidade({
  unidade,
  onFechar,
}: {
  unidade: UnidadeDetalhe | 'nova' | null;
  onFechar: () => void;
}) {
  const atual = unidade && unidade !== 'nova' ? unidade : null;
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const salvar = useAcao(
    (d: object) =>
      atual
        ? api(`unidades/${atual.id}`, { metodo: 'PATCH', corpo: d })
        : api('unidades', { corpo: d }),
    [chaves.unidades, chaves.conta],
  );
  const { register, handleSubmit, setError, control, setValue, formState } = useForm<FormUnidade>({
    resolver: zodResolver(formUnidade),
    values: atual
      ? {
          ...atual,
          endereco: atual.endereco ?? '',
          cidade: atual.cidade ?? '',
          uf: atual.uf ?? '',
          linkMapa: atual.linkMapa ?? '',
          telefone: atual.telefone ? formatarTelefone(atual.telefone) : '',
        }
      : {
          nome: '',
          endereco: '',
          cidade: '',
          uf: '',
          linkMapa: '',
          telefone: '',
          diasTrabalho: [1, 2, 3, 4, 5, 6],
          capacidade: 2,
          ativa: true,
        },
  });
  const dias = useWatch({ control, name: 'diasTrabalho' }) ?? [];
  const [endereco, cidade, uf, linkMapa] = useWatch({
    control,
    name: ['endereco', 'cidade', 'uf', 'linkMapa'],
  });
  const podeErrar = mapaPodeErrar({ endereco: endereco ?? null, cidade, uf, linkMapa });

  const enviar = handleSubmit(async (d) => {
    setErroGeral(null);
    try {
      await salvar.mutateAsync({ ...d, telefone: d.telefone ?? '' });
      onFechar();
    } catch (e) {
      setErroGeral(aplicarErroDaApi(e, setError));
    }
  });

  return (
    <Dialogo
      aberto={unidade !== null}
      titulo={atual ? `Editar ${atual.nome}` : 'Nova unidade'}
      onFechar={onFechar}
    >
      <form method="post" noValidate onSubmit={enviar} className="flex flex-col gap-4">
        {erroGeral && <Aviso tom="erro">{erroGeral}</Aviso>}
        <Campo
          id="unidade-nome"
          rotulo="Nome"
          dica="Como a equipe chama: Centro, Shopping, Jardins"
          erro={formState.errors.nome?.message}
          {...register('nome')}
        />
        <Campo
          id="unidade-endereco"
          rotulo="Endereço"
          dica="Rua, número e bairro"
          erro={formState.errors.endereco?.message}
          {...register('endereco')}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <Campo
            id="unidade-cidade"
            rotulo="Cidade"
            autoComplete="address-level2"
            erro={formState.errors.cidade?.message}
            {...register('cidade')}
          />
          <Campo
            id="unidade-uf"
            rotulo="UF"
            maxLength={2}
            autoComplete="address-level1"
            className="uppercase"
            erro={formState.errors.uf?.message}
            {...register('uf')}
          />
        </div>
        <Campo
          id="unidade-link-mapa"
          rotulo="Link do Google Maps (opcional)"
          dica="No Google Maps, abra o seu negócio, toque em Compartilhar e cole aqui. Vale no lugar da busca pelo endereço."
          inputMode="url"
          erro={formState.errors.linkMapa?.message}
          {...register('linkMapa')}
        />
        {podeErrar && (
          <Aviso tom="aviso">
            Sem cidade e UF, o link do mapa que o bot e o site mandam pode abrir uma rua com o mesmo
            nome em outra cidade. Preencha a cidade e a UF, ou cole o link do Google Maps.
          </Aviso>
        )}
        <Campo
          id="unidade-telefone"
          rotulo="Telefone"
          inputMode="tel"
          erro={formState.errors.telefone?.message}
          {...register('telefone', {
            onChange: (e: { target: HTMLInputElement }) => {
              e.target.value = mascararTelefone(e.target.value);
            },
          })}
        />
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-medium">Dias de trabalho</legend>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              {NOMES_DIAS_CURTOS.map((d, i) => (
                <Marcador
                  key={d}
                  id={`unidade-dia-${i}`}
                  forma="ficha"
                  rotulo={d}
                  aria-label={NOMES_DIAS[i]}
                  checked={dias.includes(i)}
                  onChange={(e) =>
                    setValue(
                      'diasTrabalho',
                      e.target.checked ? [...dias, i] : dias.filter((x) => x !== i),
                      { shouldValidate: true },
                    )
                  }
                />
              ))}
            </div>
            {formState.errors.diasTrabalho && (
              <p className="text-sm text-perigo-texto">{formState.errors.diasTrabalho.message}</p>
            )}
            <p className="text-sm text-tinta-suave">
              Base da projeção do mês. Feriados e folgas ficam na aba ao lado.
            </p>
          </div>
        </fieldset>
        <Controller
          control={control}
          name="capacidade"
          render={({ field, fieldState }) => (
            <CampoQuantidade
              id="unidade-capacidade"
              rotulo="Profissionais ao mesmo tempo"
              dica="Quantos atendem ao mesmo tempo (usado na ocupação da agenda)"
              min={1}
              max={50}
              valor={field.value ?? null}
              onMudar={field.onChange}
              erro={fieldState.error?.message}
            />
          )}
        />
        {atual && <Marcador id="unidade-ativa" rotulo="Unidade ativa" {...register('ativa')} />}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={onFechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={formState.isSubmitting}>
            {atual ? 'Salvar' : 'Criar unidade'}
          </Botao>
        </div>
      </form>
    </Dialogo>
  );
}

// ─── Calendário ───────────────────────────────────────────────────────────

function somarMeses(data: string, meses: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
}

function Calendario() {
  const { usuario, unidadeAtiva } = useApp();
  const unidades = useUnidadesDetalhe();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const lista = unidades.data ?? [];
  const unidadeId = escolhida ?? (unidadeAtiva !== 'todas' ? unidadeAtiva : (lista[0]?.id ?? null));
  const hoje = dataLocal(new Date());
  const ate = somarMeses(hoje, 12);
  const dias = useCalendario(unidadeId, hoje, ate);
  const podeEditar = !!unidadeId && podeNaUnidade(usuario.papeis, unidadeId, ['dono', 'gestor']);
  const [nova, setNova] = useState({ data: '', motivo: '', trabalha: false });
  const [erro, setErro] = useState<string | null>(null);
  const invalidar = [['calendario']];
  const marcar = useAcao(
    (d: typeof nova) =>
      api(`unidades/${unidadeId}/calendario/${d.data}`, {
        metodo: 'PUT',
        corpo: { trabalha: d.trabalha, motivo: d.motivo },
      }),
    invalidar,
  );
  const desmarcar = useAcao(
    (data: string) => api(`unidades/${unidadeId}/calendario/${data}`, { metodo: 'DELETE' }),
    invalidar,
  );

  if (unidades.isPending) return <Estado consulta={unidades}>{() => null}</Estado>;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {lista.length > 1 && (
        <div className="max-w-xs">
          <Selecao
            id="calendario-unidade"
            rotulo="Unidade"
            value={unidadeId ?? ''}
            onChange={(e) => setEscolhida(e.target.value)}
            opcoes={lista.map((u) => ({ valor: u.id, rotulo: u.nome }))}
          />
        </div>
      )}
      {podeEditar && (
        <form
          method="post"
          noValidate
          className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4 sm:flex-row sm:flex-wrap sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            setErro(null);
            if (!nova.data) return setErro('Escolha a data.');
            try {
              await marcar.mutateAsync(nova);
              setNova({ data: '', motivo: '', trabalha: false });
            } catch (er) {
              setErro(er instanceof Error ? er.message : 'Não foi possível salvar.');
            }
          }}
        >
          <div className="sm:w-44">
            <Campo
              id="calendario-data"
              rotulo="Data"
              type="date"
              min={hoje}
              value={nova.data}
              onChange={(e) => setNova({ ...nova, data: e.target.value })}
            />
          </div>
          <div className="sm:flex-1">
            <Campo
              id="calendario-motivo"
              rotulo="Motivo"
              placeholder="Feriado municipal, reforma…"
              value={nova.motivo}
              onChange={(e) => setNova({ ...nova, motivo: e.target.value })}
            />
          </div>
          <Marcador
            id="calendario-trabalha"
            rotulo="Dia extra (abre fora do normal)"
            checked={nova.trabalha}
            onChange={(e) => setNova({ ...nova, trabalha: e.target.checked })}
          />
          <Botao type="submit" carregando={marcar.isPending}>
            Marcar
          </Botao>
          {erro && (
            <Aviso tom="erro" className="w-full">
              {erro}
            </Aviso>
          )}
        </form>
      )}
      <Estado consulta={dias}>
        {() =>
          dias.data!.length === 0 ? (
            <EstadoVazio
              icone={CalendarOff}
              titulo="Nenhuma folga ou feriado marcado"
              texto="Marque aqui os dias em que a unidade não abre. A projeção do mês desconta esses dias."
            />
          ) : (
            <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
              {dias.data!.map((d) => (
                <li
                  key={d.data}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2"
                >
                  <span className="flex flex-col">
                    <span className="font-denso text-lg font-semibold tabular-nums">
                      {formatarData(`${d.data}T12:00:00Z`)}
                    </span>
                    <span className="text-sm text-tinta-suave">
                      {d.motivo ?? (d.trabalha ? 'Dia extra' : 'Fechado')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {d.trabalha ? (
                      <Ficha tom="acao">Abre</Ficha>
                    ) : (
                      <Ficha tom="perigo">Fechado</Ficha>
                    )}
                    {podeEditar && (
                      <Botao
                        variante="fantasma"
                        aria-label={`Remover ${formatarData(`${d.data}T12:00:00Z`)}`}
                        onClick={() => desmarcar.mutate(d.data)}
                      >
                        Remover
                      </Botao>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </Estado>
    </div>
  );
}
