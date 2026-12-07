'use client';

// Nota fiscal das mensalidades do Pente Fino (Etapa 23): o Asaas emite a NFS-e de cada cobrança
// da assinatura das barbearias. Aqui: conferir os dados fiscais no Asaas, escolher o serviço e o
// ISS, ligar e aplicar às assinaturas que já existem.
import {
  formatarDataHora,
  NOME_QUANDO_EMITIR_NOTA,
  QUANDO_EMITIR_NOTA,
  type ConfigNotaFiscal,
  type NotasFiscaisNaSaude,
  type ProntidaoNotaFiscal,
  type ResultadoAplicarNota,
  type ServicoMunicipal,
  separarServicosMunicipais,
} from '@pente-fino/shared';
import { Botao, Campo, CampoTexto, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ErroApi } from '@/lib/api';
import { Aviso } from '../aviso';
import { adminApi } from './admin-api';

const BASE = 'configuracoes/nota-fiscal';
const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';
const numero = (t: string) => {
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : -1;
};
const texto = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

const CHAVE_SITUACAO = ['admin', 'nota-fiscal', 'asaas'] as const;

/**
 * Dados fiscais no Asaas e o que falta para ligar (admin R2). Enquanto faltar algo, a emissão
 * não liga e nada muda para as barbearias: as mensalidades seguem cobradas como sempre.
 */
function SituacaoAsaas({ ligada }: { ligada: boolean }) {
  const q = useQuery({
    queryKey: CHAVE_SITUACAO,
    queryFn: () => adminApi<ProntidaoNotaFiscal>(`${BASE}/asaas`),
    retry: false,
  });
  const conferir = (
    <Botao
      variante="secundario"
      className="self-start"
      carregando={q.isFetching}
      onClick={() => void q.refetch()}
    >
      Conferir de novo no Asaas
    </Botao>
  );
  if (q.isPending) return <p className="text-sm text-tinta-suave">Conferindo no Asaas…</p>;
  if (q.isError)
    return (
      <div className="flex flex-col gap-2">
        <Aviso tom="erro">{mensagemDe(q.error)}</Aviso>
        {conferir}
      </div>
    );
  const s = q.data;
  return (
    <div className="flex flex-col gap-2">
      {s.configurada && (
        <p className="text-sm text-tinta-suave">
          Dados fiscais no Asaas: inscrição municipal {s.inscricaoMunicipal ?? '—'}
          {s.simplesNacional === null
            ? ''
            : s.simplesNacional
              ? ' · Simples Nacional'
              : ' · regime normal'}
          {s.acessoPrefeitura ? ' · acesso à prefeitura enviado' : ''}.
        </p>
      )}
      {s.pendencias.length === 0 ? (
        <p role="status" className="text-sm font-semibold text-acao-texto">
          Tudo conferido: a emissão pode ser ligada.
        </p>
      ) : (
        <Aviso tom={ligada ? 'erro' : 'aviso'}>
          <p className="font-semibold">
            {ligada
              ? 'A emissão está ligada, mas as notas não vão sair até resolver:'
              : 'Antes de ligar a emissão, falta:'}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {s.pendencias.map((p) => (
              <li key={p.codigo}>{p.mensagem}</li>
            ))}
          </ul>
          <p className="mt-2 text-sm">
            Enquanto isso, nada muda para as barbearias: as mensalidades seguem cobradas
            normalmente, só sem nota fiscal.
            {ligada && ' Desligue a emissão e salve para não acumular notas recusadas no Asaas.'}
          </p>
        </Aviso>
      )}
      {conferir}
    </div>
  );
}

export function NotaFiscalAdmin({ atual }: { atual: ConfigNotaFiscal }) {
  const cliente = useQueryClient();
  const [ativa, setAtiva] = useState(atual.ativa);
  const [servicoId, setServicoId] = useState(atual.servicoMunicipalId);
  const [codigo, setCodigo] = useState(atual.codigoServico);
  const [nome, setNome] = useState(atual.nomeServico);
  const [iss, setIss] = useState(texto(atual.iss));
  const [retencoes, setRetencoes] = useState({
    pis: texto(atual.pis),
    cofins: texto(atual.cofins),
    csll: texto(atual.csll),
    inss: texto(atual.inss),
    ir: texto(atual.ir),
  });
  const [quando, setQuando] = useState(atual.quando);
  const [observacoes, setObservacoes] = useState(atual.observacoes);
  const [busca, setBusca] = useState('');
  const [servicos, setServicos] = useState<ServicoMunicipal[] | null>(null);
  const [buscado, setBuscado] = useState('');
  // O serviço escolhido, com código e descrição, para conferir antes de salvar.
  const [escolhido, setEscolhido] = useState<ServicoMunicipal | null>(null);
  const [acao, setAcao] = useState<'buscar' | 'salvar' | 'aplicar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendentes, setPendentes] = useState<string[]>([]);
  const [ok, setOk] = useState<string | null>(null);
  const [aplicado, setAplicado] = useState<ResultadoAplicarNota | null>(null);

  async function executar(qual: NonNullable<typeof acao>, f: () => Promise<string | null>) {
    setAcao(qual);
    setErro(null);
    setPendentes([]);
    setOk(null);
    try {
      setOk(await f());
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'nota_fiscal_pendente') {
        setErro(e.message);
        setPendentes(e.campos.map((c) => c.mensagem));
        // A tela passa a mostrar a situação de agora.
        void cliente.invalidateQueries({ queryKey: CHAVE_SITUACAO });
      } else setErro(mensagemDe(e));
    } finally {
      setAcao(null);
    }
  }

  const buscar = () =>
    executar('buscar', async () => {
      const r = await adminApi<ServicoMunicipal[]>(
        `${BASE}/servicos?busca=${encodeURIComponent(busca.trim())}`,
      );
      setServicos(r);
      setBuscado(busca.trim());
      return r.length ? null : 'Nenhum serviço encontrado. Use o código do serviço abaixo.';
    });

  const escolher = (s: ServicoMunicipal) => {
    setServicoId(s.id);
    setEscolhido(s);
    const [cod, ...resto] = s.descricao.split(' - ');
    if (cod) setCodigo(cod.trim());
    if (resto.length && !nome.trim()) setNome(resto.join(' - '));
    // A lista do Asaas costuma vir com ISS 0 (sem alíquota cadastrada): mantém o digitado.
    if (s.iss) setIss(texto(s.iss));
    setServicos(null);
  };

  const salvar = () =>
    executar('salvar', async () => {
      await adminApi(BASE, {
        metodo: 'PUT',
        corpo: {
          ativa,
          servicoMunicipalId: servicoId,
          codigoServico: codigo,
          nomeServico: nome,
          iss: numero(iss),
          pis: numero(retencoes.pis),
          cofins: numero(retencoes.cofins),
          csll: numero(retencoes.csll),
          inss: numero(retencoes.inss),
          ir: numero(retencoes.ir),
          quando,
          observacoes,
        },
      });
      await cliente.invalidateQueries({ queryKey: ['admin', 'configuracoes'] });
      await cliente.invalidateQueries({ queryKey: CHAVE_SITUACAO });
      return ativa
        ? 'Salvo. As assinaturas novas já saem com nota; use "Aplicar às assinaturas atuais" para as que existem.'
        : 'Salvo. A nota está desligada para as assinaturas novas.';
    });

  // Reteste do admin de 07/12/2026: antes de aplicar às assinaturas atuais, diz quantas e confirma.
  const [confirmarAplicar, setConfirmarAplicar] = useState<number | null>(null);
  const pedirAplicar = () =>
    executar('aplicar', async () => {
      const r = await adminApi<{ assinaturas: number }>(`${BASE}/aplicar`);
      setConfirmarAplicar(r.assinaturas);
      return null;
    });
  const aplicar = () =>
    executar('aplicar', async () => {
      setConfirmarAplicar(null);
      const r = await adminApi<ResultadoAplicarNota>(`${BASE}/aplicar`, { metodo: 'POST' });
      setAplicado(r);
      return `Aplicado em ${r.aplicadas} assinatura(s).`;
    });

  return (
    <section
      aria-labelledby="titulo-nota-fiscal"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
    >
      <h2 id="titulo-nota-fiscal" className="text-lg font-semibold">
        Nota fiscal das mensalidades
      </h2>
      <p className="text-sm text-tinta-suave">
        O Asaas emite a nota de serviço (NFS-e) de cada mensalidade que as barbearias pagam pelo
        sistema e manda por e-mail para elas; a nota também aparece na fatura, em Configurações →
        Assinatura. Confira o código do serviço e o ISS com o seu contador antes de ligar. Dá para
        deixar tudo preenchido e salvo com a emissão desligada.
      </p>
      <SituacaoAsaas ligada={atual.ativa} />

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <Campo
            id="nota-busca"
            rotulo="Buscar serviço da prefeitura"
            dica='Por código ou nome, por exemplo "1.05" ou "programa".'
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void buscar();
              }
            }}
          />
        </div>
        <Botao variante="secundario" carregando={acao === 'buscar'} onClick={buscar}>
          Buscar
        </Botao>
      </div>
      {servicos && servicos.length > 0 && (
        <ResultadoServicos lista={servicos} busca={buscado} onEscolher={escolher} />
      )}
      {servicoId && (
        <div className="flex flex-col gap-1 rounded-md border border-borda-forte p-3 text-sm">
          <p className="font-semibold">Serviço da prefeitura escolhido</p>
          <p>
            {escolhido
              ? escolhido.descricao
              : `Código ${codigo || 'sem código'}${nome ? ` · ${nome}` : ''}`}
          </p>
          <p className="text-tinta-suave">
            Vai para o Asaas ao salvar: código {codigo || 'em branco'}, ISS {iss || '0'}%.
          </p>
          <button
            type="button"
            className="self-start underline"
            onClick={() => {
              setServicoId(null);
              setEscolhido(null);
            }}
          >
            Usar só o código
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Campo
          id="nota-codigo"
          rotulo="Código do serviço"
          dica="Lista da LC 116."
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        <Campo
          id="nota-nome"
          rotulo="Descrição do serviço na nota"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo
          id="nota-iss"
          rotulo="ISS (%)"
          inputMode="decimal"
          value={iss}
          onChange={(e) => setIss(e.target.value.replace(/[^\d,.]/g, ''))}
        />
        <div className="sm:col-span-2">
          <Selecao
            id="nota-quando"
            rotulo="Quando emitir"
            value={quando}
            onChange={(e) => setQuando(e.target.value as typeof quando)}
            opcoes={QUANDO_EMITIR_NOTA.map((q) => ({
              valor: q,
              rotulo: NOME_QUANDO_EMITIR_NOTA[q],
            }))}
          />
        </div>
      </div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2">
          Retenções federais (no Simples Nacional, normalmente zero)
        </summary>
        <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-5">
          {(['pis', 'cofins', 'csll', 'inss', 'ir'] as const).map((k) => (
            <Campo
              key={k}
              id={`nota-${k}`}
              rotulo={`${k.toUpperCase()} (%)`}
              inputMode="decimal"
              value={retencoes[k]}
              onChange={(e) =>
                setRetencoes((r) => ({ ...r, [k]: e.target.value.replace(/[^\d,.]/g, '') }))
              }
            />
          ))}
        </div>
      </details>
      <CampoTexto
        id="nota-observacoes"
        rotulo="Observações na nota (opcional)"
        rows={2}
        value={observacoes}
        onChange={(e) => setObservacoes(e.target.value)}
      />
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={ativa}
          onChange={(e) => setAtiva(e.target.checked)}
          className="size-5 accent-[var(--modulo)]"
        />
        Emitir nota fiscal das mensalidades
      </label>

      <div className="flex flex-wrap gap-2">
        <Botao carregando={acao === 'salvar'} onClick={salvar}>
          Salvar nota fiscal
        </Botao>
        <Botao
          variante="secundario"
          carregando={acao === 'aplicar'}
          disabled={!atual.ativa}
          onClick={pedirAplicar}
        >
          Aplicar às assinaturas atuais
        </Botao>
      </div>
      <ModalConfirmacao
        aberto={confirmarAplicar !== null}
        titulo="Aplicar às assinaturas atuais?"
        textoConfirmar={
          confirmarAplicar === 1
            ? 'Aplicar a 1 assinatura'
            : `Aplicar a ${confirmarAplicar ?? 0} assinaturas`
        }
        onCancelar={() => setConfirmarAplicar(null)}
        onConfirmar={() => void aplicar()}
        descricao={
          confirmarAplicar === 0
            ? 'Nenhuma assinatura ativa no Asaas agora: nada muda.'
            : `${confirmarAplicar} ${confirmarAplicar === 1 ? 'assinatura passa' : 'assinaturas passam'} a emitir nota com a configuração salva (código ${atual.codigoServico || 'sem código'}, ISS ${texto(atual.iss)}%), a partir da próxima cobrança.`
        }
      />
      {erro && (
        <Aviso tom="erro">
          {erro}
          {pendentes.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {pendentes.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </Aviso>
      )}
      {ok && (
        <p role="status" className="text-sm text-acao-texto">
          {ok}
        </p>
      )}
      {aplicado && aplicado.falhas.length > 0 && (
        <Aviso tom="erro">
          {aplicado.falhas.length} assinatura(s) não aceitaram:{' '}
          {aplicado.falhas.map((f) => `${f.conta} (${f.motivo})`).join('; ')}
        </Aviso>
      )}
    </section>
  );
}

/** Saúde do sistema: a emissão está ligada? A última nota saiu? Alguma não saiu, e por quê? */
export function NotasNaSaude({ n }: { n: NotasFiscaisNaSaude }) {
  return (
    <section aria-labelledby="titulo-notas-saude" className="flex flex-col gap-2">
      <h2 id="titulo-notas-saude" className="text-lg font-semibold">
        Nota fiscal das mensalidades
      </h2>
      <p className="text-sm text-tinta-suave">
        {n.ativa ? 'Emissão ligada' : 'Emissão desligada (as mensalidades saem sem nota)'}
        {n.ultimaEmitida
          ? ` · última emitida em ${formatarDataHora(n.ultimaEmitida.quando)} (${n.ultimaEmitida.conta}${n.ultimaEmitida.numero ? `, nº ${n.ultimaEmitida.numero}` : ''})`
          : ' · nenhuma nota emitida ainda'}
        {n.aCaminho > 0 ? ` · ${n.aCaminho} a caminho da prefeitura` : ''}.
      </p>
      {n.erros.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm" aria-label="Notas que não saíram">
          {n.erros.map((e, i) => (
            <li key={i} className="flex flex-col border-b border-borda py-1">
              <span>
                <strong>{e.conta}</strong> ·{' '}
                <span className="tabular-nums text-tinta-suave">{formatarDataHora(e.quando)}</span>
              </span>
              <span className="text-perigo-texto">{e.mensagem}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Lista da busca: por código, o código exato e os subitens vêm primeiro, separados das descrições
 * que só citam o número (reteste do admin de 07/12/2026).
 */
function ResultadoServicos({
  lista,
  busca,
  onEscolher,
}: {
  lista: ServicoMunicipal[];
  busca: string;
  onEscolher: (s: ServicoMunicipal) => void;
}) {
  const { doCodigo, outros } = separarServicosMunicipais(lista, busca);
  const item = (s: ServicoMunicipal) => (
    <li key={s.id}>
      <button
        type="button"
        onClick={() => onEscolher(s)}
        className="min-h-11 w-full rounded px-2 text-left text-sm hover:bg-fundo"
      >
        {s.descricao}
        {!!s.iss && <span className="text-tinta-suave"> · ISS {texto(s.iss)}%</span>}
      </button>
    </li>
  );
  return (
    <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-md border border-borda p-2">
      {doCodigo.length > 0 && (
        <>
          <p className="px-2 text-sm font-semibold">Código {busca}</p>
          <ul aria-label={`Código ${busca}`} className="flex flex-col gap-1">
            {doCodigo.map(item)}
          </ul>
        </>
      )}
      {outros.length > 0 && (
        <>
          {doCodigo.length > 0 && (
            <p className="px-2 pt-1 text-sm font-semibold text-tinta-suave">
              Outros que citam “{busca}”
            </p>
          )}
          <ul
            aria-label={doCodigo.length ? `Outros que citam ${busca}` : 'Serviços encontrados'}
            className="flex flex-col gap-1"
          >
            {outros.map(item)}
          </ul>
        </>
      )}
    </div>
  );
}
