'use client';

// Início da licença Atendimento sem a Agenda (reteste de 05/12/2026): o painel mostrava
// calendário, "Agenda ocupada" e o link de agendamento, que esta conta não tem. Aqui ficam o
// WhatsApp, as conversas e o que o cliente consegue fazer; a Agenda aparece só como adicional.
import { dataLocal, formatarMoeda, formatarNumero } from '@pente-fino/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useConversas, useTabelaPrecos } from '@/lib/consultas';
import { NumerosDoAtendimento } from './numeros-atendimento';
import { useApp } from './contexto-app';
import { Estado } from './pagina';

function Numero({ rotulo, valor, href }: { rotulo: string; valor: number; href: string }) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-1 rounded-lg border border-borda bg-superficie p-4 hover:border-borda-forte focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
    >
      <span className="text-sm text-tinta-suave">{rotulo}</span>
      <span className="font-denso text-3xl font-semibold tabular-nums">
        {formatarNumero(valor)}
      </span>
    </Link>
  );
}

const TAREFAS: { href: string; titulo: string; texto: string }[] = [
  {
    href: '/conversas',
    titulo: 'Responder quem pediu atendente',
    texto:
      'A conversa fica com a equipe até você devolver ao bot ou ela ficar parada (padrão: 2 horas, você escolhe em Mensagens).',
  },
  {
    href: '/bot?aba=respostas',
    titulo: 'Ajustar o menu e as respostas',
    texto: 'Produtos, preços, endereço e o que o bot diz em cada opção.',
  },
  {
    href: '/bot?aba=testar',
    titulo: 'Testar o bot como cliente',
    texto: 'Veja a conversa antes de o cliente ver.',
  },
];

export function InicioBot() {
  const precoAgenda = useTabelaPrecos().bot.agenda.mensal;
  const { unidadeAtiva, papeis, usuario } = useApp();
  const gestao = papeis.includes('dono') || papeis.includes('gestor');
  const conversas = useConversas(unidadeAtiva ?? 'todas');
  const hoje = dataLocal(new Date());
  const lista = conversas.data?.conversas ?? [];
  const deHoje = lista.filter((c) => dataLocal(new Date(c.atualizadoEm)) === hoje).length;
  const comBot = lista.filter((c) => c.situacao === 'bot').length;

  return (
    <div className="flex flex-col gap-6">
      <Estado consulta={conversas}>
        {() => {
          const d = conversas.data!;
          return (
            <section aria-labelledby="inicio-whatsapp" className="flex flex-col gap-4">
              <h2 id="inicio-whatsapp" className="text-lg font-semibold">
                WhatsApp
              </h2>
              {d.conectado ? (
                <p className="rounded-lg border border-borda bg-superficie p-4">
                  <span className="font-semibold">Conectado.</span> O bot está respondendo as
                  mensagens.
                </p>
              ) : (
                <Link
                  href="/bot"
                  className="flex flex-col gap-1 rounded-lg border-2 border-perigo-texto bg-superficie p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                >
                  <span className="font-semibold">O WhatsApp está desconectado</span>
                  <span className="text-tinta-suave">
                    O bot não responde ninguém até conectar. Toque para conectar pelo QR Code.
                  </span>
                </Link>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <Numero rotulo="Esperando atendente" valor={d.aguardando} href="/conversas" />
                <Numero rotulo="Conversas de hoje" valor={deHoje} href="/conversas" />
                <Numero rotulo="Com o bot agora" valor={comBot} href="/conversas" />
              </div>
            </section>
          );
        }}
      </Estado>

      {gestao && <NumerosDoAtendimento />}

      <section aria-labelledby="inicio-tarefas" className="flex flex-col gap-3">
        <h2 id="inicio-tarefas" className="text-lg font-semibold">
          O que fazer por aqui
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {TAREFAS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                className="flex h-full flex-col gap-1 rounded-lg border border-borda bg-superficie p-4 hover:border-borda-forte focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              >
                <span className="flex items-center justify-between gap-2 font-semibold">
                  {t.titulo}
                  <ArrowRight aria-hidden className="size-4 shrink-0" />
                </span>
                <span className="text-sm text-tinta-suave">{t.texto}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {!usuario.agenda && (
        <aside
          aria-label="Adicional que não está no seu plano"
          className="flex flex-col gap-2 rounded-lg border border-dashed border-borda-forte bg-superficie p-4"
        >
          <p className="text-sm text-tinta-suave">Adicional, não incluído no seu plano</p>
          <p className="font-semibold">Agenda: {formatarMoeda(precoAgenda)} por mês</p>
          <p className="text-tinta-suave">
            Com ela, o bot marca horário pela conversa, o cliente recebe lembrete e você ganha o
            link de agendamento.
          </p>
          {papeis.includes('dono') ? (
            <Link
              href="/configuracoes?aba=assinatura"
              className="self-start font-semibold underline underline-offset-4 hover:decoration-modulo"
            >
              Ver na assinatura
            </Link>
          ) : (
            <p className="text-sm text-tinta-suave">Fale com o dono da conta para adicionar.</p>
          )}
        </aside>
      )}
    </div>
  );
}
