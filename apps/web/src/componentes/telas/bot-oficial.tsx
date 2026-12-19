'use client';

// WhatsApp pela API oficial da Meta (ADR 0038): a escolha ao lado do QR Code, a janela da Meta e,
// depois de ligado, o gasto do mês e os modelos.
import {
  formatarMoeda,
  NOME_SITUACAO_MODELO,
  RESPOSTAS_GRATIS_MES,
  TARIFA_META_BR,
  type ConexaoBot,
  type ConexaoOficial,
  type JanelaDaMeta,
  type TipoConexaoWhatsapp,
} from '@pente-fino/shared';
import { Botao } from '@pente-fino/ui';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ErroApi } from '@/lib/api';
import { lerAvisoDaJanela, type EscolhidoNaMeta } from '@/lib/janela-meta';
import { Aviso } from '../aviso';
import { Ficha } from '../pagina';

const GERENCIADOR = 'https://business.facebook.com/wa/manage/home/';
const CENTRAL_SEGURANCA = 'https://business.facebook.com/settings/security';
/** A tarifa tem mais casas que o centavo (R$ 0,035). */
const tarifa = (t: number) =>
  (t / 10_000).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 3,
  });

const JEITOS: { v: TipoConexaoWhatsapp; t: string; d: string }[] = [
  {
    v: 'qr',
    t: 'QR Code',
    d: 'Sem custo por mensagem. O WhatsApp não autoriza este tipo de conexão e pode bloquear o número.',
  },
  {
    v: 'oficial',
    t: 'API oficial da Meta',
    d: 'Conexão autorizada, com botões e listas para o cliente tocar. A Meta cobra por mensagem, no seu cartão.',
  },
];

export function ComoConectar({
  nome,
  valor,
  onTrocar,
}: {
  nome: string;
  valor: TipoConexaoWhatsapp;
  onTrocar: (v: TipoConexaoWhatsapp) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">Como conectar</legend>
      {JEITOS.map((j) => (
        <label key={j.v} className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={nome}
            checked={valor === j.v}
            onChange={() => onTrocar(j.v)}
            className="mt-1 size-5 shrink-0 accent-[var(--modulo)]"
          />
          <span>
            <span className="font-medium">{j.t}</span>
            <span className="block text-sm text-tinta-suave">{j.d}</span>
          </span>
        </label>
      ))}
      <Link
        href="/ajuda?artigo=qr-ou-api-oficial"
        className="self-start text-sm font-semibold text-modulo-texto underline-offset-4 hover:underline"
      >
        Comparar QR Code e API oficial
      </Link>
    </fieldset>
  );
}

interface Facebook {
  init(d: { appId: string; version: string; xfbml: boolean }): void;
  login(
    retorno: (r: { authResponse?: { code?: string } | null }) => void,
    d: Record<string, unknown>,
  ): void;
}
const facebook = () => (window as unknown as { FB?: Facebook }).FB;

/** O programa da Meta só carrega quando o dono escolhe esta opção. */
function carregarFacebook(j: JanelaDaMeta): Promise<void> {
  const iniciar = () => facebook()!.init({ appId: j.appId, version: j.versao, xfbml: false });
  if (facebook()) {
    iniciar();
    return Promise.resolve();
  }
  return new Promise((ok, falhou) => {
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/pt_BR/sdk.js';
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      if (!facebook()) return falhou(new Error('sem FB'));
      iniciar();
      ok();
    };
    s.onerror = () => {
      s.remove();
      falhou(new Error('bloqueado'));
    };
    document.head.append(s);
  });
}

export function ApiOficial<T = ConexaoBot>({
  unidadeId,
  janela,
  onConectar,
  rota,
}: {
  unidadeId: string;
  janela: JanelaDaMeta;
  onConectar: (c: T) => void;
  /** Número a mais da unidade (ADR 0042): a rota dele. Sem ela, liga o principal. */
  rota?: string;
}) {
  const [pronto, setPronto] = useState(janela.teste);
  const [esperando, setEsperando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const escolhido = useRef<EscolhidoNaMeta | null>(null);
  const codigo = useRef<string | null>(null);
  const erroDaMeta = useRef<string | null>(null);

  const conectar = useMutation<T, Error, { codigo: string } & EscolhidoNaMeta>({
    mutationFn: (corpo) =>
      api<T>(rota ?? `bot/conexao/${unidadeId}/oficial`, { metodo: 'POST', corpo }),
    onSuccess: onConectar,
    onError: (e) =>
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível conectar. Tente de novo.'),
    onSettled: () => setEsperando(false),
  });
  const { mutate } = conectar;

  useEffect(() => {
    if (janela.teste) return;
    let vivo = true;
    carregarFacebook(janela)
      .then(() => vivo && setPronto(true))
      .catch(
        () =>
          vivo &&
          setErro(
            'A janela da Meta não carregou. Desligue o bloqueador de anúncios nesta página e recarregue.',
          ),
      );
    return () => {
      vivo = false;
    };
  }, [janela]);

  // O código e a conta chegam por caminhos diferentes, em qualquer ordem.
  const tentar = useRef(() => {});
  useEffect(() => {
    tentar.current = () => {
      if (!codigo.current || !escolhido.current) return;
      const d = { codigo: codigo.current, ...escolhido.current };
      codigo.current = null;
      escolhido.current = null;
      mutate(d);
    };
  }, [mutate]);

  useEffect(() => {
    const ouvir = (ev: MessageEvent) => {
      const r = lerAvisoDaJanela(ev.origin, ev.data);
      if (!r) return;
      if ('erro' in r) {
        erroDaMeta.current = r.erro;
        return;
      }
      escolhido.current = r.escolhido;
      tentar.current();
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, []);

  const abrir = () => {
    setErro(null);
    codigo.current = null;
    escolhido.current = null;
    erroDaMeta.current = null;
    setEsperando(true);
    if (janela.teste) {
      const numero = `55119${String(Date.now()).slice(-8)}`;
      mutate({ codigo: `codigo-${numero}`, wabaId: `7${numero}` });
      return;
    }
    facebook()!.login(
      (r) => {
        const c = r.authResponse?.code;
        if (!c) {
          setEsperando(false);
          setErro(erroDaMeta.current ?? 'A janela da Meta foi fechada antes de terminar.');
          return;
        }
        codigo.current = c;
        tentar.current();
        // Terminou sem dizer qual conta: sem isto, o botão ficaria carregando para sempre.
        setTimeout(() => {
          if (codigo.current !== c) return;
          codigo.current = null;
          setEsperando(false);
          setErro(
            'A Meta não informou qual número você escolheu. Abra a janela de novo e vá até o fim.',
          );
        }, 10_000);
      },
      {
        config_id: janela.configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: {},
          featureType: 'whatsapp_business_app_onboarding',
          sessionInfoVersion: '3',
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm">
        <p className="font-semibold">Antes de começar, tenha em mãos:</p>
        <ul className="mt-1 list-disc pl-5">
          <li>
            o celular com o aplicativo <strong>WhatsApp Business</strong> atualizado, com o número
            da unidade (o WhatsApp comum não serve);
          </li>
          <li>a sua conta do Facebook, com o perfil da empresa;</li>
          <li>um cartão para cadastrar na Meta.</li>
        </ul>
      </div>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {esperando && !janela.teste && (
        <p role="status" className="text-sm text-tinta-suave">
          Termine os passos na janela da Meta. Esta tela avisa quando conectar.
        </p>
      )}
      {janela.teste && (
        <div>
          <Ficha tom="aviso">Meta de teste: não conecta de verdade</Ficha>
        </div>
      )}
      <div>
        <Botao carregando={esperando} disabled={!pronto} onClick={abrir}>
          Conectar com a Meta
        </Botao>
      </div>
      <ComoFuncionaOficial />
    </div>
  );
}

const linkFora = 'font-semibold underline underline-offset-4';

/**
 * Prazos, custo e o que muda, recolhidos abaixo do botão (pedido do dono em 15/12/2026: nada de
 * texto empilhado acima dos botões). O mesmo bloco aparece antes e depois de conectar.
 */
export function ComoFuncionaOficial() {
  return (
    <details className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
        Como funciona: prazos, custos e o que muda
      </summary>
      <div className="flex flex-col gap-4 pb-2">
        <section aria-labelledby="oficial-prazos">
          <h3 id="oficial-prazos" className="font-semibold">
            Prazos
          </h3>
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="font-medium">Na hora</dt>
            <dd>O número conecta e o bot já responde quem escreve, com botões para tocar.</dd>
            <dt className="font-medium">Até 1 dia</dt>
            <dd>
              A Meta analisa os textos dos lembretes e avisos, enviados sozinhos ao conectar. Até
              aprovar, os avisos para quem não escreveu nas últimas 24 horas ficam parados.
            </dd>
            <dt className="font-medium">Alguns dias</dt>
            <dd>
              A verificação da empresa na Meta, que você pede no{' '}
              <a
                href={CENTRAL_SEGURANCA}
                target="_blank"
                rel="noopener noreferrer"
                className={linkFora}
              >
                Gerenciador de Negócios
              </a>
              . Sem ela, o número só escreve primeiro para até 250 pessoas por dia.
            </dd>
          </dl>
        </section>
        <section aria-labelledby="oficial-custo">
          <h3 id="oficial-custo" className="font-semibold">
            O que a Meta cobra
          </h3>
          <p className="mt-1">
            As primeiras {RESPOSTAS_GRATIS_MES.toLocaleString('pt-BR')} respostas do mês são grátis.
            Depois, cerca de {tarifa(TARIFA_META_BR.conversa)} por resposta ou lembrete e{' '}
            {tarifa(TARIFA_META_BR.marketing)} por mensagem de divulgação (retorno e aniversário). A
            cobrança é da Meta, no cartão que você cadastra no{' '}
            <a href={GERENCIADOR} target="_blank" rel="noopener noreferrer" className={linkFora}>
              Gerenciador do WhatsApp
            </a>
            ; sem cartão, os avisos não saem. O Pente Fino não cobra nada a mais.
          </p>
        </section>
        <section aria-labelledby="oficial-muda">
          <h3 id="oficial-muda" className="font-semibold">
            O que muda
          </h3>
          <ul className="mt-1 list-disc pl-5">
            <li>O número continua funcionando no celular, com as conversas.</li>
            <li>
              Passadas 24 horas da última mensagem do cliente, o sistema só manda os avisos com
              texto aprovado pela Meta, que não dá para editar. A resposta da equipe espera o
              cliente tocar em “Ver resposta”.
            </li>
            <li>O assistente com IA continua funcionando, igual ao QR Code.</li>
            <li>As etiquetas do WhatsApp Business deixam de chegar ao sistema.</li>
            <li>O Pix da mensalidade do clube não sai sozinho fora dessas 24 horas.</li>
          </ul>
        </section>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/ajuda?artigo=whatsapp-api-oficial" className={linkFora}>
            Ler o passo a passo na Ajuda
          </Link>
          <Link href="/ajuda?artigo=qr-ou-api-oficial" className={linkFora}>
            Comparar com o QR Code
          </Link>
        </p>
      </div>
    </details>
  );
}

/** Agendar numa tela dentro do WhatsApp (ADR 0039): desligada, o bot marca pela conversa. */
/**
 * Número a mais pela Meta com a empresa sem verificação (ADR 0042): a Meta costuma aceitar só 2
 * números por empresa até verificar. Avisa antes de abrir a janela dela.
 */
export function AvisoVerificacaoMeta() {
  return (
    <Aviso tom="aviso">
      A Meta ainda não verificou a sua empresa. Sem a verificação, ela costuma aceitar só 2 números
      de WhatsApp por empresa; se este for o terceiro, a janela dela recusa.{' '}
      <a
        href={CENTRAL_SEGURANCA}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline underline-offset-4"
      >
        Pedir a verificação
      </a>
    </Aviso>
  );
}

export function TelaDeAgendamento({
  unidadeId,
  tela,
  podeMudar,
  onMudar,
}: {
  unidadeId: string;
  tela: NonNullable<ConexaoOficial['tela']>;
  /** Só o dono liga e desliga; os outros veem como está. */
  podeMudar: boolean;
  onMudar: (c: ConexaoBot) => void;
}) {
  const mudar = useMutation<ConexaoBot, Error, boolean>({
    mutationFn: (ligada) =>
      api<ConexaoBot>(`bot/conexao/${unidadeId}/tela`, { metodo: 'PUT', corpo: { ligada } }),
    onSuccess: onMudar,
  });
  // Ligada continua aparecendo, para dar para desligar mesmo se a Meta mudar de ideia.
  if (!tela.disponivel && !tela.ligada)
    return (
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Marcar horário numa tela do WhatsApp</span>
          <Ficha tom="neutro">Aguardando a Meta</Ficha>
        </p>
        <p className="text-sm text-tinta-suave">
          A Meta só libera a tela depois de verificar a sua empresa, o que leva alguns dias. Quando
          verificar, a opção de ligar aparece aqui sozinha. Até lá, o bot marca pela conversa.{' '}
          <a
            href={CENTRAL_SEGURANCA}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-4"
          >
            Pedir a verificação
          </a>
        </p>
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={mudar.isPending ? mudar.variables : tela.ligada}
          disabled={mudar.isPending || !podeMudar}
          onChange={(e) => mudar.mutate(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-[var(--modulo)]"
        />
        <span>
          <span className="font-medium">Marcar horário numa tela do WhatsApp</span>
          <span className="block text-sm text-tinta-suave">
            O cliente toca em um botão e escolhe serviço, dia e horário sem sair do WhatsApp. Gasta
            menos respostas que a conversa. Quem preferir continua marcando pela conversa.
            {!podeMudar && ' Só o dono liga e desliga.'}
          </span>
        </span>
      </label>
      {mudar.isPending && mudar.variables && (
        <p role="status" className="text-sm text-tinta-suave">
          Criando a tela na Meta. Pode levar alguns segundos.
        </p>
      )}
      {mudar.isError && (
        <Aviso tom="erro">
          {mudar.error instanceof ErroApi
            ? mudar.error.message
            : 'Não foi possível mudar agora. Tente de novo.'}
        </Aviso>
      )}
      {tela.ligada && tela.problema && <Aviso tom="erro">{tela.problema}</Aviso>}
    </div>
  );
}

/** Quantas pessoas o número pode chamar primeiro por dia (respostas a quem escreve não contam). */
function LimiteDiario({ s }: { s: ConexaoOficial['saude'] }) {
  if (s.limite === null) return null;
  const quantos =
    s.limite === 'ilimitado'
      ? 'Sem limite diário da Meta para avisos.'
      : `Avisos para até ${s.limite.toLocaleString('pt-BR')} pessoas por dia.`;
  return (
    <p className="text-tinta-suave">
      {quantos} Respostas a quem escreve não contam.
      {s.empresaVerificada === false && (
        <>
          {' '}
          O limite sobe quando a Meta verifica a empresa.{' '}
          <a
            href={CENTRAL_SEGURANCA}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-4"
          >
            Verificar a empresa
          </a>
        </>
      )}
    </p>
  );
}

export function PainelOficial({ o, children }: { o: ConexaoOficial; children?: ReactNode }) {
  const faltam = o.modelos.filter((m) => m.situacao !== 'aprovado').length;
  const recusados = o.modelos.filter(
    (m) => m.situacao === 'recusado' || m.situacao === 'pausado',
  ).length;
  return (
    <div className="flex flex-col gap-3">
      {o.problema && (
        <Aviso tom="erro">
          <p className="font-semibold">{o.problema}</p>
          <a
            href={GERENCIADOR}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block font-semibold underline underline-offset-4"
          >
            Abrir o Gerenciador do WhatsApp
          </a>
        </Aviso>
      )}
      <div className="text-sm">
        <p>
          API oficial da Meta. Gasto estimado neste mês:{' '}
          <span className="font-denso font-semibold tabular-nums">
            {formatarMoeda(o.gasto.centavos)}
          </span>
        </p>
        <p className="text-tinta-suave">
          {o.gasto.respostas} respostas, {o.gasto.avisos} avisos e {o.gasto.marketing} de
          divulgação. O valor certo e o cartão ficam no{' '}
          <a
            href={GERENCIADOR}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-4"
          >
            Gerenciador do WhatsApp
          </a>
          .
        </p>
        <LimiteDiario s={o.saude} />
      </div>
      {o.saude.qualidade === 'baixa' && (
        <Aviso tom="erro">
          A Meta marcou a qualidade deste número como baixa: clientes bloquearam ou denunciaram
          mensagens. Mande menos divulgação por uns dias; se piorar, a Meta reduz o limite diário.
        </Aviso>
      )}
      {children}
      {recusados > 0 ? (
        <Aviso tom="erro">
          A Meta recusou {recusados === 1 ? 'um texto de aviso' : `${recusados} textos de avisos`}.
          Esses avisos não saem pela API oficial; veja quais em “Textos dos avisos”, abaixo, e fale
          com o suporte.
        </Aviso>
      ) : (
        faltam > 0 && (
          <p role="status" className="text-sm text-tinta-suave">
            A Meta ainda analisa {faltam === 1 ? 'um texto de aviso' : `${faltam} textos de avisos`}
            , o que costuma levar até um dia. Até lá, os lembretes e avisos para quem não escreveu
            nas últimas 24 horas ficam parados; as respostas a quem escreve funcionam normalmente.
          </p>
        )
      )}
      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          {faltam
            ? `Textos dos avisos: ${faltam} de ${o.modelos.length} ainda sem aprovação da Meta`
            : 'Textos dos avisos: todos aprovados pela Meta'}
        </summary>
        <p className="mb-2 text-tinta-suave">
          Saem quando passaram 24 horas da última mensagem do cliente. Os nomes abaixo são exemplos.
          A Meta costuma analisar em até um dia.
        </p>
        <ul className="flex flex-col divide-y divide-borda">
          {o.modelos.map((m) => (
            <li key={m.tipo} className="flex flex-col gap-1 py-3">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{m.nome}</span>
                <Ficha
                  tom={
                    m.situacao === 'aprovado'
                      ? 'acao'
                      : m.situacao === 'recusado' || m.situacao === 'pausado'
                        ? 'perigo'
                        : 'neutro'
                  }
                >
                  {m.situacao === 'nao_enviado'
                    ? 'Ainda não enviado'
                    : NOME_SITUACAO_MODELO[m.situacao]}
                </Ficha>
                {m.marketing && <Ficha tom="neutro">Divulgação</Ficha>}
              </span>
              <span className="whitespace-pre-line text-tinta-suave">{m.texto}</span>
            </li>
          ))}
        </ul>
      </details>
      <ComoFuncionaOficial />
    </div>
  );
}
