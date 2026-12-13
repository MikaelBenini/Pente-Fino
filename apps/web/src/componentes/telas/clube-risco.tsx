'use client';

import {
  formatarData,
  formatarMoeda,
  linkWhatsapp,
  NOME_MOTIVO_RISCO,
  POR_CICLO,
  type AssinanteEmRisco,
  type RetencaoClube,
} from '@pente-fino/shared';
import { EstadoVazio } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Estado, Ficha } from '../pagina';

const detalhe = (a: AssinanteEmRisco) =>
  [
    a.diasAtraso > 0 &&
      `${a.diasAtraso} ${a.diasAtraso === 1 ? 'dia' : 'dias'} de atraso (venceu em ${formatarData(a.vencimento)})`,
    a.motivos.includes('sem_vir') && `sem vir há ${a.diasSemVir} dias`,
  ]
    .filter(Boolean)
    .join(' · ') || `vence em ${formatarData(a.vencimento)}`;

/** Aba "Em risco": a previsão do mês e quem chamar antes que cancele, com a mensagem pronta. */
export function AssinantesEmRisco() {
  const r = useQuery({
    queryKey: ['clube', 'adesoes', 'retencao'],
    queryFn: () => api<RetencaoClube>('clube/retencao'),
  });
  return (
    <Estado consulta={r}>
      {() => {
        const { previsao: p, emRisco } = r.data!;
        return (
          <div className="flex flex-col gap-6">
            <section
              aria-labelledby="titulo-previsao-clube"
              className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
            >
              <h2 id="titulo-previsao-clube" className="font-semibold">
                Previsão de mensalidades neste mês
              </h2>
              <p className="font-denso text-3xl tabular-nums">{formatarMoeda(p.total)}</p>
              <p className="text-sm text-tinta-suave">
                {formatarMoeda(p.recebido)} já recebidos e {formatarMoeda(p.aReceber)} a renovar até
                o fim do mês.
                {p.atrasado > 0 &&
                  ` Mais ${formatarMoeda(p.atrasado)} se os atrasados acertarem.`}{' '}
                Valor cheio, sem descontar a taxa do pagamento online.
              </p>
            </section>
            {emRisco.length === 0 ? (
              <EstadoVazio
                icone={ShieldCheck}
                titulo="Ninguém em risco"
                texto="Aparece aqui quem teve o cartão recusado, está com a mensalidade vencida ou parou de vir."
              />
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Assinantes em risco">
                {emRisco.map((a) => (
                  <li
                    key={a.adesaoId}
                    className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link
                        href={`/clientes?id=${a.clienteId}`}
                        className="text-lg font-semibold underline-offset-4 hover:underline"
                      >
                        {a.cliente}
                      </Link>
                      <span className="flex flex-wrap gap-1.5">
                        {a.motivos.map((m) => (
                          <Ficha key={m} tom={m === 'sem_vir' ? 'aviso' : 'perigo'}>
                            {NOME_MOTIVO_RISCO[m]}
                          </Ficha>
                        ))}
                      </span>
                    </div>
                    <p className="text-sm text-tinta-suave">
                      {a.plano} · {formatarMoeda(a.valor)} {POR_CICLO[a.ciclo]}
                    </p>
                    <p className="text-sm">{detalhe(a)}</p>
                    {linkWhatsapp(a.telefone, a.mensagem) ? (
                      <a
                        href={linkWhatsapp(a.telefone, a.mensagem)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Chamar ${a.cliente} no WhatsApp`}
                        className="inline-flex min-h-11 items-center gap-2 self-start rounded-md border border-borda bg-superficie-2 px-4 font-semibold hover:bg-superficie-3 focus-visible:outline-2 focus-visible:outline-foco"
                      >
                        <MessageCircle aria-hidden className="size-4" /> Chamar no WhatsApp
                      </a>
                    ) : (
                      <p className="text-sm text-tinta-suave">Sem WhatsApp no cadastro.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }}
    </Estado>
  );
}
