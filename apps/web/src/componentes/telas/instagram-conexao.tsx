'use client';

// Instagram adicional (ADR 0026): o dono cola o token gerado no painel do aplicativo na
// Meta e vê a conta conectada de cada unidade. O token nunca volta para a tela.
import {
  conectarInstagramSchema,
  formatarDataHora,
  formatarMoeda,
  type ConexaoInstagram,
  type EstadoInstagram,
} from '@pente-fino/shared';
import { Botao, Campo } from '@pente-fino/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Aviso } from '../aviso';
import { Estado } from '../pagina';

const CHAVE = ['instagram'];

export function InstagramConexao() {
  const q = useQuery({ queryKey: CHAVE, queryFn: () => api<EstadoInstagram>('instagram') });
  return (
    <section aria-labelledby="titulo-instagram" className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-instagram" className="text-xl font-semibold">
          Instagram
        </h2>
        <p className="text-tinta-suave">
          Conecte o Instagram de cada unidade para ver o Direct junto com o WhatsApp e, quando
          quiser, deixar o bot responder. A conta precisa ser profissional (Empresa ou Criador de
          conteúdo).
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
            <ul className="flex flex-col gap-4">
              {q.data!.unidades.map((u) => (
                <li key={u.unidadeId}>
                  <UnidadeInstagram
                    u={u}
                    variasUnidades={q.data!.unidades.length > 1}
                    preco={q.data!.preco}
                  />
                </li>
              ))}
            </ul>
            <ComoGerarToken />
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
}: {
  u: ConexaoInstagram;
  variasUnidades: boolean;
  preco: EstadoInstagram['preco'];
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
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para salvar. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  const c = u.conectada;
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
          <p className="text-sm text-tinta-suave">
            {preco.incluso
              ? 'O Instagram já vem no seu plano, sem custo a mais.'
              : `Cada conta conectada soma ${formatarMoeda(preco.porConta)} por mês na sua assinatura. Desconectou, sai da cobrança.`}
          </p>
          <Botao type="submit" className="self-start" carregando={enviando}>
            Conectar o Instagram
          </Botao>
        </form>
      )}
      {c && erro && <Aviso tom="erro">{erro}</Aviso>}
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
