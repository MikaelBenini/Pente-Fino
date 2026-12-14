'use client';

// O horário marcado aberto na própria Agenda (ou em Hoje), para quem não tem a tela Comandas:
// Plano Agenda e Bot de WhatsApp com a Agenda. Remarcar, cancelar e marcar falta são da agenda e
// valem em qualquer plano; cobrar e lançar itens ficam em Comandas.
import {
  dataLocal,
  formatarDiaPorExtenso,
  formatarHora,
  papeisNaUnidade,
  podeAgirNaComanda,
  type AcaoComanda,
  type ComandaDetalhe,
} from '@pente-fino/shared';
import { Botao, Dialogo, EtiquetaEstado } from '@pente-fino/ui';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chavesOperacao,
  chavesResultados,
  INVALIDAR_OPERACAO,
  useAcao,
  useComanda,
  useProfissionais,
} from '@/lib/consultas';
import { Aviso } from './aviso';
import { useApp } from './contexto-app';
import { MoverComanda, useMoverHorario } from './mover-horario';
import { Estado } from './pagina';
import { RespostasDoCliente } from './respostas-do-cliente';
import { Cancelamento } from './telas/comandas';

/**
 * Abre um horário pela comanda dele: em Comandas, quando a tela faz parte do acesso; senão, aqui
 * mesmo. `?horario=<comandaId>` já chega com a janela aberta (links que apontam para a comanda).
 */
export function useAbrirHorario() {
  const { menu } = useApp();
  const router = useRouter();
  const pedido = useSearchParams().get('horario');
  const [aberto, setAberto] = useState(pedido);
  const temComandas = menu.some((i) => i.id === 'comandas');

  function fechar() {
    setAberto(null);
    // Sem o pedido no endereço, recarregar não abre a janela de novo.
    const url = new URL(window.location.href);
    if (!url.searchParams.has('horario')) return;
    url.searchParams.delete('horario');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
  }

  return {
    abrir: (comandaId: string) =>
      temComandas ? router.push(`/comandas?id=${comandaId}`) : setAberto(comandaId),
    temComandas,
    elementos: <Horario comandaId={aberto} onFechar={fechar} />,
  };
}

function Horario({ comandaId, onFechar }: { comandaId: string | null; onFechar: () => void }) {
  const comanda = useComanda(comandaId);
  // Fica aqui, fora da janela: o "Desfazer" aparece depois que ela fecha.
  const movimento = useMoverHorario();
  return (
    <>
      {movimento.elementos}
      {comandaId && !comanda.data && (
        <Dialogo aberto titulo="Horário" onFechar={onFechar}>
          <Estado consulta={comanda}>{() => null}</Estado>
        </Dialogo>
      )}
      {comandaId && comanda.data && (
        <DetalheHorario
          key={comandaId}
          c={comanda.data}
          onFechar={onFechar}
          onMover={movimento.pedir}
        />
      )}
    </>
  );
}

function DetalheHorario({
  c,
  onFechar,
  onMover,
}: {
  c: ComandaDetalhe;
  onFechar: () => void;
  onMover: ReturnType<typeof useMoverHorario>['pedir'];
}) {
  const { usuario } = useApp();
  const profissionais = useProfissionais();
  const papeis = papeisNaUnidade(usuario.papeis, c.unidadeId);
  const propria =
    profissionais.data?.some((p) => p.id === c.profissionalId && p.usuarioId === usuario.id) ??
    false;
  const pode = (acao: AcaoComanda) => podeAgirNaComanda(acao, c.status, papeis, propria).permitido;
  const [etapa, setEtapa] = useState<'detalhe' | 'mover' | 'cancelar'>('detalhe');
  const [erro, setErro] = useState<string | null>(null);
  const acao = useAcao(
    (d: { caminho: string; corpo?: object }) =>
      api<ComandaDetalhe>(`comandas/${c.id}/${d.caminho}`, { corpo: d.corpo ?? {} }),
    [[...chavesOperacao.comandas, 'detalhe', c.id], ...INVALIDAR_OPERACAO, chavesResultados.me],
  );

  async function executar(caminho: string, corpo?: object): Promise<boolean> {
    setErro(null);
    try {
      await acao.mutateAsync({ caminho, corpo });
      return true;
    } catch (e) {
      setErro(
        e instanceof ErroApi
          ? (e.campos[0]?.mensagem ?? e.message)
          : 'Não foi possível concluir. Tente de novo.',
      );
      return false;
    }
  }

  const balcao = papeis.some((p) => p !== 'profissional');
  const podeMover =
    balcao &&
    (c.status === 'prevista' || c.status === 'reaberta') &&
    !!c.agendamentoId &&
    !!c.inicio;
  // Horário de outro dia ainda não aconteceu: não há o que confirmar.
  const chegouODia = !c.inicio || dataLocal(new Date(c.inicio)) <= dataLocal(new Date());
  const podeConfirmar = chegouODia && !c.atrasado && pode('confirmar');
  const semAcao =
    !podeMover && !podeConfirmar && !pode('cancelar') && !c.atrasado && !c.podeDesfazerNaoVeio;

  return (
    <>
      <Dialogo
        aberto={etapa === 'detalhe'}
        titulo={c.cliente ?? 'Sem cliente'}
        descricao={
          c.inicio &&
          `${formatarDiaPorExtenso(c.inicio)}, ${formatarHora(c.inicio)}${
            c.fim ? ` às ${formatarHora(c.fim)}` : ''
          }`
        }
        onFechar={onFechar}
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{c.servicos.join(' + ') || 'Sem serviço'}</p>
              <p className="text-tinta-suave">Com {c.profissional}</p>
            </div>
            <EtiquetaEstado estado={c.status} />
          </div>
          <RespostasDoCliente respostas={c.respostasDoCliente} />
          {c.motivoCancelamento && <Aviso tom="info">Cancelado: {c.motivoCancelamento}</Aviso>}
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          {c.atrasado && <p className="font-semibold">Passou da tolerância. O cliente chegou?</p>}
          {c.podeDesfazerNaoVeio && (
            <p>Marcado como não veio. Em 5 minutos o cliente recebe a opção de remarcar.</p>
          )}
          {semAcao && <p className="text-sm text-tinta-suave">Nada a fazer neste horário agora.</p>}
          <div className="flex flex-col gap-2">
            {c.atrasado && (
              <>
                <Botao carregando={acao.isPending} onClick={() => void executar('iniciar')}>
                  Chegou
                </Botao>
                <Botao
                  variante="secundario"
                  carregando={acao.isPending}
                  onClick={() => void executar('nao-veio')}
                >
                  Não veio
                </Botao>
              </>
            )}
            {c.podeDesfazerNaoVeio && (
              <Botao
                variante="secundario"
                carregando={acao.isPending}
                onClick={() => void executar('desfazer-nao-veio')}
              >
                Desfazer
              </Botao>
            )}
            {podeConfirmar && (
              <Botao carregando={acao.isPending} onClick={() => void executar('confirmar')}>
                Confirmar atendimento
              </Botao>
            )}
            {podeMover && (
              <Botao variante="secundario" onClick={() => setEtapa('mover')}>
                Mover horário
              </Botao>
            )}
            {pode('cancelar') && (
              <Botao variante="fantasma" onClick={() => setEtapa('cancelar')}>
                Cancelar ou marcar falta
              </Botao>
            )}
          </div>
        </div>
      </Dialogo>
      {podeMover && (
        <MoverComanda
          c={c}
          profissionais={(profissionais.data ?? [])
            .filter((p) => p.unidadeId === c.unidadeId && p.ativo)
            .map((p) => ({ id: p.id, nome: p.nome }))}
          aberto={etapa === 'mover'}
          onFechar={() => setEtapa('detalhe')}
          onEscolher={(m) => {
            onFechar();
            onMover(m);
          }}
        />
      )}
      <Cancelamento
        aberto={etapa === 'cancelar'}
        alvo="horário"
        sinalRetido={c.sinais.filter((s) => !s.devolvidoEm).reduce((t, s) => t + s.valor, 0)}
        inicioAgendado={c.agendamentoId && c.cliente ? c.inicio : null}
        onFechar={() => setEtapa('detalhe')}
        onConfirmar={async (corpo) => {
          if (await executar('cancelar', corpo)) onFechar();
        }}
      />
    </>
  );
}
