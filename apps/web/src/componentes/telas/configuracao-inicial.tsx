'use client';

import {
  lerMoeda,
  NOMES_DIAS,
  NOMES_DIAS_CURTOS,
  valorParaCampo,
  vocabulario,
  type Segmento,
} from '@pente-fino/shared';
import { Botao, Campo, CampoQuantidade, EstadoVazio, Marcador, Selecao } from '@pente-fino/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleSlash, MessageCircle, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chaves,
  useAcao,
  useConversas,
  useProfissionais,
  useUnidadesDetalhe,
  useUsuariosEquipe,
} from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { Estado } from '../pagina';
import { Convidar, NovoProfissional } from './equipe';
import { CampoTelefone } from '../campos';
import { useVocabulario } from '@/lib/vocabulario';

interface Modelo {
  nome: string;
  categoria: string;
  duracaoMin: number;
  custoProduto: number;
  ehExtra: boolean;
  pesoAtendimento: number;
  precoSugerido: number;
}
interface EstadoConfiguracao {
  configurada: boolean;
  unidades: number;
  servicos: number;
  servicosComPreco: number;
  profissionais: number;
  modelos: Modelo[];
  /** Tipo de negócio e os que a licença aceita (mais de um: o primeiro passo pergunta). */
  segmento: Segmento;
  segmentosDaLicenca: Segmento[];
}

type IdPasso = 'unidade' | 'servicos' | 'equipe' | 'whatsapp' | 'atendentes' | 'pronto';
const NOME_PASSO: Record<IdPasso, string> = {
  unidade: 'Unidade',
  servicos: 'Serviços e preços',
  equipe: 'Equipe',
  whatsapp: 'WhatsApp',
  atendentes: 'Quem atende',
  pronto: 'Pronto',
};
/**
 * O agente de WhatsApp (licença Atendimento, 18/12/2026) tem o próprio caminho: o negócio, o
 * WhatsApp e quem responde. Serviços só com a Agenda, porque é ela que marca horário.
 */
function passosDa(agente: boolean, agenda: boolean): IdPasso[] {
  if (!agente) return ['unidade', 'servicos', 'equipe', 'pronto'];
  return agenda
    ? ['unidade', 'whatsapp', 'servicos', 'atendentes', 'pronto']
    : ['unidade', 'whatsapp', 'atendentes', 'pronto'];
}
const QUANTOS = ['', 'Um passo', 'Dois passos', 'Três passos', 'Quatro passos', 'Cinco passos'];
const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível salvar.';

export function useEstadoConfiguracao(habilitado = true) {
  return useQuery({
    queryKey: ['configuracao'],
    queryFn: () => api<EstadoConfiguracao>('configuracao/estado'),
    enabled: habilitado,
  });
}

export function TelaConfiguracaoInicial() {
  const { papeis, usuario } = useApp();
  const estado = useEstadoConfiguracao(papeis.includes('dono'));
  const [passo, setPasso] = useState(0);
  const agente = usuario.licenca === 'atendimento';
  const PASSOS = passosDa(agente, !!usuario.agenda);
  const id = PASSOS[passo]!;
  const seguir = () => setPasso(passo + 1);
  const voltar = () => setPasso(passo - 1);
  if (!papeis.includes('dono')) {
    return (
      <EstadoVazio
        icone={CircleSlash}
        titulo="Configuração feita pelo dono"
        texto="O assistente de primeiro acesso é do dono da conta."
      />
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-1">
        <p className="text-sm font-semibold uppercase tracking-wider text-modulo-texto">
          Primeiro acesso
        </p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Vamos deixar tudo pronto</h1>
        <p className="text-lg text-tinta-suave">
          {QUANTOS[PASSOS.length]}. Dá para mudar tudo depois.
        </p>
      </header>
      <ol
        className={`grid gap-2 ${PASSOS.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}
        aria-label="Passos"
      >
        {PASSOS.map((p, i) => (
          <li
            key={p}
            aria-current={i === passo ? 'step' : undefined}
            className="flex flex-col gap-1.5"
          >
            <span
              className={`h-1.5 rounded-full ${i <= passo ? 'bg-modulo' : 'bg-superficie-3'}`}
            />
            <span
              className={`text-sm ${i === passo ? 'font-semibold text-tinta' : 'text-tinta-suave'}`}
            >
              {i + 1}. {NOME_PASSO[p]}
            </span>
          </li>
        ))}
      </ol>
      <Estado consulta={estado}>
        {() => (
          <>
            {id === 'unidade' && (
              <>
                {estado.data!.segmentosDaLicenca.length > 1 && (
                  <TipoDoNegocio estado={estado.data!} />
                )}
                <PassoUnidade onSeguir={seguir} />
              </>
            )}
            {id === 'servicos' && (
              <PassoServicos estado={estado.data!} onSeguir={seguir} onVoltar={voltar} />
            )}
            {id === 'equipe' && <PassoEquipe onSeguir={seguir} onVoltar={voltar} />}
            {id === 'whatsapp' && <PassoWhatsapp onSeguir={seguir} onVoltar={voltar} />}
            {id === 'atendentes' && <PassoAtendentes onSeguir={seguir} onVoltar={voltar} />}
            {id === 'pronto' && <PassoPronto agente={agente} />}
          </>
        )}
      </Estado>
    </div>
  );
}

/**
 * Fase 1b (S7): na licença com mais de um tipo de negócio (Beleza: salão ou unhas; Atendimento:
 * qualquer um), o primeiro acesso pergunta qual é. Muda as palavras do sistema, os serviços
 * sugeridos no próximo passo e os textos prontos do bot. Depois de concluir, só o suporte troca.
 */
function TipoDoNegocio({ estado }: { estado: EstadoConfiguracao }) {
  const cliente = useQueryClient();
  const [escolhido, setEscolhido] = useState<Segmento>(estado.segmento);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: (segmento: Segmento) =>
      api('configuracao/segmento', { metodo: 'PUT', corpo: { segmento } }),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['configuracao'] });
      await cliente.invalidateQueries({ queryKey: ['auth', 'eu'] });
    },
    onError: (e) => setErro(mensagemDe(e)),
  });
  return (
    <section
      aria-labelledby="titulo-tipo-negocio"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <h2 id="titulo-tipo-negocio" className="text-lg font-semibold">
        Qual é o seu negócio?
      </h2>
      <p className="text-sm text-tinta-suave">
        O sistema passa a usar as palavras do seu negócio e sugere os serviços certos no próximo
        passo.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Selecao
          id="inicial-segmento"
          rotulo="Tipo de negócio"
          value={escolhido}
          onChange={(e) => {
            setEscolhido(e.target.value as Segmento);
            setErro(null);
          }}
          opcoes={estado.segmentosDaLicenca.map((sg) => ({
            valor: sg,
            rotulo: vocabulario(sg).nomeSegmento,
          }))}
        />
        <Botao
          variante="secundario"
          disabled={escolhido === estado.segmento}
          carregando={salvar.isPending}
          onClick={() => salvar.mutate(escolhido)}
        >
          Confirmar
        </Botao>
      </div>
      {salvar.isSuccess && escolhido === estado.segmento && (
        <p role="status" className="text-sm text-acao-texto">
          Pronto: {vocabulario(estado.segmento).nomeSegmento}.
        </p>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </section>
  );
}

function PassoUnidade({ onSeguir }: { onSeguir: () => void }) {
  const unidades = useUnidadesDetalhe();
  return (
    <Estado consulta={unidades}>
      {() => <FormUnidade u={unidades.data![0]!} onSeguir={onSeguir} />}
    </Estado>
  );
}

function FormUnidade({
  u,
  onSeguir,
}: {
  u: NonNullable<ReturnType<typeof useUnidadesDetalhe>['data']>[number];
  onSeguir: () => void;
}) {
  const [f, setF] = useState({
    nome: u.nome,
    endereco: u.endereco ?? '',
    telefone: u.telefone ?? '',
    diasTrabalho: u.diasTrabalho,
    capacidade: u.capacidade as number | null,
  });
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: object) => api(`unidades/${u.id}`, { metodo: 'PATCH', corpo }),
    [chaves.unidades],
  );
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setErro(null);
        try {
          await salvar.mutateAsync(f);
          onSeguir();
        } catch (er) {
          setErro(mensagemDe(er));
        }
      }}
    >
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Campo
        id="ci-nome"
        rotulo="Nome da unidade"
        dica="Como a equipe chama: Centro, Shopping…"
        value={f.nome}
        onChange={(e) => setF({ ...f, nome: e.target.value })}
      />
      <Campo
        id="ci-endereco"
        rotulo="Endereço"
        value={f.endereco}
        onChange={(e) => setF({ ...f, endereco: e.target.value })}
      />
      <CampoTelefone
        id="ci-telefone"
        rotulo="WhatsApp da unidade"
        dica="Aparece no link de agendamento para o cliente confirmar."
        valor={f.telefone}
        onValor={(v) => setF({ ...f, telefone: v })}
      />
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-sm font-medium">Dias de trabalho</legend>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {NOMES_DIAS_CURTOS.map((d, i) => (
              <Marcador
                key={d}
                id={`ci-dia-${i}`}
                forma="ficha"
                rotulo={d}
                aria-label={NOMES_DIAS[i]}
                checked={f.diasTrabalho.includes(i)}
                onChange={(e) =>
                  setF({
                    ...f,
                    diasTrabalho: e.target.checked
                      ? [...f.diasTrabalho, i]
                      : f.diasTrabalho.filter((x) => x !== i),
                  })
                }
              />
            ))}
          </div>
        </div>
      </fieldset>
      <CampoQuantidade
        id="ci-capacidade"
        rotulo="Profissionais ao mesmo tempo"
        dica="Quantos atendem ao mesmo tempo"
        min={1}
        max={50}
        valor={f.capacidade}
        onMudar={(n) => setF({ ...f, capacidade: n })}
      />
      <Botao type="submit" className="self-end" carregando={salvar.isPending}>
        Salvar e seguir
      </Botao>
    </form>
  );
}

function PassoServicos({
  estado,
  onSeguir,
  onVoltar,
}: {
  estado: EstadoConfiguracao;
  onSeguir: () => void;
  onVoltar: () => void;
}) {
  const [escolhas, setEscolhas] = useState(() =>
    estado.modelos.map((m) => ({
      ...m,
      marcado: !m.ehExtra || ['Sobrancelha', 'Pezinho'].includes(m.nome),
      preco: valorParaCampo(m.precoSugerido),
    })),
  );
  const [erro, setErro] = useState<string | null>(null);
  const criar = useAcao(
    (corpo: object) => api('configuracao/servicos', { corpo }),
    [['configuracao'], chaves.servicos, chaves.precos],
  );

  if (estado.servicos > 0) {
    return (
      <div className="flex flex-col gap-4">
        <Aviso tom="sucesso">
          Você já tem {estado.servicos} {estado.servicos === 1 ? 'serviço' : 'serviços'}{' '}
          cadastrados. Ajuste em Serviços quando quiser.
        </Aviso>
        <div className="flex justify-between">
          <Botao variante="secundario" onClick={onVoltar}>
            Voltar
          </Botao>
          <Botao onClick={onSeguir}>Seguir</Botao>
        </div>
      </div>
    );
  }

  const marcados = escolhas.filter((e) => e.marcado);
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setErro(null);
        const servicos = [];
        for (const m of marcados) {
          const preco = lerMoeda(m.preco);
          if (preco === null || preco < 0)
            return setErro(`Preço inválido em ${m.nome}. Ex.: 45,00`);
          servicos.push({
            nome: m.nome,
            categoria: m.categoria,
            duracaoMin: m.duracaoMin,
            custoProduto: m.custoProduto,
            ehExtra: m.ehExtra,
            pesoAtendimento: m.pesoAtendimento,
            ativo: true,
            preco,
          });
        }
        try {
          await criar.mutateAsync({ servicos });
          onSeguir();
        } catch (er) {
          setErro(mensagemDe(er));
        }
      }}
    >
      <p className="text-tinta-suave">
        Marque os serviços que você oferece e ponha o seu preço. Custo de produto, duração e peso
        vêm prontos; ajuste depois em Serviços.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
        {escolhas.map((m, i) => (
          <li key={m.nome} className="flex flex-wrap items-center justify-between gap-3 px-3 py-1">
            <Marcador
              id={`ci-servico-${i}`}
              rotulo={`${m.nome} · ${m.duracaoMin} min${m.ehExtra ? ' · extra' : ''}`}
              checked={m.marcado}
              onChange={(e) =>
                setEscolhas(
                  escolhas.map((x, k) => (k === i ? { ...x, marcado: e.target.checked } : x)),
                )
              }
            />
            <label className="flex items-center gap-2 text-sm text-tinta-suave">
              R$
              <input
                aria-label={`Preço de ${m.nome}`}
                inputMode="decimal"
                disabled={!m.marcado}
                value={m.preco}
                onChange={(e) =>
                  setEscolhas(
                    escolhas.map((x, k) => (k === i ? { ...x, preco: e.target.value } : x)),
                  )
                }
                className="min-h-11 w-24 rounded-md border border-borda bg-fundo px-2 text-right font-denso text-base text-tinta tabular-nums disabled:opacity-40"
              />
            </label>
          </li>
        ))}
      </ul>
      <div className="flex justify-between gap-3">
        <Botao variante="secundario" onClick={onVoltar}>
          Voltar
        </Botao>
        <Botao type="submit" carregando={criar.isPending} disabled={marcados.length === 0}>
          Criar {marcados.length} serviços e seguir
        </Botao>
      </div>
    </form>
  );
}

function PassoEquipe({ onSeguir, onVoltar }: { onSeguir: () => void; onVoltar: () => void }) {
  const v = useVocabulario();
  const profissionais = useProfissionais();
  const [aberto, setAberto] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-tinta-suave">
        Cadastre {v.t('[[os profissionais]]')} com a comissão de cada um. Eles recebem um convite
        por e-mail e pelo WhatsApp. Pode pular e fazer depois em Equipe.
      </p>
      <ul className="flex flex-col gap-2">
        {(profissionais.data ?? []).map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between rounded-md border border-borda bg-superficie px-3 py-2"
          >
            <span className="font-semibold">{p.nome}</span>
            <span className="text-sm text-tinta-suave">
              {p.pendente ? 'Convite enviado' : 'Ativo'}
            </span>
          </li>
        ))}
      </ul>
      <Botao variante="secundario" className="self-start" onClick={() => setAberto(true)}>
        <UserPlus aria-hidden className="size-5" /> Adicionar {v.profissional.um}
      </Botao>
      <NovoProfissional aberto={aberto} onFechar={() => setAberto(false)} />
      <div className="flex justify-between gap-3">
        <Botao variante="secundario" onClick={onVoltar}>
          Voltar
        </Botao>
        <Botao onClick={onSeguir}>
          {(profissionais.data ?? []).length ? 'Seguir' : 'Pular por agora'}
        </Botao>
      </div>
    </div>
  );
}

/** Agente: conectar o número e ver o menu que o bot já traz. */
function PassoWhatsapp({ onSeguir, onVoltar }: { onSeguir: () => void; onVoltar: () => void }) {
  const { unidadeAtiva } = useApp();
  const conversas = useConversas(unidadeAtiva ?? 'todas');
  const conectado = !!conversas.data?.conectado;
  const link =
    'inline-flex min-h-11 items-center gap-2 rounded-md border border-borda px-4 font-semibold hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco';
  return (
    <div className="flex flex-col gap-4">
      <p className="text-tinta-suave">
        O bot responde pelo número de WhatsApp do seu negócio. Ele já vem com um menu pronto
        (produtos e preços, pedido ou orçamento, endereço e falar com alguém), que você ajusta
        quando quiser.
      </p>
      <div className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
        <p className="flex items-center gap-2 font-semibold">
          <MessageCircle aria-hidden className="size-5" />
          {conectado ? 'WhatsApp conectado' : 'WhatsApp ainda não conectado'}
        </p>
        <div className="flex flex-wrap gap-2">
          {!conectado && (
            <Link href="/bot?aba=conexao" className={link}>
              Conectar pelo QR Code
            </Link>
          )}
          <Link href="/bot?aba=respostas" className={link}>
            Ver o menu do bot
          </Link>
          <Link href="/bot?aba=testar" className={link}>
            Testar como cliente
          </Link>
        </div>
      </div>
      <div className="flex justify-between gap-3">
        <Botao variante="secundario" onClick={onVoltar}>
          Voltar
        </Botao>
        <Botao onClick={onSeguir}>{conectado ? 'Seguir' : 'Conectar depois'}</Botao>
      </div>
    </div>
  );
}

/** Agente: quem responde as conversas, cada um com o próprio login. */
function PassoAtendentes({ onSeguir, onVoltar }: { onSeguir: () => void; onVoltar: () => void }) {
  const { usuario } = useApp();
  const usuarios = useUsuariosEquipe();
  const [aberto, setAberto] = useState(false);
  const outros = (usuarios.data ?? []).filter((u) => u.id !== usuario.id);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-tinta-suave">
        Convide quem responde as conversas. Cada pessoa entra com o próprio login, responde pela
        tela Conversas, e você vê quem atendeu e quanto demorou. Se for só você, pode pular.
      </p>
      {outros.length > 0 && (
        <ul className="flex flex-col gap-2">
          {outros.map((u) => (
            <li
              key={u.id}
              className="flex items-center justify-between rounded-md border border-borda bg-superficie px-3 py-2"
            >
              <span className="font-semibold">{u.nome}</span>
              <span className="text-sm text-tinta-suave">
                {u.pendente ? 'Convite enviado' : 'Ativo'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Botao variante="secundario" className="self-start" onClick={() => setAberto(true)}>
        <UserPlus aria-hidden className="size-5" /> Convidar pessoa
      </Botao>
      <Convidar aberto={aberto} onFechar={() => setAberto(false)} />
      <div className="flex justify-between gap-3">
        <Botao variante="secundario" onClick={onVoltar}>
          Voltar
        </Botao>
        <Botao onClick={onSeguir}>{outros.length ? 'Seguir' : 'Pular por agora'}</Botao>
      </div>
    </div>
  );
}

function PassoPronto({ agente }: { agente: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const concluir = useAcao(() => api('configuracao/concluir', { corpo: {} }), [['configuracao']]);
  return (
    <div className="flex flex-col items-start gap-4">
      <CircleCheck aria-hidden className="size-12 text-acao-texto" strokeWidth={1.5} />
      <h2 className="text-2xl font-semibold">Tudo pronto para o primeiro atendimento</h2>
      {agente ? (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-tinta-suave">
          <li>
            Quem pedir para falar com alguém aparece em{' '}
            <strong className="text-tinta">Conversas</strong>, no topo.
          </li>
          <li>
            Ajuste o que o bot responde em <strong className="text-tinta">Bot</strong>: menu,
            preços, horário e mensagens.
          </li>
          <li>
            O <strong className="text-tinta">Início</strong> mostra quantas pessoas escreveram, o
            que o bot resolveu sozinho e quanto a equipe demorou para responder.
          </li>
        </ul>
      ) : (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-tinta-suave">
          <li>
            Agende na <strong className="text-tinta">Agenda</strong>: a comanda já nasce com os
            serviços e preços.
          </li>
          <li>
            Ligue o link de agendamento em <strong className="text-tinta">Configurações</strong>{' '}
            para o cliente marcar sozinho.
          </li>
          <li>
            Lance as despesas do mês em <strong className="text-tinta">Financeiro</strong> para ver
            quanto sobra.
          </li>
        </ul>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao
        carregando={concluir.isPending}
        onClick={async () => {
          setErro(null);
          try {
            await concluir.mutateAsync(undefined as never);
            router.replace('/inicio');
          } catch (e) {
            setErro(mensagemDe(e));
          }
        }}
      >
        Ir para o Início
      </Botao>
    </div>
  );
}
