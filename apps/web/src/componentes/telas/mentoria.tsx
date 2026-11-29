'use client';

// Mentoria financeira (Fase 3): uma aba por pergunta, sempre com a conta aberta e o aviso de que
// são estimativas. Primeira pergunta: "Quanto cobrar?" (custo da hora e preço por serviço).
import {
  analisarServico,
  formatarMoeda,
  MARGEM_ALVO_PADRAO,
  NOME_SITUACAO_SERVICO,
  type DadosMentoriaClube,
  type DadosMentoriaPrecos,
  type PlanoParaSimular,
  type Indicadores,
  type MudancaEse,
  simularEse,
  type RiscoClube,
  custoPorAtendimentoDoPlano,
  lerMoeda,
  NOME_RISCO_CLUBE,
  simularClube,
  valorParaCampo,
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
  const { unidadeAtiva, unidades } = useApp();
  const ativas = unidades.filter((u) => u.ativa);
  const [escolhida, setEscolhida] = useState(ativas[0]?.id ?? '');
  // As contas são por unidade (cada uma tem o seu custo e os seus preços).
  const unidadeId = unidadeAtiva === 'todas' ? escolhida : unidadeAtiva;
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina titulo="Mentoria" pergunta="As contas que respondem às suas dúvidas" />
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
      <Abas
        rotulo="Perguntas"
        atual={aba}
        onTrocar={setAba}
        abas={[
          {
            id: 'precos',
            rotulo: 'Quanto cobrar?',
            conteudo: <QuantoCobrar unidadeId={unidadeId} />,
          },
          {
            id: 'clube',
            rotulo: 'Meu clube dá lucro?',
            conteudo: <MeuClube unidadeId={unidadeId} />,
          },
          { id: 'ese', rotulo: 'E se eu…?', conteudo: <ESeEu unidadeId={unidadeId} /> },
        ]}
      />
      <p className="text-sm text-tinta-suave">
        São estimativas feitas com os números lançados no sistema. Quanto mais completos (despesas,
        horários, comandas), mais perto da realidade.
      </p>
    </div>
  );
}

function QuantoCobrar({ unidadeId }: { unidadeId: string }) {
  const [margem, setMargem] = useState(String(MARGEM_ALVO_PADRAO));
  const margemPct = Math.min(80, Math.max(0, Number(margem.replace(',', '.')) || 0));
  const dados = useQuery({
    queryKey: ['mentoria', 'precos', unidadeId],
    queryFn: () => api<DadosMentoriaPrecos>(`mentoria/precos?unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
  });

  return (
    <div className="flex flex-col gap-5">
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

const TOM_RISCO: Record<RiscoClube, 'acao' | 'aviso' | 'perigo'> = {
  seguro: 'acao',
  atencao: 'aviso',
  arriscado: 'perigo',
};
/** Uso de exemplo quando o plano ainda não tem histórico. */
const USO_EXEMPLO = 2;

/** F3: "Meu clube dá lucro?" — um simulador por plano, com o uso real de partida. */
function MeuClube({ unidadeId }: { unidadeId: string }) {
  const dados = useQuery({
    queryKey: ['mentoria', 'clube', unidadeId],
    queryFn: () => api<DadosMentoriaClube>(`mentoria/clube?unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
  });
  return (
    <Estado consulta={dados}>
      {() => {
        const d = dados.data!;
        if (!d.planos.length)
          return (
            <p className="text-tinta-suave">
              Nenhum plano ativo nesta unidade.{' '}
              <Link className="underline" href="/clube">
                Criar um plano no Clube
              </Link>
            </p>
          );
        return (
          <div className="flex flex-col gap-4">
            {d.custoHora.porHora === null && (
              <p className="text-aviso-texto">
                Sem o custo da hora, a conta usa só comissão e produto. {d.custoHora.faltando[0]}
              </p>
            )}
            <ul className="flex flex-col gap-4" aria-label="Planos do clube">
              {d.planos.map((p) => (
                <SimuladorPlano key={p.id} plano={p} dados={d} />
              ))}
            </ul>
            <p className="text-sm text-tinta-suave">
              O que já aconteceu (mensalidades recebidas e comissões pagas) fica em Clube →
              Resultado. Aqui é a conta para frente: mude os números e veja o efeito.
            </p>
          </div>
        );
      }}
    </Estado>
  );
}

function SimuladorPlano({ plano, dados }: { plano: PlanoParaSimular; dados: DadosMentoriaClube }) {
  const [preco, setPreco] = useState(valorParaCampo(plano.valor));
  const [assinantes, setAssinantes] = useState(String(plano.ativos || 10));
  const [uso, setUso] = useState(
    (plano.usoMedioMes ?? USO_EXEMPLO).toLocaleString('pt-BR', { maximumFractionDigits: 1 }),
  );
  const custo = custoPorAtendimentoDoPlano(plano.servicos, dados.custoHora.porHora, dados.comissao);
  const s = simularClube({
    preco: lerMoeda(preco) ?? 0,
    assinantes: Number(assinantes) || 0,
    usoMedioMes: Number(uso.replace(',', '.')) || 0,
    custoPorAtendimento: custo,
  });
  const id = (c: string) => `clube-${plano.id}-${c}`;
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{plano.nome}</h2>
        <Ficha tom={TOM_RISCO[s.risco]}>{NOME_RISCO_CLUBE[s.risco]}</Ficha>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo
          id={id('preco')}
          rotulo="Mensalidade (R$)"
          inputMode="decimal"
          value={preco}
          onChange={(e) => setPreco(e.target.value)}
        />
        <Campo
          id={id('assinantes')}
          rotulo="Assinantes"
          inputMode="numeric"
          dica={`Hoje: ${plano.ativos}`}
          value={assinantes}
          onChange={(e) => setAssinantes(e.target.value.replace(/\D/g, ''))}
        />
        <Campo
          id={id('uso')}
          rotulo="Atendimentos por assinante no mês"
          inputMode="decimal"
          dica={
            plano.usoMedioMes === null
              ? 'Sem histórico ainda: 2 de exemplo'
              : `Uso real nos últimos 3 meses: ${plano.usoMedioMes.toLocaleString('pt-BR')}`
          }
          value={uso}
          onChange={(e) => setUso(e.target.value.replace(/[^\d,.]/g, ''))}
        />
      </div>
      <p className="font-semibold">{s.explicacao}</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Entra por mês', formatarMoeda(s.receitaMes)],
          ['Custo dos atendimentos', formatarMoeda(s.custoMes)],
          ['Sobra por mês', formatarMoeda(s.lucroMes)],
          [
            'Empata com',
            s.equilibrioUso === null
              ? '—'
              : `${s.equilibrioUso.toLocaleString('pt-BR')} por assinante`,
          ],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="flex flex-col">
            <dt className="text-sm text-tinta-suave">{rotulo}</dt>
            <dd
              className={`font-denso text-xl tabular-nums ${rotulo === 'Sobra por mês' && s.lucroMes < 0 ? 'text-perigo-texto' : ''}`}
            >
              {valor}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-tinta-suave">
        Cada atendimento do plano custa {formatarMoeda(custo)} (tempo, comissão e produto
        {plano.servicos.length > 1 ? ', na média dos serviços pelo uso' : ''}):{' '}
        {plano.servicos.map((x) => x.nome).join(', ')}.
      </p>
    </li>
  );
}

const CENARIOS = [
  { id: 'preco', rotulo: 'Aumentar o preço' },
  { id: 'contratar', rotulo: 'Contratar alguém' },
  { id: 'comissao', rotulo: 'Mudar a comissão' },
  { id: 'desconto', rotulo: 'Dar desconto' },
] as const;
type Cenario = (typeof CENARIOS)[number]['id'];

/** O último mês fechado (AAAA-MM-01 e o último dia), base do "e se". */
function mesPassado(): { de: string; ate: string; rotulo: string } {
  const hoje = new Date();
  const inicio = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 1, 1));
  const fim = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 0));
  return {
    de: inicio.toISOString().slice(0, 10),
    ate: fim.toISOString().slice(0, 10),
    rotulo: inicio.toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' }),
  };
}

const numero = (t: string) => Number(t.replace(',', '.')) || 0;

/** F4: "E se eu…?" — o efeito de uma mudança no lucro de um mês como o passado. */
function ESeEu({ unidadeId }: { unidadeId: string }) {
  const mes = mesPassado();
  const [cenario, setCenario] = useState<Cenario>('preco');
  const [campos, setCampos] = useState({
    aumento: '10',
    perda: '5',
    salario: '2000',
    atendimentos: '80',
    comissaoNovo: '40',
    novaComissao: '40',
    desconto: '10',
    parte: '30',
  });
  const mudar = (k: keyof typeof campos) => (e: { target: { value: string } }) =>
    setCampos((c) => ({ ...c, [k]: e.target.value.replace(/[^\d,.]/g, '') }));
  const base = useQuery({
    queryKey: ['mentoria', 'ese', unidadeId, mes.de],
    queryFn: () =>
      api<{ atual: Indicadores }>(`indicadores?de=${mes.de}&ate=${mes.ate}&unidadeId=${unidadeId}`),
    enabled: !!unidadeId,
  });
  const mudanca: MudancaEse =
    cenario === 'preco'
      ? { tipo: 'preco', aumentoPct: numero(campos.aumento), perdaPct: numero(campos.perda) }
      : cenario === 'contratar'
        ? {
            tipo: 'contratar',
            salario: lerMoeda(campos.salario) ?? 0,
            atendimentosMes: numero(campos.atendimentos),
            comissaoPct: numero(campos.comissaoNovo),
          }
        : cenario === 'comissao'
          ? { tipo: 'comissao', novaPct: numero(campos.novaComissao) }
          : {
              tipo: 'desconto',
              descontoPct: numero(campos.desconto),
              partePct: numero(campos.parte),
            };
  return (
    <Estado consulta={base}>
      {() => {
        const i = base.data!.atual;
        if (i.receitaServicos + i.receitaProdutos === 0)
          return (
            <p className="text-tinta-suave">
              Sem comandas fechadas em {mes.rotulo} nesta unidade: o simulador precisa de um mês com
              movimento.
            </p>
          );
        const r = simularEse(
          {
            receitaServicos: i.receitaServicos,
            receitaProdutos: i.receitaProdutos,
            comissoes: i.comissoes,
            lucro: i.lucro,
            atendimentos: i.atendimentos,
          },
          mudanca,
        );
        return (
          <div className="flex flex-col gap-5">
            <p className="text-tinta-suave">
              Base: o mês de {mes.rotulo}, com {formatarMoeda(i.faturamento)} de faturamento e{' '}
              {formatarMoeda(i.lucro)} de lucro.
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="O que você quer testar">
              {CENARIOS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={cenario === c.id}
                  onClick={() => setCenario(c.id)}
                  className={`min-h-11 rounded-md border px-4 font-semibold ${cenario === c.id ? 'border-acao bg-acao text-sobre-acao' : 'border-borda-forte bg-superficie'}`}
                >
                  {c.rotulo}
                </button>
              ))}
            </div>
            <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
              {cenario === 'preco' && (
                <>
                  <Campo
                    id="ese-aumento"
                    rotulo="Aumento no preço (%)"
                    inputMode="decimal"
                    value={campos.aumento}
                    onChange={mudar('aumento')}
                  />
                  <Campo
                    id="ese-perda"
                    rotulo="Atendimentos que podem ir embora (%)"
                    inputMode="decimal"
                    value={campos.perda}
                    onChange={mudar('perda')}
                  />
                </>
              )}
              {cenario === 'contratar' && (
                <>
                  <Campo
                    id="ese-salario"
                    rotulo="Salário fixo por mês (R$)"
                    inputMode="decimal"
                    value={campos.salario}
                    onChange={mudar('salario')}
                  />
                  <Campo
                    id="ese-atendimentos"
                    rotulo="Atendimentos a mais por mês"
                    inputMode="numeric"
                    value={campos.atendimentos}
                    onChange={mudar('atendimentos')}
                  />
                  <Campo
                    id="ese-comissao-novo"
                    rotulo="Comissão dele (%)"
                    inputMode="decimal"
                    value={campos.comissaoNovo}
                    onChange={mudar('comissaoNovo')}
                  />
                </>
              )}
              {cenario === 'comissao' && (
                <Campo
                  id="ese-nova-comissao"
                  rotulo="Nova comissão média (% das vendas)"
                  inputMode="decimal"
                  value={campos.novaComissao}
                  onChange={mudar('novaComissao')}
                />
              )}
              {cenario === 'desconto' && (
                <>
                  <Campo
                    id="ese-desconto"
                    rotulo="Desconto (%)"
                    inputMode="decimal"
                    value={campos.desconto}
                    onChange={mudar('desconto')}
                  />
                  <Campo
                    id="ese-parte"
                    rotulo="Em quantos atendimentos (%)"
                    inputMode="decimal"
                    value={campos.parte}
                    onChange={mudar('parte')}
                  />
                </>
              )}
            </div>
            <section
              aria-label="Resultado"
              className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-5"
            >
              <p className="text-sm text-tinta-suave">Lucro num mês como {mes.rotulo}</p>
              <p className="font-denso text-3xl tabular-nums">
                {formatarMoeda(r.lucroAtual)} → {formatarMoeda(r.lucroNovo)}
              </p>
              <p
                className={`text-lg font-semibold ${r.diferenca < 0 ? 'text-perigo-texto' : 'text-acao-texto'}`}
              >
                {r.diferenca >= 0 ? '+' : '−'}
                {formatarMoeda(Math.abs(r.diferenca))} por mês
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {r.contas.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </section>
          </div>
        );
      }}
    </Estado>
  );
}
