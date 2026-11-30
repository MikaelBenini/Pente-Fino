'use client';

// Check-in na entrada (Fase 1c, A2): a recepção procura o aluno e registra a entrada. A API confere
// o plano de acesso; fora da regra (sem plano, vencido, no limite), o balcão pode liberar com
// motivo, por exemplo uma aula experimental.
import { TEXTO_SEM_CHECKIN, type CheckinDetalhe, type ResultadoCheckin } from '@pente-fino/shared';
import { Botao, Campo, EstadoVazio } from '@pente-fino/ui';
import { DoorOpen } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao } from '@/lib/consultas';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { CabecalhoPagina, Estado } from '../pagina';
import { useUnidadeTrabalho } from '../unidade-trabalho';
import { BuscaCliente, type ClienteEscolhido } from './busca-cliente';

const MOTIVOS = Object.keys(TEXTO_SEM_CHECKIN);

export function TelaCheckin() {
  const v = useVocabulario();
  const { unidadeId, seletor } = useUnidadeTrabalho();
  const chave = ['checkins', unidadeId];
  const doDia = useQuery({
    queryKey: chave,
    queryFn: () => api<CheckinDetalhe[]>(`checkins?unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
    refetchInterval: 30_000,
  });
  const [aluno, setAluno] = useState<ClienteEscolhido | null>(null);
  const [recusa, setRecusa] = useState<{ clienteId: string; texto: string } | null>(null);
  const [motivo, setMotivo] = useState('');
  const [feito, setFeito] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const registrar = useAcao(
    (corpo: { clienteId: string; liberar?: { motivo: string } }) =>
      api<ResultadoCheckin>('checkins', { corpo: { unidadeId, ...corpo } }),
    [chave, ['clube']],
  );

  const confirmar = (r: ResultadoCheckin) => {
    const nome = r.checkin.cliente.nome;
    setFeito(
      r.repetido
        ? `${nome} já tinha entrado hoje, às ${r.checkin.hora}.`
        : r.checkin.liberadoMotivo
          ? `${nome} entrou, liberado: ${r.checkin.liberadoMotivo}.`
          : r.restam === null
            ? `${nome} entrou.`
            : `${nome} entrou. ${r.restam === 1 ? 'Resta 1 entrada' : `Restam ${r.restam} entradas`} neste mês.`,
    );
    setAluno(null);
    setRecusa(null);
    setMotivo('');
  };

  const entrar = async () => {
    if (!aluno) return;
    setErro(null);
    setFeito(null);
    try {
      // Pessoa nova na recepção (aula experimental): cadastra antes e segue para o check-in.
      const clienteId =
        'clienteId' in aluno
          ? aluno.clienteId
          : (await api<{ id: string }>('clientes', { corpo: aluno.clienteNovo })).id;
      try {
        confirmar(await registrar.mutateAsync({ clienteId }));
      } catch (e) {
        if (e instanceof ErroApi && MOTIVOS.includes(e.codigo))
          return setRecusa({ clienteId, texto: e.message });
        throw e;
      }
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível registrar agora.');
    }
  };

  const liberar = async () => {
    if (!recusa) return;
    setErro(null);
    try {
      confirmar(await registrar.mutateAsync({ clienteId: recusa.clienteId, liberar: { motivo } }));
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível liberar agora.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina titulo="Check-in" pergunta={v.t('Quem está entrando agora?')} />
      {seletor}
      <section aria-label="Registrar entrada" className="flex max-w-xl flex-col gap-3">
        <BuscaCliente
          id="checkin-aluno"
          valor={aluno}
          onEscolher={(c) => {
            setAluno(c);
            setRecusa(null);
            setFeito(null);
          }}
        />
        {recusa ? (
          <div className="flex flex-col gap-3 rounded-lg border border-aviso/60 bg-superficie p-4">
            <p className="font-semibold">{recusa.texto}</p>
            <Campo
              id="checkin-motivo"
              rotulo="Liberar mesmo assim? Conte o motivo"
              dica="Por exemplo: aula experimental, vai pagar amanhã. Fica registrado."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Botao
                disabled={motivo.trim().length < 3}
                carregando={registrar.isPending}
                onClick={liberar}
              >
                Liberar a entrada
              </Botao>
              <Botao variante="fantasma" onClick={() => setRecusa(null)}>
                Não liberar
              </Botao>
            </div>
          </div>
        ) : (
          <Botao
            className="self-start"
            disabled={!aluno || !unidadeId}
            carregando={registrar.isPending}
            onClick={entrar}
          >
            <DoorOpen aria-hidden className="size-5" /> Fazer check-in
          </Botao>
        )}
        {feito && <Aviso tom="sucesso">{feito}</Aviso>}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </section>
      <section aria-labelledby="checkin-hoje" className="flex flex-col gap-3">
        <h2 id="checkin-hoje" className="text-lg font-semibold">
          Entraram hoje
          {!!doDia.data?.length && (
            <span className="ml-2 font-normal text-tinta-suave tabular-nums">
              {doDia.data.length}
            </span>
          )}
        </h2>
        <Estado consulta={doDia}>
          {() =>
            doDia.data!.length === 0 ? (
              <EstadoVazio
                icone={DoorOpen}
                titulo="Ninguém entrou ainda hoje"
                texto={v.t(
                  'Procure [[o cliente]] pelo nome ou telefone e toque em "Fazer check-in". A entrada confere o plano de acesso, que você cadastra em Clube.',
                )}
              />
            ) : (
              <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
                {doDia.data!.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.cliente.nome}</p>
                      <p className="text-sm text-tinta-suave">
                        {c.liberadoMotivo
                          ? `Liberado: ${c.liberadoMotivo}`
                          : (c.plano ?? 'Sem plano')}
                        {c.origem === 'aluno' && ' · pelo próprio celular'}
                      </p>
                    </div>
                    <span className="font-denso text-lg tabular-nums">{c.hora}</span>
                  </li>
                ))}
              </ul>
            )
          }
        </Estado>
      </section>
    </div>
  );
}
