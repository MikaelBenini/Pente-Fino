'use client';

// Planos e preços (pedido do dono em 14/12/2026: "a tabela está confusa, quero tudo lá"): um bloco
// por produto, com o mensal e o anual lado a lado, e a edição no mesmo lugar da leitura. As outras
// tabelas aparecem só pelo que mudou.
import {
  formatarData,
  formatarMoeda,
  lerMoeda,
  NOME_PLANO,
  PLANOS,
  TABELA_ATUAL,
  tabelaPrecosPlanosSchema,
  type PrecoPlano,
  type TabelaPrecosPlanos,
  NOME_ADICIONAL_BOT,
} from '@pente-fino/shared';
import { Botao, Campo, cn, ModalConfirmacao } from '@pente-fino/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { renovarPrecosDoSite } from '@/app/admin/acoes';
import { ErroApi } from '@/lib/api';
import { errosPorCampo } from '@/lib/validacao';
import { Aviso } from '../aviso';
import { Estado, Ficha } from '../pagina';
import { adminApi } from './admin-api';
import { useTabelasAdmin } from './precos-admin';

type Tipo = keyof PrecoPlano;
const TIPOS: readonly Tipo[] = ['mensal', 'anualPorMes'];
const NOME_TIPO: Record<Tipo, string> = { mensal: 'mensal', anualPorMes: 'anual, por mês' };

interface Linha {
  /** Caminho do preço na tabela ("bot.numero"): o mesmo dos erros do esquema. */
  caminho: string;
  nome: string;
}
interface Grupo {
  id: string;
  nome: string;
  nota: string;
  linhas: readonly Linha[];
}

const dosPlanos = (raiz: string): Linha[] =>
  PLANOS.map((p) => ({ caminho: `${raiz}.${p}`, nome: NOME_PLANO[p] }));

const GRUPOS: readonly Grupo[] = [
  {
    id: 'bot',
    nome: 'Bot de WhatsApp',
    nota: 'Para qualquer negócio. Já marca sozinho com a Agenda.',
    linhas: [
      { caminho: 'bot.numero', nome: '1 número de WhatsApp' },
      { caminho: 'bot.numeroExtra', nome: 'Cada número a mais' },
      { caminho: 'bot.agenda', nome: 'Agenda, se contratar' },
    ],
  },
  {
    id: 'planos',
    nome: 'Barbearia, salão e unhas',
    nota: 'Os mesmos planos para os três.',
    linhas: dosPlanos('planos'),
  },
  {
    id: 'estetica',
    nome: 'Clínica de estética',
    nota: 'Os mesmos planos, com preço próprio.',
    linhas: dosPlanos('estetica'),
  },
  {
    id: 'tatuagem',
    nome: 'Tatuagem e piercing',
    nota: 'Os mesmos planos, com preço próprio.',
    linhas: dosPlanos('tatuagem'),
  },
  {
    id: 'adicionais',
    nome: 'Adicionais',
    nota: 'Somam ao plano, em qualquer sistema. O Instagram também vale para o bot; no bot, o número a mais é o de cima.',
    linhas: [
      { caminho: 'unidadeExtra', nome: 'Unidade extra, no Premium' },
      { caminho: 'automacoes', nome: `${NOME_ADICIONAL_BOT}, no Básico` },
      { caminho: 'instagram', nome: 'Instagram, por conta' },
      { caminho: 'numeroAdicional', nome: 'Número de WhatsApp a mais na unidade' },
    ],
  },
];
const LINHAS = GRUPOS.flatMap((g) => g.linhas.map((l) => ({ ...l, grupo: g.nome })));

const reais = (centavos: number) => (centavos / 100).toFixed(2).replace('.', ',');
const dataCurta = (d: string) => formatarData(`${d}T12:00:00Z`);

function precoEm(t: TabelaPrecosPlanos, caminho: string): PrecoPlano {
  let v: unknown = t;
  for (const parte of caminho.split('.')) v = (v as Record<string, unknown>)[parte];
  return v as PrecoPlano;
}

/** O que muda de uma tabela para outra, em frases ("Bot de WhatsApp, 1 número: de … para …"). */
function diferencas(antes: TabelaPrecosPlanos, depois: TabelaPrecosPlanos) {
  return LINHAS.flatMap((l) =>
    TIPOS.flatMap((tipo) => {
      const de = precoEm(antes, l.caminho)[tipo];
      const para = precoEm(depois, l.caminho)[tipo];
      return de === para
        ? []
        : [
            {
              chave: `${l.caminho}.${tipo}`,
              nome: `${l.grupo}, ${l.nome} (${NOME_TIPO[tipo]})`,
              de,
              para,
            },
          ];
    }),
  );
}

function ListaDeMudancas({ itens }: { itens: ReturnType<typeof diferencas> }) {
  return (
    <span className="flex flex-col gap-1 text-sm">
      {itens.map((m) => (
        <span key={m.chave} className="tabular-nums">
          {m.nome}: <s className="text-tinta-suave">{formatarMoeda(m.de)}</s>{' '}
          <strong>{formatarMoeda(m.para)}</strong>
        </span>
      ))}
    </span>
  );
}

const cabecalho = 'px-3 py-2 text-right text-sm font-medium text-tinta-suave';

/** Um produto: cada linha com o mensal, o anual por mês e o total do ano. */
function BlocoDePrecos({
  grupo,
  tabela,
  celula,
}: {
  grupo: Grupo;
  tabela: TabelaPrecosPlanos;
  /** Na edição, o campo no lugar do valor. */
  celula?: (linha: Linha, tipo: Tipo) => ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-lg border border-borda">
      <div className="px-3 pt-3">
        <h4 id={`precos-${grupo.id}`} className="font-semibold">
          {grupo.nome}
        </h4>
        <p className="text-sm text-tinta-suave">{grupo.nota}</p>
      </div>
      <table aria-labelledby={`precos-${grupo.id}`} className="mt-1 w-full">
        <thead>
          <tr className="border-b border-borda">
            <th scope="col" className={cn(cabecalho, 'text-left')}>
              <span className="sr-only">O que é</span>
            </th>
            <th scope="col" className={cabecalho}>
              Mensal
            </th>
            <th scope="col" className={cabecalho}>
              Anual, por mês
            </th>
            {!celula && (
              <th scope="col" className={cn(cabecalho, 'hidden sm:table-cell')}>
                Total do ano
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {grupo.linhas.map((l) => {
            const p = precoEm(tabela, l.caminho);
            return (
              <tr key={l.caminho} className="border-b border-borda last:border-b-0">
                <th scope="row" className="px-3 py-2.5 text-left font-normal">
                  {l.nome}
                </th>
                {TIPOS.map((tipo) => (
                  <td
                    key={tipo}
                    className={cn(
                      'px-3 text-right align-top tabular-nums whitespace-nowrap',
                      celula ? 'w-32 py-1.5' : 'py-2.5',
                      tipo === 'mensal' && !celula && 'font-semibold',
                    )}
                  >
                    {celula ? celula(l, tipo) : formatarMoeda(p[tipo])}
                  </td>
                ))}
                {!celula && (
                  <td className="hidden px-3 py-2.5 text-right align-top text-tinta-suave tabular-nums whitespace-nowrap sm:table-cell">
                    {formatarMoeda(p.anualPorMes * 12)}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const GRADE = 'grid items-start gap-4 xl:grid-cols-2';

export function PrecosAdmin({ historico }: { historico: ReactNode }) {
  const cliente = useQueryClient();
  const { consulta, vigente } = useTabelasAdmin();
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const atualizar = async () => {
    await cliente.invalidateQueries({ queryKey: ['admin', 'precos'] });
    await cliente.invalidateQueries({ queryKey: ['admin', 'auditoria'] });
  };
  async function desistir(desde: string) {
    setErro(null);
    try {
      await adminApi(`configuracoes/precos/${desde}`, { metodo: 'DELETE' });
      await renovarPrecosDoSite().catch(() => undefined);
      await atualizar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }
  return (
    <section
      aria-labelledby="titulo-precos"
      className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-prose flex-col gap-1">
          <h2 id="titulo-precos" className="text-lg font-semibold">
            Planos e preços
          </h2>
          <p className="text-sm text-tinta-suave">
            Preço novo vale para quem assina ou troca de plano a partir da data que você escolher.
            Quem já assinou continua pagando o que contratou.
          </p>
        </div>
        {!editando && consulta.data && (
          <Botao onClick={() => setEditando(true)}>Mudar preços</Botao>
        )}
      </div>
      <Estado consulta={consulta}>
        {() => {
          const { tabelas, hoje } = consulta.data!;
          const atual = vigente()!;
          const ultima = tabelas.at(-1)!;
          if (editando)
            return (
              <EditarPrecos
                base={ultima}
                hoje={hoje}
                futuras={tabelas.filter((t) => t.desde > hoje)}
                onFechar={() => setEditando(false)}
                onSalvo={async () => {
                  await atualizar();
                  setEditando(false);
                }}
              />
            );
          // Da mais nova para a mais antiga, cada uma comparada com a anterior.
          const mudancas = tabelas
            .map((t, i) => ({ t, antes: tabelas[i - 1] }))
            .filter((x) => x.antes)
            .reverse();
          const futuras = mudancas.filter((m) => m.t.desde > hoje);
          const passadas = mudancas.filter((m) => m.t.desde <= hoje);
          return (
            <>
              {erro && <Aviso tom="erro">{erro}</Aviso>}
              {futuras.map(({ t, antes }) => (
                <div
                  key={t.desde}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-borda-forte bg-superficie-2 p-3"
                >
                  <div className="flex flex-col gap-1.5">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      Muda em {dataCurta(t.desde)} <Ficha tom="aviso">Programada</Ficha>
                    </p>
                    <ListaDeMudancas itens={diferencas(antes!, t)} />
                  </div>
                  {t.desde !== TABELA_ATUAL.desde && (
                    <Botao variante="fantasma" onClick={() => void desistir(t.desde)}>
                      Desistir
                    </Botao>
                  )}
                </div>
              ))}
              <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                Preços de hoje
                <Ficha tom="acao">Em vigor desde {dataCurta(atual.desde)}</Ficha>
              </h3>
              <div className={GRADE}>
                {GRUPOS.map((g) => (
                  <BlocoDePrecos key={g.id} grupo={g} tabela={atual} />
                ))}
              </div>
              <details className="rounded-lg border border-borda p-3">
                <summary className="cursor-pointer font-semibold">Mudanças anteriores</summary>
                <div className="mt-3 flex flex-col gap-4">
                  {passadas.length === 0 && (
                    <p className="text-sm text-tinta-suave">
                      Nenhuma ainda. Estes são os preços do lançamento.
                    </p>
                  )}
                  {passadas.map(({ t, antes }) => (
                    <div key={t.desde} className="flex flex-col gap-1.5">
                      <p className="font-semibold">Desde {dataCurta(t.desde)}</p>
                      <ListaDeMudancas itens={diferencas(antes!, t)} />
                    </div>
                  ))}
                  {historico}
                </div>
              </details>
            </>
          );
        }}
      </Estado>
    </section>
  );
}

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? (e.campos[0]?.mensagem ?? e.message) : 'Não foi possível salvar.';

/** Os mesmos blocos com campos: o que mudou fica marcado com o preço de antes. */
function EditarPrecos({
  base,
  hoje,
  futuras,
  onFechar,
  onSalvo,
}: {
  base: TabelaPrecosPlanos;
  hoje: string;
  futuras: readonly TabelaPrecosPlanos[];
  onFechar: () => void;
  onSalvo: () => Promise<void>;
}) {
  const [desde, setDesde] = useState(base.desde > hoje ? base.desde : hoje);
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      LINHAS.flatMap((l) =>
        TIPOS.map((t) => [`${l.caminho}.${t}`, reais(precoEm(base, l.caminho)[t])]),
      ),
    ),
  );
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  const lidos = Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, lerMoeda(v)]));
  const corpo = structuredClone({ ...base, desde });
  for (const l of LINHAS)
    for (const t of TIPOS) precoEm(corpo, l.caminho)[t] = lidos[`${l.caminho}.${t}`] ?? 0;
  const doEsquema = errosPorCampo(tabelaPrecosPlanosSchema, corpo);
  const erroDaData = desde < hoje ? 'Escolha hoje ou uma data futura.' : doEsquema.desde;
  const erros: Record<string, string> = {};
  for (const [k, v] of Object.entries(lidos)) {
    const e = v === null ? 'Digite em reais, ex.: 79,90.' : doEsquema[k];
    if (e) erros[k] = e;
  }
  const comErro = LINHAS.flatMap((l) => TIPOS.map((t) => ({ l, t }))).find(
    ({ l, t }) => erros[`${l.caminho}.${t}`],
  );
  const primeiro =
    erroDaData ??
    (comErro
      ? `${comErro.l.grupo}, ${comErro.l.nome}: ${erros[`${comErro.l.caminho}.${comErro.t}`]}`
      : null);
  const mudancas = primeiro ? [] : diferencas(base, corpo);
  const depois = futuras.find((f) => f.desde > desde);

  async function salvar() {
    setEnviando(true);
    setErroEnvio(null);
    try {
      await adminApi('configuracoes/precos', { metodo: 'PUT', corpo });
      // Sem isto o site muda sozinho em até um minuto.
      await renovarPrecosDoSite().catch(() => undefined);
      setConfirmando(false);
      await onSalvo();
    } catch (e) {
      setErroEnvio(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  }

  const campo = (l: Linha & { grupo?: string }, t: Tipo, grupo: string) => {
    const k = `${l.caminho}.${t}`;
    const antes = precoEm(base, l.caminho)[t];
    const mudou = lidos[k] !== null && lidos[k] !== antes;
    return (
      <span className="flex flex-col items-end gap-0.5">
        <input
          id={`preco-${k.replaceAll('.', '-')}`}
          aria-label={`${grupo}, ${l.nome}, ${NOME_TIPO[t]} (R$)`}
          aria-invalid={!!erros[k]}
          aria-describedby={erros[k] || mudou ? `preco-${k.replaceAll('.', '-')}-nota` : undefined}
          inputMode="decimal"
          autoComplete="off"
          value={valores[k]}
          onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value }))}
          className={cn(
            'min-h-11 w-full min-w-20 rounded-md border bg-fundo px-2 text-right tabular-nums focus-visible:outline-2 focus-visible:outline-foco',
            erros[k] ? 'border-perigo' : mudou ? 'border-modulo' : 'border-borda',
          )}
        />
        {(erros[k] || mudou) && (
          <span
            id={`preco-${k.replaceAll('.', '-')}-nota`}
            className={cn(
              'text-right text-xs whitespace-normal',
              erros[k] ? 'text-perigo-texto' : 'text-tinta-suave',
            )}
          >
            {erros[k] ?? `antes ${reais(antes)}`}
          </span>
        )}
      </span>
    );
  };

  return (
    <>
      <form
        aria-label="Mudar preços"
        className="flex flex-col gap-4"
        onSubmit={(e) => e.preventDefault()}
      >
        <div className="w-52">
          <Campo
            id="preco-desde"
            rotulo="Vale a partir de"
            type="date"
            min={hoje}
            value={desde}
            erro={erroDaData}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <p className="text-sm text-tinta-suave">
          Valores em reais. Mude só o que precisar; o resto continua igual.
        </p>
        <div className={GRADE}>
          {GRUPOS.map((g) => (
            <BlocoDePrecos
              key={g.id}
              grupo={g}
              tabela={base}
              celula={(l, t) => campo(l, t, g.nome)}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Botao
            disabled={!!primeiro || mudancas.length === 0}
            onClick={() => setConfirmando(true)}
          >
            Revisar e salvar
          </Botao>
          <Botao variante="fantasma" onClick={onFechar}>
            Cancelar
          </Botao>
          <p className="text-sm text-tinta-suave" role="status">
            {primeiro ??
              (mudancas.length === 0
                ? 'Mude pelo menos um preço para salvar.'
                : mudancas.length === 1
                  ? '1 preço mudou.'
                  : `${mudancas.length} preços mudaram.`)}
          </p>
        </div>
      </form>
      {/* Fora do formulário: a confirmação tem o dela, e um dentro do outro não envia. */}
      <ModalConfirmacao
        aberto={confirmando}
        titulo="Salvar os preços novos?"
        textoConfirmar="Salvar preços"
        carregando={enviando}
        onCancelar={() => setConfirmando(false)}
        onConfirmar={() => void salvar()}
        descricao={
          <span className="flex flex-col gap-2">
            <span>
              Valem a partir de <strong>{dataCurta(desde)}</strong> para quem assinar ou trocar de
              plano. Quem já assinou continua pagando o que contratou.
            </span>
            <ListaDeMudancas itens={mudancas} />
            {depois && (
              <span>
                Em {dataCurta(depois.desde)} começa outra tabela já programada, que fica no lugar
                desta.
              </span>
            )}
            {erroEnvio && <span className="text-perigo-texto">{erroEnvio}</span>}
          </span>
        }
      />
    </>
  );
}
