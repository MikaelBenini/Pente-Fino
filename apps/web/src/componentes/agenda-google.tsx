'use client';

// Perfil → Agenda Google (ADR 0030): quem atende conecta a própria conta, escolhe se os
// compromissos de lá fecham o horário aqui e desconecta.
import { formatarDataHora, type EstadoAgendaGoogle } from '@pente-fino/shared';
import { Botao, Marcador, ModalConfirmacao } from '@pente-fino/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ErroApi } from '@/lib/api';
import { useAcao } from '@/lib/consultas';
import { Aviso } from './aviso';

export const CHAVE_AGENDA_GOOGLE = ['me', 'agenda-google'] as const;

const consultaGoogle = {
  queryKey: CHAVE_AGENDA_GOOGLE,
  queryFn: () => api<EstadoAgendaGoogle>('me/agenda-google'),
  retry: false,
} as const;

/** Falso só quando já se sabe que a pessoa não tem a opção (sem as chaves ou sem atender). */
export function useTemAgendaGoogle(): boolean {
  const e = useQuery(consultaGoogle);
  return e.isPending || !!(e.data && (e.data.disponivel || e.data.conectada));
}

export function AgendaGoogle() {
  const estado = useQuery({
    ...consultaGoogle,
    // Acabou de conectar: mostra a primeira sincronização quando ela terminar.
    refetchInterval: (q) => {
      const c = q.state.data?.conectada;
      return c?.status === 'conectado' && !c.sincronizadaEm ? 5_000 : false;
    },
  });
  const [erro, setErro] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  // A escolha aparece no toque, antes da resposta da API.
  const [escolha, setEscolha] = useState<boolean | null>(null);
  const entrar = useAcao(() => api<{ url: string }>('me/agenda-google/entrar', { corpo: {} }), []);
  const mudar = useAcao(
    (ocupar: boolean) => api('me/agenda-google', { metodo: 'PUT', corpo: { ocupar } }),
    [CHAVE_AGENDA_GOOGLE],
  );
  const sair = useAcao(() => api('me/agenda-google', { metodo: 'DELETE' }), [CHAVE_AGENDA_GOOGLE]);
  const c = estado.data?.conectada;
  if (!estado.data || (!estado.data.disponivel && !c)) return null;

  const acao = async (fn: () => Promise<unknown>) => {
    setErro(null);
    try {
      await fn();
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.');
    }
  };
  const conectar = () =>
    acao(async () => {
      const { url } = await entrar.mutateAsync(undefined);
      window.location.assign(url);
    });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-google">
      <h3 id="titulo-google" className="text-lg font-semibold">
        Agenda Google
      </h3>
      <div className="flex flex-col gap-4 rounded-lg border border-borda bg-superficie p-4">
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {c?.status === 'conectado' ? (
          <>
            <p>
              Conectada. Seus horários aparecem no calendário &quot;Pente Fino&quot; da sua conta
              Google, com o serviço e o primeiro nome do cliente.
            </p>
            {c.comErro ? (
              <Aviso tom="aviso">
                A última sincronização não terminou. O sistema tenta de novo a cada minuto; se
                continuar assim, desconecte e conecte de novo.
              </Aviso>
            ) : (
              <p className="text-sm text-tinta-suave" role="status">
                {c.sincronizadaEm
                  ? `Última conferência: ${formatarDataHora(c.sincronizadaEm)}. Mudanças levam até 3 minutos.`
                  : 'Enviando seus próximos horários...'}
              </p>
            )}
            <div className="flex flex-col gap-1">
              <Marcador
                id="google-ocupar"
                rotulo="Fechar meu horário aqui quando eu tiver compromisso no Google"
                checked={escolha ?? c.ocupar}
                disabled={escolha !== null || (!c.podeOcupar && !c.ocupar)}
                onChange={(ev) => {
                  const ocupar = ev.target.checked;
                  setEscolha(ocupar);
                  void acao(() => mudar.mutateAsync(ocupar)).finally(() => setEscolha(null));
                }}
              />
              <p className="text-sm text-tinta-suave">
                {c.podeOcupar
                  ? 'Vale para o calendário principal. O sistema vê só o início e o fim, nunca o título, e a equipe vê "Compromisso no Google".'
                  : 'Falta a permissão de ver os períodos ocupados. Para usar, desconecte, conecte de novo e deixe as caixas marcadas.'}
              </p>
            </div>
            <p className="text-sm text-tinta-suave">
              As duas agendas andam juntas: mover um horário no Google remarca aqui, e apagar
              cancela. O cliente é avisado como nas mudanças feitas pelo sistema. Se o horário
              estiver ocupado ou fora do expediente, o evento volta ao lugar e você recebe um aviso.
            </p>
            <Botao variante="secundario" className="self-start" onClick={() => setSaindo(true)}>
              Desconectar
            </Botao>
          </>
        ) : (
          <>
            {c ? (
              <Aviso tom="aviso">
                O Google encerrou o acesso e seus horários pararam de ir para lá. Conecte de novo.
              </Aviso>
            ) : (
              <p className="text-tinta-suave">
                Veja seus horários marcados no Google do celular, num calendário separado. Se
                quiser, seus compromissos de lá também fecham o horário aqui.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Botao
                carregando={entrar.isPending}
                disabled={!estado.data.disponivel}
                onClick={() => void conectar()}
              >
                {c ? 'Conectar de novo' : 'Conectar a Agenda Google'}
              </Botao>
              {c && (
                <Botao
                  variante="secundario"
                  carregando={sair.isPending}
                  onClick={() => void acao(() => sair.mutateAsync(undefined))}
                >
                  Deixar desconectada
                </Botao>
              )}
            </div>
          </>
        )}
      </div>
      <ModalConfirmacao
        aberto={saindo}
        titulo="Desconectar a Agenda Google?"
        descricao={
          'O calendário "Pente Fino" sai da sua conta Google, com os horários passados também, e os compromissos de lá deixam de fechar a sua agenda. Os horários marcados no sistema não mudam.'
        }
        textoConfirmar="Desconectar"
        carregando={sair.isPending}
        onCancelar={() => setSaindo(false)}
        onConfirmar={async () => {
          await acao(() => sair.mutateAsync(undefined));
          setSaindo(false);
        }}
      />
    </section>
  );
}
