'use client';

// Instagram adicional (ADR 0026): o dono cola o token gerado no painel do aplicativo na
// Meta e vê a conta conectada de cada unidade. O token nunca volta para a tela.
import {
  conectarInstagramSchema,
  formatarDataHora,
  FLUXOS_INSTAGRAM,
  formatarMoeda,
  LUGARES_DIRECT,
  MODOS_BOT_INSTAGRAM,
  ROTULO_FLUXO_INSTAGRAM,
  ROTULO_LUGAR_DIRECT,
  ROTULO_MODO_BOT_INSTAGRAM,
  type ConexaoInstagram,
  type EstadoInstagram,
  type FluxoInstagram,
  type LugarDirect,
  type ModoBotInstagram,
} from '@pente-fino/shared';
import { Botao, Campo, Selecao } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { chaveAssinatura, chaveBot } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { SoNoPlano } from '../convite-plano';
import { Estado } from '../pagina';

export const CHAVE_INSTAGRAM = ['instagram'];
const CHAVE = CHAVE_INSTAGRAM;

export function InstagramConexao() {
  const q = useQuery({ queryKey: CHAVE, queryFn: () => api<EstadoInstagram>('instagram') });
  return (
    <section aria-labelledby="titulo-instagram" className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-instagram" className="text-xl font-semibold">
          Conta e bot
        </h2>
        <p className="text-tinta-suave">
          Conecte o Instagram de cada unidade para responder o Direct pelo painel e, se quiser,
          deixar o bot responder. A conta precisa ser profissional (Empresa ou Criador de conteúdo).
        </p>
      </div>
      <Estado consulta={q}>
        {() => (
          <>
            {!q.data!.webhook.pronto && (
              <Aviso tom="aviso">
                A ligação do Pente Fino com a Meta ainda está sendo liberada. Você já pode conectar
                a conta; as mensagens começam a chegar assim que ela estiver pronta.
              </Aviso>
            )}
            {q.data!.unidades.some((u) => u.conectada) && (
              <>
                <LugarDoDirect atual={q.data!.directEm} />
                <SoNoPlano recurso="bot" compacto>
                  <FluxoDoBot atual={q.data!.fluxo} />
                </SoNoPlano>
              </>
            )}
            <ul className="flex flex-col gap-4">
              {q.data!.unidades.map((u) => (
                <li key={u.unidadeId}>
                  <UnidadeInstagram
                    u={u}
                    variasUnidades={q.data!.unidades.length > 1}
                    preco={q.data!.preco}
                    loginPronto={q.data!.loginPronto}
                  />
                </li>
              ))}
            </ul>
            {!q.data!.loginPronto && <ComoGerarToken />}
          </>
        )}
      </Estado>
    </section>
  );
}

function UnidadeInstagram({
  u,
  variasUnidades,
  preco,
  loginPronto,
}: {
  u: ConexaoInstagram;
  variasUnidades: boolean;
  preco: EstadoInstagram['preco'];
  loginPronto: boolean;
}) {
  const cliente = useQueryClient();
  const [token, setToken] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const id = `token-instagram-${u.unidadeId}`;

  async function enviar(metodo: 'PUT' | 'DELETE') {
    setErro(null);
    if (metodo === 'PUT') {
      const v = conectarInstagramSchema.safeParse({ token });
      if (!v.success) {
        setErro(v.error.issues[0]?.message ?? 'Confira o token.');
        return;
      }
    }
    setEnviando(true);
    try {
      const r = await api<EstadoInstagram>(`instagram/${u.unidadeId}`, {
        metodo,
        ...(metodo === 'PUT' ? { corpo: { token: token.trim() } } : {}),
      });
      cliente.setQueryData(CHAVE, r);
      setToken('');
      // Conectar ou desconectar muda o menu (aba Instagram e Conversas).
      void cliente.invalidateQueries({ queryKey: chaveAssinatura });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para salvar. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  const c = u.conectada;
  const formulario = (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar('PUT');
      }}
    >
      <Campo
        id={id}
        rotulo="Token de acesso"
        dica="O token gerado no painel do aplicativo na Meta. Ele fica guardado com segurança e não aparece de novo."
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={token}
        onChange={(e) => setToken(e.target.value)}
        erro={erro ?? undefined}
      />
      <Botao
        type="submit"
        variante={loginPronto ? 'secundario' : 'acao'}
        className="self-start"
        carregando={enviando}
      >
        {loginPronto ? 'Conectar pelo token' : 'Conectar o Instagram'}
      </Botao>
    </form>
  );
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
      {variasUnidades && <p className="font-semibold">{u.unidade}</p>}
      {c ? (
        <>
          <p className="flex items-center gap-2" role="status">
            <AtSign aria-hidden className="size-5" />
            <span>
              Conectado como <strong>@{c.usuario}</strong>
              {c.status === 'desconectado' && ' (a Meta recusou o token: conecte de novo)'}
            </span>
          </p>
          {c.status === 'desconectado' && loginPronto && (
            <EntrarComInstagram unidadeId={u.unidadeId} rotulo="Conectar de novo" />
          )}
          {c.status === 'conectado' && (
            <SoNoPlano recurso="bot" compacto>
              <ModoDoBot unidadeId={u.unidadeId} atual={c.botModo} />
            </SoNoPlano>
          )}
          <p className="text-sm text-tinta-suave">
            {c.ultimoWebhookEm
              ? `Último aviso da Meta: ${formatarDataHora(c.ultimoWebhookEm)}.`
              : 'Nenhum aviso da Meta ainda. Mande uma mensagem para o Direct da conta para testar.'}
            {c.tokenExpiraEm && ` O token vence em ${formatarDataHora(c.tokenExpiraEm)}.`}
          </p>
          <Botao
            variante="secundario"
            className="self-start"
            carregando={enviando}
            onClick={() => void enviar('DELETE')}
          >
            Desconectar
          </Botao>
        </>
      ) : (
        <>
          <p className="text-sm text-tinta-suave">
            {preco.incluso
              ? 'O Instagram já vem no seu plano, sem custo a mais.'
              : `Cada conta conectada soma ${formatarMoeda(preco.porConta)} por mês na sua assinatura. Desconectou, sai da cobrança.`}
          </p>
          {loginPronto ? (
            <>
              <EntrarComInstagram unidadeId={u.unidadeId} />
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer py-2.5 text-tinta-suave">
                  Prefiro colar um token
                </summary>
                <div className="flex flex-col gap-4 pt-2">
                  {formulario}
                  <ComoGerarToken />
                </div>
              </details>
            </>
          ) : (
            formulario
          )}
        </>
      )}
      {c && erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** Leva ao login da Meta; a volta é em /instagram/retorno. */
function EntrarComInstagram({ unidadeId, rotulo }: { unidadeId: string; rotulo?: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Botao
        className="self-start"
        carregando={abrindo}
        onClick={async () => {
          setErro(null);
          setAbrindo(true);
          try {
            const { url } = await api<{ url: string }>(`instagram/${unidadeId}/entrar`, {
              metodo: 'POST',
            });
            window.location.assign(url);
          } catch (e) {
            setErro(e instanceof Error ? e.message : 'Não deu para abrir o login. Tente de novo.');
            setAbrindo(false);
          }
        }}
      >
        <AtSign aria-hidden className="size-5" />
        {rotulo ?? 'Conectar com o Instagram'}
      </Botao>
      <p className="text-sm text-tinta-suave">
        Você entra na página da Meta, escolhe a conta e volta para cá. A senha não passa pelo Pente
        Fino.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** Onde as conversas do Direct aparecem (conta toda): em Conversas também ou só nesta aba. */
function LugarDoDirect({ atual }: { atual: LugarDirect }) {
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <Selecao
        id="instagram-direct-em"
        rotulo="Onde as conversas do Direct aparecem"
        value={atual}
        disabled={salvando}
        onChange={async (e) => {
          setErro(null);
          setSalvando(true);
          try {
            const r = await api<EstadoInstagram>('instagram/direct', {
              metodo: 'PUT',
              corpo: { lugar: e.target.value as LugarDirect },
            });
            cliente.setQueryData(CHAVE, r);
            // O menu e as contagens de "esperando" mudam junto.
            await cliente.invalidateQueries({ queryKey: chaveAssinatura });
            await cliente.invalidateQueries({ queryKey: ['conversas'] });
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Não deu para salvar. Tente de novo.');
          } finally {
            setSalvando(false);
          }
        }}
        opcoes={LUGARES_DIRECT.map((l) => ({ valor: l, rotulo: ROTULO_LUGAR_DIRECT[l] }))}
      />
      <p className="text-sm text-tinta-suave">
        Quem só cuida do Instagram e não usa o WhatsApp por aqui pode deixar o Direct só nesta aba:
        a tela Conversas fica só com o WhatsApp.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/**
 * Fluxo do bot no Direct (pedido do dono em 11/12/2026): o do WhatsApp ou um só do Instagram,
 * que começa como cópia e se edita na tela Bot.
 */
function FluxoDoBot({ atual }: { atual: FluxoInstagram }) {
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  async function escolher(fluxo: FluxoInstagram) {
    setErro(null);
    setSalvando(true);
    try {
      const r = await api<EstadoInstagram>('instagram/fluxo', { metodo: 'PUT', corpo: { fluxo } });
      cliente.setQueryData(CHAVE, r);
      await cliente.invalidateQueries({ queryKey: chaveBot });
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não deu para salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-borda bg-superficie p-4">
      <fieldset className="flex flex-col gap-1" disabled={salvando}>
        <legend className="mb-1 font-semibold">Fluxo do bot no Instagram</legend>
        {FLUXOS_INSTAGRAM.map((f) => (
          <label key={f} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="fluxo-instagram"
              value={f}
              checked={atual === f}
              onChange={() => void escolher(f)}
              className="size-5 accent-[var(--modulo)]"
            />
            {ROTULO_FLUXO_INSTAGRAM[f]}
          </label>
        ))}
      </fieldset>
      {atual === 'proprio' ? (
        <>
          <p className="text-sm text-tinta-suave">
            O fluxo do Instagram começa igual ao do WhatsApp. O que você mudar nele vale só no
            Direct. Se voltar para o do WhatsApp, este fica guardado.
          </p>
          <Link
            href="/bot?escopo=instagram"
            className="inline-flex min-h-11 items-center self-start font-semibold text-acao-texto underline underline-offset-4"
          >
            Editar o fluxo do Instagram
          </Link>
        </>
      ) : (
        <p className="text-sm text-tinta-suave">
          O Direct responde com o mesmo menu do WhatsApp. Mudou lá, mudou aqui.
        </p>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

/** "Responder também no Instagram" (ADR 0026, I3): desligado por padrão. */
function ModoDoBot({ unidadeId, atual }: { unidadeId: string; atual: ModoBotInstagram }) {
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Selecao
        id={`bot-instagram-${unidadeId}`}
        rotulo="O bot responde no Direct?"
        value={atual}
        disabled={salvando}
        onChange={async (e) => {
          setErro(null);
          setSalvando(true);
          try {
            await api(`bot/instagram/${unidadeId}`, {
              metodo: 'PUT',
              corpo: { modo: e.target.value as ModoBotInstagram },
            });
            await cliente.invalidateQueries({ queryKey: CHAVE });
          } catch (err) {
            setErro(err instanceof Error ? err.message : 'Não deu para salvar. Tente de novo.');
          } finally {
            setSalvando(false);
          }
        }}
        opcoes={MODOS_BOT_INSTAGRAM.map((m) => ({
          valor: m,
          rotulo: ROTULO_MODO_BOT_INSTAGRAM[m],
        }))}
      />
      <p className="text-sm text-tinta-suave">
        Só para quem escreveu, e até 24 horas depois. Pelo Instagram o bot não marca horário: manda
        o link de agendamento. Foto e PDF vão como link.
      </p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

function ComoGerarToken() {
  return (
    <details className="rounded-lg border border-borda p-4">
      <summary className="cursor-pointer font-semibold">Como gerar o token</summary>
      <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-tinta-suave">
        <li>
          No Instagram, deixe a conta como profissional e ligue{' '}
          <strong>Permitir acesso às mensagens</strong> (Configurações → Mensagens → Ferramentas
          conectadas).
        </li>
        <li>
          Aceite o convite de testador do aplicativo Pente Fino (Configurações → Apps e sites →
          Convites de testador).
        </li>
        <li>
          No painel do aplicativo na Meta, em Instagram → Configuração da API, clique em{' '}
          <strong>Gerar token</strong> na sua conta e copie: ele aparece uma vez só.
        </li>
        <li>Cole aqui e clique em Conectar o Instagram.</li>
      </ol>
    </details>
  );
}
