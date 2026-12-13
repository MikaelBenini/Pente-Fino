'use client';

// Lançamento rápido (Fase 2, I3; ADR 0018): no fim do atendimento, o balcão conta quantos de cada
// serviço o profissional fez e lança de uma vez. Cada atendimento vira uma comanda fechada (sem
// cliente) pelo fechamento de sempre: comissão, preço e caixa do dia continuam certos.
import {
  disponivelNaUnidade,
  FORMAS_PAGAMENTO,
  formatarMoeda,
  LIMITE_LANCAMENTO_RAPIDO,
  NOME_FORMA,
} from '@pente-fino/shared';
import { Botao, Selecao } from '@pente-fino/ui';
import { Minus, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chavesOperacao, useAcao, usePrecos, useProfissionais, useServicos } from '@/lib/consultas';
import { useVocabulario } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado, IrPara } from '../pagina';
import { AbrirCaixa } from './comandas';

type Forma = (typeof FORMAS_PAGAMENTO)[number];

export function TelaLancamento() {
  const { unidadeAtiva, unidades } = useApp();
  const v = useVocabulario();
  const ativas = unidades.filter((u) => u.ativa);
  const [escolhida, setEscolhida] = useState(ativas[0]?.id ?? '');
  const unidadeId = unidadeAtiva === 'todas' ? escolhida : unidadeAtiva;
  const servicos = useServicos();
  const precos = usePrecos();
  const profissionais = useProfissionais();
  const [profissionalId, setProfissionalId] = useState('');
  const [contagem, setContagem] = useState<Record<string, number>>({});
  const [forma, setForma] = useState<Forma>('pix');
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const lancar = useAcao(
    (corpo: unknown) => api<{ comandas: number; total: number }>('comandas/rapido', { corpo }),
    [chavesOperacao.comandas, ['indicadores'], ['caixa']],
  );

  const daUnidade = (profissionais.data ?? []).filter(
    (p) => p.ativo && !p.pendente && p.unidadeId === unidadeId,
  );
  const prof = daUnidade.some((p) => p.id === profissionalId) ? profissionalId : daUnidade[0]?.id;
  const preco = (servicoId: string) =>
    precos.data?.vigentes.find((p) => p.servicoId === servicoId && p.unidadeId === unidadeId)
      ?.valor;
  const lista = (servicos.data ?? []).filter(
    (s) => s.ativo && disponivelNaUnidade(s, unidadeId) && preco(s.id) !== undefined,
  );
  // O caixa nunca abre sozinho (como em Comandas): fechado, pede o troco e lança em seguida.
  const [pedirCaixa, setPedirCaixa] = useState(false);
  const enviar = async () => {
    setErro(null);
    try {
      const r = await lancar.mutateAsync({
        unidadeId,
        profissionalId: prof,
        forma,
        itens: Object.entries(contagem)
          .filter(([, n]) => n > 0)
          .map(([servicoId, quantidade]) => ({ servicoId, quantidade })),
      });
      setContagem({});
      setFeito(
        `${r.comandas} ${r.comandas === 1 ? 'atendimento lançado' : 'atendimentos lançados'}: ${formatarMoeda(r.total)} em ${NOME_FORMA[forma]}.`,
      );
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'caixa_nao_aberto') return setPedirCaixa(true);
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível lançar agora.');
    }
  };
  const total = Object.values(contagem).reduce((s, n) => s + n, 0);
  const valor = lista.reduce((s, x) => s + (contagem[x.id] ?? 0) * (preco(x.id) ?? 0), 0);
  const mudar = (id: string, d: number) => {
    setFeito(null);
    setContagem((c) => {
      const n = Math.max(0, (c[id] ?? 0) + d);
      if (d > 0 && total >= LIMITE_LANCAMENTO_RAPIDO) return c;
      return { ...c, [id]: n };
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoPagina titulo="Lançamento rápido" pergunta="Quantos atendimentos foram feitos?" />
      <p className="max-w-2xl text-tinta-suave">
        Toque no + de cada serviço feito e lance de uma vez. Cada atendimento vira uma comanda
        fechada, com a comissão {v.t('[[do profissional]]')} e o dinheiro no caixa de hoje. Para
        lançar com o nome do cliente, use{' '}
        <Link className="underline" href="/comandas">
          Comandas
        </Link>
        .
      </p>
      <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
        {unidadeAtiva === 'todas' && ativas.length > 1 && (
          <Selecao
            id="lancar-unidade"
            rotulo="Unidade"
            value={escolhida}
            onChange={(e) => {
              setEscolhida(e.target.value);
              setContagem({});
            }}
            opcoes={ativas.map((u) => ({ valor: u.id, rotulo: u.nome }))}
          />
        )}
        <Selecao
          id="lancar-profissional"
          rotulo="Quem atendeu"
          value={prof ?? ''}
          onChange={(e) => setProfissionalId(e.target.value)}
          opcoes={
            daUnidade.length
              ? daUnidade.map((p) => ({ valor: p.id, rotulo: p.nome }))
              : [{ valor: '', rotulo: 'Ninguém da equipe nesta unidade' }]
          }
        />
      </div>
      <Estado consulta={servicos}>
        {() =>
          lista.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-tinta-suave">
                Nenhum serviço com preço nesta unidade. Cadastre os serviços e o preço de cada um em
                Serviços.
              </p>
              <IrPara rota="/servicos">Ir para Serviços</IrPara>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Serviços">
              {lista.map((s) => {
                const n = contagem[s.id] ?? 0;
                return (
                  <li
                    key={s.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border bg-superficie p-4 ${n > 0 ? 'border-modulo' : 'border-borda'}`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{s.nome}</p>
                      <p className="text-sm text-tinta-suave tabular-nums">
                        {formatarMoeda(preco(s.id)!)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Tirar um ${s.nome}`}
                        disabled={n === 0}
                        onClick={() => mudar(s.id, -1)}
                        className="grid size-11 place-items-center rounded-full border border-borda-forte disabled:opacity-40"
                      >
                        <Minus aria-hidden className="size-5" />
                      </button>
                      <output
                        aria-label={`${s.nome}: ${n}`}
                        className="w-8 text-center font-denso text-2xl tabular-nums"
                      >
                        {n}
                      </output>
                      <button
                        type="button"
                        aria-label={`Mais um ${s.nome}`}
                        onClick={() => mudar(s.id, 1)}
                        className="grid size-11 place-items-center rounded-full bg-modulo text-sobre-modulo"
                      >
                        <Plus aria-hidden className="size-5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        }
      </Estado>
      {feito && <Aviso tom="sucesso">{feito}</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {/* Sem serviço para contar, a barra só cobria a orientação acima. */}
      {lista.length > 0 && (
        <section
          aria-label="Lançar"
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 rounded-lg border border-borda bg-superficie/95 px-4 py-3 backdrop-blur lg:bottom-4"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Forma de pagamento">
              {FORMAS_PAGAMENTO.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={forma === f}
                  onClick={() => setForma(f)}
                  className={`min-h-11 rounded-md border px-3 text-sm font-semibold ${forma === f ? 'border-acao bg-acao text-sobre-acao' : 'border-borda-forte'}`}
                >
                  {NOME_FORMA[f]}
                </button>
              ))}
            </div>
            <Botao disabled={total === 0 || !prof} carregando={lancar.isPending} onClick={enviar}>
              {total === 0 ? 'Conte os atendimentos' : `Lançar ${total} · ${formatarMoeda(valor)}`}
            </Botao>
          </div>
        </section>
      )}
      <AbrirCaixa
        unidadeId={unidadeId}
        aberto={pedirCaixa}
        onFechar={() => setPedirCaixa(false)}
        onAberto={async () => {
          setPedirCaixa(false);
          await enviar();
        }}
      />
    </div>
  );
}
