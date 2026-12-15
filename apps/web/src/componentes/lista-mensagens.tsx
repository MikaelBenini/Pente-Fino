'use client';

import { formatarDataHora, type MensagemDoCliente } from '@pente-fino/shared';
import { cn } from '@pente-fino/ui';
import { useEffect, useRef } from 'react';

// Testes da conta de QA (05/12/2026): "não enviada" não dizia se a mensagem ainda ia sair, se
// saiu ou por que não saiu. Cada estado com o seu nome, e o motivo quando não saiu.
const SITUACAO_ENVIO: Partial<Record<MensagemDoCliente['status'], string>> = {
  pendente: 'na fila para enviar',
  aguardando: 'sai quando o cliente responder',
  enviada: 'enviada',
  falhou: 'falha no envio',
  descartada: 'não enviada',
};

/**
 * Mensagens do WhatsApp como no celular: cliente à esquerda, o negócio à direita
 * ("Equipe" quando alguém respondeu, "Bot" no automático; auditoria de 06/12/2026). Desce
 * sozinha até a última quando chega mensagem nova.
 */
export function ListaMensagens({
  mensagens,
  className,
  rotulo = 'Mensagens do WhatsApp',
}: {
  mensagens: readonly MensagemDoCliente[];
  className?: string;
  /** Nome da lista para leitor de tela (no Direct, "Mensagens do Instagram"). */
  rotulo?: string;
}) {
  const lista = useRef<HTMLOListElement>(null);
  const ultima = mensagens.at(-1)?.id;
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ultima]);
  return (
    <ol
      ref={lista}
      aria-label={rotulo}
      className={cn(
        'flex flex-col gap-2 overflow-y-auto rounded-md border border-borda bg-superficie-2 p-3',
        className,
      )}
    >
      {mensagens.map((m) => {
        const doCliente = m.direcao === 'entrada';
        const situacao = SITUACAO_ENVIO[m.status];
        return (
          <li
            key={m.id}
            className={cn(
              'max-w-[85%] rounded-lg border px-3 py-2',
              doCliente
                ? 'self-start border-borda bg-superficie'
                : 'self-end border-acao-texto/30 bg-superficie',
            )}
          >
            <p className="text-sm break-words whitespace-pre-line">
              {m.texto || (
                <span className="italic text-tinta-suave">(áudio, foto ou figurinha)</span>
              )}
            </p>
            <p className="mt-1 text-xs text-tinta-suave">
              {doCliente ? 'Cliente' : m.daEquipe ? 'Equipe' : 'Bot'} ·{' '}
              {formatarDataHora(m.criadoEm)}
              {situacao && (
                <span
                  className={
                    m.status === 'falhou' || m.status === 'descartada' ? 'text-perigo-texto' : ''
                  }
                >
                  {' '}
                  · {situacao}
                  {m.motivo && `: ${m.motivo}`}
                </span>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
