'use client';

import {
  type CancelamentoNaTela,
  formatarData,
  MOTIVOS_CANCELAMENTO,
  type MotivoCancelamento,
  NOME_MOTIVO_CANCELAMENTO,
} from '@pente-fino/shared';
import { Botao, Campo, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import Link from 'next/link';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chaveAssinatura, useAcao } from '@/lib/consultas';
import { Aviso } from '../aviso';

const dia = (d: string) => formatarData(`${d}T12:00:00Z`);
const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não deu para fazer isso agora. Tente de novo.';

/**
 * Cancelar a assinatura deste negócio, ou desfazer até o último dia pago (ADR 0037). Tudo o que
 * acontece fica escrito antes de confirmar: até quando usa, o que para e até quando os dados ficam.
 */
export function CancelarAssinatura({ c, nomePlano }: { c: CancelamentoNaTela; nomePlano: string }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoCancelamento | ''>('');
  const [detalhe, setDetalhe] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const cancelar = useAcao(
    () =>
      api('conta/assinatura/cancelar', {
        metodo: 'POST',
        corpo: { motivo, detalhe: detalhe.trim() || undefined },
      }),
    [chaveAssinatura],
  );
  const desfazer = useAcao(
    () => api('conta/assinatura/desfazer-cancelamento', { metodo: 'POST' }),
    [chaveAssinatura],
  );
  const { plano } = c;

  async function aoConfirmar() {
    if (!motivo) return setErro('Escolha o motivo.');
    setErro(null);
    try {
      await cancelar.mutateAsync(undefined);
      setAberto(false);
      setMotivo('');
      setDetalhe('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }
  async function aoDesfazer() {
    setErro(null);
    try {
      await desfazer.mutateAsync(undefined);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  const baixar = (
    <Link
      href="/configuracoes?aba=exportar"
      className="font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
    >
      Baixar meus dados
    </Link>
  );

  if (c.marcadoPara)
    return (
      <section
        aria-labelledby="titulo-cancelamento"
        className="flex flex-col items-start gap-3 rounded-lg border border-borda-forte bg-superficie p-5"
      >
        <h2 id="titulo-cancelamento" className="text-xl font-semibold">
          Assinatura cancelada
        </h2>
        <p className="text-tinta-suave">
          Você usa tudo até {dia(c.marcadoPara)} e nada mais será cobrado. Depois, o sistema fica só
          para consulta por 90 dias. Antes disso, aproveite para {baixar}.
        </p>
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <Botao onClick={aoDesfazer} carregando={desfazer.isPending}>
          Continuar com a assinatura
        </Botao>
      </section>
    );
  if (!plano.pode) return null;

  const consequencias =
    plano.tipo === 'teste'
      ? ['A cobrança em aberto é cancelada.', 'O teste grátis continua como estava.']
      : [
          plano.tipo === 'agendado'
            ? `Você usa tudo até ${dia(plano.ate!)}, que já está pago. Até lá, dá para desfazer.`
            : 'Não há período pago pela frente: o sistema fica só para consulta agora.',
          'Nada mais é cobrado, e o que estiver em aberto é cancelado.',
          `${plano.tipo === 'agendado' ? 'Depois, o' : 'O'} bot e as mensagens automáticas param.`,
          `Seus dados ficam guardados até ${dia(plano.apagaEm!)}. Para voltar, é só assinar de novo.`,
          'Só este negócio é cancelado. Os outros do seu login continuam.',
        ];
  return (
    <section
      aria-labelledby="titulo-cancelamento"
      className="flex flex-col items-start gap-3 border-t border-borda pt-6"
    >
      <h2 id="titulo-cancelamento" className="text-lg font-semibold">
        Cancelar a assinatura
      </h2>
      <p className="text-tinta-suave">
        Sem multa e sem falar com ninguém.{' '}
        {plano.tipo === 'agendado' && `Você continua usando até ${dia(plano.ate!)}. `}
        Vale só para este negócio.
      </p>
      <Botao variante="secundario" onClick={() => setAberto(true)}>
        Cancelar a assinatura
      </Botao>
      <ModalConfirmacao
        aberto={aberto}
        titulo={`Cancelar o ${nomePlano}?`}
        textoConfirmar="Cancelar a assinatura"
        tom="perigo"
        carregando={cancelar.isPending}
        onConfirmar={() => void aoConfirmar()}
        onCancelar={() => {
          setAberto(false);
          setErro(null);
        }}
        descricao={
          <div className="flex flex-col gap-4">
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              {consequencias.map((t) => (
                <li key={t}>{t}</li>
              ))}
              {plano.tipo !== 'teste' && c.clubeOnline > 0 && (
                <li className="font-semibold text-aviso-texto">
                  {c.clubeOnline === 1
                    ? '1 cliente paga o clube pelo link: essa cobrança para hoje e não volta se você desfizer.'
                    : `${c.clubeOnline} clientes pagam o clube pelo link: essas cobranças param hoje e não voltam se você desfizer.`}
                </li>
              )}
              {plano.arrependimento && (
                <li>
                  Você assinou há até 7 dias: se quiser o dinheiro de volta, peça pelo nosso suporte
                  nesse prazo.
                </li>
              )}
            </ul>
            <p>Quer uma cópia de tudo? {baixar}.</p>
            <Selecao
              id="motivo-cancelamento"
              rotulo="Por que está cancelando?"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoCancelamento)}
              opcoes={[
                { valor: '', rotulo: 'Escolha' },
                ...MOTIVOS_CANCELAMENTO.map((m) => ({
                  valor: m,
                  rotulo: NOME_MOTIVO_CANCELAMENTO[m],
                })),
              ]}
            />
            <Campo
              id="detalhe-cancelamento"
              rotulo="Quer contar mais? (opcional)"
              maxLength={300}
              value={detalhe}
              onChange={(e) => setDetalhe(e.target.value)}
            />
            {erro && <Aviso tom="erro">{erro}</Aviso>}
          </div>
        }
      />
    </section>
  );
}
