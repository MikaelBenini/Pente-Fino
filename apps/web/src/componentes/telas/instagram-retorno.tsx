'use client';

// Volta do login da Meta (ADR 0026, I5): manda o código para a API trocar pelo token e, se o login
// liberou mais de uma conta, pergunta qual fica nesta unidade.
import type { ResultadoLoginInstagram } from '@pente-fino/shared';
import { Botao } from '@pente-fino/ui';
import { useQueryClient } from '@tanstack/react-query';
import { AtSign, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { chaveAssinatura } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { CabecalhoPagina } from '../pagina';
import { CHAVE_INSTAGRAM } from './instagram-conexao';

const textoDe = (e: unknown) =>
  e instanceof Error ? e.message : 'Não deu para conectar. Comece de novo.';

export function RetornoInstagram() {
  const q = useSearchParams();
  const codigo = q.get('code')?.replace(/#_$/, '') ?? '';
  const estado = q.get('state') ?? '';
  const rota = useRouter();
  const cliente = useQueryClient();
  const [erro, setErro] = useState<string | null>(
    codigo && estado
      ? null
      : q.get('error') === 'access_denied'
        ? 'Você saiu do login da Meta sem liberar a conta. Nada mudou.'
        : 'O login da Meta voltou incompleto. Comece de novo.',
  );
  const [contas, setContas] = useState<{ id: string; usuario: string }[] | null>(null);
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  // O código vale uma vez só: o efeito repetido não pode gastar de novo.
  const enviado = useRef(false);

  async function pronto() {
    await cliente.invalidateQueries({ queryKey: CHAVE_INSTAGRAM });
    void cliente.invalidateQueries({ queryKey: chaveAssinatura });
    rota.replace('/instagram?aba=conta');
  }

  useEffect(() => {
    if (enviado.current || !codigo || !estado) return;
    enviado.current = true;
    api<ResultadoLoginInstagram>('instagram/retorno', { corpo: { codigo, estado } })
      .then((r) => (r.tipo === 'escolher' ? setContas(r.contas) : pronto()))
      .catch((e: unknown) => setErro(textoDe(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez, com o que veio no endereço
  }, []);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <CabecalhoPagina titulo="Conectar o Instagram" />
      {erro ? (
        <>
          <Aviso tom="erro">{erro}</Aviso>
          <Link
            href="/instagram?aba=conta"
            className="inline-flex min-h-11 items-center self-start font-semibold text-acao-texto underline underline-offset-4"
          >
            Voltar para Conta e bot
          </Link>
        </>
      ) : contas ? (
        <section aria-labelledby="titulo-escolha" className="flex flex-col gap-3">
          <h2 id="titulo-escolha" className="text-xl font-semibold">
            Qual conta fica nesta unidade?
          </h2>
          <ul className="flex flex-col gap-2">
            {contas.map((c) => (
              <li key={c.id}>
                <Botao
                  variante="secundario"
                  carregando={escolhendo === c.id}
                  disabled={escolhendo !== null}
                  onClick={async () => {
                    setEscolhendo(c.id);
                    try {
                      await api<ResultadoLoginInstagram>('instagram/retorno/escolha', {
                        corpo: { contaIg: c.id },
                      });
                      await pronto();
                    } catch (e) {
                      setErro(textoDe(e));
                    }
                  }}
                >
                  <AtSign aria-hidden className="size-5" />
                  {c.usuario}
                </Botao>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p role="status" className="flex items-center gap-3 text-tinta-suave">
          <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          Conectando a conta...
        </p>
      )}
    </div>
  );
}
