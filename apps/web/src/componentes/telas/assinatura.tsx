'use client';

import {
  type Ciclo,
  nomeDoPlano,
  dataLocal,
  formatarData,
  formatarMoeda,
  formatarPercentualBp,
  OFERTA_LANCAMENTO,
  textoVagasOferta,
  NOME_SITUACAO_ASSINATURA,
  NOME_STATUS_FATURA,
  proximaCobrancaSemFatura,
  documentoValido,
  NOME_ADICIONAL_BOT,
  automacoesAParte,
  podeContratarAutomacoes,
  automacoesIncluidasNaLicenca,
  PLANOS_DA_LICENCA,
  valorDaCobranca,
  type Licenca,
  type FaturaDetalhe,
  type PlanoConta,
  type PreviaTrocaPlano,
  type TabelaPrecosPlanos,
  type SituacaoAssinatura,
  NOME_STATUS_NOTA_FISCAL,
} from '@pente-fino/shared';
import { Abas, Botao, Campo, cn, EstadoVazio, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, ExternalLink, Receipt, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chaveAssinatura, useAcao, useAssinatura } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { Estado, Ficha, Tabela, td, th } from '../pagina';
import { CampoDocumento } from '../campos';
import { CancelarAssinatura } from './cancelar-assinatura';

const TOM_SITUACAO: Record<SituacaoAssinatura, 'acao' | 'aviso' | 'neutro' | 'perigo'> = {
  teste: 'aviso',
  teste_vencido: 'perigo',
  ativa: 'acao',
  em_atraso: 'aviso',
  bloqueada: 'perigo',
  suspensa: 'perigo',
  cancelada: 'neutro',
};
const TOM_FATURA: Record<FaturaDetalhe['status'], 'acao' | 'aviso' | 'neutro' | 'perigo'> = {
  aberta: 'aviso',
  paga: 'acao',
  recusada: 'perigo',
  cancelada: 'neutro',
};
const NOME_FORMA: Record<NonNullable<FaturaDetalhe['forma']>, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  boleto: 'Boleto',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
};

const classeBotao =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-acao px-4 font-semibold text-sobre-acao hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco';

/**
 * Aba Assinatura (só o dono): no alto, plano, situação e o que falta pagar; embaixo, as alterações
 * do plano (trocar, Agenda, cancelar) separadas das faturas (pedido do dono em 14/12/2026).
 * Pagar abre a página do provedor; o retorno do pagamento chega pela cobrança automática.
 */
export function Assinatura() {
  const a = useAssinatura(true);
  const [aba, setAba] = useState('plano');
  return (
    <Estado consulta={a}>
      {() => {
        const d = a.data!;
        const { estado, pendente } = d;
        const marcadoPara = d.cancelamento.marcadoPara;
        const trocaDePlano = !marcadoPara && PLANOS_DA_LICENCA[d.licenca].length > 1;
        return (
          <div className="flex max-w-4xl flex-col gap-6">
            <section
              aria-labelledby="titulo-plano"
              className="grid gap-4 rounded-lg border border-borda bg-superficie p-5 md:grid-cols-3"
            >
              <div className="flex flex-col gap-1">
                <h2
                  id="titulo-plano"
                  className="text-xs font-semibold uppercase tracking-wider text-tinta-suave"
                >
                  Plano
                </h2>
                <p className="text-xl font-semibold">
                  {nomeDoPlano(d.plano, d.licenca)}{' '}
                  <span className="text-base font-normal text-tinta-suave">
                    · {d.ciclo === 'anual' ? 'anual' : 'mensal'}
                  </span>
                </p>
                {d.automacoes && automacoesAParte(d.plano) && (
                  <p className="text-sm text-tinta-suave">Com o {NOME_ADICIONAL_BOT}</p>
                )}
                {d.instagram.contas > 0 && (
                  <p className="text-sm text-tinta-suave">
                    {d.instagram.incluso
                      ? 'Instagram incluído no plano'
                      : `Com o Instagram (${d.instagram.contas} ${d.instagram.contas > 1 ? 'contas' : 'conta'})`}
                  </p>
                )}
                {d.numerosAdicionais.quantos > 0 && (
                  <p className="text-sm text-tinta-suave">
                    {d.numerosAdicionais.quantos === 1
                      ? 'Com 1 número de WhatsApp a mais'
                      : `Com ${d.numerosAdicionais.quantos} números de WhatsApp a mais`}{' '}
                    ({formatarMoeda(d.numerosAdicionais.precoCada)} cada por mês)
                  </p>
                )}
                <p className="font-denso tabular-nums text-tinta-suave">
                  {formatarMoeda(d.precoPorMes)} por mês
                  {d.unidades > 1 && ` · ${d.unidades} unidades`}
                </p>
                {d.cupom && (
                  <p className="text-sm text-acao-texto">
                    Cupom {d.cupom}: {formatarPercentualBp(d.descontoBp)} de desconto
                  </p>
                )}
              </div>
              <div className="flex flex-col items-start gap-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Situação
                </p>
                <Ficha tom={TOM_SITUACAO[estado.situacao]}>
                  {NOME_SITUACAO_ASSINATURA[estado.situacao]}
                </Ficha>
                {marcadoPara && (
                  <p className="text-sm text-tinta-suave">
                    Cancelada, com uso até {formatarData(`${marcadoPara}T12:00:00Z`)}.
                  </p>
                )}
                {estado.situacao === 'teste' && d.testeAte && (
                  <p className="text-sm text-tinta-suave">
                    {estado.mensagem} Até {formatarData(d.testeAte)}.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-tinta-suave">
                  Próxima cobrança
                </p>
                {pendente ? (
                  <p>
                    <span className="font-denso text-lg tabular-nums">
                      {formatarMoeda(pendente.valor)}
                    </span>{' '}
                    <span
                      className={
                        pendente.vencimento < dataLocal(new Date())
                          ? 'font-semibold text-perigo-texto'
                          : 'text-tinta-suave'
                      }
                    >
                      {pendente.vencimento < dataLocal(new Date()) ? 'venceu em' : 'vence'}{' '}
                      {formatarData(pendente.vencimento)}
                    </span>
                  </p>
                ) : (
                  <ProximaSemFatura
                    r={
                      marcadoPara || estado.situacao === 'cancelada'
                        ? { titulo: 'Nenhuma', detalhe: 'A assinatura foi cancelada.' }
                        : proximaCobrancaSemFatura({
                            situacao: estado.situacao,
                            diasRestantesTeste: estado.diasRestantesTeste,
                            faturas: d.faturas,
                            valor: d.precoPorMes * (d.ciclo === 'anual' ? 12 : 1),
                            cobrancaAutomatica: d.cobrancaAutomatica,
                          })
                    }
                  />
                )}
              </div>
            </section>

            {estado.situacao !== 'ativa' && estado.situacao !== 'teste' && (
              <Aviso tom={estado.somenteLeitura ? 'erro' : 'aviso'}>{estado.mensagem}</Aviso>
            )}

            {pendente?.status === 'recusada' && (
              <section
                aria-labelledby="titulo-recusada"
                className="flex flex-col gap-3 rounded-lg border border-perigo-texto/50 bg-superficie p-5"
              >
                <h2 id="titulo-recusada" className="flex items-center gap-2 text-lg font-semibold">
                  <CreditCard aria-hidden className="size-5 text-perigo-texto" />
                  Pagamento recusado
                </h2>
                <p>{pendente.motivoRecusa}</p>
                <p className="text-sm text-tinta-suave">
                  Fatura de {formatarMoeda(pendente.valor)}, vencida em{' '}
                  {formatarData(pendente.vencimento)}. Pague por Pix ou boleto, ou use outro cartão,
                  na página de pagamento.
                </p>
                <AcaoPagar
                  f={pendente}
                  rotulo="Pagar ou trocar o cartão"
                  semLink={
                    d.cobrancaAutomatica
                      ? undefined
                      : 'Assine abaixo para pagar por Pix, boleto ou cartão.'
                  }
                />
              </section>
            )}
            {pendente?.status === 'aberta' && (
              <AcaoPagar f={pendente} rotulo={`Pagar ${formatarMoeda(pendente.valor)}`} />
            )}
            {!d.cobrancaAutomatica && estado.situacao !== 'ativa' && (
              <Assinar
                planoAtual={d.plano}
                cicloAtual={d.ciclo}
                unidades={d.unidades}
                tabela={d.tabelaPrecos}
                descontoBp={d.descontoBp}
                automacoesAtual={d.automacoes}
                licenca={d.licenca}
                agenda={!!d.agenda?.contratada && !d.agenda.cortesia}
                instagramContas={d.instagram.contas}
                numerosAdicionais={d.numerosAdicionais.quantos}
              />
            )}
            {d.cobrancaAutomatica && pendente && <ConferirPagamento />}

            <Abas
              rotulo="Assinatura"
              atual={aba}
              onTrocar={setAba}
              abas={[
                {
                  id: 'plano',
                  rotulo: 'Plano e alterações',
                  conteudo: (
                    <div className="flex flex-col gap-6">
                      {/* Licença Atendimento: um plano só, nada para trocar (ADR 0015). */}
                      {trocaDePlano && (
                        <MudarPlano
                          atual={d.plano}
                          automacoesAtual={d.automacoes}
                          licenca={d.licenca}
                          ciclo={d.ciclo ?? 'mensal'}
                          tabela={d.tabelaPrecos}
                          tabelaContratada={d.tabelaContratada ?? d.tabelaPrecos}
                        />
                      )}
                      {!marcadoPara && d.agenda && (
                        <AgendaAdicional
                          agenda={d.agenda}
                          preco={formatarMoeda(
                            (d.tabelaContratada ?? d.tabelaPrecos).bot.agenda[
                              d.ciclo === 'anual' ? 'anualPorMes' : 'mensal'
                            ],
                          )}
                        />
                      )}
                      <CancelarAssinatura
                        c={d.cancelamento}
                        nomePlano={nomeDoPlano(d.plano, d.licenca)}
                      />
                      {!trocaDePlano && !d.agenda && !marcadoPara && !d.cancelamento.plano.pode && (
                        <p className="text-tinta-suave">{d.cancelamento.plano.motivo}</p>
                      )}
                    </div>
                  ),
                },
                { id: 'faturas', rotulo: 'Faturas', conteudo: <Faturas faturas={d.faturas} /> },
              ]}
            />
          </div>
        );
      }}
    </Estado>
  );
}

function Faturas({ faturas }: { faturas: FaturaDetalhe[] }) {
  // A coluna da nota só aparece quando já há nota: sem emissão, a tela fica igual.
  const comNota = faturas.some((f) => f.notaFiscal !== null);
  if (faturas.length === 0)
    return (
      <EstadoVazio
        icone={Receipt}
        titulo="Nenhuma fatura ainda"
        texto="As faturas da assinatura aparecem aqui, com o que foi pago e o que está em aberto."
      />
    );
  return (
    <Tabela rotulo="Faturas da assinatura">
      <thead className="bg-superficie-2">
        <tr>
          <th className={th}>Vencimento</th>
          <th className={th}>Período</th>
          <th className={`${th} text-right`}>Valor</th>
          <th className={th}>Situação</th>
          <th className={th}>Pagamento</th>
          {comNota && <th className={th}>Nota fiscal</th>}
        </tr>
      </thead>
      <tbody>
        {faturas.map((f) => (
          <tr key={f.id} className="border-t border-borda">
            <td className={`${td} font-denso tabular-nums`}>{formatarData(f.vencimento)}</td>
            <td className={`${td} text-sm text-tinta-suave`}>
              {formatarData(f.periodoInicio)} a {formatarData(f.periodoFim)}
            </td>
            <td className={`${td} text-right font-denso tabular-nums`}>{formatarMoeda(f.valor)}</td>
            <td className={td}>
              <Ficha tom={TOM_FATURA[f.status]}>{NOME_STATUS_FATURA[f.status]}</Ficha>
              {f.status === 'recusada' && f.motivoRecusa && (
                <span className="mt-1 block text-xs text-perigo-texto">{f.motivoRecusa}</span>
              )}
            </td>
            <td className={`${td} text-sm`}>
              {f.status === 'paga' && f.pagaEm ? (
                `${f.forma ? NOME_FORMA[f.forma] : 'Pago'} em ${formatarData(f.pagaEm)}`
              ) : f.linkPagamento && (f.status === 'aberta' || f.status === 'recusada') ? (
                <a
                  href={f.linkPagamento}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-acao-texto underline"
                >
                  Pagar
                </a>
              ) : (
                '—'
              )}
            </td>
            {comNota && (
              <td className={`${td} text-sm`}>
                <NotaDaFaturaNaTela f={f} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

function AcaoPagar({
  f,
  rotulo,
  semLink = 'O link de pagamento ainda não foi gerado. Fale com o suporte do Pente Fino.',
}: {
  f: FaturaDetalhe;
  rotulo: string;
  semLink?: string;
}) {
  if (!f.linkPagamento) return <p className="text-sm text-tinta-suave">{semLink}</p>;
  return (
    <a
      href={f.linkPagamento}
      target="_blank"
      rel="noopener noreferrer"
      className={`${classeBotao} self-start`}
    >
      {rotulo} <ExternalLink aria-hidden className="size-4" />
    </a>
  );
}

/** Painel M10: sem fatura em aberto, a data, o valor e a forma (ou os dias de teste). */
function ProximaSemFatura({ r }: { r: { titulo: string; detalhe: string | null } }) {
  return (
    <div>
      <p className="font-denso text-lg tabular-nums">{r.titulo}</p>
      {r.detalhe && <p className="text-sm text-tinta-suave">{r.detalhe}</p>}
    </div>
  );
}

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.';

/** Nota fiscal da mensalidade: baixar quando emitida; a situação enquanto não sai. */
function NotaDaFaturaNaTela({ f }: { f: FaturaDetalhe }) {
  const n = f.notaFiscal;
  if (!n) return <span className="text-tinta-suave">—</span>;
  if (n.status === 'emitida' && n.pdfUrl)
    return (
      <a
        href={n.pdfUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1 font-semibold text-acao-texto underline"
      >
        Baixar{n.numero ? ` nº ${n.numero}` : ''}
        <ExternalLink aria-hidden className="size-4" />
      </a>
    );
  // Erro: a barbearia não precisa fazer nada; o Pente Fino resolve com o Asaas.
  if (n.status === 'erro') return <span className="text-tinta-suave">Em emissão</span>;
  return <span className="text-tinta-suave">{NOME_STATUS_NOTA_FISCAL[n.status]}</span>;
}

/**
 * Assinar pela cobrança automática: plano, ciclo e CPF ou CNPJ de quem paga. A página de
 * pagamento (Pix, boleto ou cartão) abre numa aba nova; ao voltar, "Já paguei, conferir".
 */
function Assinar({
  planoAtual,
  cicloAtual,
  unidades,
  tabela,
  descontoBp,
  automacoesAtual,
  licenca,
  agenda = false,
  instagramContas = 0,
  numerosAdicionais = 0,
}: {
  planoAtual: FaturaDetalhe['plano'];
  cicloAtual: FaturaDetalhe['ciclo'];
  unidades: number;
  tabela: TabelaPrecosPlanos;
  descontoBp: number;
  automacoesAtual: boolean;
  licenca: Licenca;
  /** Bot de WhatsApp: Agenda adicional cobrada (ADR 0021). */
  agenda?: boolean;
  /** Contas do Instagram conectadas (ADR 0026). */
  instagramContas?: number;
  /** Números de WhatsApp a mais nas unidades (ADR 0042). */
  numerosAdicionais?: number;
}) {
  const [plano, setPlano] = useState(planoAtual);
  const [comAutomacoes, setComAutomacoes] = useState(automacoesAtual);
  const incluidas = automacoesIncluidasNaLicenca(licenca);
  const automacoes = !incluidas && comAutomacoes && podeContratarAutomacoes(plano, automacoesAtual);
  const [ciclo, setCiclo] = useState(cicloAtual);
  const [documento, setDocumento] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  // Cupom digitado aqui (quem se cadastrou sem); o da conta já vem em descontoBp.
  const [codigo, setCodigo] = useState('');
  const [cupom, setCupom] = useState<{ codigo: string; descontoBp: number } | null>(null);
  const [erroCupom, setErroCupom] = useState<string | null>(null);
  const oferta = useQuery({
    queryKey: ['cupom', OFERTA_LANCAMENTO.codigo],
    queryFn: () => api<{ restantes: number | null }>(`publico/cupom/${OFERTA_LANCAMENTO.codigo}`),
    enabled: descontoBp === 0,
    retry: false,
    staleTime: 300_000,
  });
  async function aplicarCupom(texto = codigo) {
    setErroCupom(null);
    setCupom(null);
    if (!texto.trim()) return;
    try {
      setCupom(
        await api<{ codigo: string; descontoBp: number }>(
          `publico/cupom/${encodeURIComponent(texto.trim())}`,
        ),
      );
    } catch (e) {
      setErroCupom(mensagemDe(e));
    }
  }
  const descontoEfetivo = cupom?.descontoBp ?? descontoBp;
  const assinar = useAcao(
    (corpo: object) => api<{ linkPagamento: string | null }>('conta/assinatura', { corpo }),
    [chaveAssinatura],
  );
  const docOk = documentoValido(documento);
  const valor = valorDaCobranca(
    plano,
    ciclo,
    unidades,
    tabela,
    descontoEfetivo,
    automacoes,
    licenca,
    agenda,
    instagramContas,
    numerosAdicionais,
  );
  // Auditoria de 06/12/2026: a oferta de 30% mostrava só o preço cheio. O total com o desconto
  // aparece junto da oferta e, com cupom, o cheio riscado ao lado do que será cobrado.
  const semDesconto = valorDaCobranca(
    plano,
    ciclo,
    unidades,
    tabela,
    0,
    automacoes,
    licenca,
    agenda,
    instagramContas,
    numerosAdicionais,
  );
  const comOferta = valorDaCobranca(
    plano,
    ciclo,
    unidades,
    tabela,
    OFERTA_LANCAMENTO.descontoBp,
    automacoes,
    licenca,
    agenda,
    instagramContas,
    numerosAdicionais,
  );
  const porPeriodo = `${ciclo === 'anual' ? 'por ano' : 'por mês'}${unidades > 1 ? ` (${unidades} unidades)` : ''}`;
  // Plano Agenda: o cupom só vale com as Automações juntas.
  const cupomParado = plano === 'agenda' && !automacoes && !incluidas && descontoEfetivo > 0;
  return (
    <section
      aria-labelledby="titulo-assinar"
      className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-5"
    >
      <div>
        <h2 id="titulo-assinar" className="text-lg font-semibold">
          Assinar o Pente Fino
        </h2>
        <p className="text-sm text-tinta-suave">
          Pague por Pix, boleto ou cartão na página de pagamento. Nada do que você lançou se perde.
        </p>
      </div>
      {link ? (
        <div className="flex flex-col gap-3">
          <Aviso tom="sucesso">
            Assinatura criada. Pague na página que abriu; depois volte aqui e toque em “Já paguei,
            conferir”.
          </Aviso>
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className={`${classeBotao} self-start`}
          >
            Abrir a página de pagamento <ExternalLink aria-hidden className="size-4" />
          </a>
        </div>
      ) : (
        <form
          method="post"
          noValidate
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setErro(null);
            if (!docOk) return setErro('Confira o CPF ou CNPJ.');
            try {
              const r = await assinar.mutateAsync({
                plano,
                ciclo,
                automacoes,
                documento,
                ...(cupom && !cupomParado ? { cupom: cupom.codigo } : {}),
              });
              setLink(r.linkPagamento);
              if (r.linkPagamento) window.open(r.linkPagamento, '_blank', 'noopener');
            } catch (er) {
              setErro(mensagemDe(er));
            }
          }}
        >
          {erro && (
            <div className="sm:col-span-3">
              <Aviso tom="erro">{erro}</Aviso>
            </div>
          )}
          <Selecao
            id="assinar-plano"
            rotulo="Plano"
            value={plano}
            onChange={(e) => setPlano(e.target.value as typeof plano)}
            opcoes={PLANOS_DA_LICENCA[licenca].map((p) => ({
              valor: p,
              rotulo: nomeDoPlano(p, licenca),
            }))}
          />
          <Selecao
            id="assinar-ciclo"
            rotulo="Cobrança"
            value={ciclo}
            onChange={(e) => setCiclo(e.target.value as typeof ciclo)}
            opcoes={[
              { valor: 'mensal', rotulo: 'Mensal' },
              { valor: 'anual', rotulo: 'Anual (mais barato)' },
            ]}
          />
          {!incluidas && podeContratarAutomacoes(plano, automacoesAtual) && (
            <CaixaAutomacoes
              id="assinar-automacoes"
              marcada={comAutomacoes}
              onMudar={setComAutomacoes}
              preco={tabela.automacoes[ciclo === 'anual' ? 'anualPorMes' : 'mensal']}
              className="sm:col-span-3"
            />
          )}
          <CampoDocumento
            id="assinar-documento"
            rotulo="CPF ou CNPJ de quem paga"
            valor={documento}
            onValor={setDocumento}
          />
          {descontoBp === 0 && (
            <div className="flex flex-col gap-2 sm:col-span-3">
              {!cupom && oferta.data && (
                <Aviso tom="info">
                  Oferta de lançamento: 30% de desconto em toda mensalidade, para sempre (enquanto a
                  assinatura estiver ativa), para quem assinar até{' '}
                  {formatarData(`${OFERTA_LANCAMENTO.ate}T12:00:00Z`)}. Neste plano:{' '}
                  <strong>
                    {formatarMoeda(comOferta)} {porPeriodo}
                  </strong>{' '}
                  em vez de {formatarMoeda(semDesconto)}.{' '}
                  {textoVagasOferta(oferta.data.restantes)
                    ? `${textoVagasOferta(oferta.data.restantes)}. `
                    : ''}
                  <button
                    type="button"
                    className="font-semibold underline underline-offset-4"
                    onClick={() => {
                      setCodigo(OFERTA_LANCAMENTO.codigo);
                      void aplicarCupom(OFERTA_LANCAMENTO.codigo);
                    }}
                  >
                    Usar o desconto
                  </button>
                </Aviso>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1">
                  <Campo
                    id="assinar-cupom"
                    rotulo="Cupom (opcional)"
                    autoComplete="off"
                    value={codigo}
                    onChange={(e) => {
                      setCodigo(e.target.value.toUpperCase());
                      setCupom(null);
                    }}
                    erro={erroCupom ?? undefined}
                  />
                </div>
                <Botao type="button" variante="secundario" onClick={() => void aplicarCupom()}>
                  Aplicar
                </Botao>
              </div>
              {cupom && (
                <p role="status" className="text-sm text-acao-texto">
                  Cupom {cupom.codigo}: {formatarPercentualBp(cupom.descontoBp)} de desconto em toda
                  cobrança.
                </p>
              )}
            </div>
          )}
          {cupomParado && (
            <p className="text-sm text-tinta-suave sm:col-span-3">
              O cupom não vale no plano Agenda.
            </p>
          )}
          <p className="font-denso text-lg tabular-nums sm:col-span-2">
            {valor < semDesconto && (
              <>
                <s className="text-tinta-suave" aria-label={`De ${formatarMoeda(semDesconto)}`}>
                  {formatarMoeda(semDesconto)}
                </s>{' '}
              </>
            )}
            {formatarMoeda(valor)}{' '}
            <span className="font-sans text-base text-tinta-suave">
              {ciclo === 'anual' ? 'por ano' : 'por mês'}
              {unidades > 1 && ` · ${unidades} unidades`}
            </span>
          </p>
          <Botao type="submit" carregando={assinar.isPending} className="sm:justify-self-end">
            Assinar e pagar
          </Botao>
        </form>
      )}
    </section>
  );
}

/** Voltou da página de pagamento: confere no Asaas sem esperar o aviso automático. */
function ConferirPagamento() {
  const [erro, setErro] = useState<string | null>(null);
  const conferir = useAcao(
    () => api('conta/assinatura/conferir', { corpo: {} }),
    [chaveAssinatura],
  );
  return (
    <div className="flex flex-col gap-2">
      <Botao
        variante="secundario"
        className="self-start"
        carregando={conferir.isPending}
        onClick={async () => {
          setErro(null);
          try {
            await conferir.mutateAsync(undefined);
          } catch (e) {
            setErro(mensagemDe(e));
          }
        }}
      >
        <RefreshCw aria-hidden className="size-4" /> Já paguei, conferir
      </Botao>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/**
 * Bot de WhatsApp (ADR 0021): a Agenda é adicional. Contratar põe Agenda e Hoje no menu, o
 * "Agendar" no bot e o link de agendamento; cancelar tira tudo (os horários marcados ficam).
 */
function AgendaAdicional({
  agenda,
  preco,
}: {
  agenda: { contratada: boolean; cortesia: boolean };
  preco: string;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudar = useAcao(
    (contratar: boolean) => api('conta/assinatura/agenda', { metodo: 'PUT', corpo: { contratar } }),
    [chaveAssinatura, ['auth', 'eu']],
  );
  async function aplicar(contratar: boolean) {
    setConfirmar(false);
    setErro(null);
    try {
      await mudar.mutateAsync(contratar);
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível mudar agora. Tente de novo.');
    }
  }
  return (
    <section
      aria-labelledby="titulo-agenda-adicional"
      className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-5"
    >
      <h2 id="titulo-agenda-adicional" className="text-xl font-semibold">
        Agenda
      </h2>
      {agenda.contratada ? (
        <p className="text-tinta-suave">
          {agenda.cortesia
            ? 'A Agenda está incluída no seu plano, sem custo a mais.'
            : `A Agenda está contratada: ${preco} por mês a mais.`}{' '}
          Seus clientes marcam pelo link e pela conversa do WhatsApp.
        </p>
      ) : (
        <p className="text-tinta-suave">
          Quer que os clientes marquem horário? Com a Agenda, eles marcam pelo link e pela conversa
          do WhatsApp, recebem lembrete e remarcam sozinhos. {preco} por mês a mais.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {agenda.contratada ? (
          <Botao
            variante="secundario"
            onClick={() => setConfirmar(true)}
            carregando={mudar.isPending}
          >
            Cancelar a Agenda
          </Botao>
        ) : (
          <Botao onClick={() => aplicar(true)} carregando={mudar.isPending}>
            Contratar a Agenda por {preco}/mês
          </Botao>
        )}
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ModalConfirmacao
        aberto={confirmar}
        titulo="Cancelar a Agenda?"
        descricao={
          agenda.cortesia
            ? 'A Agenda era cortesia: se cancelar e quiser de volta, ela passa a ser cobrada. A agenda, o link e o "Agendar" do bot saem; os horários já marcados continuam guardados.'
            : 'A agenda, o link e o "Agendar" do bot saem; os horários já marcados continuam guardados.'
        }
        textoConfirmar="Cancelar a Agenda"
        tom="perigo"
        carregando={mudar.isPending}
        onConfirmar={() => aplicar(false)}
        onCancelar={() => setConfirmar(false)}
      />
    </section>
  );
}

/**
 * Mudar de plano (o dono, sem falar com o suporte): subir vale na hora; descer mostra antes o
 * que impede (limites) e o que deixa de usar, e pede confirmação.
 */
function MudarPlano({
  atual,
  automacoesAtual,
  licenca,
  ciclo,
  tabela,
  tabelaContratada,
}: {
  atual: PlanoConta;
  automacoesAtual: boolean;
  licenca: Licenca;
  ciclo: Ciclo;
  tabela: TabelaPrecosPlanos;
  tabelaContratada: TabelaPrecosPlanos;
}) {
  // Agenda e Básico: o mesmo plano aparece para ligar ou desligar as Automações.
  const incluidas = automacoesIncluidasNaLicenca(licenca);
  const opcoes = PLANOS_DA_LICENCA[licenca].filter(
    (p) => p !== atual || (!incluidas && podeContratarAutomacoes(p, automacoesAtual)),
  );
  const [para, setPara] = useState<PlanoConta>(opcoes.find((p) => p !== atual) ?? opcoes[0]!);
  const [comAutomacoes, setComAutomacoes] = useState(automacoesAtual);
  const automacoes = !incluidas && comAutomacoes && podeContratarAutomacoes(para, automacoesAtual);
  const igual = para === atual && automacoes === (automacoesAtual && automacoesAParte(atual));
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const previa = useQuery({
    queryKey: [...chaveAssinatura, 'previa', para, automacoes],
    queryFn: () =>
      api<PreviaTrocaPlano>(`conta/plano/previa?plano=${para}&automacoes=${automacoes}`),
  });
  const trocar = useAcao(
    (d: { plano: PlanoConta; automacoes: boolean }) =>
      api<PreviaTrocaPlano>('conta/plano', { metodo: 'PUT', corpo: d }),
    [chaveAssinatura],
  );
  const p = previa.data;
  const nomeNovo = `${nomeDoPlano(para, licenca)}${automacoes ? ` com o ${NOME_ADICIONAL_BOT}` : ''}`;

  async function aplicar() {
    setConfirmar(false);
    setErro(null);
    try {
      await trocar.mutateAsync({ plano: para, automacoes });
      setFeito(`Pronto: a conta está no plano ${nomeNovo}.`);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  return (
    <section
      aria-labelledby="titulo-mudar-plano"
      className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-5"
    >
      <div>
        <h2 id="titulo-mudar-plano" className="text-lg font-semibold">
          Mudar de plano
        </h2>
        <p className="text-sm text-tinta-suave">
          Vale na hora. Com a cobrança automática, as cobranças em aberto e as próximas já vêm com o
          valor novo. Nada do que foi lançado se perde.
        </p>
      </div>
      {feito && <Aviso tom="sucesso">{feito}</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <div role="radiogroup" aria-label="Plano novo" className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={para === o}
            onClick={() => {
              setPara(o);
              setFeito(null);
              setErro(null);
            }}
            className={cn(
              'min-h-11 rounded-md border px-4 font-semibold focus-visible:outline-2 focus-visible:outline-foco',
              para === o
                ? 'border-modulo bg-modulo text-sobre-modulo'
                : 'border-borda hover:border-borda-forte',
            )}
          >
            {o === atual ? `${nomeDoPlano(o, licenca)} (atual)` : nomeDoPlano(o, licenca)}
          </button>
        ))}
      </div>
      {!incluidas && podeContratarAutomacoes(para, automacoesAtual) && (
        <CaixaAutomacoes
          id="mudar-automacoes"
          marcada={comAutomacoes}
          // Quem já tem e fica no plano paga o que contratou; trocar de plano é contrato novo.
          preco={
            (automacoesAtual && para === atual ? tabelaContratada : tabela).automacoes[
              ciclo === 'anual' ? 'anualPorMes' : 'mensal'
            ]
          }
          onMudar={(v) => {
            setComAutomacoes(v);
            setFeito(null);
          }}
        />
      )}
      {/* Relatório de produção (30/11/2026): a troca para o Premium ficava sem nada na tela; agora
          diz que está calculando ou por que não deu. */}
      {!igual && previa.isPending && (
        <p role="status" className="text-sm text-tinta-suave">
          Calculando o preço do {nomeDoPlano(para, licenca)}…
        </p>
      )}
      {!igual && previa.isError && (
        <Aviso tom="erro">
          Não foi possível calcular o preço do {nomeDoPlano(para, licenca)}:{' '}
          {mensagemDe(previa.error)}{' '}
          <button
            type="button"
            onClick={() => void previa.refetch()}
            className="font-semibold underline underline-offset-4"
          >
            Tentar de novo
          </button>
        </Aviso>
      )}
      {p && p.para === para && !igual && (
        <div className="flex flex-col gap-3">
          <p className="font-denso text-lg tabular-nums">
            {formatarMoeda(p.valorAtual)} → <strong>{formatarMoeda(p.valorNovo)}</strong>{' '}
            <span className="font-sans text-base text-tinta-suave">por mês</span>
          </p>
          {p.bloqueios.length > 0 && (
            <Aviso tom="erro">
              <span className="font-semibold">Antes de mudar:</span>
              <ul className="mt-1 list-disc pl-5" aria-label="O que impede a troca">
                {p.bloqueios.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </Aviso>
          )}
          {p.perdas.length > 0 && (
            <div>
              <p className="text-sm font-medium">Deixa de usar:</p>
              <ul
                className="list-disc pl-5 text-sm text-tinta-suave"
                aria-label="O que deixa de usar"
              >
                {p.perdas.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          <Botao
            className="self-start"
            variante={p.sobe ? 'acao' : 'secundario'}
            disabled={p.bloqueios.length > 0}
            carregando={trocar.isPending}
            onClick={() => (p.sobe ? aplicar() : setConfirmar(true))}
          >
            {para === atual
              ? automacoes
                ? `Ligar o ${NOME_ADICIONAL_BOT}`
                : `Desligar o ${NOME_ADICIONAL_BOT}`
              : `Mudar para o ${nomeNovo}`}
          </Botao>
        </div>
      )}
      <ModalConfirmacao
        aberto={confirmar}
        titulo={para === atual ? `Desligar o ${NOME_ADICIONAL_BOT}?` : `Mudar para o ${nomeNovo}?`}
        descricao={`A conta deixa de usar ${p?.perdas.length ?? 0} ${p?.perdas.length === 1 ? 'recurso' : 'recursos'} agora mesmo. O que já foi lançado continua guardado e volta quando subir de plano.`}
        textoConfirmar={para === atual ? 'Desligar' : `Mudar para o ${nomeNovo}`}
        carregando={trocar.isPending}
        onConfirmar={aplicar}
        onCancelar={() => setConfirmar(false)}
      />
    </section>
  );
}

/**
 * Automações à parte (Agenda e Básico): o bot que responde e marca pela conversa, a lista de
 * espera, a pesquisa depois do atendimento, o retorno de quem sumiu e o aniversário.
 */
function CaixaAutomacoes({
  id,
  marcada,
  onMudar,
  preco,
  className,
}: {
  id: string;
  marcada: boolean;
  onMudar: (v: boolean) => void;
  preco: number;
  className?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-md border border-borda p-3 hover:border-borda-forte',
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={marcada}
        onChange={(e) => onMudar(e.target.checked)}
        className="mt-1 size-4 accent-modulo"
      />
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">
          {NOME_ADICIONAL_BOT}, mais {formatarMoeda(preco)} por mês
        </span>
        <span className="text-sm text-tinta-suave">
          Responde no WhatsApp e marca pela conversa, com a lista de espera, a pesquisa depois do
          atendimento, o convite de retorno de quem sumiu e a mensagem de aniversário.
        </span>
      </span>
    </label>
  );
}
