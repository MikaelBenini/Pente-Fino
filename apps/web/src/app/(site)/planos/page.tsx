import {
  comPrecos,
  DIAS_TESTE,
  formatarMoeda,
  INSTAGRAM_LIBERADO,
  type TabelaPrecosPlanos,
} from '@pente-fino/shared';
import { Bot, Check } from 'lucide-react';
import { LinkBotao } from '@/componentes/site/link-botao';
import type { Metadata } from 'next';
import { CartoesPlanos } from '@/componentes/site/cartoes-planos';
import { ComparativoPlanos } from '@/componentes/site/comparativo-planos';
import { EscolhaPublico } from '@/componentes/site/escolha-publico';
import { EventoDaPagina } from '@/componentes/site/evento-da-pagina';
import { TrilhaGoogle } from '@/componentes/site/trilha-google';
import { type Pergunta, Perguntas } from '@/componentes/site/perguntas';
import { PERGUNTA_PRAZO_OFICIAL, PERGUNTA_QR_OU_OFICIAL } from '@/conteudo/whatsapp-oficial';
import { tabelaDoSite } from '@/lib/servidor/precos';
import { ofertasJsonLd, URL_SITE } from '@/lib/site';
import { LinkCadastro, OfertaLancamento } from '@/componentes/site/oferta-lancamento';

const METADADOS: Metadata = {
  title: 'Planos e preços',
  description: `Bot de WhatsApp para qualquer negócio por {{bot.mensal}}/mês e o sistema completo para barbearia e beleza a partir de {{agenda.mensal}}/mês. ${DIAS_TESTE} dias grátis, sem cartão e sem fidelidade.`,
  alternates: { canonical: '/planos' },
};

export async function generateMetadata(): Promise<Metadata> {
  return comPrecos(METADADOS, await tabelaDoSite());
}

const PERGUNTAS: readonly Pergunta[] = [
  {
    pergunta: 'Preciso de cartão para testar?',
    resposta: `Não. São ${DIAS_TESTE} dias com tudo do plano escolhido. No fim do teste você decide se assina; nada é cobrado sozinho.`,
  },
  {
    pergunta: 'Tem fidelidade ou multa para cancelar?',
    resposta: `Não. No mensal, você cancela quando quiser e usa até o fim do mês pago. No anual, o valor é cobrado de uma vez, com desconto ({{economia}}).`,
  },
  {
    pergunta: 'Posso trocar de plano depois?',
    resposta:
      'Pode, para cima ou para baixo, na tela Assinatura, sem falar com ninguém. Subir vale na hora. Para descer, a conta precisa caber no limite do plano novo (unidades e profissionais ativos).',
  },
  {
    pergunta: 'O que conta como profissional?',
    resposta:
      'Cada profissional ativo que atende na agenda. Dono, gestor e recepção não contam no limite.',
  },
  {
    pergunta: 'O bot de WhatsApp cobra por mensagem?',
    resposta: `Pelo QR Code, não. Pela API oficial da Meta, quem cobra por mensagem é a Meta, direto no seu cartão. O bot usa o WhatsApp do próprio negócio e responde com menus que você mesmo programa (o assistente com IA é opcional). Está incluso no Pro e no Premium; no Básico, é contratado à parte (mais {{automacoes.mensal}} por mês). Só o bot, sem o sistema: Bot de WhatsApp, {{bot.mensal}} por mês por número.`,
  },
  PERGUNTA_QR_OU_OFICIAL,
  PERGUNTA_PRAZO_OFICIAL,
  {
    pergunta: 'Preciso pagar hospedagem ou domínio para ter o site?',
    resposta:
      'Hospedagem, não: todo plano traz o site do negócio, com serviços, preços, equipe, fotos e o botão de agendar, em seupentefino.com.br/s/seu-negocio. Quer um endereço só seu (seunegocio.com.br)? Você paga só o registro do domínio e aponta para nós; o cadeado de segurança (HTTPS) fica por nossa conta. E não tem site para manter: mudou o preço no sistema, o site já mostra o novo.',
  },
  {
    pergunta: 'Dá para atender o Instagram pelo sistema?',
    resposta: `${INSTAGRAM_LIBERADO ? 'Dá.' : 'Em breve: está em liberação pela Meta.'} O Direct do Instagram aparece no painel, numa aba própria ou junto com o WhatsApp, como você preferir. Nos planos com o bot, ele também responde no Direct, com o fluxo do WhatsApp ou um só do Instagram. Você também publica e agenda fotos por ali. Já vem no Pro e no Premium; no Agenda, no Básico e no Bot de WhatsApp, {{instagram.mensal}} por mês por conta. Segue as regras da Meta: quem escreve primeiro é sempre o cliente.`,
  },
  {
    pergunta: 'E os meus dados se eu sair?',
    resposta:
      'São seus. O dono exporta clientes, comandas e despesas em planilha a qualquer momento. Depois de cancelar, os dados ficam guardados por 90 dias para você pedir a exportação; então são apagados.',
  },
  {
    pergunta: 'Já uso uma planilha. Perco o histórico?',
    resposta:
      'Não. A configuração guiada importa clientes, serviços e preços da sua planilha antes do primeiro atendimento.',
  },
];

function jsonLd(tabela: TabelaPrecosPlanos) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Pente Fino',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS',
    url: `${URL_SITE}/planos`,
    offers: [
      ofertasJsonLd(tabela),
      // Vitrine (04/12/2026): o bot de WhatsApp para qualquer negócio.
      {
        '@type': 'Offer',
        name: 'Bot de WhatsApp',
        price: (tabela.bot.numero.mensal / 100).toFixed(2),
        priceCurrency: 'BRL',
      },
    ],
  };
}

export default async function Pagina() {
  const tabela = await tabelaDoSite();
  return (
    <>
      <script
        type="application/ld+json"
        // JSON montado aqui, sem dado de usuário; "<" escapado para não fechar o <script>.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd(tabela)).replace(/</g, '\\u003c'),
        }}
      />
      {/* Site S3: trilha de navegação para o Google. */}
      <TrilhaGoogle pagina="Planos e preços" caminho="/planos" />
      {/* Site T3: quem chegou nos planos. */}
      <EventoDaPagina nome="view_planos" />
      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pt-14 pb-16 sm:px-6 sm:pt-20">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
          <p className="font-denso text-lg font-semibold tracking-widest text-modulo-texto uppercase">
            Planos e preços
          </p>
          <h1 className="font-denso text-5xl leading-[0.95] font-bold uppercase sm:text-6xl">
            Do bot de WhatsApp ao sistema completo
          </h1>
          <p className="text-lg text-tinta-suave">
            {DIAS_TESTE} dias grátis com tudo do plano. Sem cartão, sem fidelidade, sem taxa de
            implantação.
          </p>
        </div>
        {/* ADR 0036: o bot e o sistema são para públicos diferentes; cada um vê só o seu. */}
        <EscolhaPublico
          inicial="sistema"
          precoBot={formatarMoeda(tabela.bot.numero.mensal)}
          precoSistema={formatarMoeda(tabela.planos.agenda.mensal)}
          bot={
            <section
              aria-labelledby="plano-bot"
              className="grid gap-6 rounded-2xl border border-modulo/70 bg-superficie p-6 md:grid-cols-[1fr_auto] md:items-center"
            >
              <div className="flex flex-col gap-3">
                <h2 id="plano-bot" className="flex items-center gap-3 text-2xl font-semibold">
                  <Bot aria-hidden className="size-7 text-modulo-texto" /> Bot de WhatsApp, para
                  qualquer negócio
                </h2>
                <p className="font-denso text-4xl font-bold tabular-nums">
                  {formatarMoeda(tabela.bot.numero.mensal)}
                  <span className="font-sans text-base font-normal text-tinta-suave">
                    {' '}
                    por mês, por número de WhatsApp
                  </span>
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {[
                    'Menu do seu jeito, respondendo na hora',
                    'Produtos e preços com foto ou PDF, pedido e orçamento',
                    'Atendente assume quando precisa',
                    'Pelo QR Code ou pela API oficial da Meta',
                  ].map((i) => (
                    <li key={i} className="flex gap-2">
                      <Check aria-hidden className="mt-1 size-4 shrink-0 text-acao-texto" />
                      {i}
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-tinta-suave">
                  Atende com horário marcado? Some a Agenda por mais{' '}
                  {formatarMoeda(tabela.bot.agenda.mensal)}/mês.
                </p>
              </div>
              <LinkBotao href="/cadastro?licenca=atendimento&plano=agenda" grande>
                Testar o bot grátis
              </LinkBotao>
            </section>
          }
          sistema={
            <div className="flex flex-col gap-16">
              <div className="flex flex-col gap-10">
                <h2 className="font-denso text-3xl font-bold uppercase">
                  Sistema completo para barbearia e beleza
                </h2>
                <CartoesPlanos />
              </div>
              <section aria-labelledby="comparativo" className="flex flex-col gap-6">
                <h2 id="comparativo" className="font-denso text-4xl font-bold uppercase">
                  O que vem em cada plano
                </h2>
                <div className="revelar">
                  <ComparativoPlanos />
                </div>
                <p className="text-sm text-tinta-suave">
                  “Em breve” é recurso em construção: entra no plano indicado sem aumento de preço
                  quando for lançado.
                </p>
              </section>
            </div>
          }
        />
      </section>

      <OfertaLancamento />

      <section
        aria-labelledby="duvidas"
        className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-16 sm:px-6"
      >
        <h2 id="duvidas" className="font-denso text-4xl font-bold uppercase">
          Dúvidas sobre os planos
        </h2>
        <Perguntas itens={comPrecos(PERGUNTAS, tabela)} />
      </section>

      <section className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 pb-20 text-center sm:px-6">
        <h2 className="font-denso text-4xl font-bold uppercase">Comece hoje, decida depois</h2>
        <LinkCadastro grande>Criar conta grátis</LinkCadastro>
      </section>
    </>
  );
}
