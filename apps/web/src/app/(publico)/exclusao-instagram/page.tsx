// Andamento do pedido de exclusão de dados do Instagram (ADR 0026, I5). A Meta mostra este endereço,
// com o código, a quem pediu. Sem dado pessoal na página: só o código e as datas.
import {
  CODIGO_EXCLUSAO_INSTAGRAM,
  formatarDataHora,
  type PedidoExclusaoPublico,
} from '@pente-fino/shared';
import type { Metadata } from 'next';
import { EMAIL_PRIVACIDADE } from '@/lib/site';
import { Suspense } from 'react';
import { urlDaApi } from '@/lib/servidor/sessao';

export const metadata: Metadata = {
  title: 'Exclusão de dados do Instagram',
  robots: { index: false, follow: false },
};

async function buscar(codigo: string): Promise<PedidoExclusaoPublico | 'fora' | null> {
  if (!CODIGO_EXCLUSAO_INSTAGRAM.test(codigo)) return null;
  const r = await fetch(`${urlDaApi()}/publico/exclusao-instagram/${codigo}`, {
    cache: 'no-store',
  }).catch(() => null);
  if (r?.status === 404) return null;
  return r?.ok ? ((await r.json()) as PedidoExclusaoPublico) : 'fora';
}

async function Andamento({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string | string[] }>;
}) {
  const { codigo } = await searchParams;
  const p = await buscar(typeof codigo === 'string' ? codigo.trim().toUpperCase() : '');
  return (
    <>
      {p === 'fora' ? (
        <p>Não deu para consultar agora. Tente de novo em alguns minutos.</p>
      ) : !p ? (
        <p>Não achamos pedido com esse código. Confira o endereço que a Meta mostrou.</p>
      ) : (
        <>
          <p className="text-tinta-suave">
            Código <strong className="text-tinta">{p.codigo}</strong>, recebido em{' '}
            {formatarDataHora(p.recebidoEm)}.
          </p>
          {!p.concluidoEm ? (
            <p>
              Pedido em andamento. A exclusão costuma terminar em minutos e leva no máximo 15 dias.
            </p>
          ) : p.encontrou ? (
            <p>
              Concluído em {formatarDataHora(p.concluidoEm)}. Apagamos as conversas e o acesso do
              Instagram ligados a esse pedido.
            </p>
          ) : (
            <p>
              Concluído em {formatarDataHora(p.concluidoEm)}. Não havia dados guardados com a
              identificação que a Meta enviou.
            </p>
          )}
        </>
      )}
    </>
  );
}

export default function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ codigo?: string | string[] }>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Exclusão de dados do Instagram</h1>
      {/* O código vem no endereço: o resto da página sai pronto, só o andamento espera. */}
      <Suspense fallback={<p role="status">Consultando o pedido...</p>}>
        <Andamento searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-tinta-suave">
        Conversou com um negócio pelo Instagram e quer apagar as mensagens? Escreva para{' '}
        <a href={`mailto:${EMAIL_PRIVACIDADE}`} className="underline underline-offset-4">
          {EMAIL_PRIVACIDADE}
        </a>{' '}
        com o seu nome de usuário.
      </p>
    </div>
  );
}
