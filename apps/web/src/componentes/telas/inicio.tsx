'use client';

import { formatarMoeda, formatarNumero, planoDosRecursos, temAgenda } from '@pente-fino/shared';
import { ChevronRight } from 'lucide-react';
import { BarraMeta } from '@pente-fino/ui';
import Link from 'next/link';
import { useIndicadores, useMetas, useSituacaoConta } from '@/lib/consultas';
import { InicioAgenda } from '../inicio-agenda';
import { InicioBot } from '../inicio-bot';
import { useEstadoConfiguracao } from './configuracao-inicial';
import { limitesDoMes, mesAtual, nomeDoMes } from '@/lib/periodo';
import { useApp } from '../contexto-app';
import { useVocabulario } from '@/lib/vocabulario';
import { PainelIndicadores } from '../indicadores';
import { PainelHoje } from '../painel-hoje';
import { PrimeirosPassos } from '../primeiros-passos';
import { SeusNegocios } from '../seus-negocios';
import { CabecalhoPagina, Estado } from '../pagina';

export function TelaInicio() {
  const { unidadeAtiva, unidades, papeis, usuario } = useApp();
  const v = useVocabulario();
  const configuracao = useEstadoConfiguracao(papeis.includes('dono'));
  const mes = mesAtual();
  const [de, ate] = limitesDoMes(mes);
  const indicadores = useIndicadores(unidadeAtiva, de, ate);
  const metas = useMetas(unidadeAtiva, mes);
  const nomeUnidade = (id: string) => unidades.find((u) => u.id === id)?.nome ?? '';
  // Plano Agenda (sem a experiência do Básico): a agenda do mês no lugar do faturamento.
  const situacao = useSituacaoConta().data;
  const soAgenda =
    !!situacao &&
    planoDosRecursos(situacao.plano, situacao.experimentaAte, new Date()) === 'agenda';

  // Licença Atendimento (o agente de WhatsApp, 18/12/2026): o Início é o do atendimento, com os
  // números dele; com a Agenda, o dia de hoje vem junto. Nunca o mês de faturamento da barbearia.
  const agente = usuario.licenca === 'atendimento';
  const semAgenda = !temAgenda(usuario.licenca, !!usuario.agenda);

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPagina titulo="Início" pergunta={`O dia de hoje e como está ${nomeDoMes(mes)}`} />
      {configuracao.data && !configuracao.data.configurada && (
        <Link
          href="/configuracao-inicial"
          className="flex flex-col gap-1 rounded-lg border-2 border-modulo bg-superficie p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-modulo-texto">
            Primeiro acesso
          </span>
          <span className="text-xl font-semibold">Termine a configuração inicial</span>
          <span className="text-tinta-suave">
            {agente
              ? 'Conecte o WhatsApp e convide quem responde as conversas.'
              : `${configuracao.data.servicos} serviços · ${configuracao.data.profissionais} ${v.profissional.muitos}.`}{' '}
            Faltam poucos passos para o primeiro atendimento.
          </span>
        </Link>
      )}
      <SeusNegocios />
      {agente || semAgenda ? (
        <>
          {!semAgenda && <PainelHoje soAgenda />}
          {configuracao.data?.configurada !== false && <PrimeirosPassos />}
          <InicioBot />
        </>
      ) : (
        <>
          <PainelHoje soAgenda={soAgenda} />
          {configuracao.data?.configurada !== false && <PrimeirosPassos />}
          {soAgenda && situacao ? (
            <InicioAgenda situacao={situacao} />
          ) : (
            <InicioDoMes metas={metas} indicadores={indicadores} nomeUnidade={nomeUnidade} />
          )}
        </>
      )}
    </div>
  );
}

/** "O mês": metas e indicadores (do Básico em diante). */
function InicioDoMes({
  metas,
  indicadores,
  nomeUnidade,
}: {
  metas: ReturnType<typeof useMetas>;
  indicadores: ReturnType<typeof useIndicadores>;
  nomeUnidade: (id: string) => string;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">O mês</h2>
        <Link
          href="/resultados"
          className="inline-flex min-h-11 items-center gap-1 font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foco"
        >
          Ver resultados do mês <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <Estado consulta={metas}>
        {() =>
          metas.data!.length > 0 ? (
            <section
              className="grid gap-6 rounded-lg border border-borda bg-superficie p-5 md:grid-cols-2"
              aria-label="Metas do mês"
            >
              {metas.data!.map((m) => (
                <BarraMeta
                  key={m.id}
                  rotulo={`${m.tipo === 'faturamento' ? 'Faturamento' : m.servico} · ${nomeUnidade(m.unidadeId)}`}
                  atual={m.atual}
                  objetivo={m.objetivo}
                  fracaoDoMes={m.fracaoDoMes}
                  formatar={m.tipo === 'faturamento' ? formatarMoeda : formatarNumero}
                />
              ))}
            </section>
          ) : (
            <p className="text-tinta-suave">
              Sem meta para este mês.{' '}
              <Link
                href="/resultados"
                className="font-semibold text-tinta underline underline-offset-4 hover:decoration-modulo"
              >
                Definir metas
              </Link>
            </p>
          )
        }
      </Estado>
      <Estado consulta={indicadores}>
        {() => (
          <PainelIndicadores
            atual={indicadores.data!.atual}
            anterior={indicadores.data!.anterior}
            projecao={indicadores.data!.projecao}
            rotuloAnterior="vs. mesmos dias do mês anterior"
            origem="comandas fechadas neste mês"
          />
        )}
      </Estado>
    </>
  );
}
