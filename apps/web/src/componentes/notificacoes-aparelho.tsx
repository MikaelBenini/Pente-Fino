'use client';

import type { EstadoPush } from '@pente-fino/shared';
import { Botao, cn } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { inscreverAparelho, motivoDoErroPush, pushSuportado } from '@/lib/push';
import { Aviso } from './aviso';

const chave = ['me', 'push'] as const;

const suportado = pushSuportado;

const PERGUNTADO = 'pf-push-perguntado';
const lerPerguntado = () => {
  try {
    return localStorage.getItem(PERGUNTADO) === '1';
  } catch {
    return false;
  }
};
const marcarPerguntado = () => {
  try {
    localStorage.setItem(PERGUNTADO, '1');
  } catch {
    // Sem armazenamento (aba anônima): pode perguntar de novo no próximo clique.
  }
};

/**
 * Notificações deste aparelho (push do PWA): estado, ligar (pede a permissão do navegador e
 * inscreve) e desligar. Usado no Perfil, no sino e na tela de Avisos.
 */
export function usePushAparelho() {
  const estado = useQuery({ queryKey: chave, queryFn: () => api<EstadoPush>('me/push') });
  const [inscrito, setInscrito] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Só afeta o que aparece depois de saber se está inscrito (efeito abaixo), então não muda o HTML
  // do servidor.
  const [permissao, setPermissao] = useState<NotificationPermission | null>(() =>
    suportado() ? Notification.permission : null,
  );

  const chavePublica = estado.data?.chavePublica ?? null;
  const [endpoint, setEndpoint] = useState<string | null>(null);

  // "Inscrito" só depois de o servidor confirmar este aparelho (reteste de 07/12/2026: ligou em
  // Avisos, o Perfil dizia ligado e o primeiro teste não chegava). A inscrição que o navegador já
  // tem é registrada de novo (a API atualiza a mesma, sem duplicar).
  useEffect(() => {
    if (!suportado() || !chavePublica) return;
    let vivo = true;
    void navigator.serviceWorker
      .getRegistration('/')
      .then((r) => r?.pushManager.getSubscription())
      .then(async (s) => {
        if (!s) return false;
        await api('me/push', { corpo: s.toJSON() });
        if (vivo) setEndpoint(s.endpoint);
        return true;
      })
      .then((ok) => vivo && setInscrito(ok))
      .catch(() => vivo && setInscrito(false));
    return () => {
      vivo = false;
    };
  }, [chavePublica]);

  async function ligar(): Promise<boolean> {
    if (!chavePublica || !suportado()) return false;
    setErro(null);
    setOcupado(true);
    marcarPerguntado();
    try {
      const s = await inscreverAparelho(chavePublica);
      await api('me/push', { corpo: s.toJSON() });
      setEndpoint(s.endpoint);
      setInscrito(true);
      void estado.refetch();
      return true;
    } catch (e) {
      // O motivo de verdade (antes, sempre "Não foi possível ligar"): pedido de 20/11/2026.
      setErro(e instanceof ErroApi ? e.message : motivoDoErroPush(e));
      return false;
    } finally {
      setPermissao(suportado() ? Notification.permission : null);
      setOcupado(false);
    }
  }

  async function desligar() {
    setErro(null);
    setOcupado(true);
    try {
      const s = await (
        await navigator.serviceWorker.getRegistration('/')
      )?.pushManager.getSubscription();
      if (s) {
        await api('me/push/remover', { corpo: { endpoint: s.endpoint } });
        await s.unsubscribe();
      }
      setInscrito(false);
      setEndpoint(null);
      void estado.refetch();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível desligar.');
    } finally {
      setOcupado(false);
    }
  }

  return {
    /** O servidor tem push ligado e o navegador suporta. */
    disponivel: !!chavePublica && suportado(),
    suportado: suportado(),
    chavePublica,
    inscrito,
    /** Endereço deste aparelho no serviço de notificações (para o teste ir só para ele). */
    endpoint,
    permissao,
    erro,
    ocupado,
    ligar,
    desligar,
    /** Ainda não perguntou neste aparelho e o navegador deixa perguntar. */
    podePerguntar: !!chavePublica && suportado() && permissao === 'default' && inscrito === false,
    jaPerguntou: lerPerguntado,
  };
}

/**
 * Tela de Avisos: convite para ligar as notificações neste aparelho, enquanto não estiverem
 * ligadas. Bloqueadas no navegador: mostra como liberar.
 */
export function ConviteNotificacoes() {
  const push = usePushAparelho();
  if (!push.disponivel || push.inscrito !== false) return null;
  const bloqueado = push.permissao === 'denied';
  return (
    <section
      aria-labelledby="titulo-convite-push"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borda-forte bg-superficie p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <Bell aria-hidden className="mt-0.5 size-5 shrink-0 text-acao-texto" />
        <div className="flex flex-col gap-1">
          <h2 id="titulo-convite-push" className="font-semibold">
            Ative as notificações neste aparelho
          </h2>
          <p className="text-sm text-tinta-suave">
            {bloqueado
              ? 'O navegador está bloqueando. Toque no cadeado ao lado do endereço, libere "Notificações" e recarregue a página.'
              : 'Saiba na hora quando entra, muda ou cai um horário, mesmo com o app fechado.'}
          </p>
          {push.erro && !bloqueado && <p className="text-sm text-perigo-texto">{push.erro}</p>}
        </div>
      </div>
      {!bloqueado && (
        <Botao carregando={push.ocupado} onClick={() => void push.ligar()}>
          Ativar notificações
        </Botao>
      )}
    </section>
  );
}

/**
 * Perfil → Notificações neste aparelho: horários novos, remarcados e cancelados da agenda
 * chegam como notificação, mesmo com o app fechado. Cada aparelho liga o seu.
 */
export function NotificacoesAparelho() {
  const push = usePushAparelho();
  const { inscrito, erro, ocupado, ligar, desligar, permissao } = push;
  const [testou, setTestou] = useState<{ texto: string; falhou: boolean } | null>(null);
  const [testando, setTestando] = useState(false);
  if (!push.chavePublica) return null;

  const mandar = (endpoint: string | null) =>
    api<{ ok: true; aparelhos: number }>('me/push/teste', {
      corpo: endpoint ? { endpoint } : {},
    });

  async function testar() {
    setTestando(true);
    setTestou(null);
    try {
      try {
        await mandar(push.endpoint);
      } catch (e) {
        // O servidor não tinha este aparelho: inscreve de novo e tenta uma vez mais.
        if (!(e instanceof ErroApi && e.status === 409) || !(await ligar())) throw e;
        await mandar(null);
      }
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      setTestou({
        texto: `Teste enviado às ${hora}. Deve aparecer em até 1 minuto. Se não aparecer, toque em "Refazer a inscrição".`,
        falhou: false,
      });
    } catch (e) {
      setTestou({
        texto: e instanceof ErroApi ? e.message : 'Não deu para mandar o teste. Tente de novo.',
        falhou: true,
      });
    } finally {
      setTestando(false);
    }
  }

  async function refazer() {
    setTestou(null);
    await desligar();
    if (await ligar()) await testar();
  }

  const linha = (ok: boolean | null, texto: string) => (
    <li className="flex items-center gap-2">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${ok ? 'bg-acao' : ok === false ? 'bg-perigo' : 'bg-borda-forte'}`}
      />
      {texto}
    </li>
  );

  // Revisão de 14/12/2026: a resposta que a pessoa procura vem primeiro.
  const situacao = !suportado()
    ? 'Este navegador não recebe'
    : permissao === 'denied'
      ? 'Bloqueado no navegador'
      : inscrito === null
        ? null
        : inscrito
          ? 'Ativo neste aparelho'
          : 'Desligado neste aparelho';

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-notificacoes">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id="titulo-notificacoes" className="text-lg font-semibold">
          Notificações neste aparelho
        </h3>
        {situacao && (
          <p
            className={cn(
              'inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-sm font-semibold',
              inscrito ? 'border-acao text-acao-texto' : 'border-borda-forte text-tinta-suave',
            )}
          >
            {inscrito ? (
              <BellRing aria-hidden className="size-4" />
            ) : (
              <BellOff aria-hidden className="size-4" />
            )}
            {situacao}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4">
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <p className="text-tinta-suave">
          Receba aqui os horários novos, remarcados e cancelados da sua agenda, mesmo com o app
          fechado. Só perto do seu expediente.
        </p>
        {!suportado() ? (
          <Aviso tom="info">
            Este navegador não recebe notificações. No iPhone, adicione o app à tela de início e
            abra por lá.
          </Aviso>
        ) : (
          <>
            {/* Reteste de 07/12/2026: permissão, inscrição e envio aparecem separados. */}
            <ul className="flex flex-col gap-1 text-sm" aria-label="Situação das notificações">
              {linha(
                permissao === 'granted' ? true : permissao === 'denied' ? false : null,
                permissao === 'granted'
                  ? 'Permissão do navegador: concedida'
                  : permissao === 'denied'
                    ? 'Permissão do navegador: bloqueada (toque no cadeado ao lado do endereço e libere "Notificações")'
                    : 'Permissão do navegador: ainda não pedida',
              )}
              {linha(
                inscrito,
                inscrito === null
                  ? 'Este aparelho: conferindo a inscrição…'
                  : inscrito
                    ? 'Este aparelho: inscrito e confirmado no servidor'
                    : 'Este aparelho: não inscrito',
              )}
            </ul>
            {testou && (
              <p
                className={`text-sm ${testou.falhou ? 'text-perigo-texto' : 'text-tinta-suave'}`}
                role="status"
              >
                {testou.texto}
              </p>
            )}
            {inscrito ? (
              <div className="flex flex-wrap gap-2">
                <Botao variante="secundario" carregando={testando} onClick={() => void testar()}>
                  Mandar um teste
                </Botao>
                <Botao
                  variante="fantasma"
                  carregando={ocupado && !testando}
                  onClick={() => void refazer()}
                >
                  Refazer a inscrição
                </Botao>
                <Botao
                  variante="fantasma"
                  carregando={ocupado}
                  onClick={() => {
                    setTestou(null);
                    void desligar();
                  }}
                >
                  Desligar neste aparelho
                </Botao>
              </div>
            ) : (
              inscrito === false &&
              permissao !== 'denied' && (
                <Botao className="self-start" carregando={ocupado} onClick={() => void ligar()}>
                  <Bell aria-hidden className="size-5" /> Ligar notificações
                </Botao>
              )
            )}
          </>
        )}
      </div>
    </section>
  );
}
