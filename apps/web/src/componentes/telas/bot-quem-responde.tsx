'use client';

// A quem o bot responde em cada unidade (ADR 0028 e 0029): para quem usa o WhatsApp pessoal no
// negócio.
import { ETIQUETA_PESSOAL, type ModoEtiqueta, type UnidadeDoBot } from '@pente-fino/shared';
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
  // Escolheu "só quem tem" ou "menos quem tem" e ainda falta dizer a etiqueta.
  const [escolhendo, setEscolhendo] = useState<ModoEtiqueta | null>(null);
  const [criando, setCriando] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [retorno, setRetorno] = useState<{ tom: 'sucesso' | 'erro'; texto: string } | null>(null);
  const salvar = useAcao(
    (corpo: { etiquetaId: string | null; modo: ModoEtiqueta }) =>
      api(`bot/quem-responde/${u.id}`, { metodo: 'PUT', corpo }),
    [chaveBot, chaveEtiquetas, chaveConversas],
  );
  const marcar = useAcao(
    (id: string) => api<{ clientes: number }>(`etiquetas/${id}/atendidos`, { corpo: {} }),
    [chaveEtiquetas, chavesOperacao.clientes, chaveConversas],
  );
  const modo = escolhendo ?? (u.soEtiqueta ? u.modoEtiqueta : null);
  // A etiqueta de agora só vale para a regra de agora: trocar de regra pede a etiqueta de novo.
  const atualId = escolhendo ? '' : (u.soEtiqueta?.id ?? '');
  const escolher = async (etiquetaId: string | null) => {
    setRetorno(null);
    try {
      await salvar.mutateAsync({ etiquetaId, modo: modo ?? 'so' });
      setEscolhendo(null);
      setCriando(false);
    } catch (e) {
      setRetorno({ tom: 'erro', texto: mensagemDe(e) });
    }
  };
  const atual = etiquetas.data?.find((e) => e.id === atualId);
  const parado = !podeEditar || salvar.isPending || !etiquetas.data;
  return (
    <div className="flex flex-col gap-3 border-t border-borda pt-4">
      <Selecao
        id={`quem-responde-${u.id}`}
        rotulo="A quem o bot responde"
        className="max-w-md"
        value={modo ?? ''}
        disabled={parado}
        dica="Usa o seu WhatsApp pessoal? Separe família e amigos por uma etiqueta: o bot fica quieto com eles."
        onChange={(ev) => {
          const v = ev.target.value as ModoEtiqueta | '';
          setRetorno(null);
          setCriando(false);
          if (!v) {
            setEscolhendo(null);
            if (u.soEtiqueta) void escolher(null);
          } else if (u.soEtiqueta && v === u.modoEtiqueta) setEscolhendo(null);
          else setEscolhendo(v);
        }}
        opcoes={[
          { valor: '', rotulo: 'Todos que escreverem' },
          { valor: 'exceto', rotulo: 'Todos, menos quem tem uma etiqueta' },
          { valor: 'so', rotulo: 'Só quem tem uma etiqueta' },
        ]}
      />
      {modo && !criando && (
        <Selecao
          id={`etiqueta-do-bot-${u.id}`}
          rotulo={modo === 'exceto' ? 'Nunca responder a quem tem' : 'Responder só a quem tem'}
          className="max-w-md"
          value={atualId}
          disabled={parado}
          onChange={(ev) => {
            if (ev.target.value === NOVA) setCriando(true);
            else if (ev.target.value) void escolher(ev.target.value);
          }}
          opcoes={[
            ...(atualId ? [] : [{ valor: '', rotulo: 'Escolha a etiqueta…' }]),
            ...(etiquetas.data ?? []).map((e) => ({ valor: e.id, rotulo: e.nome })),
            { valor: NOVA, rotulo: 'Criar uma etiqueta…' },
          ]}
        />
      )}
      {escolhendo && (
        <p className="text-sm text-tinta-suave">
          A mudança só vale depois que você escolher a etiqueta.
        </p>
      )}
      {criando && (
        <NovaEtiqueta
          id={`quem-responde-nova-${u.id}`}
          inicial={
            modo === 'exceto' &&
            !etiquetas.data?.some((e) => e.nome.toLowerCase() === ETIQUETA_PESSOAL.toLowerCase())
              ? ETIQUETA_PESSOAL
              : ''
          }
          onCancelar={() => setCriando(false)}
          onCriada={(e) => escolher(e.id)}
        />
      )}
      {atual && u.modoEtiqueta === 'exceto' && (
        <div className="flex flex-col gap-2 text-sm text-tinta-suave">
          <p className="text-tinta">
            {atual.clientes === 0
              ? 'Ninguém tem esta etiqueta ainda: o bot responde a todos.'
              : `${atual.clientes} ${atual.clientes === 1 ? 'contato tem' : 'contatos têm'} esta etiqueta e não ${atual.clientes === 1 ? 'recebe' : 'recebem'} resposta do bot.`}
          </p>
          <p>
            Quem escreve pela primeira vez ainda recebe o bot. Em{' '}
            <Link href="/conversas" className="font-semibold underline underline-offset-4">
              Conversas
            </Link>
            , abra a pessoa e toque em &quot;É contato pessoal&quot;: ela ganha a etiqueta, a
            conversa guardada é apagada e as próximas mensagens não entram no sistema.
          </p>
        </div>
      )}
      {atual && u.modoEtiqueta === 'so' && (
        <div className="flex flex-col gap-2 text-sm text-tinta-suave">
          <p className="text-tinta">
            {atual.clientes === 0
              ? 'Ninguém tem esta etiqueta ainda: o bot não está respondendo a ninguém.'
              : `${atual.clientes} ${atual.clientes === 1 ? 'cliente tem' : 'clientes têm'} esta etiqueta.`}
          </p>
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
