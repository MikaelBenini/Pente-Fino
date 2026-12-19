'use client';

// Vários números de WhatsApp na unidade (ADR 0042): os números a mais aparecem no cartão da
<<<<<<< HEAD
// unidade, abaixo do principal. Cada um tem nome, as próprias conversas e conecta pelo QR Code ou
// pela API oficial da Meta; as mensagens automáticas continuam saindo só pelo principal.
=======
// unidade, abaixo do principal. Cada um tem nome, as próprias conversas e o próprio QR Code; as
// mensagens automáticas continuam saindo só pelo principal.
>>>>>>> origin/main
import {
  formatarMoeda,
  formatarTelefone,
  nomeNumeroSchema,
  type EstadoNumeroWhatsapp,
<<<<<<< HEAD
  type JanelaDaMeta,
  type NumeroWhatsapp,
  type NumerosDaUnidade,
  type TipoConexaoWhatsapp,
=======
  type NumeroWhatsapp,
  type NumerosDaUnidade,
>>>>>>> origin/main
} from '@pente-fino/shared';
import { Botao, Campo, ModalConfirmacao } from '@pente-fino/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ErroApi } from '@/lib/api';
import { chaveBot, useAcao, useEstadoNumero, useNumerosWhatsapp } from '@/lib/consultas';
import { Aviso } from '../aviso';
import { Ficha } from '../pagina';
import { PassosParaConectar, RiscoDoNumero } from './bot';
<<<<<<< HEAD
import { ApiOficial, AvisoVerificacaoMeta, ComoConectar, PainelOficial } from './bot-oficial';
=======
>>>>>>> origin/main

const mensagemDe = (e: unknown) =>
  e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.';

const NOME_STATUS: Record<NumeroWhatsapp['status'], string> = {
  conectado: 'Conectado',
  aguardando_qr: 'Esperando o QR Code',
  desconectado: 'Desconectado',
};

export function OutrosNumeros({
  unidadeId,
  podeEditar,
<<<<<<< HEAD
  janela,
=======
>>>>>>> origin/main
}: {
  unidadeId: string;
  /** Pôr e tirar número é do dono (muda a assinatura); conectar e renomear, da gestão. */
  podeEditar: boolean;
<<<<<<< HEAD
  /** A janela da Meta, quando a API oficial está liberada para quem vê a tela. */
  janela: JanelaDaMeta | null;
=======
>>>>>>> origin/main
}) {
  const consulta = useNumerosWhatsapp(unidadeId, true);
  const lista = consulta.data;
  if (!lista) return null;
  const adicionais = lista.numeros.filter((n) => !n.principal);
  // Sem número a mais e sem poder pôr um, o bloco não tem o que mostrar.
  if (!adicionais.length && !podeEditar) return null;
  return (
    <section
      aria-labelledby={`outros-numeros-${unidadeId}`}
      className="flex flex-col gap-3 border-t border-borda pt-4"
    >
      <div className="flex flex-col gap-1">
        <h3 id={`outros-numeros-${unidadeId}`} className="font-semibold">
          Outros números
        </h3>
        <p className="text-sm text-tinta-suave">
          Um para vendas, outro para o pós-venda: cada número tem as próprias conversas, e quem
          escreve recebe a resposta pelo número em que escreveu. Lembretes e mensagens automáticas
          saem só pelo número principal.
        </p>
      </div>
      {adicionais.length > 0 && (
        <ul className="flex flex-col divide-y divide-borda rounded-md border border-borda">
          {adicionais.map((n) => (
<<<<<<< HEAD
            <NumeroAdicional
              key={n.id}
              unidadeId={unidadeId}
              n={n}
              podeEditar={podeEditar}
              janela={janela}
              semVerificacao={lista.metaSemVerificacao}
            />
=======
            <NumeroAdicional key={n.id} unidadeId={unidadeId} n={n} podeEditar={podeEditar} />
>>>>>>> origin/main
          ))}
        </ul>
      )}
      {podeEditar && <PorNumero lista={lista} />}
    </section>
  );
}

function precoTexto(lista: NumerosDaUnidade): string {
  return lista.ciclo === 'anual'
    ? `${formatarMoeda(lista.precoCada)} por mês, no plano anual`
    : `${formatarMoeda(lista.precoCada)} por mês`;
}

function PorNumero({ lista }: { lista: NumerosDaUnidade }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState('');
  const por = useAcao(
    () =>
      api<NumerosDaUnidade>(`bot/numeros/${lista.unidadeId}`, {
        metodo: 'POST',
        corpo: { nome },
      }),
    [chaveBot],
  );
  if (lista.bloqueio) return <p className="text-sm text-tinta-suave">{lista.bloqueio}</p>;
  if (!aberto)
    return (
      <div>
        <Botao variante="secundario" onClick={() => setAberto(true)}>
          Pôr outro número
        </Botao>
      </div>
    );
  const valido = nomeNumeroSchema.safeParse(nome).success;
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    if (!valido) return;
    por.mutate(undefined, {
      onSuccess: () => {
        setNome('');
        setAberto(false);
      },
    });
  };
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-md border border-borda p-3">
      <Campo
        id={`novo-numero-${lista.unidadeId}`}
        rotulo="Nome do número"
        placeholder="Ex.: Vendas"
        maxLength={40}
        autoFocus
        value={nome}
        onChange={(ev) => setNome(ev.target.value)}
      />
      <p className="text-sm">
        Soma <strong className="tabular-nums">{precoTexto(lista)}</strong> na assinatura. Depois de
        pôr, conecte o celular do número pelo QR Code.
      </p>
      {por.error && <Aviso tom="erro">{mensagemDe(por.error)}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" carregando={por.isPending} disabled={!valido}>
          Pôr o número
        </Botao>
        <Botao type="button" variante="secundario" onClick={() => setAberto(false)}>
          Cancelar
        </Botao>
      </div>
    </form>
  );
}

function NumeroAdicional({
  unidadeId,
  n,
  podeEditar,
<<<<<<< HEAD
  janela,
  semVerificacao,
=======
>>>>>>> origin/main
}: {
  unidadeId: string;
  n: NumeroWhatsapp;
  podeEditar: boolean;
<<<<<<< HEAD
  janela: JanelaDaMeta | null;
  /** A empresa ainda não é verificada pela Meta (limite de números dela). */
  semVerificacao: boolean;
}) {
  const cliente = useQueryClient();
  const chaveEstado = [...chaveBot, 'numeros', unidadeId, n.id];
  // Aberto = conectando agora (o QR fica na tela e a consulta acompanha a leitura) ou na API
  // oficial (a consulta traz os textos aprovados, o gasto e o limite da Meta).
  const [aberto, setAberto] = useState(n.status === 'aguardando_qr' || n.tipo === 'oficial');
  const [renomeando, setRenomeando] = useState(false);
  const [nome, setNome] = useState(n.nome);
  const [tirando, setTirando] = useState(false);
  const [voltando, setVoltando] = useState(false);
  const [jeito, setJeito] = useState<TipoConexaoWhatsapp>('qr');
  const consulta = useEstadoNumero(unidadeId, n.id, aberto);
  const e: NumeroWhatsapp & Partial<EstadoNumeroWhatsapp> = consulta.data ?? n;
  const conectado = e.status === 'conectado';
  const oficial = e.tipo === 'oficial';
  /** Ligando pela Meta: o QR Code e os avisos dele saem da frente. */
  const pelaMeta = oficial || (jeito === 'oficial' && janela !== null && podeEditar);
  const caiu = !conectado && !!e.caiuEm && (!aberto || oficial);
  const guardar = (r: EstadoNumeroWhatsapp) => {
    cliente.setQueryData(chaveEstado, r);
    void cliente.invalidateQueries({ queryKey: [...chaveBot, 'numeros', unidadeId], exact: true });
  };
=======
}) {
  const cliente = useQueryClient();
  const chaveEstado = [...chaveBot, 'numeros', unidadeId, n.id];
  // Aberto = conectando agora (o QR fica na tela e a consulta acompanha a leitura).
  const [aberto, setAberto] = useState(n.status === 'aguardando_qr');
  const [renomeando, setRenomeando] = useState(false);
  const [nome, setNome] = useState(n.nome);
  const [tirando, setTirando] = useState(false);
  const consulta = useEstadoNumero(unidadeId, n.id, aberto);
  const e: NumeroWhatsapp & Partial<EstadoNumeroWhatsapp> = consulta.data ?? n;
  const conectado = e.status === 'conectado';
  const caiu = !conectado && !!e.caiuEm && !aberto;
>>>>>>> origin/main

  const conectar = useAcao(
    () =>
      api<EstadoNumeroWhatsapp>(`bot/numeros/${unidadeId}/${n.id}/conectar`, { metodo: 'POST' }),
    [],
  );
  const gerarQr = () =>
    conectar.mutate(undefined, {
      onSuccess: (r) => {
        cliente.setQueryData(chaveEstado, r);
        setAberto(true);
      },
    });
  const renomear = useAcao(
    () =>
      api<NumerosDaUnidade>(`bot/numeros/${unidadeId}/${n.id}`, {
        metodo: 'PUT',
        corpo: { nome },
      }),
    [chaveBot],
  );
  const tirar = useAcao(
    () => api<NumerosDaUnidade>(`bot/numeros/${unidadeId}/${n.id}`, { metodo: 'DELETE' }),
    [chaveBot],
  );
<<<<<<< HEAD
  const voltar = useAcao(
    () =>
      api<EstadoNumeroWhatsapp>(`bot/numeros/${unidadeId}/${n.id}/oficial`, {
        metodo: 'DELETE',
      }),
    [],
  );
=======
>>>>>>> origin/main

  const salvarNome = (ev: FormEvent) => {
    ev.preventDefault();
    if (!nomeNumeroSchema.safeParse(nome).success) return;
    renomear.mutate(undefined, { onSuccess: () => setRenomeando(false) });
  };

  return (
    <li className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {renomeando ? (
          <form onSubmit={salvarNome} className="flex flex-wrap items-end gap-2">
            <Campo
              id={`nome-numero-${n.id}`}
              rotulo="Nome do número"
              maxLength={40}
              autoFocus
              value={nome}
              onChange={(ev) => setNome(ev.target.value)}
            />
            <Botao type="submit" carregando={renomear.isPending}>
              Salvar
            </Botao>
            <Botao
              type="button"
              variante="secundario"
              onClick={() => {
                setNome(n.nome);
                setRenomeando(false);
              }}
            >
              Cancelar
            </Botao>
          </form>
        ) : (
          <span>
            <span className="block font-semibold">{n.nome}</span>
            <span className="text-sm text-tinta-suave tabular-nums">
              {e.numero ? formatarTelefone(e.numero) : 'Nenhum número conectado'}
            </span>
          </span>
        )}
        <Ficha
          tom={
            conectado ? 'acao' : caiu ? 'perigo' : e.status === 'aguardando_qr' ? 'aviso' : 'neutro'
          }
        >
          {caiu ? 'Caiu' : NOME_STATUS[e.status]}
        </Ficha>
      </div>

      {caiu && (
        <Aviso tom="erro">
<<<<<<< HEAD
          {oficial
            ? 'A Meta encerrou o acesso a este número, e quem escreve para ele fica sem resposta. Conecte de novo pela Meta ou volte para o QR Code.'
            : 'Este número caiu e quem escreve para ele fica sem resposta. Toque em “Reconectar” e leia o QR Code de novo.'}
        </Aviso>
      )}

      {oficial && e.oficial && <PainelOficial o={e.oficial} />}

      {!conectado && !oficial && podeEditar && janela && (
        <ComoConectar nome={`jeito-${n.id}`} valor={jeito} onTrocar={setJeito} />
      )}

      {aberto && !conectado && !pelaMeta && <RiscoDoNumero />}

      {!conectado && !oficial && pelaMeta && semVerificacao && <AvisoVerificacaoMeta />}

      {!conectado && pelaMeta && podeEditar && janela && (
        <ApiOficial<EstadoNumeroWhatsapp>
          unidadeId={unidadeId}
          janela={janela}
          rota={`bot/numeros/${unidadeId}/${n.id}/oficial`}
          onConectar={(r) => {
            setJeito('qr');
            setAberto(true);
            guardar(r);
          }}
        />
      )}

      {aberto && !pelaMeta && e.status === 'aguardando_qr' && (
=======
          Este número caiu e quem escreve para ele fica sem resposta. Toque em “Reconectar” e leia o
          QR Code de novo.
        </Aviso>
      )}

      {aberto && !conectado && <RiscoDoNumero />}

      {aberto && e.status === 'aguardando_qr' && (
>>>>>>> origin/main
        <div className="flex flex-col items-start gap-4 sm:flex-row">
          <div className="grid size-56 shrink-0 place-items-center rounded-md border border-borda bg-white p-2">
            {e.qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL gerada pela API
              <img
                src={e.qr}
                alt={`QR Code para conectar o número ${n.nome}`}
                className="size-full"
              />
            ) : (
              <span className="text-sm text-tinta-suave">Gerando o QR Code…</span>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <PassosParaConectar />
            <p className="text-sm text-tinta-suave">
              Use o celular do número {n.nome}, não o do principal. Esta tela avisa quando conectar.
            </p>
            {e.teste && (
              <p className="text-sm font-semibold text-aviso-texto">
                WhatsApp de teste: este QR Code não conecta de verdade.
              </p>
            )}
          </div>
        </div>
      )}

<<<<<<< HEAD
      {aberto && conectado && !oficial && (
=======
      {aberto && conectado && (
>>>>>>> origin/main
        <p role="status" className="text-sm font-semibold">
          Conectado! O bot já responde quem escreve para o número {n.nome}.
        </p>
      )}

<<<<<<< HEAD
      {(e.erro || conectar.error || renomear.error || tirar.error || voltar.error) && (
        <Aviso tom="erro">
          {e.erro ?? mensagemDe(conectar.error ?? renomear.error ?? tirar.error ?? voltar.error)}
=======
      {(e.erro || conectar.error || renomear.error || tirar.error) && (
        <Aviso tom="erro">
          {e.erro ?? mensagemDe(conectar.error ?? renomear.error ?? tirar.error)}
>>>>>>> origin/main
        </Aviso>
      )}

      {!renomeando && (
        <div className="flex flex-wrap gap-2">
<<<<<<< HEAD
          {!conectado && !pelaMeta && (
=======
          {!conectado && (
>>>>>>> origin/main
            <Botao carregando={conectar.isPending} onClick={gerarQr}>
              {e.status === 'aguardando_qr'
                ? 'Gerar outro QR Code'
                : caiu
                  ? 'Reconectar'
                  : 'Conectar pelo QR Code'}
            </Botao>
          )}
<<<<<<< HEAD
          {oficial && (
            <Botao variante="secundario" onClick={() => setVoltando(true)}>
              Voltar para o QR Code
            </Botao>
          )}
=======
>>>>>>> origin/main
          <Botao variante="secundario" onClick={() => setRenomeando(true)}>
            Renomear
          </Botao>
          {podeEditar && (
            <Botao variante="secundario" onClick={() => setTirando(true)}>
              Tirar o número
            </Botao>
          )}
        </div>
      )}

      <ModalConfirmacao
<<<<<<< HEAD
        aberto={voltando}
        titulo={`Voltar o número ${n.nome} para o QR Code?`}
        descricao="O número sai da API oficial e fica desconectado até alguém ler o QR Code com o celular dele. Na Meta, o número continua na sua conta."
        textoConfirmar="Voltar para o QR Code"
        carregando={voltar.isPending}
        onConfirmar={() =>
          voltar.mutate(undefined, {
            onSuccess: (r) => {
              setVoltando(false);
              guardar(r);
            },
          })
        }
        onCancelar={() => setVoltando(false)}
      />

      <ModalConfirmacao
=======
>>>>>>> origin/main
        aberto={tirando}
        titulo={`Tirar o número ${n.nome}?`}
        descricao="O bot para de responder neste número e o valor dele sai da assinatura. As conversas que já aconteceram continuam em Conversas, sem ter por onde responder."
        textoConfirmar="Tirar o número"
        tom="perigo"
        carregando={tirar.isPending}
        onConfirmar={() => tirar.mutate(undefined, { onSuccess: () => setTirando(false) })}
        onCancelar={() => setTirando(false)}
      />
    </li>
  );
}
