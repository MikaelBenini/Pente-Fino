'use client';

import {
  formatarData,
  formatarFracao,
  formatarMoeda,
  GRUPOS_DESPESA,
  GRUPOS_FORA_OPERACIONAL,
  lerMoeda,
  NOME_GRUPO_DESPESA,
  valorParaCampo,
  type DespesaDetalhe,
  type FixaParaCopiar,
  type ResumoComissao,
  dividirEmParcelas,
  MAXIMO_PARCELAS,
  type FluxoDeCaixa,
  percentualMostravel,
} from '@pente-fino/shared';
import {
  Abas,
  Botao,
  Campo,
  Dialogo,
  EstadoVazio,
  Marcador,
  ModalConfirmacao,
  Selecao,
} from '@pente-fino/ui';
import { Coins, Copy, FileSpreadsheet, FileText, Plus, ReceiptText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chavesResultados,
  useAcao,
  useCategoriasDespesa,
  useDespesas,
  useExtrato,
  useFixasParaCopiar,
  useIndicadores,
  useResumoComissoes,
} from '@/lib/consultas';
import { limitesDoMes, mesAtual } from '@/lib/periodo';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { SeletorMes } from '../indicadores';
import { BaixarArquivos, CabecalhoPagina, Estado, Ficha, Tabela, td, th } from '../pagina';
import { SoNoPlano } from '../convite-plano';
import { useVocabulario } from '@/lib/vocabulario';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';

export function TelaFinanceiro() {
  const [mes, setMes] = useState(mesAtual());
  const [aba, setAba] = useState('resultado');
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPagina
        titulo="Financeiro"
        pergunta="Quanto sobrou?"
        acao={<SeletorMes mes={mes} onMudar={setMes} />}
      />
      <Exportar mes={mes} />
      <Abas
        rotulo="Financeiro"
        atual={aba}
        onTrocar={setAba}
        abas={[
          { id: 'resultado', rotulo: 'Resultado do mês', conteudo: <Resultado mes={mes} /> },
          { id: 'despesas', rotulo: 'Despesas', conteudo: <Despesas mes={mes} /> },
          { id: 'fluxo', rotulo: 'Fluxo de caixa', conteudo: <FluxoDeCaixaAba /> },
          {
            id: 'comissoes',
            rotulo: 'Comissões',
            conteudo: (
              <SoNoPlano recurso="comissoes">
                <Comissoes mes={mes} />
              </SoNoPlano>
            ),
          },
        ]}
      />
    </div>
  );
}

function Exportar({ mes }: { mes: string }) {
  const { unidadeAtiva } = useApp();
  const unidade = unidadeAtiva !== 'todas' ? `&unidadeId=${unidadeAtiva}` : '';
  const base = `/api/exportacao?mes=${mes}${unidade}`;
  return (
    <BaixarArquivos
      rotulo="Para o contador:"
      arquivos={[
        { rotulo: 'Planilha do mês (CSV)', href: `${base}&formato=csv`, icone: FileSpreadsheet },
        { rotulo: 'Resumo (PDF)', href: `${base}&formato=pdf`, icone: FileText },
      ]}
    />
  );
}

// ─── Resultado (demonstrativo simples) ────────────────────────────────────

function Resultado({ mes }: { mes: string }) {
  const { unidadeAtiva } = useApp();
  const [de, ate] = limitesDoMes(mes);
  const r = useIndicadores(unidadeAtiva, de, ate);
  return (
    <Estado consulta={r}>
      {() => {
        const i = r.data!.atual;
        const linha = (
          rotulo: string,
          valor: number,
          opcoes: { forte?: boolean; recuo?: boolean; sinal?: '−' } = {},
        ) => (
          <div
            key={rotulo}
            className={`flex justify-between gap-6 py-2 ${opcoes.forte ? 'border-t border-borda text-xl font-bold' : ''} ${opcoes.recuo ? 'pl-4 text-tinta-suave' : ''}`}
          >
            <dt>{rotulo}</dt>
            <dd className="font-denso tabular-nums">
              {opcoes.sinal ? `−${formatarMoeda(valor)}` : formatarMoeda(valor)}
            </dd>
          </div>
        );
        return (
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="flex flex-col rounded-lg border border-borda bg-superficie px-5 py-3 text-lg">
              <dl className="flex flex-col">
                {linha('Serviços', i.receitaServicos)}
                {linha('Produtos', i.receitaProdutos)}
                {i.receitaClube > 0 && linha('Clube (mensalidades)', i.receitaClube)}
                {i.receitaPacotes > 0 && linha('Pacotes', i.receitaPacotes)}
                {linha('Faturamento', i.faturamento, { forte: true })}
                {linha('Comissões', i.comissoes, { sinal: '−', recuo: true })}
                {linha('Fixas', i.despesasPorGrupo.fixa, { sinal: '−', recuo: true })}
                {linha('Variáveis', i.despesasPorGrupo.variavel, { sinal: '−', recuo: true })}
                {linha('Manutenção', i.despesasPorGrupo.manutencao, { sinal: '−', recuo: true })}
                {linha('Lucro do mês', i.lucro, { forte: true })}
              </dl>
              <p className="pt-1 text-sm text-tinta-suave">
                {percentualMostravel(i.percentualDespesas, i.faturamento) ? (
                  <>
                    Custos operacionais: {formatarFracao(i.percentualDespesas)} do faturamento
                    (comissões {formatarFracao(i.percentualComissoes)} · despesas{' '}
                    {formatarFracao(Math.max(0, i.percentualDespesas - i.percentualComissoes))}).
                  </>
                ) : (
                  <>
                    Custos operacionais: {formatarMoeda(i.despesasOperacionais)} (comissões{' '}
                    {formatarMoeda(i.comissoes)} · despesas{' '}
                    {formatarMoeda(Math.max(0, i.despesasOperacionais - i.comissoes))}). Com{' '}
                    {formatarMoeda(i.faturamento)} de faturamento, a porcentagem não diz muito.
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-col self-start rounded-lg border border-borda bg-superficie px-5 py-3 text-lg">
              <p className="py-2 text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                Fora do resultado operacional
              </p>
              <dl className="flex flex-col">
                {GRUPOS_FORA_OPERACIONAL.map((g) =>
                  linha(NOME_GRUPO_DESPESA[g], i.despesasPorGrupo[g]),
                )}
                {linha('Receita não operacional', i.receitaNaoOperacional)}
              </dl>
              <p className="pt-1 text-sm text-tinta-suave">
                Investimento, retirada do dono e cartão aparecem aqui para o caixa da casa, mas não
                entram no % de despesas.
              </p>
            </div>
          </div>
        );
      }}
    </Estado>
  );
}

// ─── Despesas ─────────────────────────────────────────────────────────────

function Despesas({ mes }: { mes: string }) {
  const { unidadeAtiva, unidades } = useApp();
  const despesas = useDespesas(unidadeAtiva, mes);
  const [editando, setEditando] = useState<DespesaDetalhe | 'nova' | null>(null);
  const [copiar, setCopiar] = useState(false);
  const [excluir, setExcluir] = useState<DespesaDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const invalidar = [chavesResultados.despesas, chavesResultados.indicadores];
  const pagar = useAcao(
    (d: DespesaDetalhe) => api(`despesas/${d.id}`, { metodo: 'PATCH', corpo: { pago: !d.pago } }),
    invalidar,
  );
  const apagar = useAcao((id: string) => api(`despesas/${id}`, { metodo: 'DELETE' }), invalidar);
  const nomeUnidade = (id: string | null) =>
    id === null ? 'Rede' : (unidades.find((u) => u.id === id)?.nome ?? '');

  return (
    <Estado consulta={despesas}>
      {() => {
        const lista = despesas.data!;
        const total = lista.reduce((s, d) => s + d.valor, 0);
        const aPagar = lista.filter((d) => !d.pago).reduce((s, d) => s + d.valor, 0);
        return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-denso text-lg tabular-nums text-tinta-suave">
                Total <span className="text-tinta">{formatarMoeda(total)}</span> · a pagar{' '}
                <span className="text-tinta">{formatarMoeda(aPagar)}</span>
              </p>
              <span className="flex flex-wrap gap-2">
                <Botao variante="secundario" onClick={() => setCopiar(true)}>
                  <Copy aria-hidden className="size-5" /> Copiar fixas do mês anterior
                </Botao>
                <Botao onClick={() => setEditando('nova')}>
                  <Plus aria-hidden className="size-5" /> Nova despesa
                </Botao>
              </span>
            </div>
            {erro && <Aviso tom="erro">{erro}</Aviso>}
            {lista.length === 0 ? (
              <EstadoVazio
                icone={ReceiptText}
                titulo="Nenhuma despesa neste mês"
                texto="Lance aluguel, energia, produtos e o resto. O % de despesas e o lucro do mês saem daqui."
              />
            ) : (
              <Tabela rotulo="Despesas do mês">
                <thead className="bg-superficie-2">
                  <tr>
                    <th className={th}>Despesa</th>
                    <th className={th}>Grupo</th>
                    <th className={th}>Unidade</th>
                    <th className={`${th} text-right`}>Valor</th>
                    <th className={th}>Situação</th>
                    <th className={th}>
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((d) => (
                    <tr key={d.id} className="border-t border-borda">
                      <td className={td}>
                        <span className="block font-semibold">{d.descricao}</span>
                        <span className="block text-sm text-tinta-suave">
                          {d.categoria}
                          {d.vencimento
                            ? ` · vence ${formatarData(`${d.vencimento}T12:00:00Z`)}`
                            : ''}
                          {d.repetir && ' · repete todo mês'}
                        </span>
                      </td>
                      <td className={`${td} text-sm`}>{NOME_GRUPO_DESPESA[d.grupo]}</td>
                      <td className={`${td} text-sm text-tinta-suave`}>
                        {nomeUnidade(d.unidadeId)}
                      </td>
                      <td className={`${td} text-right font-denso text-lg tabular-nums`}>
                        {formatarMoeda(d.valor)}
                      </td>
                      <td className={td}>
                        {d.pago ? (
                          <Ficha tom="acao">Paga</Ficha>
                        ) : (
                          <Ficha tom="aviso">A pagar</Ficha>
                        )}
                      </td>
                      <td className={`${td} whitespace-nowrap text-right`}>
                        <Botao
                          variante="fantasma"
                          onClick={async () => {
                            setErro(null);
                            try {
                              await pagar.mutateAsync(d);
                            } catch (e) {
                              setErro(mensagemDe(e));
                            }
                          }}
                        >
                          {d.pago ? 'Desmarcar' : 'Marcar paga'}
                        </Botao>
                        <Botao variante="fantasma" onClick={() => setEditando(d)}>
                          Editar
                        </Botao>
                        <Botao variante="fantasma" onClick={() => setExcluir(d)}>
                          Excluir
                        </Botao>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            )}
            <FormDespesa mes={mes} despesa={editando} onFechar={() => setEditando(null)} />
            <CopiarFixas
              mes={mes}
              aberto={copiar}
              nomeUnidade={nomeUnidade}
              onFechar={() => setCopiar(false)}
            />
            <ModalConfirmacao
              aberto={excluir !== null}
              titulo={`Excluir "${excluir?.descricao ?? ''}"?`}
              descricao={`${formatarMoeda(excluir?.valor ?? 0)} sai das despesas do mês. A exclusão fica registrada.`}
              textoConfirmar="Excluir"
              tom="perigo"
              onCancelar={() => setExcluir(null)}
              onConfirmar={async () => {
                setErro(null);
                try {
                  await apagar.mutateAsync(excluir!.id);
                } catch (e) {
                  setErro(mensagemDe(e));
                }
                setExcluir(null);
              }}
            />
          </div>
        );
      }}
    </Estado>
  );
}

function FormDespesa({
  mes,
  despesa,
  onFechar,
}: {
  mes: string;
  despesa: DespesaDetalhe | 'nova' | null;
  onFechar: () => void;
}) {
  const { usuario, unidades, unidadeAtiva } = useApp();
  const categorias = useCategoriasDespesa();
  const atual = despesa && despesa !== 'nova' ? despesa : null;
  const ehDonoRede = usuario.papeis.some((p) => p.papel === 'dono' && p.unidadeId === null);
  const unidadesPermitidas = unidades.filter(
    (u) => ehDonoRede || usuario.papeis.some((p) => p.papel === 'gestor' && p.unidadeId === u.id),
  );
  const inicial = atual
    ? {
        descricao: atual.descricao,
        categoriaId: atual.categoriaId,
        unidadeId: atual.unidadeId ?? '',
        valor: valorParaCampo(atual.valor),
        vencimento: atual.vencimento ?? '',
        pago: atual.pago,
        repetir: atual.repetir,
        parcelas: '1',
      }
    : {
        descricao: '',
        categoriaId: '',
        unidadeId:
          unidadeAtiva !== 'todas'
            ? unidadeAtiva
            : ehDonoRede
              ? ''
              : (unidadesPermitidas[0]?.id ?? ''),
        valor: '',
        vencimento: '',
        pago: false,
        repetir: false,
        parcelas: '1',
      };
  const [f, setF] = useState<typeof inicial | null>(null);
  const v = f ?? inicial;
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: object) =>
      atual ? api(`despesas/${atual.id}`, { metodo: 'PATCH', corpo }) : api('despesas', { corpo }),
    [chavesResultados.despesas, chavesResultados.indicadores],
  );
  const nParcelas = Math.min(MAXIMO_PARCELAS, Math.max(1, Number(v.parcelas) || 1));
  const valorTotal = lerMoeda(v.valor);
  const categoria = categorias.data?.find(
    (c) => c.id === (v.categoriaId || categorias.data?.[0]?.id),
  );
  function fechar() {
    setF(null);
    setErro(null);
    onFechar();
  }
  return (
    <Dialogo
      aberto={despesa !== null}
      titulo={atual ? 'Editar despesa' : 'Nova despesa'}
      onFechar={fechar}
    >
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          const valor = lerMoeda(v.valor);
          if (!valor || valor <= 0) return setErro('Informe o valor. Ex.: 1.250,00');
          try {
            await salvar.mutateAsync({
              descricao: v.descricao,
              categoriaId: v.categoriaId || categorias.data?.[0]?.id,
              unidadeId: v.unidadeId || null,
              valor,
              competencia: atual?.competencia ?? mes,
              vencimento: v.vencimento || null,
              pago: v.pago,
              repetir: v.repetir,
              // Parcelada (Fase 2, I5): só ao lançar; editar mexe só nesta parcela.
              ...(atual ? {} : { parcelas: nParcelas }),
            });
            fechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Campo
          id="despesa-descricao"
          rotulo="Descrição"
          value={v.descricao}
          onChange={(e) => setF({ ...v, descricao: e.target.value })}
        />
        <Selecao
          id="despesa-categoria"
          rotulo="Categoria"
          value={v.categoriaId || categorias.data?.[0]?.id || ''}
          onChange={(e) => setF({ ...v, categoriaId: e.target.value })}
          opcoes={GRUPOS_DESPESA.flatMap((g) =>
            (categorias.data ?? [])
              .filter((c) => c.grupo === g)
              .map((c) => ({ valor: c.id, rotulo: `${NOME_GRUPO_DESPESA[g]} · ${c.nome}` })),
          )}
          dica={
            categoria &&
            GRUPOS_FORA_OPERACIONAL.includes(
              categoria.grupo as (typeof GRUPOS_FORA_OPERACIONAL)[number],
            )
              ? 'Fica fora do % de despesas operacionais.'
              : undefined
          }
        />
        <Selecao
          id="despesa-unidade"
          rotulo="Unidade"
          value={v.unidadeId}
          onChange={(e) => setF({ ...v, unidadeId: e.target.value })}
          opcoes={[
            ...(ehDonoRede ? [{ valor: '', rotulo: 'Rede inteira' }] : []),
            ...unidadesPermitidas.map((u) => ({ valor: u.id, rotulo: u.nome })),
          ]}
        />
        <div className="grid grid-cols-2 gap-4">
          <Campo
            id="despesa-valor"
            rotulo="Valor (R$)"
            inputMode="decimal"
            value={v.valor}
            onChange={(e) => setF({ ...v, valor: e.target.value })}
          />
          <Campo
            id="despesa-vencimento"
            rotulo="Vencimento"
            type="date"
            value={v.vencimento}
            onChange={(e) => setF({ ...v, vencimento: e.target.value })}
          />
        </div>
        <Marcador
          id="despesa-paga"
          rotulo="Já foi paga"
          checked={v.pago}
          onChange={(e) => setF({ ...v, pago: e.target.checked })}
        />
        {!atual && (
          <Campo
            id="despesa-parcelas"
            rotulo="Parcelas"
            inputMode="numeric"
            className="max-w-40"
            value={v.parcelas}
            dica={
              nParcelas > 1 && valorTotal
                ? `${nParcelas}× de ${formatarMoeda(dividirEmParcelas(valorTotal, nParcelas)[1]!)}, uma por mês a partir deste. O valor acima é o total.`
                : 'À vista: 1. Parcelado: o valor acima é o total, dividido nos próximos meses.'
            }
            onChange={(e) =>
              setF({ ...v, parcelas: e.target.value.replace(/\D/g, ''), repetir: false })
            }
          />
        )}
        {nParcelas === 1 && (
          <Marcador
            id="despesa-repetir"
            rotulo="Repetir todo mês (entra sozinha no mês seguinte, a pagar, com o mesmo valor)"
            checked={v.repetir}
            onChange={(e) => setF({ ...v, repetir: e.target.checked })}
          />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={fechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvar.isPending}>
            {atual ? 'Salvar' : 'Lançar despesa'}
          </Botao>
        </div>
      </form>
    </Dialogo>
  );
}

/**
 * "Copiar fixas do mês anterior": as fixas que ainda não vieram para este mês, com o valor e o
 * vencimento editáveis. Nada é gravado antes de confirmar; o que já veio não duplica.
 */
function CopiarFixas({
  mes,
  aberto,
  nomeUnidade,
  onFechar,
}: {
  mes: string;
  aberto: boolean;
  nomeUnidade: (id: string | null) => string;
  onFechar: () => void;
}) {
  const v = useVocabulario();
  const { unidadeAtiva } = useApp();
  const fixas = useFixasParaCopiar(unidadeAtiva, mes, aberto);
  const [edicao, setEdicao] = useState<Record<string, { marcada: boolean; valor: string }>>({});
  const [erro, setErro] = useState<string | null>(null);
  const copiar = useAcao(
    (corpo: object) => api('despesas/copiar-fixas', { corpo }),
    [chavesResultados.despesas, chavesResultados.indicadores],
  );
  // Linha de despesa do mês anterior ou de salário (barbeiro com valor fixo em Equipe).
  const chave = (f: FixaParaCopiar) => f.origemId ?? `salario-${f.profissionalId}`;
  const linha = (f: FixaParaCopiar) =>
    edicao[chave(f)] ?? { marcada: !f.jaLancada, valor: valorParaCampo(f.valor) };
  function fechar() {
    setEdicao({});
    setErro(null);
    onFechar();
  }
  return (
    <Dialogo aberto={aberto} titulo="Copiar fixas do mês anterior" onFechar={fechar}>
      <Estado consulta={fixas}>
        {() => {
          const lista = fixas.data!;
          if (lista.length === 0)
            return (
              <div className="flex flex-col gap-4">
                <p className="text-tinta-suave">
                  {v.t(
                    'Nenhuma despesa fixa do mês anterior nem salário de [[profissional]] para copiar: ou não houve, ou já foram copiados para este mês. O salário vem do valor fixo de cada [[profissional]] em Equipe.',
                  )}
                </p>
                <Botao className="self-end" variante="secundario" onClick={fechar}>
                  Fechar
                </Botao>
              </div>
            );
          const marcadas = lista.filter((f) => linha(f).marcada);
          return (
            <form
              method="post"
              noValidate
              className="flex flex-col gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setErro(null);
                const itens = [];
                for (const f of marcadas) {
                  const valor = lerMoeda(linha(f).valor);
                  if (!valor || valor <= 0)
                    return setErro(`Informe o valor de "${f.descricao}". Ex.: 1.250,00`);
                  itens.push(
                    f.profissionalId
                      ? { profissionalId: f.profissionalId, valor, vencimento: f.vencimento }
                      : { origemId: f.origemId, valor, vencimento: f.vencimento },
                  );
                }
                if (itens.length === 0) return setErro('Marque pelo menos uma despesa.');
                try {
                  await copiar.mutateAsync({ mes, itens });
                  fechar();
                } catch (er) {
                  setErro(mensagemDe(er));
                }
              }}
            >
              <p className="text-sm text-tinta-suave">
                Confira os valores antes de copiar. Elas entram neste mês a pagar, com o vencimento
                no mesmo dia. Os salários vêm do valor fixo de cada {v.profissional.um} em Equipe.
              </p>
              {erro && <Aviso tom="erro">{erro}</Aviso>}
              <ul className="flex flex-col gap-3" aria-label="Despesas fixas do mês anterior">
                {lista.map((f) => {
                  const l = linha(f);
                  const mudar = (novo: Partial<typeof l>) =>
                    setEdicao({ ...edicao, [chave(f)]: { ...l, ...novo } });
                  return (
                    <li
                      key={chave(f)}
                      className="flex flex-wrap items-end gap-3 border-b border-borda pb-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Marcador
                          id={`copiar-${chave(f)}`}
                          rotulo={f.descricao}
                          checked={l.marcada}
                          onChange={(e) => mudar({ marcada: e.target.checked })}
                        />
                        <span className="block pl-8 text-sm text-tinta-suave">
                          {f.categoria} · {nomeUnidade(f.unidadeId)}
                          {f.vencimento
                            ? ` · vence ${formatarData(`${f.vencimento}T12:00:00Z`)}`
                            : ''}
                          {f.repetir && ' · repete todo mês'}
                          {f.profissionalId && ' · valor fixo em Equipe'}
                        </span>
                        {f.jaLancada && (
                          <span className="block pl-8 text-sm font-semibold text-aviso-texto">
                            Já tem uma igual neste mês: marque só se for outra.
                          </span>
                        )}
                      </div>
                      <div className="w-36">
                        <Campo
                          id={`copiar-valor-${chave(f)}`}
                          rotulo="Valor (R$)"
                          inputMode="decimal"
                          disabled={!l.marcada}
                          value={l.valor}
                          onChange={(e) => mudar({ valor: e.target.value })}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Botao variante="secundario" onClick={fechar}>
                  Cancelar
                </Botao>
                <Botao type="submit" carregando={copiar.isPending} disabled={marcadas.length === 0}>
                  Copiar {marcadas.length} {marcadas.length === 1 ? 'despesa' : 'despesas'}
                </Botao>
              </div>
            </form>
          );
        }}
      </Estado>
    </Dialogo>
  );
}

// ─── Comissões ────────────────────────────────────────────────────────────

function Comissoes({ mes }: { mes: string }) {
  const v = useVocabulario();
  const { unidadeAtiva } = useApp();
  const [de, ate] = limitesDoMes(mes);
  const resumo = useResumoComissoes(unidadeAtiva, de, ate);
  const [extrato, setExtrato] = useState<ResumoComissao | null>(null);
  const [pagar, setPagar] = useState<ResumoComissao | null>(null);
  return (
    <Estado consulta={resumo}>
      {() =>
        resumo.data!.length === 0 ? (
          <EstadoVazio
            icone={Coins}
            titulo="Nenhuma comissão no mês"
            texto="A comissão de cada item entra quando a recepção fecha a comanda."
          />
        ) : (
          <>
            <Tabela rotulo={`Comissões por ${v.profissional.um}`}>
              <thead className="bg-superficie-2">
                <tr>
                  <th className={th}>{v.Profissional}</th>
                  <th className={`${th} text-right`}>Previsto</th>
                  <th className={`${th} text-right`}>Fechado</th>
                  <th className={`${th} text-right`}>Pago</th>
                  <th className={`${th} text-right`}>A receber</th>
                  <th className={th}>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="font-denso text-lg tabular-nums">
                {resumo.data!.map((r) => (
                  <tr key={r.profissionalId} className="border-t border-borda">
                    <td className={`${td} font-sans font-semibold`}>{r.nome}</td>
                    <td className={`${td} text-right text-tinta-suave`}>
                      {formatarMoeda(r.previsto)}
                    </td>
                    <td className={`${td} text-right`}>{formatarMoeda(r.fechado)}</td>
                    <td className={`${td} text-right text-tinta-suave`}>{formatarMoeda(r.pago)}</td>
                    <td className={`${td} text-right font-semibold`}>
                      {formatarMoeda(r.aReceber)}
                    </td>
                    <td className={`${td} whitespace-nowrap text-right font-sans`}>
                      <Botao variante="fantasma" onClick={() => setExtrato(r)}>
                        Extrato
                      </Botao>
                      <Botao
                        variante="fantasma"
                        disabled={r.aReceber === 0}
                        onClick={() => setPagar(r)}
                      >
                        Registrar pagamento
                      </Botao>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
            <p className="text-sm text-tinta-suave">
              Previsto: comandas ainda abertas, pela regra de hoje. Fechado: comandas fechadas no
              mês. A receber: fechado menos o que já foi pago.
            </p>
            <Extrato resumo={extrato} de={de} ate={ate} onFechar={() => setExtrato(null)} />
            <RegistrarPagamento resumo={pagar} de={de} ate={ate} onFechar={() => setPagar(null)} />
          </>
        )
      }
    </Estado>
  );
}

export function TabelaExtrato({
  itens,
}: {
  itens: {
    comandaId: string;
    fechadaEm: string;
    cliente: string | null;
    descricao: string;
    valor: number;
    comissao: number;
  }[];
}) {
  if (itens.length === 0)
    return <p className="text-tinta-suave">Nenhum item fechado no período.</p>;
  return (
    <Tabela rotulo="Extrato de comissões">
      <thead className="bg-superficie-2">
        <tr>
          <th className={th}>Data</th>
          <th className={th}>Cliente</th>
          <th className={th}>Item</th>
          <th className={`${th} text-right`}>Valor</th>
          <th className={`${th} text-right`}>Comissão</th>
        </tr>
      </thead>
      <tbody className="font-denso tabular-nums">
        {itens.map((i, k) => (
          <tr key={`${i.comandaId}-${k}`} className="border-t border-borda">
            <td className={td}>{formatarData(i.fechadaEm)}</td>
            <td className={`${td} font-sans`}>{i.cliente ?? '—'}</td>
            <td className={`${td} font-sans`}>{i.descricao}</td>
            <td className={`${td} text-right text-tinta-suave`}>{formatarMoeda(i.valor)}</td>
            <td className={`${td} text-right font-semibold`}>{formatarMoeda(i.comissao)}</td>
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

function Extrato({
  resumo,
  de,
  ate,
  onFechar,
}: {
  resumo: ResumoComissao | null;
  de: string;
  ate: string;
  onFechar: () => void;
}) {
  const extrato = useExtrato(resumo?.profissionalId ?? null, de, ate);
  return (
    <Dialogo
      aberto={resumo !== null}
      titulo={`Extrato de ${resumo?.nome ?? ''}`}
      fecharTocandoFora
      onFechar={onFechar}
      largura="larga"
    >
      <Estado consulta={extrato}>{() => <TabelaExtrato itens={extrato.data!.itens} />}</Estado>
    </Dialogo>
  );
}

function RegistrarPagamento({
  resumo,
  de,
  ate,
  onFechar,
}: {
  resumo: ResumoComissao | null;
  de: string;
  ate: string;
  onFechar: () => void;
}) {
  const [valor, setValor] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pagar = useAcao(
    (corpo: object) => api('comissoes/pagamentos', { corpo }),
    [chavesResultados.comissoes],
  );
  const v = valor ?? (resumo ? valorParaCampo(resumo.aReceber) : '');
  function fechar() {
    setValor(null);
    setErro(null);
    onFechar();
  }
  return (
    <Dialogo
      aberto={resumo !== null}
      titulo={`Pagar comissão de ${resumo?.nome ?? ''}`}
      descricao={`Falta pagar ${formatarMoeda(resumo?.aReceber ?? 0)} no mês.`}
      onFechar={fechar}
    >
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          const centavos = lerMoeda(v);
          if (!centavos || centavos <= 0) return setErro('Informe o valor pago.');
          try {
            await pagar.mutateAsync({
              profissionalId: resumo!.profissionalId,
              periodoInicio: de,
              periodoFim: ate,
              valor: centavos,
            });
            fechar();
          } catch (er) {
            setErro(mensagemDe(er));
          }
        }}
      >
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Campo
          id="pagar-valor"
          rotulo="Valor pago (R$)"
          inputMode="decimal"
          value={v}
          onChange={(e) => setValor(e.target.value)}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Botao variante="secundario" onClick={fechar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={pagar.isPending}>
            Registrar pagamento
          </Botao>
        </div>
      </form>
    </Dialogo>
  );
}

const nomeMes = (m: string) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * Fluxo de caixa dos próximos 3 meses (Fase 2, I6): o que deve entrar e sair, mês a mês, com a
 * conta aberta, e a reserva sugerida (1 mês de custo fixo). Não depende do mês escolhido no topo.
 */
function FluxoDeCaixaAba() {
  const { unidadeAtiva } = useApp();
  const unidade = unidadeAtiva !== 'todas' ? `?unidadeId=${unidadeAtiva}` : '';
  const fluxo = useQuery({
    queryKey: ['fluxo-caixa', unidadeAtiva],
    queryFn: () =>
      api<FluxoDeCaixa & { faturamentoMedio: number; taxaComissao: number; mesesBase: number }>(
        `fluxo-caixa${unidade}`,
      ),
  });
  return (
    <Estado consulta={fluxo}>
      {() => {
        const f = fluxo.data!;
        return (
          <div className="flex flex-col gap-5">
            <p className="max-w-3xl text-tinta-suave">
              Previsão dos próximos meses: neste mês, o ritmo do mês; nos seguintes,{' '}
              {f.mesesBase
                ? `a média de ${formatarMoeda(f.faturamentoMedio)} dos últimos ${f.mesesBase} ${f.mesesBase === 1 ? 'mês' : 'meses'}`
                : 'a média dos últimos meses (ainda sem movimento)'}
              . Comissão de {Math.round(f.taxaComissao * 1000) / 10}% das vendas, as despesas já
              lançadas (com as parcelas) e as fixas e salários que ainda vão entrar.
            </p>
            {f.mesesNoVermelho.length > 0 && (
              <Aviso tom="aviso">
                {f.mesesNoVermelho.map(nomeMes).join(', ')}{' '}
                {f.mesesNoVermelho.length === 1 ? 'fecha' : 'fecham'} no vermelho com estes números.
                Veja as despesas desses meses ou use a Mentoria para testar um preço novo.
              </Aviso>
            )}
            <ul className="grid gap-3 md:grid-cols-3" aria-label="Próximos meses">
              {f.meses.map((m) => (
                <li
                  key={m.mes}
                  className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4"
                >
                  <p className="font-semibold capitalize">{nomeMes(m.mes)}</p>
                  <dl className="flex flex-col gap-1 text-sm tabular-nums">
                    <div className="flex justify-between">
                      <dt className="text-tinta-suave">Deve entrar</dt>
                      <dd>{formatarMoeda(m.entradas)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-tinta-suave">Comissões</dt>
                      <dd>− {formatarMoeda(m.comissoes)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-tinta-suave">Despesas lançadas</dt>
                      <dd>− {formatarMoeda(m.despesasLancadas)}</dd>
                    </div>
                    {m.despesasPrevistas > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-tinta-suave">Fixas e salários a lançar</dt>
                        <dd>− {formatarMoeda(m.despesasPrevistas)}</dd>
                      </div>
                    )}
                    <div
                      className={`flex justify-between border-t border-borda pt-1 font-semibold ${m.saldo < 0 ? 'text-perigo-texto' : ''}`}
                    >
                      <dt>Sobra do mês</dt>
                      <dd>{formatarMoeda(m.saldo)}</dd>
                    </div>
                    <div className="flex justify-between text-tinta-suave">
                      <dt>Somando os meses</dt>
                      <dd>{formatarMoeda(m.acumulado)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
            <section
              aria-label="Reserva sugerida"
              className="flex flex-col gap-1 rounded-lg border border-borda bg-superficie p-4"
            >
              <p className="text-sm text-tinta-suave">Reserva sugerida</p>
              <p className="font-denso text-2xl tabular-nums">{formatarMoeda(f.reservaSugerida)}</p>
              <p className="text-sm text-tinta-suave">
                Um mês de custo fixo (aluguel, contas, salários e manutenção), para atravessar um
                mês fraco sem aperto.
              </p>
            </section>
          </div>
        );
      }}
    </Estado>
  );
}
