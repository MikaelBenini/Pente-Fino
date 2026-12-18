'use client';

// Números do atendimento (o agente de WhatsApp como produto, 18/12/2026): quantas pessoas
// escreveram, quantas o bot resolveu sozinho, quanto a equipe demorou para responder e quem
// atendeu. Só dono e gestor.
import { dataLocal, formatarNumero, somarDias, tempoDeResposta } from '@pente-fino/shared';
import { cn } from '@pente-fino/ui';
import Link from 'next/link';
import { useState } from 'react';
import { useMetricasAtendimento } from '@/lib/consultas';
import { useApp } from './contexto-app';
import { Estado, Tabela, td, th } from './pagina';

const PERIODOS = [
  { id: 'hoje', rotulo: 'Hoje', dias: 1 },
  { id: '7', rotulo: '7 dias', dias: 7 },
  { id: '30', rotulo: '30 dias', dias: 30 },
] as const;

const curto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

function Numero({
  rotulo,
  valor,
  detalhe,
  alerta,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  alerta?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-lg border bg-superficie p-4',
        alerta ? 'border-aviso-texto/60' : 'border-borda',
      )}
    >
      <dt className="text-sm text-tinta-suave">{rotulo}</dt>
      <dd className="font-denso text-3xl font-semibold tabular-nums">{valor}</dd>
      {detalhe && <dd className="text-sm text-tinta-suave">{detalhe}</dd>}
    </div>
  );
}

export function NumerosDoAtendimento() {
  const { unidadeAtiva } = useApp();
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]['id']>('7');
  const dias = PERIODOS.find((p) => p.id === periodo)!.dias;
  const ate = dataLocal(new Date());
  const de = somarDias(ate, 1 - dias);
  const consulta = useMetricasAtendimento(unidadeAtiva ?? 'todas', de, ate);

  return (
    <section aria-labelledby="numeros-atendimento" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="numeros-atendimento" className="text-lg font-semibold">
          Como está o atendimento
        </h2>
        <div role="radiogroup" aria-label="Período" className="flex rounded-md border border-borda">
          {PERIODOS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={periodo === p.id}
              onClick={() => setPeriodo(p.id)}
              className={cn(
                'min-h-11 px-4 text-sm font-semibold first:rounded-l-md last:rounded-r-md',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco',
                periodo === p.id ? 'bg-modulo text-sobre-modulo' : 'text-tinta-suave',
              )}
            >
              {p.rotulo}
            </button>
          ))}
        </div>
      </div>
      <Estado consulta={consulta}>
        {() => {
          const m = consulta.data!;
          const pctBot = m.conversas ? Math.round((m.resolvidasPeloBot / m.conversas) * 100) : 0;
          const maior = Math.max(1, ...m.porDia.map((d) => d.conversas));
          return (
            <div className="flex flex-col gap-6">
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Numero
                  rotulo="Pessoas que escreveram"
                  valor={formatarNumero(m.conversas)}
                  detalhe={`${formatarNumero(m.novos)} pela primeira vez`}
                />
                <Numero
                  rotulo="O bot resolveu sozinho"
                  valor={`${pctBot}%`}
                  detalhe={`${formatarNumero(m.resolvidasPeloBot)} sem precisar da equipe`}
                />
                <Numero
                  rotulo="Tempo até a equipe responder"
                  valor={tempoDeResposta(m.primeiraRespostaMin)}
                  detalhe={`${formatarNumero(m.pediramEquipe)} pediram a equipe`}
                />
              </dl>
              {m.semResposta > 0 && (
                <Link
                  href="/conversas"
                  className="self-start rounded-md border border-aviso-texto/60 px-4 py-3 font-semibold text-aviso-texto hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                >
                  {m.semResposta === 1
                    ? '1 pedido da equipe ainda sem resposta'
                    : `${m.semResposta} pedidos da equipe ainda sem resposta`}
                </Link>
              )}
              {dias > 1 && m.porDia.length > 0 && (
                <figure className="flex flex-col gap-2">
                  <figcaption className="text-sm text-tinta-suave">
                    Pessoas que escreveram por dia
                  </figcaption>
                  <ol className="flex h-32 items-end gap-1" aria-label="Pessoas por dia">
                    {m.porDia.map((d) => (
                      <li
                        key={d.dia}
                        className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      >
                        <span
                          className="w-full rounded-t-sm bg-modulo"
                          style={{ height: `${Math.max(4, (d.conversas / maior) * 100)}%` }}
                          title={`${curto(d.dia)}: ${d.conversas}`}
                        />
                        <span className="sr-only">
                          {curto(d.dia)}: {d.conversas} pessoas, {d.pediramEquipe} pediram a equipe
                        </span>
                      </li>
                    ))}
                  </ol>
                  <div className="flex justify-between text-xs text-tinta-suave" aria-hidden>
                    <span>{curto(m.porDia[0]!.dia)}</span>
                    <span>{curto(m.porDia.at(-1)!.dia)}</span>
                  </div>
                </figure>
              )}
              {m.porPessoa.length > 0 ? (
                <Tabela rotulo="Quem atendeu">
                  <thead className="bg-superficie-2">
                    <tr>
                      <th className={th}>Quem atendeu</th>
                      <th className={`${th} text-right`}>Conversas</th>
                      <th className={`${th} text-right`}>Mensagens</th>
                      <th className={`${th} text-right`}>Primeira resposta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.porPessoa.map((p) => (
                      <tr key={p.usuarioId ?? 'celular'} className="border-t border-borda">
                        <td className={`${td} font-semibold`}>{p.nome}</td>
                        <td className={`${td} text-right tabular-nums`}>{p.conversas}</td>
                        <td className={`${td} text-right tabular-nums`}>{p.mensagens}</td>
                        <td className={`${td} text-right tabular-nums`}>
                          {tempoDeResposta(p.primeiraRespostaMin)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Tabela>
              ) : (
                <p className="text-tinta-suave">
                  Ninguém da equipe escreveu neste período. Quem responder pela tela Conversas
                  aparece aqui, com o tempo da primeira resposta.
                </p>
              )}
            </div>
          );
        }}
      </Estado>
    </section>
  );
}
