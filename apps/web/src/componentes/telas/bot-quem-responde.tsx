'use client';

// A quem o bot responde em cada unidade (ADR 0028): para quem usa o WhatsApp pessoal no negócio.
import type { UnidadeDoBot } from '@pente-fino/shared';
import { Botao, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import Link from 'next/link';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import {
  chaveBot,
  chaveConversas,
  chaveEtiquetas,
  chavesOperacao,
  useAcao,
  useEtiquetas,
} from '@/lib/consultas';
import { Aviso } from '../aviso';
import { NovaEtiqueta } from '../etiquetas';

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.';
const NOVA = 'nova';

export function QuemOBotResponde({ u, podeEditar }: { u: UnidadeDoBot; podeEditar: boolean }) {
  const etiquetas = useEtiquetas();
  const [criando, setCriando] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [retorno, setRetorno] = useState<{ tom: 'sucesso' | 'erro'; texto: string } | null>(null);
  const salvar = useAcao(
    (etiquetaId: string | null) =>
      api(`bot/quem-responde/${u.id}`, { metodo: 'PUT', corpo: { etiquetaId } }),
    [chaveBot, chaveEtiquetas, chaveConversas],
  );
  const marcar = useAcao(
    (id: string) => api<{ clientes: number }>(`etiquetas/${id}/atendidos`, { corpo: {} }),
    [chaveEtiquetas, chavesOperacao.clientes, chaveConversas],
  );
  const escolher = async (id: string | null) => {
    setRetorno(null);
    try {
      await salvar.mutateAsync(id);
    } catch (e) {
      setRetorno({ tom: 'erro', texto: mensagemDe(e) });
    }
  };
  const atual = etiquetas.data?.find((e) => e.id === u.soEtiqueta?.id);
  return (
    <div className="flex flex-col gap-3 border-t border-borda pt-4">
      <Selecao
        id={`quem-responde-${u.id}`}
        rotulo="A quem o bot responde"
        className="max-w-md"
        value={u.soEtiqueta?.id ?? ''}
        disabled={!podeEditar || salvar.isPending || !etiquetas.data}
        dica="Usa o seu WhatsApp pessoal? Escolha uma etiqueta: o bot fica quieto com família e amigos."
        onChange={(ev) => {
          if (ev.target.value === NOVA) setCriando(true);
          else void escolher(ev.target.value || null);
        }}
        opcoes={[
          { valor: '', rotulo: 'Todos que escreverem' },
          ...(etiquetas.data ?? []).map((e) => ({
            valor: e.id,
            rotulo: `Só quem tem a etiqueta ${e.nome}`,
          })),
          { valor: NOVA, rotulo: 'Criar uma etiqueta…' },
        ]}
      />
      {criando && (
        <NovaEtiqueta
          id={`quem-responde-nova-${u.id}`}
          onCancelar={() => setCriando(false)}
          onCriada={async (e) => {
            setCriando(false);
            await escolher(e.id);
          }}
        />
      )}
      {u.soEtiqueta && (
        <div className="flex flex-col gap-2 text-sm text-tinta-suave">
          {atual && (
            <p className="text-tinta">
              {atual.clientes === 0
                ? 'Ninguém tem esta etiqueta ainda: o bot não está respondendo a ninguém.'
                : `${atual.clientes} ${atual.clientes === 1 ? 'cliente tem' : 'clientes têm'} esta etiqueta.`}
            </p>
          )}
          <p>
            Quem escrever e não estiver em Clientes aparece em{' '}
            <Link href="/conversas" className="font-semibold underline underline-offset-4">
              Conversas
            </Link>{' '}
            só com o nome e o número, sem a mensagem, com o botão para pôr a etiqueta. Lembretes de
            horário continuam saindo, e a resposta a eles vale para todos.
          </p>
          {podeEditar && (
            <Botao variante="secundario" className="self-start" onClick={() => setMarcando(true)}>
              Pôr em quem já foi atendido
            </Botao>
          )}
        </div>
      )}
      {retorno && <Aviso tom={retorno.tom}>{retorno.texto}</Aviso>}
      <ModalConfirmacao
        aberto={marcando}
        titulo={`Pôr a etiqueta ${u.soEtiqueta?.nome ?? ''} em quem já foi atendido?`}
        descricao="Todos os clientes com pelo menos um atendimento fechado, em qualquer unidade, ganham a etiqueta e passam a ser respondidos pelo bot."
        textoConfirmar="Pôr a etiqueta"
        carregando={marcar.isPending}
        onCancelar={() => setMarcando(false)}
        onConfirmar={async () => {
          setRetorno(null);
          try {
            const r = await marcar.mutateAsync(u.soEtiqueta!.id);
            setRetorno({
              tom: 'sucesso',
              texto:
                r.clientes === 0
                  ? 'Todos os clientes atendidos já tinham a etiqueta.'
                  : `${r.clientes} ${r.clientes === 1 ? 'cliente ganhou' : 'clientes ganharam'} a etiqueta.`,
            });
          } catch (e) {
            setRetorno({ tom: 'erro', texto: mensagemDe(e) });
          }
          setMarcando(false);
        }}
      />
    </div>
  );
}
