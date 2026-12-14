'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  cadastroContaSchema,
  CICLOS,
  type Ciclo,
  DIAS_TESTE,
  formatarMoeda,
  NOME_PLANO,
  nomeDoPlano,
  textoLimitesDoPlano,
  LICENCAS_A_VENDA,
  NOME_PRODUTO,
  licencaDoProduto,
  PRODUTOS,
  type Produto,
  produtoDaConta,
  PLANOS_DA_LICENCA,
  SEGMENTOS_DA_LICENCA,
  automacoesIncluidasNaLicenca,
  segmentoPadraoDaLicenca,
  automacoesAParte,
  podeContratarAutomacoes,
  DIAS_TESTE_INDICADA,
  type PlanoConta,
  aplicarDesconto,
  descontoQueVale,
  formatarPercentualBp,
  OFERTA_LANCAMENTO,
  precoPorMes,
  textoEconomiaAnual,
  valorDaCobranca,
  type CadastroContaEntrada,
  NOME_ADICIONAL_BOT,
} from '@pente-fino/shared';
import { Botao, Campo, cn, Selecao } from '@pente-fino/ui';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { api, cupomRecusado, ErroApi } from '@/lib/api';
import { useTabelaPrecos } from '@/lib/consultas';
import { lerOrigem } from '@/lib/origem';
import { conversaDoChat } from '@/componentes/site/chat-site';
import { aplicarErroDaApi } from '@/lib/formularios';
import { useHidratado } from '@/lib/hidratado';
import { vocabularioDaTela } from '@/lib/vocabulario';
import { Aviso } from '../aviso';
import { CampoSenha } from '../campo-senha';
import { eventoGoogle } from '../site/tag-google';
import { medirCadastro } from '../site/medicao-visita';

/** "(11) 98888-7777" enquanto digita; aceita colar com +55. */
function mascaraWhatsapp(v: string): string {
  const d = v
    .replace(/\D/g, '')
    .replace(/^55(?=\d{10,11}$)/, '')
    .slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Plano e ciclo vindos da página de planos (?plano=pro&ciclo=anual); valor estranho é ignorado. */
function daUrl<T extends string>(valor: string | null, aceitos: readonly T[], padrao: T): T {
  return aceitos.includes(valor as T) ? (valor as T) : padrao;
}

export function FormularioCadastro() {
  const tabela = useTabelaPrecos();
  const [cupom, setCupom] = useState<{ codigo: string; descontoBp: number } | null>(null);
  const [erroCupom, setErroCupom] = useState<string | null>(null);
  // Depois que a pessoa mexe no campo, vale o que ela digitou; antes, o cupom que veio no link.
  const [tocouCupom, setTocouCupom] = useState(false);
  async function conferirCupom(codigo: string) {
    setTocouCupom(true);
    setErroCupom(null);
    setCupom(null);
    if (!codigo.trim()) return;
    try {
      setCupom(
        await api<{ codigo: string; descontoBp: number }>(
          `publico/cupom/${encodeURIComponent(codigo.trim())}`,
        ),
      );
    } catch (e) {
      setErroCupom(
        e instanceof ErroApi
          ? (e.campos[0]?.mensagem ?? e.message)
          : 'Não deu para conferir o cupom.',
      );
    }
  }
  const comecou = useRef(false);
  // Plano recolhido num resumo (07/12/2026): o teste é grátis e sem cartão; escolher plano, ciclo
  // e cupom antes de começar só atrasava quem veio testar. "Trocar plano" abre as opções.
  const [verPlano, setVerPlano] = useState(false);
  useEffect(() => medirCadastro('abriu'), []);
  const router = useRouter();
  const params = useSearchParams();
  // Licença escolhida na página de vendas (?licenca=estetica&segmento=...): ADR 0015.
  const licencaDoLink = daUrl(params.get('licenca'), LICENCAS_A_VENDA, 'barbearia');
  const segmentoDoLink = daUrl(
    params.get('segmento'),
    SEGMENTOS_DA_LICENCA[licencaDoLink],
    segmentoPadraoDaLicenca(licencaDoLink),
  );
  // O link não diz o ramo (14/12/2026): quem tinha salão ou loja caía em "Nome da barbearia".
  const [produto, setProduto] = useState<Produto | null>(null);
  const perguntarRamo =
    params.get('licenca') !== licencaDoLink ||
    (licencaDoLink === 'beleza' && params.get('segmento') !== segmentoDoLink);
  const { licenca, segmento } = produto
    ? licencaDoProduto(produto)
    : { licenca: licencaDoLink, segmento: segmentoDoLink };
  const planosDaLicenca = PLANOS_DA_LICENCA[licenca];
  const incluidas = automacoesIncluidasNaLicenca(licenca);
  const hidratado = useHidratado();
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  // Proteção contra robôs: quando o formulário abriu e um campo isca que pessoas não veem.
  const [abertoEm] = useState(() => Date.now());
  const { register, handleSubmit, setError, setValue, control, formState } = useForm<
    z.input<typeof cadastroContaSchema>,
    unknown,
    CadastroContaEntrada
  >({
    resolver: zodResolver(cadastroContaSchema),
    // Erro ao sair do campo, nunca enquanto digita (guia forms/validate-input-after-interaction).
    mode: 'onTouched',
    defaultValues: {
      plano: daUrl(
        params.get('plano'),
        planosDaLicenca,
        planosDaLicenca.includes('pro') ? 'pro' : planosDaLicenca[0]!,
      ),
      licenca,
      segmento,
      ciclo: daUrl(params.get('ciclo'), CICLOS, 'mensal'),
      cupom: params.get('cupom')?.slice(0, 30) ?? '',
      whatsapp: '',
      indicacao: params.get('indicacao')?.slice(0, 20) ?? undefined,
    },
  });
  function trocarProduto(novo: Produto) {
    const alvo = licencaDoProduto(novo);
    const planos = PLANOS_DA_LICENCA[alvo.licenca];
    setProduto(novo);
    setValue('licenca', alvo.licenca);
    setValue('segmento', alvo.segmento);
    // O Bot de WhatsApp só tem o plano dele; na volta, vale o do link ou o padrão.
    if (licenca === 'atendimento' || alvo.licenca === 'atendimento')
      setValue(
        'plano',
        daUrl(params.get('plano'), planos, planos.includes('pro') ? 'pro' : planos[0]!),
      );
    setValue('agenda', false);
    setValue('automacoes', false);
  }
  // Indique e ganhe: quem chega pelo link de um amigo ganha 30 dias de teste.
  const indicacaoDoLink = params.get('indicacao')?.trim().slice(0, 20) ?? '';
  const indicacao = useQuery({
    queryKey: ['indicacao', indicacaoDoLink],
    queryFn: () =>
      api<{ valido: boolean }>(`publico/indicadores/codigo/${encodeURIComponent(indicacaoDoLink)}`),
    enabled: !!indicacaoDoLink,
    retry: false,
  });
  // Cupom vindo do link (ex.: anúncio "30% off"): confere ao abrir, para o desconto aparecer já.
  const cupomDoLink = params.get('cupom')?.trim().slice(0, 30) ?? '';
  const doLink = useQuery({
    queryKey: ['cupom', cupomDoLink],
    queryFn: () =>
      api<{ codigo: string; descontoBp: number }>(
        `publico/cupom/${encodeURIComponent(cupomDoLink)}`,
      ),
    enabled: cupomDoLink !== '',
    retry: (vezes, e) => !cupomRecusado(e) && vezes < 2,
    staleTime: Infinity,
  });
  // A oferta de lançamento acabou e o visitante veio por um link antigo: o cupom some em silêncio.
  // Só com a recusa da API: uma falha passageira (limite de requisições, rede) mantém o cupom no
  // campo, e a API confere de novo ao criar a conta (revisão de 16/11/2026).
  const ofertaDoLinkAcabou =
    doLink.isError &&
    cupomRecusado(doLink.error) &&
    cupomDoLink.toUpperCase() === OFERTA_LANCAMENTO.codigo;
  useEffect(() => {
    if (ofertaDoLinkAcabou) setValue('cupom', '');
  }, [ofertaDoLinkAcabou, setValue]);
  const cupomAtivo = tocouCupom ? cupom : (doLink.data ?? null);
  const erroDoCupom = tocouCupom
    ? erroCupom
    : doLink.isError && !ofertaDoLinkAcabou
      ? cupomRecusado(doLink.error) && doLink.error instanceof ErroApi
        ? (doLink.error.campos[0]?.mensagem ?? doLink.error.message)
        : 'Não deu para conferir o cupom agora. Ele é conferido de novo ao criar a conta.'
      : null;
  const plano = useWatch({ control, name: 'plano' });
  const erroNoPlano = !!(
    formState.errors.plano ||
    formState.errors.ciclo ||
    formState.errors.cupom ||
    erroDoCupom
  );
  const planoAberto = verPlano || erroNoPlano;
  const ciclo: Ciclo = useWatch({ control, name: 'ciclo' }) ?? 'mensal';
  const automacoes = useWatch({ control, name: 'automacoes' }) === true;
  // Bot de WhatsApp (ADR 0021): a Agenda é adicional.
  const agendaMarcada = useWatch({ control, name: 'agenda' }) === true;
  const agenda = licenca === 'atendimento' && agendaMarcada;
  // Revisão de 16/11/2026: o cadastro mostra o mesmo valor que a assinatura vai cobrar (o cupom
  // no Agenda só vale com as Automações) e, no anual, o total do ano.
  const descontoDe = (p: PlanoConta) =>
    descontoQueVale(p, automacoes || incluidas, cupomAtivo?.descontoBp);
  const porMesDe = (p: PlanoConta) =>
    aplicarDesconto(precoPorMes(p, ciclo, 1, tabela, automacoes, licenca, agenda), descontoDe(p));

  const enviar = (site: string) =>
    handleSubmit(async (dados) => {
      setErroGeral(null);
      try {
        await api('publico/contas', {
          // Site T2: de onde veio (anúncio, campanha), guardado ao chegar no site.
          corpo: { ...dados, abertoEm, site, origem: lerOrigem(), chat: conversaDoChat() },
        });
        // Site T1: conversão só no sucesso, com o valor por mês do plano (com o cupom) para o
        // lance por valor do Google Ads. Só sai com a tag carregada e o aceite de cookies.
        const valor =
          aplicarDesconto(
            precoPorMes(dados.plano, dados.ciclo, 1, tabela, automacoes, licenca, agenda),
            cupomAtivo?.descontoBp,
          ) / 100;
        const conversao = {
          plano: dados.plano,
          ciclo: dados.ciclo,
          cupom: cupomAtivo?.codigo ?? null,
          value: valor,
          currency: 'BRL',
        };
        medirCadastro('concluiu');
        eventoGoogle('cadastro_concluido', conversao);
        eventoGoogle('sign_up', { ...conversao, method: 'site' });
        router.replace('/configuracao-inicial');
      } catch (e) {
        setErroGeral(aplicarErroDaApi(e, setError));
      }
    });

  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        medirCadastro('tentou');
        return enviar(String(new FormData(e.currentTarget).get('site') ?? ''))(e);
      }}
      // Site T3: começou a preencher (uma vez por visita ao cadastro).
      onFocus={() => {
        if (comecou.current) return;
        comecou.current = true;
        medirCadastro('comecou');
        eventoGoogle('begin_sign_up', { plano, ciclo });
      }}
      className="flex flex-col gap-5"
    >
      {/* Campo isca: fora da tela e do teclado; só robô preenche. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="cadastro-site">Site (deixe em branco)</label>
        <input id="cadastro-site" name="site" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-3">
        {/* A mesma promessa do botão que trouxe a pessoa: "Testar o bot grátis" cai aqui. */}
        <h1 className="text-3xl font-semibold text-balance">
          {licenca === 'atendimento' ? 'Teste o bot no seu WhatsApp' : 'Comece seu teste grátis'}
        </h1>
        <p className="text-tinta-suave">
          {licenca === 'atendimento'
            ? 'Você conecta o número pelo QR Code e o bot já responde seus clientes.'
            : 'Em 10 minutos está tudo configurado, com a agenda e o link para os clientes marcarem.'}
        </p>
        <ul className="flex flex-col gap-1.5 text-sm">
          {[
            'Sem cartão de crédito',
            `${indicacao.data?.valido ? DIAS_TESTE_INDICADA : DIAS_TESTE} dias grátis, nada é cobrado no teste`,
            'No fim, você decide se assina',
          ].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Check aria-hidden className="size-4 shrink-0 text-acao-texto" strokeWidth={2.5} />
              {t}
            </li>
          ))}
        </ul>
      </div>
      {erroGeral && <Aviso tom="erro">{erroGeral}</Aviso>}
      {indicacao.data?.valido && (
        <Aviso tom="sucesso">
          Você veio pela indicação de um amigo: são {DIAS_TESTE_INDICADA} dias grátis para testar.
        </Aviso>
      )}
      {perguntarRamo && (
        <Selecao
          id="cadastro-ramo"
          rotulo="Tipo de negócio"
          value={produto ?? produtoDaConta(licenca, segmento)}
          onChange={(e) => trocarProduto(e.target.value as Produto)}
          opcoes={PRODUTOS.map((p) => ({ valor: p, rotulo: NOME_PRODUTO[p] }))}
        />
      )}
      <Campo
        id="cadastro-barbearia"
        rotulo={
          licenca === 'barbearia'
            ? 'Nome da barbearia'
            : licenca === 'atendimento'
              ? 'Nome do negócio'
              : `Nome ${vocabularioDaTela(segmento).doEstabelecimento}`
        }
        autoComplete="organization"
        required
        aria-required
        erro={formState.errors.barbearia?.message}
        {...register('barbearia')}
      />
      <Campo
        id="cadastro-nome"
        rotulo="Seu nome"
        autoComplete="name"
        required
        aria-required
        erro={formState.errors.nome?.message}
        {...register('nome')}
      />
      <Campo
        id="cadastro-email"
        rotulo="E-mail"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        aria-required
        erro={formState.errors.email?.message}
        {...register('email')}
      />
      <CampoSenha
        id="cadastro-senha"
        rotulo="Senha"
        autoComplete="new-password"
        dica="Pelo menos 8 caracteres."
        required
        aria-required
        erro={formState.errors.senha?.message}
        {...register('senha')}
      />
      <Campo
        id="cadastro-whatsapp"
        rotulo="WhatsApp (opcional)"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="(00) 00000-0000"
        dica="Para ajudar na configuração. Não enviamos spam."
        erro={formState.errors.whatsapp?.message}
        {...register('whatsapp', {
          onChange: (e) => setValue('whatsapp', mascaraWhatsapp(e.target.value)),
        })}
      />
      {!!plano && (
        <div className="flex flex-col gap-2 rounded-md border border-borda bg-superficie-2 p-3">
          <div className="flex items-start justify-between gap-3">
            <p aria-live="polite" className="text-sm tabular-nums">
              <span className="block font-semibold">
                Depois do teste: {nomeDoPlano(plano, licenca)}
              </span>
              <span className="text-tinta-suave">
                {ciclo === 'anual'
                  ? `${formatarMoeda(porMesDe(plano))}/mês no anual`
                  : `${formatarMoeda(porMesDe(plano))}/mês`}
                {cupomAtivo && descontoDe(plano) > 0 ? `, com o cupom ${cupomAtivo.codigo}` : ''}.
                Só se você assinar.
              </span>
              <span className="block text-tinta-suave">
                {textoLimitesDoPlano(plano, licenca, tabela)}
              </span>
            </p>
            <button
              type="button"
              aria-expanded={planoAberto}
              aria-controls="cadastro-plano"
              onClick={() => setVerPlano((v) => !v)}
              className="min-h-11 shrink-0 rounded-md px-2 text-sm font-medium text-tinta underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
            >
              {planoAberto ? 'Fechar' : 'Trocar plano'}
            </button>
          </div>
        </div>
      )}
      <div id="cadastro-plano" hidden={!planoAberto} className="flex flex-col gap-5">
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-medium">Pagamento depois do teste</legend>
          <div className="grid grid-cols-2 gap-2">
            {CICLOS.map((c) => (
              <label
                key={c}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco',
                  ciclo === c ? 'border-modulo bg-superficie-2' : 'border-borda',
                )}
              >
                <input
                  type="radio"
                  value={c}
                  checked={ciclo === c}
                  onChange={() => setValue('ciclo', c)}
                  className="size-5 accent-[var(--modulo)]"
                  name="ciclo"
                />
                <span className="font-medium">{c === 'mensal' ? 'Mensal' : 'Anual'}</span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-acao-texto">
            No anual, {textoEconomiaAnual(tabela, licenca)}.
          </p>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-medium">
            {licenca === 'barbearia'
              ? 'Plano'
              : `${NOME_PRODUTO[produtoDaConta(licenca, segmento)]} · plano`}
          </legend>
          <div className="flex flex-col gap-2">
            {planosDaLicenca.map((p) => (
              <label
                key={p}
                className={cn(
                  'flex min-h-14 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco',
                  plano === p ? 'border-modulo bg-superficie-2' : 'border-borda',
                )}
              >
                <input
                  type="radio"
                  value={p}
                  checked={plano === p}
                  onChange={() => setValue('plano', p)}
                  className="size-5 accent-[var(--modulo)]"
                  name="plano"
                />
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">
                    {nomeDoPlano(p, licenca)} ·{' '}
                    {descontoDe(p) > 0 && (
                      <s className="font-denso font-normal text-tinta-suave tabular-nums">
                        <span className="sr-only">de </span>
                        {formatarMoeda(
                          precoPorMes(p, ciclo, 1, tabela, automacoes, licenca, agenda),
                        )}
                      </s>
                    )}{' '}
                    <span className="font-denso tabular-nums">
                      {descontoDe(p) > 0 && <span className="sr-only">por </span>}
                      {formatarMoeda(porMesDe(p))}
                      /mês
                    </span>
                  </span>
                  {ciclo === 'anual' && (
                    <span className="text-sm font-medium tabular-nums">
                      {formatarMoeda(porMesDe(p) * 12)} por ano, numa cobrança só
                    </span>
                  )}
                  <span className="text-sm text-tinta-suave">
                    {textoLimitesDoPlano(p, licenca, tabela)}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {!!plano && !incluidas && podeContratarAutomacoes(plano) && (
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-md border border-borda p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco">
              <input
                type="checkbox"
                {...register('automacoes')}
                className="mt-1 size-5 accent-[var(--modulo)]"
              />
              <span className="flex flex-col">
                <span className="font-semibold">
                  {NOME_ADICIONAL_BOT}, mais{' '}
                  {formatarMoeda(tabela.automacoes[ciclo === 'mensal' ? 'mensal' : 'anualPorMes'])}
                  /mês
                </span>
                <span className="text-sm text-tinta-suave">
                  Responde no WhatsApp e marca pela conversa, com a lista de espera, a pesquisa
                  depois do atendimento, o retorno de quem sumiu e o aniversário.
                </span>
              </span>
            </label>
          )}
          {licenca === 'atendimento' && (
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-md border border-borda p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-foco">
              <input
                type="checkbox"
                {...register('agenda')}
                className="mt-1 size-5 accent-[var(--modulo)]"
              />
              <span className="flex flex-col">
                <span className="font-semibold">
                  Agenda (adicional), mais{' '}
                  {formatarMoeda(tabela.bot.agenda[ciclo === 'mensal' ? 'mensal' : 'anualPorMes'])}
                  /mês
                </span>
                <span className="text-sm text-tinta-suave">
                  Para quem atende com horário marcado: o cliente marca pelo link e pela conversa
                  com o bot, recebe lembrete e remarca sozinho. Sem ela, o bot responde, mostra
                  produtos e preços e passa para a equipe. Dá para ligar depois, na Assinatura.
                </span>
              </span>
            </label>
          )}
        </fieldset>
        <Campo
          id="cadastro-cupom"
          rotulo="Cupom de desconto (opcional)"
          autoComplete="off"
          dica={
            cupomAtivo
              ? `${formatarPercentualBp(cupomAtivo.descontoBp)} de desconto para sempre aplicado (${cupomAtivo.codigo}).`
              : undefined
          }
          erro={formState.errors.cupom?.message ?? erroDoCupom ?? undefined}
          {...register('cupom', { onBlur: (e) => conferirCupom(e.target.value) })}
        />
        {!!plano && (
          <p
            aria-live="polite"
            className="rounded-md border border-borda bg-superficie-2 p-3 text-sm tabular-nums"
          >
            <span className="font-semibold">Depois do teste grátis, se assinar: </span>
            {ciclo === 'anual'
              ? `${formatarMoeda(valorDaCobranca(plano, ciclo, 1, tabela, cupomAtivo?.descontoBp, automacoes, licenca, agenda))} por ano (${formatarMoeda(valorDaCobranca(plano, ciclo, 1, tabela, cupomAtivo?.descontoBp, automacoes, licenca, agenda) / 12)}/mês)`
              : `${formatarMoeda(valorDaCobranca(plano, ciclo, 1, tabela, cupomAtivo?.descontoBp, automacoes, licenca, agenda))} por mês`}
            {automacoes && automacoesAParte(plano) ? `, com o ${NOME_ADICIONAL_BOT}` : ''}
            {agenda ? ', com a Agenda' : ''}
            {cupomAtivo && descontoDe(plano) > 0
              ? `. Cupom ${cupomAtivo.codigo} aplicado: ${formatarPercentualBp(cupomAtivo.descontoBp)} de desconto.`
              : cupomAtivo
                ? // As Automações deixaram de ser vendidas no Agenda (27/11/2026): o cupom não entra.
                  `. O cupom ${cupomAtivo.codigo} não vale no plano ${NOME_PLANO.agenda}; vale do Básico para cima.`
                : '.'}
          </p>
        )}
      </div>
      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5 accent-[var(--acao)]"
          {...register('aceite', { setValueAs: (v) => v === true || v === 'on' })}
        />
        <span className="text-sm text-tinta-suave">
          Li e aceito os{' '}
          <Link href="/termos" target="_blank" className="text-tinta underline underline-offset-4">
            termos de uso
          </Link>{' '}
          e a{' '}
          <Link
            href="/privacidade"
            target="_blank"
            className="text-tinta underline underline-offset-4"
          >
            política de privacidade
          </Link>{' '}
          (LGPD).
        </span>
      </label>
      {formState.errors.aceite && (
        <p className="text-sm text-perigo-texto">{formState.errors.aceite.message}</p>
      )}
      <Botao type="submit" disabled={!hidratado} carregando={formState.isSubmitting} larguraTotal>
        Começar teste grátis
      </Botao>
      <p className="text-sm text-tinta-suave">
        <Link href="/planos" className="font-medium text-tinta underline underline-offset-4">
          Comparar planos
        </Link>
        {' · '}Já tem conta?{' '}
        <Link href="/entrar" className="font-medium text-tinta underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </form>
  );
}
