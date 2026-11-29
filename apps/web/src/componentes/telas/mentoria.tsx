'use client';

// Mentoria financeira (Fase 3): uma aba por pergunta, sempre com a conta aberta e o aviso de que
// são estimativas. Primeira pergunta: "Quanto cobrar?" (custo da hora e preço por serviço).
import {
  analisarServico,
  formatarMoeda,
  MARGEM_ALVO_PADRAO,
  NOME_SITUACAO_SERVICO,
  type DadosMentoriaPrecos,
  type SituacaoServico,
} from '@pente-fino/shared';
import { Abas, Campo, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado, Ficha, Tabela, td, th } from '../pagina';

const TOM: Record<SituacaoServico, 'perigo' | 'aviso' | 'acao'> = {
  prejuizo: 'perigo',
  apertado: 'aviso',
  saudavel: 'acao',
};

export function TelaMentoria() {
  const [aba, setAba] = useState('precos');
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina titulo="Mentoria" pergunta="As contas que respondem às suas dúvidas" />
      <Abas
        rotulo="Perguntas"
        atual={aba}
        onTrocar={setAba}
        abas={[{ id: 'precos', rotulo: 'Quanto cobrar?', conteudo: <QuantoCobrar /> }]}
      />
      <p className="text-sm text-tinta-suave">
        São estimativas feitas com os números lançados no sistema. Quanto mais completos (despesas,
        horários, comandas), mais perto da realidade.
      </p>
    </div>
  );
}

function QuantoCobrar() {
  const { unidadeAtiva, unidades } = useApp();
  const ativas = unidades.filter((u) => u.ativa);
  const [escolhida, setEscolhida] = useState(ativas[0]?.id ?? '');
  const unidadeId = unidadeAtiva === 'todas' ? escolhida : unidadeAtiva;
  const [margem, setMargem] = useState(String(MARGEM_ALVO_PADRAO));
  const margemPct = Math.min(80, Math.max(0, Number(margem.replace(',', '.')) || 0));
  const dados = useQuery({
    queryKey: ['mentoria', 'precos', unidadeId],
    queryFn: () => api<DadosMentoriaPrecos>(`mentoria/precos?unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
  });

  return (
    <div className="flex flex-col gap-5">
      {unidadeAtiva === 'todas' && ativas.length > 1 && (
        <Selecao
          id="mentoria-unidade"
          rotulo="Unidade"
          className="max-w-xs"
          value={escolhida}
          onChange={(e) => setEscolhida(e.target.value)}
          opcoes={ativas.map((u) => ({ valor: u.id, rotulo: u.nome }))}
        />
      )}
      <Estado consulta={dados}>
        {() => {
          const d = dados.data!;
          const h = d.custoHora;
          const comissaoTexto = !d.comissao
            ? 'sem regra de comissão cadastrada'
            : 'percentualBp' in d.comissao
              ? `${(d.comissao.percentualBp / 100).toLocaleString('pt-BR')}% de comissão`
              : `${formatarMoeda(d.comissao.valorFixo)} de comissão por serviço`;
          const linhas = d.servicos
            .filter((s) => s.preco !== null)
            .map((s) => ({
              s,
              a: analisarServico({
                preco: s.preco!,
                duracaoMin: s.duracaoMin,
                produto: s.produto,
                custoHora: h.porHora,
                comissao: d.comissao,
                margemAlvoPct: margemPct,
              }),
            }));
          const prejuizo = linhas.filter((l) => l.a.situacao === 'prejuizo').length;
          return (
            <>
              <section
                aria-labelledby="custo-hora"
                className="grid gap-4 rounded-lg border border-borda bg-superficie p-5 md:grid-cols-[auto_1fr]"
              >
                <div className="flex flex-col gap-1">
                  <h2 id="custo-hora" className="text-sm text-tinta-suave">
                    Quanto custa cada hora aberta
                  </h2>
                  <p className="font-denso text-4xl tabular-nums">
                    {h.porHora === null ? '—' : formatarMoeda(h.porHora)}
                  </p>
                  {h.confianca === 'baixa' && (
                    <Ficha tom="aviso">
                      Só {h.mesesBase} {h.mesesBase === 1 ? 'mês' : 'meses'} de despesas
                    </Ficha>
                  )}
                </div>
                <div className="flex flex-col gap-2 text-sm">
                  <p>
                    <span className="font-semibold">A conta:</span> {formatarMoeda(h.despesasMes)}{' '}
                    de despesas fixas e de manutenção por mês (média de {h.mesesBase || 0}{' '}
                    {h.mesesBase === 1 ? 'mês' : 'meses'}, com os salários) ÷{' '}
                    {h.horasMes.toLocaleString('pt-BR')} horas de trabalho da equipe neste mês.
                  </p>
                  <p className="text-tinta-suave">
                    Cada serviço paga a parte dele pelo tempo que ocupa, mais {comissaoTexto} e o
                    produto usado.
                  </p>
                  {h.faltando.length > 0 && (
                    <ul className="flex flex-col gap-1">
                      {h.faltando.map((f) => (
                        <li key={f} className="text-aviso-texto">
                          {f}{' '}
                          <Link
                            className="underline"
                            href={f.startsWith('Lance') ? '/financeiro' : '/equipe'}
                          >
                            {f.startsWith('Lance') ? 'Abrir Financeiro' : 'Abrir Equipe'}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <Campo
                  id="mentoria-margem"
                  rotulo="Quanto quer que sobre de cada serviço (%)"
                  inputMode="decimal"
                  className="max-w-56"
                  value={margem}
                  onChange={(e) => setMargem(e.target.value.replace(/[^\d,.]/g, ''))}
                />
                {prejuizo > 0 && (
                  <p className="font-semibold text-perigo-texto">
                    {prejuizo} {prejuizo === 1 ? 'serviço está' : 'serviços estão'} no prejuízo
                  </p>
                )}
              </div>

              {linhas.length === 0 ? (
                <p className="text-tinta-suave">
                  Nenhum serviço com preço nesta unidade. Defina os preços em Serviços.
                </p>
              ) : (
                <>
                  {/* Celular: um cartão por serviço (a tabela fica larga demais). */}
                  <ul className="flex flex-col gap-3 md:hidden" aria-label="Preço de cada serviço">
                    {linhas.map(({ s, a }) => (
                      <li
                        key={s.id}
                        className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold">
                            {s.nome}
                            <span className="block text-xs font-normal text-tinta-suave">
                              {s.duracaoMin} min
                              {s.vendidos > 0 && ` · ${s.vendidos} em 3 meses`}
                            </span>
                          </p>
                          <Ficha tom={TOM[a.situacao]}>{NOME_SITUACAO_SERVICO[a.situacao]}</Ficha>
                        </div>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm tabular-nums">
                          <dt className="text-tinta-suave">Preço hoje</dt>
                          <dd className="text-right">{formatarMoeda(s.preco!)}</dd>
                          <dt className="text-tinta-suave">Custo real</dt>
                          <dd className="text-right">
                            {formatarMoeda(a.custoTempo + a.comissao + a.produto)}
                          </dd>
                          <dt className="text-tinta-suave">Sobra</dt>
                          <dd className="text-right">
                            {formatarMoeda(a.lucro)}
                            {a.margemPct !== null && ` (${a.margemPct.toLocaleString('pt-BR')}%)`}
                          </dd>
                          <dt className="text-tinta-suave">Empata em</dt>
                          <dd className="text-right">
                            {a.precoMinimo === null ? '—' : formatarMoeda(a.precoMinimo)}
                          </dd>
                          <dt className="text-tinta-suave">Para sobrar {margemPct}%</dt>
                          <dd className="text-right font-semibold">
                            {a.precoSugerido === null ? '—' : formatarMoeda(a.precoSugerido)}
                          </dd>
                        </dl>
                        <p className="text-xs text-tinta-suave">
                          Tempo {formatarMoeda(a.custoTempo)} + comissão {formatarMoeda(a.comissao)}{' '}
                          + produto {formatarMoeda(a.produto)}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <Tabela rotulo="Preço de cada serviço" className="hidden md:block">
                    <thead>
                      <tr>
                        <th className={th}>Serviço</th>
                        <th className={`${th} text-right`}>Preço hoje</th>
                        <th className={`${th} text-right`}>Custo real</th>
                        <th className={`${th} text-right`}>Sobra</th>
                        <th className={`${th} text-right`}>Empata em</th>
                        <th className={`${th} text-right`}>Para sobrar {margemPct}%</th>
                        <th className={th}>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linhas.map(({ s, a }) => (
                        <tr key={s.id} className="border-t border-borda">
                          <td className={td}>
                            <span className="font-semibold">{s.nome}</span>
                            <span className="block text-xs text-tinta-suave">
                              {s.duracaoMin} min
                              {s.vendidos > 0 && ` · ${s.vendidos} em 3 meses`}
                            </span>
                          </td>
                          <td className={`${td} text-right tabular-nums`}>
                            {formatarMoeda(s.preco!)}
                          </td>
                          <td
                            className={`${td} text-right tabular-nums`}
                            title={`Tempo ${formatarMoeda(a.custoTempo)} + comissão ${formatarMoeda(a.comissao)} + produto ${formatarMoeda(a.produto)}`}
                          >
                            {formatarMoeda(a.custoTempo + a.comissao + a.produto)}
                            <span className="block text-xs text-tinta-suave">
                              tempo {formatarMoeda(a.custoTempo)} · comissão{' '}
                              {formatarMoeda(a.comissao)} · produto {formatarMoeda(a.produto)}
                            </span>
                          </td>
                          <td className={`${td} text-right tabular-nums`}>
                            {formatarMoeda(a.lucro)}
                            {a.margemPct !== null && (
                              <span className="block text-xs text-tinta-suave">
                                {a.margemPct.toLocaleString('pt-BR')}%
                              </span>
                            )}
                          </td>
                          <td className={`${td} text-right tabular-nums`}>
                            {a.precoMinimo === null ? '—' : formatarMoeda(a.precoMinimo)}
                          </td>
                          <td className={`${td} text-right font-semibold tabular-nums`}>
                            {a.precoSugerido === null ? '—' : formatarMoeda(a.precoSugerido)}
                          </td>
                          <td className={td}>
                            <Ficha tom={TOM[a.situacao]}>{NOME_SITUACAO_SERVICO[a.situacao]}</Ficha>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Tabela>
                </>
              )}
              <p className="text-sm text-tinta-suave">
                Empata em: o preço que só paga o tempo, a comissão e o produto, sem sobra. Para
                sobrar {margemPct}%: o menor preço que deixa essa sobra; se o seu preço já está
                acima, ótimo.
              </p>
            </>
          );
        }}
      </Estado>
    </div>
  );
}
