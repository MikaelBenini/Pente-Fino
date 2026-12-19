'use client';

// Agendamento online (pedido do dono em 15/12/2026): tudo o que faz o cliente marcar sozinho num
// lugar só, no menu Atendimento. Link, página e regras vieram de Configurações; a tela dentro do
// WhatsApp (ADR 0039), de Bot → Conexão.
import type { ConexaoBot, UnidadeDetalhe } from '@pente-fino/shared';
import { SecoesAgrupadas, type GrupoDeSecoes } from '@pente-fino/ui';
import { useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { chaveBot, useConexaoBot, useUnidadesDetalhe } from '@/lib/consultas';
import { useApp } from '../contexto-app';
import { CabecalhoPagina, Estado } from '../pagina';
import { TelaDeAgendamento } from './bot-oficial';
import { LinkAgendamento } from './link-e-importacao';
import { PerguntasAntesDeMarcar } from './perguntas-agendamento';
import { MarcarPelaConversa, RegrasDeAgendamento } from './regras-agendamento';

const SECOES = ['link', 'pagina-publica', 'regras'];

export function TelaAgendamentoOnline() {
  const { menu } = useApp();
  const pedida = useSearchParams().get('aba');
  // A tela no WhatsApp fica logo abaixo do link (o dono não achou a seção separada, 15/12/2026).
  const doWhatsapp = pedida === 'whatsapp';
  const [aba, setAba] = useState(
    doWhatsapp ? 'link' : pedida && SECOES.includes(pedida) ? pedida : 'link',
  );
  // Sem o bot no plano não há número ligado pela Meta, e o bloco só confundiria.
  const comBot = menu.some((i) => i.id === 'bot');
  const grupos: GrupoDeSecoes[] = [
    {
      titulo: 'Onde o cliente marca',
      secoes: [
        {
          id: 'link',
          rotulo: comBot ? 'Link e WhatsApp' : 'Link de agendamento',
          descricao: comBot
            ? 'O link de cada unidade e como o cliente marca pelo WhatsApp: por mensagens ou numa tela.'
            : 'O endereço de cada unidade para o cliente marcar sozinho.',
          conteudo: (
            <div className="flex flex-col gap-10">
              <LinkAgendamento />
              {comBot && <TelaNoWhatsapp rolar={doWhatsapp} />}
            </div>
          ),
        },
        {
          id: 'pagina-publica',
          rotulo: 'Página pública',
          descricao: 'Como a página de agendamento aparece para o cliente.',
          conteudo: <PaginaPublica />,
        },
      ],
    },
    {
      titulo: 'Como marca',
      secoes: [
        {
          id: 'regras',
          rotulo: 'Regras de horários',
          descricao: 'Antecedência, prazo para cancelar, lembretes e perguntas antes de marcar.',
          conteudo: <RegrasEPerguntas />,
        },
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-8">
      <CabecalhoPagina titulo="Agendamento online" pergunta="Como o cliente marca sozinho?" />
      <SecoesAgrupadas rotulo="Agendamento online" atual={aba} onTrocar={setAba} grupos={grupos} />
    </div>
  );
}

/** A tela de agendamento dentro do WhatsApp, por unidade: só no número ligado pela API oficial. */
function TelaNoWhatsapp({ rolar }: { rolar: boolean }) {
  const unidades = useUnidadesDetalhe();
  const titulo = useRef<HTMLElement>(null);
  // Quem veio de Bot → Conexão cai direto aqui.
  useEffect(() => {
    if (rolar && unidades.data) titulo.current?.scrollIntoView({ block: 'start' });
  }, [rolar, unidades.data]);
  return (
    <section
      ref={titulo}
      aria-labelledby="titulo-tela-whatsapp"
      className="flex max-w-3xl scroll-mt-24 flex-col gap-3"
    >
      <h3 id="titulo-tela-whatsapp" className="text-xl font-semibold">
        Marcar pelo WhatsApp
      </h3>
      <Estado consulta={unidades}>
        {() => (
          <>
            <p className="text-tinta-suave">
              Como o cliente marca quando escolhe “Agendar” na conversa com o bot. Pelas mensagens
              funciona no QR Code e na API oficial; a tela, só na API oficial da Meta.
            </p>
            <ul className="flex flex-col divide-y divide-borda rounded-lg border border-borda bg-superficie">
              {unidades.data!.map((u) => (
                <TelaDaUnidade key={u.id} u={u} varias={unidades.data!.length > 1} />
              ))}
            </ul>
          </>
        )}
      </Estado>
    </section>
  );
}

function TelaDaUnidade({ u, varias }: { u: UnidadeDetalhe; varias: boolean }) {
  const { papeis } = useApp();
  const cliente = useQueryClient();
  const conexao = useConexaoBot(u.id, true);
  const c = conexao.data;
  const guardar = (novo: ConexaoBot) => {
    cliente.setQueryData([...chaveBot, 'conexao', u.id], novo);
    void cliente.invalidateQueries({ queryKey: chaveBot });
  };
  const naOficial = c?.tipo === 'oficial' && c.status === 'conectado' && !!c.oficial?.tela;
  return (
    <li className="flex flex-col gap-4 p-4">
      {varias && <p className="font-semibold">{u.nome}</p>}
      <MarcarPelaConversa unidadeId={u.id} />
      {conexao.isPending ? null : naOficial ? (
        <TelaDeAgendamento
          unidadeId={u.id}
          tela={c.oficial!.tela!}
          podeMudar={papeis.includes('dono')}
          onMudar={guardar}
        />
      ) : (
        <p className="text-sm text-tinta-suave">
          Marcar numa tela do WhatsApp:{' '}
          {c?.tipo === 'oficial'
            ? 'o número da API oficial está desconectado.'
            : 'só na API oficial; esta unidade está no QR Code.'}{' '}
          <Link
            href="/bot?aba=conexao"
            className="font-semibold text-modulo-texto underline-offset-4 hover:underline"
          >
            Ver a conexão
          </Link>
        </p>
      )}
    </li>
  );
}

// O editor da página é grande: só baixa para quem usa.
const AparenciaDoAgendamento = dynamic(() =>
  import('./minha-pagina').then((m) => m.AparenciaDoAgendamento),
);

/** Como a página de agendamento aparece: o editor fica na Minha página ou, sem o site, aqui. */
function PaginaPublica() {
  const { menu } = useApp();
  if (!menu.some((i) => i.id === 'pagina')) return <AparenciaDoAgendamento />;
  return (
    <div className="flex max-w-3xl flex-col gap-2 rounded-lg border border-borda bg-superficie p-4">
      <p className="text-tinta-suave">
        Você muda a aparência na Minha página, junto com o seu site: cor, logotipo, capa, mensagem
        de boas-vindas e a prévia que aparece quando o link é enviado no WhatsApp e nas redes.
      </p>
      <Link
        href="/pagina?secao=agendamento"
        className="inline-flex min-h-11 items-center gap-2 self-start font-semibold text-modulo-texto underline-offset-4 hover:underline"
      >
        Personalizar a página de agendamento
      </Link>
    </div>
  );
}

/** As regras da unidade e as perguntas: valem para o link, o bot e a tela no WhatsApp. */
function RegrasEPerguntas() {
  return (
    <div className="flex flex-col gap-10">
      <RegrasDeAgendamento />
      <section aria-labelledby="titulo-perguntas" className="flex flex-col gap-3">
        <h3 id="titulo-perguntas" className="text-xl font-semibold">
          Perguntas antes de marcar
        </h3>
        <PerguntasAntesDeMarcar />
      </section>
    </div>
  );
}
