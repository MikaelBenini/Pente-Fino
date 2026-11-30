'use client';

// Turmas (Fase 1c, A4): as aulas do dia com as reservas e a lista de presença (balcão), o cadastro
// das turmas (dono e gestor) e o link para o aluno reservar pelo celular.
import {
  DIAS_SEMANA,
  somarDias,
  formatarData,
  type AulaDoDia,
  type DataISO,
  type StatusReserva,
  type TurmaDetalhe,
  type TurmaEntrada,
} from '@pente-fino/shared';
import { Abas, Botao, Campo, Dialogo, EstadoVazio, Marcador, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Link2, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao, useProfissionais } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { AcoesDaTela, CabecalhoPagina, Estado, Ficha } from '../pagina';
import { useUnidadeTrabalho } from '../unidade-trabalho';
import { BuscaCliente, type ClienteEscolhido } from './busca-cliente';

const chaveTurmas = ['turmas'];
const hojeLocal = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) as DataISO;
const mensagem = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não foi possível agora. Tente de novo.';
const diasTexto = (d: number[]) => d.map((x) => DIAS_SEMANA[x]).join(', ');

export function TelaTurmas() {
  const { papeis } = useApp();
  const gestao = papeis.some((p) => p === 'dono' || p === 'gestor');
  const { unidadeId, seletor } = useUnidadeTrabalho();
  const [aba, setAba] = useState('aulas');
  const [copiado, setCopiado] = useState(false);
  const copiarLink = async () => {
    if (!unidadeId) return;
    const { link } = await api<{ link: string }>(`turmas/link?unidadeId=${unidadeId}`);
    await navigator.clipboard.writeText(link);
    setCopiado(true);
  };
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina
        titulo="Turmas"
        pergunta="Quem vem em cada aula?"
        acao={
          unidadeId ? (
            <AcoesDaTela
              secundarias={[
                {
                  rotulo: copiado ? 'Link copiado' : 'Copiar link para os alunos',
                  icone: Link2,
                  onClick: () => void copiarLink(),
                },
              ]}
            />
          ) : undefined
        }
      />
      {seletor}
      {unidadeId && (
        <Abas
          rotulo="Turmas"
          atual={aba}
          onTrocar={setAba}
          abas={[
            { id: 'aulas', rotulo: 'Aulas do dia', conteudo: <Aulas unidadeId={unidadeId} /> },
            {
              id: 'turmas',
              rotulo: 'Turmas',
              conteudo: <Cadastro unidadeId={unidadeId} podeEditar={gestao} />,
            },
          ]}
        />
      )}
    </div>
  );
}

// ─── Aulas do dia ─────────────────────────────────────────────────────────

function Aulas({ unidadeId }: { unidadeId: string }) {
  const hoje = hojeLocal();
  const [dia, setDia] = useState<DataISO>(hoje);
  const chave = ['turmas', 'aulas', unidadeId, dia];
  const aulas = useQuery({
    queryKey: chave,
    queryFn: () => api<AulaDoDia[]>(`turmas/aulas?unidadeId=${unidadeId}&dia=${dia}`),
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Dia anterior"
          onClick={() => setDia(somarDias(dia, -1) as DataISO)}
          className="grid size-11 place-items-center rounded-md border border-borda hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <p className="min-w-40 text-center font-semibold" aria-live="polite">
          {dia === hoje ? 'Hoje' : formatarData(`${dia}T12:00:00Z`)}
        </p>
        <button
          type="button"
          aria-label="Próximo dia"
          onClick={() => setDia(somarDias(dia, 1) as DataISO)}
          className="grid size-11 place-items-center rounded-md border border-borda hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-foco"
        >
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
      <Estado consulta={aulas}>
        {() =>
          aulas.data!.length === 0 ? (
            <EstadoVazio
              icone={UsersRound}
              titulo="Nenhuma aula neste dia"
              texto="As aulas aparecem conforme os dias de cada turma. Cadastre as turmas na aba Turmas."
            />
          ) : (
            <ul className="flex flex-col gap-4" aria-label="Aulas">
              {aulas.data!.map((a) => (
                <CartaoAula key={a.turma.id} aula={a} hoje={hoje} chave={chave} />
              ))}
            </ul>
          )
        }
      </Estado>
    </div>
  );
}

const NOME_STATUS: Record<StatusReserva, string> = {
  reservada: 'Reservada',
  presente: 'Veio',
  faltou: 'Faltou',
  cancelada: 'Cancelada',
};

function CartaoAula({ aula, hoje, chave }: { aula: AulaDoDia; hoje: DataISO; chave: unknown[] }) {
  const [aluno, setAluno] = useState<ClienteEscolhido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const invalidar = [chave, chaveTurmas];
  const reservar = useAcao(
    (clienteId: string) =>
      api('turmas/reservas', { corpo: { turmaId: aula.turma.id, clienteId, dia: aula.dia } }),
    invalidar,
  );
  const presenca = useAcao(
    (d: { id: string; status: 'presente' | 'faltou' | 'reservada' }) =>
      api(`turmas/reservas/${d.id}/presenca`, { metodo: 'PUT', corpo: { status: d.status } }),
    invalidar,
  );
  const cancelar = useAcao(
    (id: string) => api(`turmas/reservas/${id}/cancelar`, { corpo: {} }),
    invalidar,
  );
  const ativas = aula.reservas.filter((r) => r.status !== 'cancelada');
  const podeMarcar = aula.dia <= hoje;
  const t = aula.turma;
  const adicionar = async () => {
    if (!aluno) return;
    setErro(null);
    try {
      const clienteId =
        'clienteId' in aluno
          ? aluno.clienteId
          : (await api<{ id: string }>('clientes', { corpo: aluno.clienteNovo })).id;
      await reservar.mutateAsync(clienteId);
      setAluno(null);
    } catch (e) {
      setErro(mensagem(e));
    }
  };
  return (
    <li
      aria-label={`${t.nome} às ${t.horaInicio}`}
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">
          <span className="font-denso tabular-nums">{t.horaInicio}</span> · {t.nome}
        </h3>
        <p className="text-sm text-tinta-suave">
          {t.profissional ? `${t.profissional.nome} · ` : ''}
          <span className="font-semibold text-tinta tabular-nums">
            {aula.ocupadas} de {t.vagas}
          </span>{' '}
          vagas
        </p>
      </div>
      {ativas.length === 0 ? (
        <p className="text-sm text-tinta-suave">Ninguém reservou ainda.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-borda" aria-label={`Lista de ${t.nome}`}>
          {ativas.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex items-center gap-2">
                <span className="font-medium">{r.cliente.nome}</span>
                {r.origem !== 'recepcao' && (
                  <span className="text-xs text-tinta-suave">pelo link</span>
                )}
              </span>
              <span className="flex flex-wrap items-center gap-1">
                {podeMarcar ? (
                  <div
                    role="group"
                    aria-label={`Presença de ${r.cliente.nome}`}
                    className="flex gap-1"
                  >
                    {(['presente', 'faltou'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={r.status === s}
                        onClick={() =>
                          presenca.mutate({ id: r.id, status: r.status === s ? 'reservada' : s })
                        }
                        className={`min-h-11 rounded-md border px-3 text-sm font-semibold ${r.status === s ? (s === 'presente' ? 'border-acao bg-acao text-sobre-acao' : 'border-perigo bg-perigo/15 text-perigo-texto') : 'border-borda-forte'}`}
                      >
                        {NOME_STATUS[s]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Ficha tom="neutro">{NOME_STATUS[r.status]}</Ficha>
                )}
                {r.status === 'reservada' && (
                  <Botao variante="fantasma" onClick={() => cancelar.mutate(r.id)}>
                    Tirar
                  </Botao>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {aula.ocupadas < t.vagas && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <BuscaCliente id={`reservar-${t.id}`} valor={aluno} onEscolher={setAluno} />
          </div>
          <Botao
            variante="secundario"
            disabled={!aluno}
            carregando={reservar.isPending}
            onClick={adicionar}
          >
            Reservar vaga
          </Botao>
        </div>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </li>
  );
}

// ─── Cadastro ─────────────────────────────────────────────────────────────

function Cadastro({ unidadeId, podeEditar }: { unidadeId: string; podeEditar: boolean }) {
  const turmas = useQuery({
    queryKey: chaveTurmas,
    queryFn: () => api<TurmaDetalhe[]>('turmas'),
  });
  const [editando, setEditando] = useState<TurmaDetalhe | 'nova' | null>(null);
  return (
    <div className="flex flex-col gap-4">
      {podeEditar && (
        <Botao className="self-start" onClick={() => setEditando('nova')}>
          <Plus aria-hidden className="size-5" /> Nova turma
        </Botao>
      )}
      <Estado consulta={turmas}>
        {() => {
          const lista = turmas.data!.filter((t) => t.unidadeId === unidadeId);
          return lista.length === 0 ? (
            <EstadoVazio
              icone={UsersRound}
              titulo="Nenhuma turma ainda"
              texto="Cadastre cada aula em grupo com os dias, o horário e as vagas. O aluno reserva pelo link."
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2" aria-label="Turmas cadastradas">
              {lista.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-col gap-1 rounded-lg border border-borda bg-superficie p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{t.nome}</p>
                    {!t.ativa && <Ficha tom="neutro">Desativada</Ficha>}
                  </div>
                  <p className="text-sm text-tinta-suave">
                    {diasTexto(t.diasSemana)} às {t.horaInicio} · {t.duracaoMin} min · {t.vagas}{' '}
                    vagas
                    {t.profissional ? ` · ${t.profissional.nome}` : ''}
                  </p>
                  <p className="text-sm">
                    Presença em 30 dias:{' '}
                    <span className="font-semibold tabular-nums">
                      {t.presenca.percentual === null ? '—' : `${t.presenca.percentual}%`}
                    </span>
                  </p>
                  {podeEditar && (
                    <Botao
                      variante="fantasma"
                      className="self-start"
                      onClick={() => setEditando(t)}
                    >
                      Editar
                    </Botao>
                  )}
                </li>
              ))}
            </ul>
          );
        }}
      </Estado>
      {editando && (
        <FormTurma
          unidadeId={unidadeId}
          turma={editando === 'nova' ? null : editando}
          onFechar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

function FormTurma({
  unidadeId,
  turma,
  onFechar,
}: {
  unidadeId: string;
  turma: TurmaDetalhe | null;
  onFechar: () => void;
}) {
  const profissionais = useProfissionais();
  const [nome, setNome] = useState(turma?.nome ?? '');
  const [dias, setDias] = useState<number[]>(turma?.diasSemana ?? [1, 3, 5]);
  const [hora, setHora] = useState(turma?.horaInicio ?? '07:00');
  const [duracao, setDuracao] = useState(String(turma?.duracaoMin ?? 50));
  const [vagas, setVagas] = useState(String(turma?.vagas ?? 12));
  const [instrutor, setInstrutor] = useState(turma?.profissional?.id ?? '');
  const [ativa, setAtiva] = useState(turma?.ativa ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: TurmaEntrada) =>
      turma ? api(`turmas/${turma.id}`, { metodo: 'PUT', corpo }) : api('turmas', { corpo }),
    [chaveTurmas, ['turmas', 'aulas']],
  );
  const daUnidade = (profissionais.data ?? []).filter(
    (p) => p.ativo && !p.pendente && p.unidadeId === unidadeId,
  );
  return (
    <Dialogo aberto titulo={turma ? 'Editar turma' : 'Nova turma'} onFechar={onFechar}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          try {
            await salvar.mutateAsync({
              unidadeId,
              nome,
              profissionalId: instrutor || null,
              diasSemana: dias,
              horaInicio: hora,
              duracaoMin: Number(duracao),
              vagas: Number(vagas),
              ativa,
            });
            onFechar();
          } catch (er) {
            setErro(mensagem(er));
          }
        }}
      >
        <Campo
          id="turma-nome"
          rotulo="Nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Dias com aula</legend>
          <div className="flex flex-wrap gap-2">
            {DIAS_SEMANA.map((d, i) => (
              <Marcador
                key={d}
                id={`turma-dia-${i}`}
                forma="ficha"
                rotulo={d}
                checked={dias.includes(i)}
                onChange={(e) =>
                  setDias((x) => (e.target.checked ? [...x, i] : x.filter((y) => y !== i)))
                }
              />
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo
            id="turma-hora"
            rotulo="Começa às"
            type="time"
            value={hora}
            onChange={(e) => setHora(e.target.value)}
          />
          <Campo
            id="turma-duracao"
            rotulo="Duração (min)"
            inputMode="numeric"
            value={duracao}
            onChange={(e) => setDuracao(e.target.value.replace(/\D/g, ''))}
          />
          <Campo
            id="turma-vagas"
            rotulo="Vagas"
            inputMode="numeric"
            value={vagas}
            onChange={(e) => setVagas(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <Selecao
          id="turma-instrutor"
          rotulo="Instrutor (opcional)"
          value={instrutor}
          onChange={(e) => setInstrutor(e.target.value)}
          opcoes={[
            { valor: '', rotulo: 'Sem instrutor fixo' },
            ...daUnidade.map((p) => ({ valor: p.id, rotulo: p.nome })),
          ]}
        />
        {turma && (
          <Marcador
            id="turma-ativa"
            rotulo="Turma ativa (desativada, sai das aulas e do link)"
            checked={ativa}
            onChange={(e) => setAtiva(e.target.checked)}
          />
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Botao type="submit" carregando={salvar.isPending}>
          {turma ? 'Salvar turma' : 'Criar turma'}
        </Botao>
      </form>
    </Dialogo>
  );
}
