'use client';

import {
  aplicarMapa,
  CAMPOS_IMPORTACAO,
  decodificarTexto,
  faltandoNoMapa,
  gerarSlug,
  lerCsv,
  montarPlanilha,
  planilhaNoModelo,
  sugerirMapa,
  type MapaColunas,
  type Planilha,
  MODELOS_CSV,
  modeloCsv,
  TIPOS_IMPORTACAO,
  type RelatorioImportacao,
  type TipoImportacao,
  type UnidadeDetalhe,
  linkDeAgendamento,
} from '@pente-fino/shared';
import { Botao, Campo, Marcador, Selecao } from '@pente-fino/ui';
import { Copy, Download, ExternalLink, FileUp } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chaves, chavesOperacao, useAcao, useUnidadesDetalhe } from '@/lib/consultas';
import { lerXlsx } from '@/lib/ler-xlsx';
import { Aviso } from '../aviso';
import { useApp } from '../contexto-app';
import { Estado, Ficha, Tabela, td, th } from '../pagina';
import { useVocabulario } from '@/lib/vocabulario';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível concluir.';

// ─── Link de agendamento ──────────────────────────────────────────────────

const LINK_DA_FALTA: Record<string, string> = {
  servico: '/servicos?aba=precos',
  profissional: '/equipe',
};

export function LinkAgendamento() {
  const v = useVocabulario();
  const unidades = useUnidadesDetalhe();
  const { papeis } = useApp();
  const ehDono = papeis.includes('dono');
  return (
    <Estado consulta={unidades}>
      {() => (
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="text-tinta-suave">
            O cliente escolhe serviço, {v.profissional.um} e horário sozinho, sem conversa. O
            horário entra na agenda e já cria a comanda. Só aparecem serviços com preço na unidade.
          </p>
          {unidades
            .data!.filter((u) => u.ativa)
            .map((u) => (
              <LinkUnidade key={u.id} u={u} podeEditar={ehDono} />
            ))}
        </div>
      )}
    </Estado>
  );
}

function LinkUnidade({ u, podeEditar }: { u: UnidadeDetalhe; podeEditar: boolean }) {
  const [slug, setSlug] = useState(u.slug ?? gerarSlug(u.nome));
  const [erro, setErro] = useState<string | null>(null);
  /** Ligar recusado (painel A7): o que falta, cada um com o link para cadastrar. */
  const [falta, setFalta] = useState<{ campo: string; mensagem: string }[]>([]);
  const [copiado, setCopiado] = useState(false);
  const salvar = useAcao(
    (corpo: object) => api(`unidades/${u.id}`, { metodo: 'PATCH', corpo }),
    [chaves.unidades],
  );
  const link =
    typeof window !== 'undefined' && u.slug
      ? linkDeAgendamento(window.location.origin, u.slug)
      : null;

  async function enviar(corpo: object) {
    setErro(null);
    setFalta([]);
    try {
      await salvar.mutateAsync(corpo);
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'link_incompleto') setFalta(e.campos);
      else setErro(mensagemDe(e));
    }
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4"
      aria-label={`Link de ${u.nome}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{u.nome}</h2>
        {u.agendamentoPublico ? (
          <Ficha tom="acao">Link ligado</Ficha>
        ) : (
          <Ficha tom="neutro">Link desligado</Ficha>
        )}
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {falta.length > 0 && (
        <Aviso tom="aviso">
          <p className="font-semibold">
            O link continua desligado: o cliente abriria a página e não teria como marcar.
          </p>
          <ul className="mt-1 list-disc pl-5">
            {falta.map((f) => (
              <li key={f.campo}>
                {f.mensagem}{' '}
                <Link
                  href={LINK_DA_FALTA[f.campo] ?? '/configuracoes'}
                  className="font-semibold underline"
                >
                  {f.campo === 'servico' ? 'Cadastrar preços' : 'Abrir a equipe'}
                </Link>
              </li>
            ))}
          </ul>
        </Aviso>
      )}
      {link && u.agendamentoPublico && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md bg-fundo px-3 py-2.5 font-denso text-base">
            {link}
          </code>
          <Botao
            variante="secundario"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2000);
              } catch {
                setErro('Não deu para copiar. Selecione o endereço e copie à mão.');
              }
            }}
          >
            <Copy aria-hidden className="size-4" /> {copiado ? 'Copiado' : 'Copiar'}
          </Botao>
          <a
            href={link}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
          >
            <ExternalLink aria-hidden className="size-4" /> Abrir
          </a>
        </div>
      )}
      {u.agendamentoPublico && (
        <p className="text-sm text-tinta-suave">
          {u.aparecerNoGoogle
            ? 'A página aparece nas buscas do Google (pode levar alguns dias para o Google encontrar).'
            : 'Fora do Google: só quem tem o link chega na página. Ligue "Aparecer no Google" para ser encontrado nas buscas.'}
        </p>
      )}
      {podeEditar && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Campo
              id={`slug-${u.id}`}
              rotulo="Endereço do link"
              dica="Letras minúsculas, números e hífen"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
          </div>
          <Botao
            variante="secundario"
            disabled={slug === u.slug}
            carregando={salvar.isPending}
            onClick={() => enviar({ slug })}
          >
            Salvar endereço
          </Botao>
          <Marcador
            id={`link-ativo-${u.id}`}
            rotulo="Link ligado"
            checked={u.agendamentoPublico}
            onChange={(e) =>
              enviar(
                e.target.checked
                  ? { slug: u.slug ?? slug, agendamentoPublico: true }
                  : { agendamentoPublico: false },
              )
            }
          />
          <Marcador
            id={`google-${u.id}`}
            rotulo="Aparecer no Google"
            checked={u.aparecerNoGoogle}
            disabled={!u.agendamentoPublico}
            onChange={(e) => enviar({ aparecerNoGoogle: e.target.checked })}
          />
        </div>
      )}
    </section>
  );
}

// ─── Importação ───────────────────────────────────────────────────────────

const NOME_TIPO: Record<TipoImportacao, string> = {
  clientes: 'Clientes',
  servicos: 'Serviços',
  precos: 'Preços',
  profissionais: 'Profissionais',
};

/** Linhas por envio: o arquivo grande vai em partes. */
const LOTE = 500;
const MAXIMO_LINHAS = 20_000;

interface ArquivoLido extends Planilha {
  nome: string;
}

async function lerArquivo(f: File): Promise<Planilha> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  return zip ? montarPlanilha(await lerXlsx(bytes)) : lerCsv(decodificarTexto(bytes));
}

export function ImportarPlanilha() {
  const [tipo, setTipo] = useState<TipoImportacao>('clientes');
  const [arquivo, setArquivo] = useState<ArquivoLido | null>(null);
  const [mapa, setMapa] = useState<MapaColunas>({});
  const [padroes, setPadroes] = useState<Record<string, string>>({});
  const [previa, setPrevia] = useState<RelatorioImportacao | null>(null);
  const [resultado, setResultado] = useState<RelatorioImportacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const unidades = useUnidadesDetalhe();
  const enviar = useAcao(
    async (d: { simular: boolean; linhas: Record<string, string>[]; primeiraLinha: number }) => {
      const total: RelatorioImportacao = { total: 0, validas: 0, gravadas: 0, erros: [] };
      for (let i = 0; i < d.linhas.length; i += LOTE) {
        try {
          const r = await api<RelatorioImportacao>(`importacao/${tipo}`, {
            corpo: { simular: d.simular, linhas: d.linhas.slice(i, i + LOTE) },
          });
          total.total += r.total;
          total.validas += r.validas;
          total.gravadas += r.gravadas;
          // A API conta a partir da linha 2; aqui, do lugar certo na planilha.
          const desloca = i + d.primeiraLinha - 2;
          total.erros.push(...r.erros.map((e) => ({ ...e, linha: e.linha + desloca })));
        } catch (e) {
          // Ao gravar, a parte sem nenhuma linha boa é recusada: as outras seguem.
          const semLinhaBoa = e instanceof ErroApi && e.campos.length > 0;
          if (d.simular || !semLinhaBoa) {
            if (total.gravadas > 0)
              throw new Error(
                `Parou no meio: ${total.gravadas} linhas já foram importadas. Escolha o arquivo de novo para continuar; as repetidas são puladas.`,
              );
            throw e;
          }
        }
      }
      return total;
    },
    [
      chaves.servicos,
      chaves.precos,
      chaves.profissionais,
      chaves.usuarios,
      chavesOperacao.clientes,
    ],
  );
  const modelo = MODELOS_CSV[tipo];
  const urlModelo = `data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${modeloCsv(tipo)}`)}`;
  const faltando = arquivo ? faltandoNoMapa(tipo, mapa, padroes) : [];

  function limpar() {
    setArquivo(null);
    setPrevia(null);
    setResultado(null);
    setErro(null);
  }

  const convertidas = (a: ArquivoLido, m: MapaColunas, p: Record<string, string>) => ({
    linhas: aplicarMapa(tipo, a.linhas, m, p),
    primeiraLinha: a.primeiraLinha,
  });

  async function conferir(a: ArquivoLido, m: MapaColunas, p: Record<string, string>) {
    setErro(null);
    try {
      setPrevia(await enviar.mutateAsync({ simular: true, ...convertidas(a, m, p) }));
    } catch (er) {
      setErro(er instanceof ErroApi ? mensagemDe(er) : 'Não foi possível conferir.');
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p className="text-tinta-suave">
        Serve a planilha de outro sistema: o Pente Fino reconhece as colunas e você confere antes de
        gravar. Nada é salvo até você confirmar.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <Selecao
            id="importar-tipo"
            rotulo="O que importar"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoImportacao);
              limpar();
            }}
            opcoes={TIPOS_IMPORTACAO.map((t) => ({ valor: t, rotulo: NOME_TIPO[t] }))}
          />
        </div>
        <a
          href={urlModelo}
          download={`modelo-${tipo}.csv`}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-borda bg-superficie-2 px-4 font-semibold hover:bg-superficie-3 focus-visible:outline-2 focus-visible:outline-foco"
        >
          <Download aria-hidden className="size-4" /> Baixar modelo
        </a>
      </div>
      <p className="text-sm text-tinta-suave">
        Se preferir montar do zero, use o modelo. {modelo.descricao}
      </p>
      <label
        htmlFor="importar-arquivo"
        className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-borda-forte bg-superficie p-4 text-center hover:border-modulo has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco"
      >
        <FileUp aria-hidden className="size-6 text-modulo-texto" />
        <span className="font-semibold">{arquivo ? arquivo.nome : 'Escolher planilha'}</span>
        <span className="text-sm text-tinta-suave">Excel (.xlsx) ou CSV, até 5 MB</span>
        <input
          id="importar-arquivo"
          type="file"
          accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            limpar();
            if (f.size > 5_000_000)
              return setErro('Arquivo grande demais (até 5 MB). Divida em partes.');
            if (/\.xls$/i.test(f.name))
              return setErro(
                'Este é o formato antigo do Excel (.xls). Abra no Excel, salve como .xlsx e tente de novo.',
              );
            let lida: Planilha;
            try {
              lida = await lerArquivo(f);
            } catch {
              return setErro('Não deu para ler este arquivo. Salve como .xlsx ou CSV.');
            }
            if (lida.linhas.length === 0)
              return setErro('O arquivo não tem linhas além do cabeçalho.');
            if (lida.linhas.length > MAXIMO_LINHAS)
              return setErro('São mais de 20 mil linhas. Divida em partes.');
            const a = { nome: f.name, ...lida };
            const m = sugerirMapa(tipo, lida.colunas);
            const ativas = (unidades.data ?? []).filter((u) => u.ativa);
            const p: Record<string, string> =
              tipo === 'profissionais' || tipo === 'precos'
                ? { unidade: ativas.length === 1 ? ativas[0]!.nome : '' }
                : {};
            setArquivo(a);
            setMapa(m);
            setPadroes(p);
            // No nosso modelo não há o que perguntar: vai direto para a prévia.
            if (planilhaNoModelo(tipo, lida.colunas)) await conferir(a, m, p);
          }}
        />
      </label>
      {arquivo && !previa && !resultado && (
        <section className="flex flex-col gap-4" aria-labelledby="titulo-colunas">
          <div>
            <h2 id="titulo-colunas" className="text-lg font-semibold">
              Confira as colunas
            </h2>
            <p className="text-sm text-tinta-suave">
              {arquivo.linhas.length} {arquivo.linhas.length === 1 ? 'linha' : 'linhas'} na
              planilha. Embaixo de cada escolha aparece o que está na primeira.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {CAMPOS_IMPORTACAO[tipo].map((c) => {
              const coluna = mapa[c.campo];
              const exemplo = coluna ? arquivo.linhas[0]![coluna] : null;
              return (
                <div key={c.campo} className="flex flex-col gap-2">
                  <Selecao
                    id={`coluna-${c.campo}`}
                    rotulo={c.obrigatorio ? c.rotulo : `${c.rotulo} (opcional)`}
                    value={coluna ?? ''}
                    onChange={(e) => setMapa({ ...mapa, [c.campo]: e.target.value || null })}
                    opcoes={[
                      { valor: '', rotulo: 'Não tem na planilha' },
                      ...arquivo.colunas.map((x) => ({
                        valor: x,
                        rotulo: x.replaceAll('_', ' '),
                      })),
                    ]}
                  />
                  {coluna && (
                    <p className="truncate text-sm text-tinta-suave">{exemplo || '(vazio)'}</p>
                  )}
                  {!coluna && c.valorPadrao && (
                    <Campo
                      id={`padrao-${c.campo}`}
                      rotulo={`${c.rotulo}, para todas as linhas`}
                      value={padroes[c.campo] ?? ''}
                      onChange={(e) => setPadroes({ ...padroes, [c.campo]: e.target.value })}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {faltando.length > 0 && (
            <p className="text-sm text-tinta-suave">
              Falta escolher: {faltando.map((c) => c.rotulo.toLowerCase()).join(', ')}.
            </p>
          )}
          <div className="flex gap-2">
            <Botao
              disabled={faltando.length > 0}
              carregando={enviar.isPending}
              onClick={() => void conferir(arquivo, mapa, padroes)}
            >
              Conferir linhas
            </Botao>
            <Botao variante="fantasma" onClick={limpar}>
              Cancelar
            </Botao>
          </div>
        </section>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {previa && !resultado && (
        <section className="flex flex-col gap-3" aria-label="Prévia da importação">
          <p className="font-denso text-lg tabular-nums">
            {previa.total} linhas ·{' '}
            <span className="text-acao-texto">{previa.validas} prontas</span> ·{' '}
            <span className={previa.erros.length ? 'text-perigo-texto' : ''}>
              {previa.erros.length} com problema
            </span>
          </p>
          <RelatorioErros erros={previa.erros} />
          <div className="flex flex-wrap gap-2">
            <Botao
              disabled={previa.validas === 0}
              carregando={enviar.isPending}
              onClick={async () => {
                setErro(null);
                try {
                  setResultado(
                    await enviar.mutateAsync({
                      simular: false,
                      ...convertidas(arquivo!, mapa, padroes),
                    }),
                  );
                } catch (er) {
                  setErro(
                    er instanceof Error && !(er instanceof ErroApi) ? er.message : mensagemDe(er),
                  );
                }
              }}
            >
              Importar {previa.validas} {previa.validas === 1 ? 'linha' : 'linhas'}
            </Botao>
            <Botao variante="secundario" onClick={() => setPrevia(null)}>
              Voltar às colunas
            </Botao>
            <Botao variante="fantasma" onClick={limpar}>
              Cancelar
            </Botao>
          </div>
        </section>
      )}
      {resultado && (
        <section className="flex flex-col gap-3">
          <Aviso tom="sucesso">
            {resultado.gravadas}{' '}
            {resultado.gravadas === 1 ? 'linha importada' : 'linhas importadas'}.
            {tipo === 'profissionais' ? ' Cada profissional recebeu o convite por e-mail.' : ''}
          </Aviso>
          <RelatorioErros erros={resultado.erros} />
          <Botao variante="secundario" className="self-start" onClick={limpar}>
            Importar outro arquivo
          </Botao>
        </section>
      )}
    </div>
  );
}

function RelatorioErros({ erros }: { erros: RelatorioImportacao['erros'] }) {
  if (erros.length === 0) return null;
  return (
    <Tabela rotulo="Linhas com problema" className="max-h-80 overflow-y-auto">
      <thead className="sticky top-0 bg-superficie-2">
        <tr>
          <th className={`${th} w-20 text-right`}>Linha</th>
          <th className={th}>Problema</th>
        </tr>
      </thead>
      <tbody>
        {erros.map((e, i) => (
          <tr key={`${e.linha}-${i}`} className="border-t border-borda">
            <td className={`${td} text-right font-denso tabular-nums`}>{e.linha}</td>
            <td className={td}>{e.mensagem}</td>
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}
