'use client';

// Privacidade das conversas em cada unidade (ADR 0029): por quanto tempo ficam guardadas e se quem
// escreve vira cliente sozinho.
import {
  automaticasDesligadas,
  DIAS_GUARDA,
  GUARDA_SEMPRE,
  GUARDAS_DAS_CONVERSAS,
  NOME_GUARDA,
  type PrivacidadeConversas,
  type UnidadeDoBot,
} from '@pente-fino/shared';
import { Marcador, ModalConfirmacao, Selecao } from '@pente-fino/ui';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chaveBot, chaveConversas, useAcao } from '@/lib/consultas';
import { Aviso } from '../aviso';

export function PrivacidadeDasConversas({
  u,
  podeEditar,
}: {
  u: UnidadeDoBot;
  podeEditar: boolean;
}) {
  // Prazo menor apaga o que já passou dele: confirma antes.
  const [confirmar, setConfirmar] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useAcao(
    (corpo: PrivacidadeConversas) => api(`bot/privacidade/${u.id}`, { metodo: 'PUT', corpo }),
    [chaveBot, chaveConversas],
  );
  // Enquanto grava, a tela já mostra a escolha; se falhar, volta ao que está valendo.
  const { dias, salvarContatos } = (salvar.isPending && salvar.variables) || u.privacidade;
  const mudar = async (p: Partial<PrivacidadeConversas>) => {
    setErro(null);
    try {
      await salvar.mutateAsync({ dias, salvarContatos, ...p });
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível salvar. Tente de novo.');
    }
    setConfirmar(null);
  };
  const semGuardar = automaticasDesligadas(dias);
  return (
    <div className="flex flex-col gap-3 border-t border-borda pt-4">
      <Selecao
        id={`guarda-${u.id}`}
        rotulo="Conversas do WhatsApp e do Direct"
        className="max-w-md"
        value={String(dias)}
        disabled={!podeEditar || salvar.isPending}
        onChange={(ev) => {
          const novo = Number(ev.target.value);
          if (novo < dias) setConfirmar(novo);
          else void mudar({ dias: novo });
        }}
        opcoes={GUARDAS_DAS_CONVERSAS.map((d) => ({
          valor: String(d),
          rotulo: NOME_GUARDA[d]!,
        }))}
      />
      {dias === GUARDA_SEMPRE && (
        <p className="text-sm text-tinta">
          O sistema guarda o texto das conversas desta unidade até você escolher outro prazo ou
          apagar um cliente. A conversa aberta mostra as mensagens mais recentes.
        </p>
      )}
      {semGuardar && (
        <p className="text-sm text-tinta">
          A conversa sai do sistema uma hora depois da última mensagem; se ficou com a equipe, em
          até 24 horas. Lembretes de horário, pesquisa e convites automáticos estão desligados nesta
          unidade.
        </p>
      )}
      <Marcador
        id={`salvar-contatos-${u.id}`}
        rotulo="Cadastrar em Clientes quem escrever para o bot"
        checked={salvarContatos}
        disabled={!podeEditar || salvar.isPending}
        onChange={(ev) => void mudar({ salvarContatos: ev.target.checked })}
      />
      {!salvarContatos && (
        <p className="text-sm text-tinta-suave">
          Só entra em Clientes quem marcar horário, entrar na lista de espera, responder a uma
          pergunta de &quot;Perguntar e guardar&quot; ou escolher se quer avisos (RECEBER ou SAIR).
          Quem já está em Clientes continua lá.
        </p>
      )}
      {(dias < DIAS_GUARDA || !salvarContatos) && (
        <p className="text-sm text-tinta-suave">
          Vale para o sistema. As mensagens continuam no celular, e as cópias de segurança são
          substituídas no prazo da política de privacidade.
        </p>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ModalConfirmacao
        aberto={confirmar !== null}
        titulo={confirmar === 0 ? 'Parar de guardar as conversas?' : 'Apagar as conversas antigas?'}
        descricao={
          confirmar === 0
            ? `As conversas já guardadas em ${u.nome} são apagadas nos próximos 15 minutos (as que estão com a equipe, em até 24 horas) e não dá para recuperar. Lembretes de horário, pesquisa e convites automáticos param nesta unidade, porque o bot não sabe mais com quem já falou.`
            : `As conversas de ${u.nome} com mais de ${confirmar} dias são apagadas nos próximos 15 minutos e não dá para recuperar. Lembrete de horário só sai para quem escreveu dentro desse prazo.`
        }
        textoConfirmar={confirmar === 0 ? 'Parar de guardar' : 'Apagar as antigas'}
        tom="perigo"
        carregando={salvar.isPending}
        onCancelar={() => setConfirmar(null)}
        onConfirmar={() => void mudar({ dias: confirmar! })}
      />
    </div>
  );
}
