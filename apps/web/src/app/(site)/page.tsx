import { comPrecos, DIAS_TESTE, formatarMoeda, type TabelaPrecosPlanos } from '@pente-fino/shared';
import {
  CalendarCheck,
  Check,
  ClipboardList,
  Scissors,
  Sparkles,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BotaoVideo } from '@/componentes/site/botao-video';
import { LinkBotao } from '@/componentes/site/link-botao';
import { LinkCadastro } from '@/componentes/site/oferta-lancamento';
import { ParceiroNomi } from '@/componentes/site/parceiro-nomi';
import { type Pergunta, Perguntas } from '@/componentes/site/perguntas';
import { SlidesTelas, type SlideTela } from '@/componentes/site/slides-telas';
import { VideoApresentacao } from '@/componentes/site/video-apresentacao';
import { ConversaWhatsapp, TELAS } from '@/componentes/site/vitrine';
import { tabelaDoSite } from '@/lib/servidor/precos';

// Página inicial de volta ao foco em barbearia e beleza (pedido do dono em 27/12/2026). O
// atendimento no WhatsApp para qualquer negócio agora é o Nomi, parceiro, no fim da página e em
// /parceiros; a Licença Atendimento continua valendo para quem já assinou.

export const metadata: Metadata = {
  title: { absolute: 'Pente Fino · Sistema para barbearia, salão e estética com o lucro real' },
  description: `Agenda, comanda, caixa, comissão e avisos no WhatsApp para barbearia, salão, estética e tatuagem. Você vê quanto sobrou por serviço, profissional e unidade. ${DIAS_TESTE} dias grátis.`,
  alternates: { canonical: '/' },
};

interface Produto {
  id: string;
  icone: LucideIcon;
  nome: string;
  paraQuem: string;
  /** O preço do cartão, da tabela que vale hoje (as frases usam os marcadores de `comPrecos`). */
  preco: (t: TabelaPrecosPlanos) => number;
  detalhePreco: string;
  itens: readonly string[];
  extra?: string;
  /** O resto do link de cadastro (o cupom da oferta entra sozinho enquanto vale). */
  acao: { rotulo: string; extra: string };
  saibaMais?: readonly { rotulo: string; href: string }[];
  destaque?: boolean;
}

const PRODUTOS: readonly Produto[] = [
  {
    id: 'barbearia',
    icone: Scissors,
    nome: 'Sistema para barbearia',
    paraQuem: 'Agenda, comanda, caixa e comissão num lugar só.',
    preco: (t) => t.planos.agenda.mensal,
    detalhePreco: 'por mês, no plano Agenda',
    itens: [
      'Agenda e link para o cliente marcar sozinho',
      'Site do negócio, sem pagar hospedagem',
      'O barbeiro lança no celular, a recepção fecha',
      'Comissão calculada sem planilha',
      'Pix, cartão e dinheiro conferidos no caixa do dia',
      'Lucro real por serviço, barbeiro e unidade',
      'Bot que marca sozinho do Pro em diante; no Básico, à parte',
    ],
    extra:
      'O plano Agenda traz a agenda, o link, o site e os avisos no WhatsApp. Comanda, caixa e comissão entram no Básico, {{basico.mensal}}/mês.',
    acao: {
      rotulo: 'Testar grátis',
      extra: 'licenca=barbearia&plano=agenda',
    },
    saibaMais: [
      { rotulo: 'Ver tudo do sistema', href: '/recursos' },
      { rotulo: 'Para barbearia', href: '/barbearia' },
    ],
    destaque: true,
  },
  {
    id: 'beleza',
    icone: Sparkles,
    nome: 'Beleza, estética e tatuagem',
    paraQuem: 'Salão, unhas e sobrancelhas, clínica de estética, estúdio de tatuagem.',
    preco: (t) => t.planos.agenda.mensal,
    detalhePreco: 'por mês, no plano Agenda',
    itens: [
      'Tudo do sistema completo, com as palavras do seu ramo',
      'Pacotes de sessões com saldo',
      'Ficha e anamnese protegidas, fotos de antes e depois',
      'Termo de consentimento assinado pelo link',
    ],
    extra:
      'O plano Agenda traz a agenda, o link, o site e os avisos no WhatsApp. Pacotes, comanda e caixa entram no Básico, {{basico.mensal}}/mês.',
    acao: { rotulo: 'Testar grátis', extra: 'licenca=beleza&plano=agenda' },
    saibaMais: [
      { rotulo: 'Salão e unhas', href: '/sistema-para-salao-de-beleza' },
      { rotulo: 'Estética', href: '/sistema-para-clinica-de-estetica' },
      { rotulo: 'Tatuagem', href: '/sistema-para-estudio-de-tatuagem' },
    ],
  },
];

const SLIDES: readonly SlideTela[] = [
  {
    tela: TELAS.financeiro,
    titulo: 'Quanto sobrou no mês',
    texto: 'Entradas, despesas, comissão e o resultado, sem planilha.',
    alt: 'Tela do financeiro com o resultado do mês',
  },
  {
    tela: TELAS.agenda,
    titulo: 'Agenda do dia',
    texto: 'Horários marcados pelo link, pela conversa e pela recepção.',
    alt: 'Agenda do dia com os horários de cada profissional',
  },
  {
    tela: TELAS.celularComanda,
    titulo: 'Comanda no celular',
    texto: 'O profissional lança o que fez e a recepção só fecha.',
    alt: 'Comanda aberta no celular com os serviços e o total',
    celular: true,
  },
  {
    tela: TELAS.metas,
    titulo: 'Metas da equipe',
    texto: 'Cada um vê quanto falta, e você vê quem precisa de ajuda.',
    alt: 'Tela de metas com o progresso de cada profissional',
  },
  {
    tela: TELAS.bot,
    titulo: 'O bot que marca sozinho',
    texto: 'O cliente marca, remarca e confirma pela conversa, com o menu do seu jeito.',
    alt: 'Tela do menu do bot com as opções numeradas e a prévia da conversa',
  },
  {
    tela: TELAS.conversas,
    titulo: 'As conversas num lugar só',
    texto: 'Quem pediu atendente aparece primeiro. A recepção responde pelo painel.',
    alt: 'Tela de conversas do WhatsApp com a lista de clientes e a conversa aberta',
  },
];

/** Do cadastro ao primeiro fechamento (é uma sequência, por isso a numeração). */
const PASSOS = [
  {
    icone: ClipboardList,
    titulo: 'Cadastre serviços e equipe',
    texto: 'A configuração é guiada e importa clientes, serviços e preços da sua planilha.',
  },
  {
    icone: CalendarCheck,
    titulo: 'Divulgue o link',
    texto: 'O cliente marca sozinho e recebe o lembrete no WhatsApp, sem custo por mensagem.',
  },
  {
    icone: Wallet,
    titulo: 'Feche o dia',
    texto: 'A comanda nasce do horário, o caixa confere e a comissão sai sozinha.',
  },
] as const;

const PERGUNTAS: readonly Pergunta[] = [
  {
    pergunta: 'Serve para salão, estética e tatuagem?',
    resposta:
      'Serve. O sistema usa as palavras do seu ramo e traz o que cada um precisa: pacotes de sessões, ficha e anamnese protegidas, fotos de antes e depois e termo assinado pelo link.',
  },
  {
    pergunta: 'Paga por mensagem no WhatsApp?',
    resposta:
      'Não. Os avisos e lembretes saem pelo WhatsApp do próprio negócio, conectado pelo QR Code, em todos os planos. O bot que marca pela conversa vem no Pro e no Premium; no Básico, à parte.',
  },
  {
    pergunta: 'Preciso baixar aplicativo?',
    resposta:
      'Não. Funciona no navegador do computador e do celular, e dá para instalar na tela inicial como um app. O profissional lança a comanda pelo celular.',
  },
  {
    pergunta: 'Só quero um bot de WhatsApp, sem a gestão. Serve?',
    resposta:
      'Para isso existe o Nomi, nosso parceiro: atendimento no WhatsApp para qualquer negócio, com menu, IA opcional e a equipe assumindo quando precisa. Veja em eusounomi.com.',
  },
  {
    pergunta: 'Tem teste grátis?',
    resposta: `Tem: ${DIAS_TESTE} dias, sem cartão. A configuração é guiada e dá para atender no mesmo dia.`,
  },
];

function CartoesDeProdutos({
  produtos,
  tabela,
}: {
  produtos: readonly Produto[];
  tabela: TabelaPrecosPlanos;
}) {
  return (
    <ul className={`grid gap-5 ${produtos.length > 1 ? 'lg:grid-cols-2' : ''}`}>
      {produtos.map((p) => (
        <li
          key={p.id}
          className={`flex flex-col gap-5 rounded-2xl border bg-superficie p-6 ${
            p.destaque ? 'border-modulo/70' : 'border-borda'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-lg bg-superficie-2 text-modulo-texto">
              <p.icone aria-hidden className="size-6" />
            </span>
            <h3 className="text-2xl font-semibold">{p.nome}</h3>
          </div>
          <p className="text-tinta-suave">{p.paraQuem}</p>
          <p className="flex flex-col">
            <span className="font-denso text-4xl font-bold tabular-nums">
              A partir de
              {formatarMoeda(p.preco(tabela))}
            </span>
            <span className="text-sm text-tinta-suave">{p.detalhePreco}</span>
          </p>
          <ul
            className={
              p.destaque ? 'grid gap-x-8 gap-y-2 md:grid-cols-2' : 'flex flex-1 flex-col gap-2'
            }
          >
            {p.itens.map((i) => (
              <li key={i} className="flex gap-2">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-acao-texto" />
                <span>{i}</span>
              </li>
            ))}
          </ul>
          {p.extra && (
            <p className="rounded-lg border border-borda bg-superficie-2 p-3 text-sm">{p.extra}</p>
          )}
          <div className="flex flex-col gap-2">
            <LinkCadastro extra={p.acao.extra} variante={p.destaque ? 'acao' : 'contorno'}>
              {p.acao.rotulo}
            </LinkCadastro>
            {p.saibaMais && (
              <div className="flex flex-wrap justify-center gap-x-5">
                {p.saibaMais.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    className="inline-flex min-h-11 items-center justify-center rounded-md font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
                  >
                    {s.rotulo}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function Pagina() {
  const tabela = await tabelaDoSite();
  const produtos = comPrecos(PRODUTOS, tabela);
  return (
    <>
      {/* Abertura: a proposta do Pente Fino e o cliente marcando pela conversa. */}
      <section data-posicao="abertura" className="relative overflow-hidden border-b border-borda">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_50%_at_80%_25%,color-mix(in_oklch,var(--modulo)_12%,transparent),transparent_70%)]"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-8 pb-12 sm:px-6 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className="animar-escalonado flex flex-col items-start gap-5 sm:gap-6">
            <h1 className="font-denso text-[2.75rem] leading-[0.92] font-bold uppercase sm:text-7xl">
              Saiba quanto sobra, não só quanto entrou
            </h1>
            <p className="max-w-xl text-lg text-tinta-suave">
              Sistema para barbearia, salão, estética e tatuagem. O cliente marca pelo link ou pelo
              WhatsApp, o profissional lança no celular, a recepção fecha e você vê o lucro de cada
              serviço.
            </p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <LinkCadastro grande>Testar grátis</LinkCadastro>
              <LinkBotao href="#produtos" variante="contorno" grande>
                Ver produtos e preços
              </LinkBotao>
              {/* No celular, o vídeo fica na própria seção: duas ações bastam na primeira tela. */}
              <span className="hidden sm:flex">
                <BotaoVideo>Ver em 1 minuto</BotaoVideo>
              </span>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-tinta-suave sm:flex-row sm:gap-6">
              {[
                `${DIAS_TESTE} dias grátis, sem cartão`,
                'Avisos no WhatsApp sem custo por mensagem',
                'Funciona no celular, sem baixar app',
              ].map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <Check aria-hidden className="size-4 shrink-0 text-acao-texto" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
          <ConversaWhatsapp />
        </div>
      </section>

      {/* Os produtos, por ramo. */}
      <section
        id="produtos"
        data-medir-vista="planos"
        aria-labelledby="titulo-produtos"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 md:py-24"
      >
        <div className="mb-10 flex max-w-3xl flex-col gap-3">
          <h2 id="titulo-produtos" className="font-denso text-4xl font-bold uppercase sm:text-5xl">
            Escolha o seu ramo
          </h2>
          <p className="text-lg text-tinta-suave">
            O mesmo sistema, com as palavras e os recursos de cada negócio.{' '}
            <Link href="/planos" className="font-semibold underline underline-offset-4">
              Ver todos os planos
            </Link>
          </p>
        </div>
        <CartoesDeProdutos produtos={produtos} tabela={tabela} />
      </section>

      {/* As telas de verdade, em cartões que deslizam. */}
      <section aria-labelledby="titulo-telas" className="border-y border-borda bg-superficie/40">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-16 sm:px-6 md:py-24">
          <div className="flex max-w-3xl flex-col gap-3">
            <h2 id="titulo-telas" className="font-denso text-4xl font-bold uppercase sm:text-5xl">
              Por dentro do sistema
            </h2>
            <p className="text-lg text-tinta-suave">
              As telas que você vai usar, com os dados da conta de demonstração.
            </p>
          </div>
          <SlidesTelas slides={SLIDES} rotulo="Telas do sistema" />
        </div>
      </section>

      {/* Do cadastro ao primeiro fechamento. */}
      <section
        aria-labelledby="titulo-passos"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24"
      >
        <h2
          id="titulo-passos"
          className="mb-10 max-w-3xl font-denso text-4xl font-bold uppercase sm:text-5xl"
        >
          Atendendo no mesmo dia
        </h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {PASSOS.map((p, i) => (
            <li key={p.titulo} className="flex flex-col gap-3">
              <span className="flex items-center gap-3">
                <span className="font-denso text-5xl font-bold text-modulo-texto tabular-nums">
                  {i + 1}
                </span>
                <p.icone aria-hidden className="size-6 text-tinta-suave" />
              </span>
              <h3 className="text-xl font-semibold">{p.titulo}</h3>
              <p className="text-tinta-suave">{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* O vídeo de apresentação. */}
      <section aria-labelledby="video" className="scroll-mt-24 border-y border-borda bg-superficie">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-16 sm:px-6 md:py-20">
          <h2 id="video" className="font-denso text-4xl font-bold uppercase sm:text-5xl">
            Veja funcionando
          </h2>
          <VideoApresentacao />
        </div>
      </section>

      <section
        aria-labelledby="faq"
        className="desenhar-perto mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-24"
      >
        <h2 id="faq" className="mb-6 font-denso text-4xl font-bold uppercase">
          Perguntas
        </h2>
        <Perguntas itens={comPrecos(PERGUNTAS, tabela)} />
      </section>

      <section data-posicao="fim" className="border-t border-borda">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:py-24">
          <h2 className="max-w-3xl font-denso text-5xl leading-[0.95] font-bold uppercase sm:text-6xl">
            Teste {DIAS_TESTE} dias sem pagar nada
          </h2>
          <p className="max-w-2xl text-lg text-tinta-suave">
            Sem cartão. A configuração é guiada e a agenda começa a receber horários no mesmo dia.
          </p>
          <LinkCadastro grande>Testar grátis</LinkCadastro>
        </div>
      </section>

      {/* Parceiros (27/12/2026): quem só quer o bot de WhatsApp vai para o Nomi. */}
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 md:pb-24">
        <ParceiroNomi onde="inicio" />
      </div>
    </>
  );
}
