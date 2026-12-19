import {
  comPrecos,
  DIAS_TESTE,
  formatarMoeda,
  INSTAGRAM_LIBERADO,
  type TabelaPrecosPlanos,
} from '@pente-fino/shared';
import {
  Bot,
  CalendarCheck,
  Check,
  MessageCircle,
  QrCode,
  Scissors,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BotaoVideo } from '@/componentes/site/botao-video';
import { EscolhaPublico } from '@/componentes/site/escolha-publico';
import { LinkBotao } from '@/componentes/site/link-botao';
import { LinkCadastro, LinkCadastroTexto } from '@/componentes/site/oferta-lancamento';
import { type Pergunta, Perguntas } from '@/componentes/site/perguntas';
import { SlidesTelas, type SlideTela } from '@/componentes/site/slides-telas';
import { VideoApresentacao } from '@/componentes/site/video-apresentacao';
import { ConversaWhatsapp, TELAS } from '@/componentes/site/vitrine';
import { tabelaDoSite } from '@/lib/servidor/precos';

// Página inicial como vitrine dos produtos (pedido do dono em 30/11/2026: "deixe a página
// parecendo que vende mais coisa, não só sistema de barbearia"). O conteúdo de barbearia de antes
// está em /barbearia; o bot de WhatsApp serve a qualquer negócio, com a Agenda adicional (ADR 0021).

export const metadata: Metadata = {
  title: { absolute: 'Pente Fino · Atendimento no WhatsApp e gestão para o seu negócio' },
  description: `Bot de WhatsApp que responde seus clientes na hora, para qualquer negócio, e o sistema completo para barbearia, salão e estética: agenda, comanda, caixa e o lucro de verdade. ${DIAS_TESTE} dias grátis.`,
  alternates: { canonical: '/' },
};

const CADASTRO_BOT = 'licenca=atendimento&plano=agenda';

/** O bot atendendo um negócio que não marca horário: produtos, preço e pedido para a equipe. */
const CONVERSA_LOJA = [
  { de: 'cliente', texto: 'oi, vcs fazem bolo por encomenda?' },
  {
    de: 'bot',
    texto:
      'Olá! Aqui é a Doces da Lia.\nComo posso ajudar?\n1. Produtos e preços\n2. Fazer um pedido ou orçamento\n3. Endereço e horário\n4. Falar com um atendente',
  },
  { de: 'cliente', texto: '1' },
  {
    de: 'bot',
    texto:
      'Nossos preços:\n• Bolo de pote: R$ 12,00\n• Bolo 1 kg: R$ 85,00\n• Cento de brigadeiro: R$ 110,00\nDigite 0 para ver o menu.',
  },
  { de: 'cliente', texto: 'quero um bolo de 1kg pra sábado' },
  {
    de: 'bot',
    texto:
      'Ótimo! Escreva aqui o que você precisa (sabor e, se for entrega, o endereço). A Lia responde por aqui.',
  },
  { de: 'cliente', texto: 'chocolate com morango, retiro na loja' },
] as const;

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
  /** O mesmo produto já montado para um jeito de atender (nichos de 18/12/2026). */
  nichos?: readonly { rotulo: string; extra: string }[];
  destaque?: boolean;
}

const PRODUTOS: readonly Produto[] = [
  {
    id: 'bot',
    icone: Bot,
    nome: 'Bot de WhatsApp',
    paraQuem: 'Para qualquer negócio: loja, restaurante, oficina, clínica, serviço.',
    preco: (t) => t.bot.numero.mensal,
    detalhePreco: 'por mês, por número de WhatsApp',
    itens: [
      'Responde na hora, de dia e de noite, com o menu que você monta',
      'Mostra seus produtos e preços, com foto ou PDF do catálogo',
      'Recebe pedidos e orçamentos e passa para a sua equipe',
      'Endereço, horário e mapa sem ninguém digitar',
      'Atendente assume a conversa quando precisa',
      'Assistente com IA opcional para o que o menu não entende',
      `${INSTAGRAM_LIBERADO ? 'O' : 'Em breve: o'} Direct e as postagens do Instagram no mesmo painel, por mais {{instagram.mensal}}/mês`,
    ],
    extra:
      'Atende com horário marcado? Some a Agenda por mais {{botAgenda.mensal}}/mês: o cliente marca pela conversa e recebe lembrete.',
    acao: { rotulo: 'Testar o bot grátis', extra: CADASTRO_BOT },
    saibaMais: [{ rotulo: 'Ver como o bot atende', href: '/bot-de-whatsapp' }],
    nichos: [
      {
        rotulo: 'Com recepção (clínica, consultório, escritório): a agenda já vem',
        extra: `${CADASTRO_BOT}&segmento=consultorio`,
      },
      {
        rotulo:
          'Para vendas (loja, concessionária, imobiliária): cada vendedor com os seus clientes',
        extra: `${CADASTRO_BOT}&segmento=vendas`,
      },
    ],
    destaque: true,
  },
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
    saibaMais: [{ rotulo: 'Ver tudo do sistema', href: '/recursos' }],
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
    tela: TELAS.bot,
    titulo: 'O menu do bot, do seu jeito',
    texto: 'Opções, respostas e palavras-chave. Mudou o preço, o bot já responde com o novo.',
    alt: 'Tela do menu do bot com as opções numeradas e a prévia da conversa',
  },
  {
    tela: TELAS.conversas,
    titulo: 'As conversas num lugar só',
    texto: 'Quem pediu atendente aparece primeiro. A equipe responde pelo painel.',
    alt: 'Tela de conversas do WhatsApp com a lista de clientes e a conversa aberta',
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
    tela: TELAS.financeiro,
    titulo: 'Quanto sobrou no mês',
    texto: 'Entradas, despesas e o resultado, sem planilha.',
    alt: 'Tela do financeiro com o resultado do mês',
  },
  {
    tela: TELAS.metas,
    titulo: 'Metas da equipe',
    texto: 'Cada um vê quanto falta, e você vê quem precisa de ajuda.',
    alt: 'Tela de metas com o progresso de cada profissional',
  },
];

/** Os passos para o bot atender (é uma sequência, por isso a numeração). */
const PASSOS_BOT = [
  {
    icone: QrCode,
    titulo: 'Conecte o seu WhatsApp',
    texto: 'Leia o QR Code com o celular do negócio. O número continua o mesmo.',
  },
  {
    icone: MessageCircle,
    titulo: 'Monte o menu',
    texto: 'O bot já vem pronto. Troque os textos e cadastre seus produtos com preço.',
  },
  {
    icone: CalendarCheck,
    titulo: 'Atenda o dia todo',
    texto: 'O bot responde na hora e chama a sua equipe quando o cliente precisa de alguém.',
  },
] as const;

const PERGUNTAS: readonly Pergunta[] = [
  {
    pergunta: 'O bot serve para o meu negócio, mesmo sem marcar horário?',
    resposta:
      'Serve. O bot mostra o que você vende e quanto custa, recebe pedidos e orçamentos, informa endereço e horário e passa para a equipe quando precisa. Marcar horário é a Agenda, que você soma só se usar.',
  },
  {
    pergunta: 'Paga por mensagem?',
    resposta:
      'Pelo QR Code, não: são {{bot.mensal}} por mês por número de WhatsApp. Se preferir a API oficial da Meta, a Meta cobra por mensagem, direto no seu cartão. O assistente com IA é opcional e só gasta quando você liga.',
  },
  {
    pergunta: 'Preciso trocar de número?',
    resposta:
      'Não. O bot usa o WhatsApp que você já tem, conectado pelo QR Code ou pela API oficial da Meta. O número continua no celular, e quando um atendente assume, o bot para naquela conversa.',
  },
  {
    pergunta: 'Qual a diferença entre o bot e o sistema para barbearia?',
    resposta:
      'O bot cuida do atendimento no WhatsApp. O sistema completo também tem agenda, comanda, caixa, comissão e o lucro do mês, para quem atende com profissionais e horário marcado.',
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
              {p.id === 'bot' ? '' : 'A partir de '}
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
          {p.nichos && (
            <div className="text-sm">
              <p>Já montado para o seu jeito de atender, pelo mesmo preço:</p>
              <ul className="mt-1 flex flex-col">
                {p.nichos.map((n) => (
                  <li key={n.extra}>
                    <LinkCadastroTexto
                      extra={n.extra}
                      className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-foco"
                    >
                      {n.rotulo}
                    </LinkCadastroTexto>
                  </li>
                ))}
              </ul>
            </div>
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
      {/* Abertura: o que o Pente Fino faz e a conversa de um negócio qualquer. */}
      <section data-posicao="abertura" className="relative overflow-hidden border-b border-borda">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_50%_at_80%_25%,color-mix(in_oklch,var(--modulo)_12%,transparent),transparent_70%)]"
        />
        {/* Conversão (07/12/2026): quem vem do Instagram chega no celular e decide na primeira
            tela. Promessa em uma frase, o teste grátis como ação principal e a conversa logo
            abaixo, sem o "Ver os produtos" que só descia a página. */}
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-8 pb-12 sm:px-6 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className="animar-escalonado flex flex-col items-start gap-5 sm:gap-6">
            <h1 className="font-denso text-[2.75rem] leading-[0.92] font-bold uppercase sm:text-7xl">
              Seu WhatsApp responde sozinho
            </h1>
            <p className="max-w-xl text-lg text-tinta-suave">
              O bot mostra seus preços, recebe pedidos e chama você quando o cliente precisa de
              alguém. Para barbearia, salão e estética, tem também o sistema completo: agenda,
              comanda, caixa e o lucro do mês.
            </p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <LinkCadastro extra={CADASTRO_BOT} grande>
                Testar o bot grátis
              </LinkCadastro>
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
                'Seu número continua o mesmo',
                'Sem custo por mensagem',
              ].map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <Check aria-hidden className="size-4 shrink-0 text-acao-texto" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
          <ConversaWhatsapp
            nome="Doces da Lia"
            iniciais="DL"
            mensagens={CONVERSA_LOJA}
            descricao="Exemplo de conversa: o bot mostra os preços de uma doceria e recebe um pedido de bolo"
          />
        </div>
      </section>

      {/* Os produtos, separados por público (ADR 0036). */}
      <section
        id="produtos"
        data-medir-vista="planos"
        aria-labelledby="titulo-produtos"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 md:py-24"
      >
        <div className="mb-10 flex max-w-3xl flex-col gap-3">
          <h2 id="titulo-produtos" className="font-denso text-4xl font-bold uppercase sm:text-5xl">
            Escolha o que o seu negócio precisa
          </h2>
          <p className="text-lg text-tinta-suave">
            São produtos diferentes: um atende no WhatsApp, o outro cuida do negócio inteiro.
          </p>
        </div>
        <EscolhaPublico
          inicial="bot"
          precoBot={formatarMoeda(tabela.bot.numero.mensal)}
          precoSistema={formatarMoeda(tabela.planos.agenda.mensal)}
          bot={
            <CartoesDeProdutos produtos={produtos.filter((p) => p.id === 'bot')} tabela={tabela} />
          }
          sistema={
            <CartoesDeProdutos produtos={produtos.filter((p) => p.id !== 'bot')} tabela={tabela} />
          }
        />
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

      {/* Como o bot começa a atender. */}
      <section
        aria-labelledby="titulo-passos"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24"
      >
        <h2
          id="titulo-passos"
          className="mb-10 max-w-3xl font-denso text-4xl font-bold uppercase sm:text-5xl"
        >
          O bot atendendo hoje mesmo
        </h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {PASSOS_BOT.map((p, i) => (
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
            Sem cartão. A configuração é guiada e o seu WhatsApp começa a responder no mesmo dia.
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <LinkCadastro extra={CADASTRO_BOT} grande>
              Testar o bot de WhatsApp
            </LinkCadastro>
            <LinkCadastro variante="contorno" grande>
              Testar o sistema completo
            </LinkCadastro>
          </div>
        </div>
      </section>
    </>
  );
}
