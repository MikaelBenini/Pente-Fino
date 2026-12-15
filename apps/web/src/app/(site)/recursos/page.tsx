import {
  comPrecos,
  DIAS_TESTE,
  type PlanoConta,
  INSTAGRAM_LIBERADO,
  type Recurso,
} from '@pente-fino/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LinkCadastro } from '@/componentes/site/oferta-lancamento';
import { SeloPlano } from '@/componentes/site/selo-plano';
import { TrilhaGoogle } from '@/componentes/site/trilha-google';
import { SlidesTelas, type SlideTela } from '@/componentes/site/slides-telas';
import { TELAS } from '@/componentes/site/vitrine';
import { tabelaDoSite } from '@/lib/servidor/precos';

export const metadata: Metadata = {
  title: 'Recursos: tudo o que o Pente Fino faz',
  description:
    'Agenda, link de agendamento, site sem pagar hospedagem, comanda, caixa, comissão, lucro por serviço, bot de WhatsApp, clube de assinatura, pacotes e várias unidades. Veja tudo o que o Pente Fino faz.',
  alternates: { canonical: '/recursos' },
};

const SLIDES_RECURSOS: readonly SlideTela[] = [
  {
    tela: TELAS.agenda,
    titulo: 'Agenda do dia',
    texto: 'Cada profissional lado a lado, com os horários do link, da conversa e da recepção.',
    alt: 'Agenda do dia com os horários de cada profissional',
  },
  {
    tela: TELAS.celularComanda,
    titulo: 'Comanda no celular',
    texto: 'O profissional lança o extra e confirma; a recepção só recebe.',
    alt: 'Comanda aberta no celular com os serviços e os extras',
    celular: true,
  },
  {
    tela: TELAS.financeiro,
    titulo: 'Quanto sobrou no mês',
    texto: 'Faturamento, comissões e despesas, e o resultado.',
    alt: 'Tela do financeiro com o resultado do mês',
  },
  {
    tela: TELAS.metas,
    titulo: 'Metas da equipe',
    texto: 'Ritmo do mês e quanto falta, por unidade e serviço.',
    alt: 'Tela de resultados com as metas',
  },
  {
    tela: TELAS.bot,
    titulo: 'O bot do WhatsApp',
    texto: 'O menu que você escreve, respondendo na hora.',
    alt: 'Tela do bot com o menu publicado',
  },
  {
    tela: TELAS.conversas,
    titulo: 'Conversas',
    texto: 'Quem pediu atendente aparece primeiro.',
    alt: 'Tela de conversas com a lista e a conversa aberta',
  },
];

interface Item {
  nome: string;
  texto: string;
  /** Recurso que não vem em todos os planos: mostra o selo do plano (a mesma regra da API). */
  recurso?: Recurso;
  /** Para o que não é um recurso da API (o Instagram, ADR 0026): o plano em que já vem. */
  plano?: PlanoConta;
}

/** Pedido do dono em 14/11: uma página com tudo o que o sistema faz, por assunto. */
const GRUPOS: readonly { titulo: string; frase: string; itens: readonly Item[] }[] = [
  {
    titulo: 'Agenda e clientes',
    frase: 'O cliente marca sozinho e você vê o dia inteiro numa tela.',
    itens: [
      {
        nome: 'Agenda por barbeiro',
        texto: 'Horário de trabalho, folga e almoço de cada um, lado a lado.',
      },
      {
        nome: 'Link de agendamento',
        texto: 'O cliente escolhe o serviço, o barbeiro e um horário livre.',
      },
      {
        nome: 'Site da barbearia',
        texto:
          'Serviços, preços, equipe e fotos, com temas. Sem pagar hospedagem; com domínio próprio, se quiser.',
      },
      {
        nome: 'App no celular do cliente',
        texto:
          'A página de agendamento fica na tela do celular com o seu nome e a sua logo, sem loja de aplicativos.',
      },
      {
        nome: 'Avisos no WhatsApp',
        texto: 'Confirmação, lembrete e o link para remarcar ou cancelar.',
      },
      {
        nome: 'Lista de espera',
        texto: 'O horário que vaga vai para quem pediu aquele dia.',
        recurso: 'listaEspera',
      },
      {
        nome: 'Ficha do cliente',
        texto: 'Histórico, aniversário e quem sumiu, para chamar de volta.',
      },
      {
        nome: 'Agenda do retorno por serviço',
        texto: 'Diga de quantos em quantos dias o serviço se repete e o convite sai na hora certa.',
        recurso: 'automacoes',
      },
      {
        nome: 'Aviso de atraso',
        texto: 'O cliente escreve que vai atrasar e a agenda mostra que ele está a caminho.',
        recurso: 'bot',
      },
      {
        nome: 'Agenda do Google',
        texto:
          'Cada barbeiro vê os horários dele no Google Agenda do celular. Mudar lá muda aqui, e o compromisso pessoal pode fechar o horário.',
      },
      { nome: 'Encaixe e remarcação', texto: 'Mova o horário e avise o cliente.' },
      { nome: 'Horário de funcionamento', texto: 'Ninguém marca fora do horário da unidade.' },
      { nome: 'Folgas e feriados', texto: 'Marque o dia fechado e a agenda não aceita horário.' },
    ],
  },
  {
    titulo: 'Atendimento e caixa',
    frase: 'Lança uma vez só: o horário vira comanda e a comanda vira caixa.',
    itens: [
      {
        nome: 'Comanda automática',
        texto: 'Agendou, a comanda já existe. O barbeiro só acrescenta.',
        recurso: 'operacao',
      },
      {
        nome: 'App do barbeiro',
        texto: 'No celular, funciona até sem internet e sobe quando volta.',
      },
      {
        nome: 'Caixa do dia',
        texto: 'Abre com o troco, fecha conferindo a gaveta e mostra a diferença.',
        recurso: 'operacao',
      },
      {
        nome: 'Pix e cartão conferidos',
        texto: 'No fechamento, confira o Pix e a maquininha, não só o dinheiro da gaveta.',
        recurso: 'operacao',
      },
      {
        nome: 'Lançamento rápido',
        texto:
          'Na correria, conte quantos de cada serviço foram feitos e as comandas saem fechadas.',
        recurso: 'operacao',
      },
      {
        nome: 'Sinal adiantado',
        texto: 'Receba parte antes do horário; abate no fechamento.',
        recurso: 'operacao',
      },
      {
        nome: 'Modo recepção',
        texto: 'A fila do dia em letra grande, para o monitor do balcão.',
        recurso: 'operacao',
      },
      {
        nome: 'Comanda impressa',
        texto: 'PDF com QR code, quatro ou seis por folha.',
        recurso: 'operacao',
      },
      {
        nome: 'Pacotes de sessões',
        texto: 'O cliente paga antes; cada sessão desconta do saldo na comanda.',
        recurso: 'operacao',
      },
    ],
  },
  {
    titulo: 'Dinheiro',
    frase: 'Saiba quanto sobra, não só quanto entrou.',
    itens: [
      {
        nome: 'Resultados do mês',
        texto: 'Faturamento, clientes, ticket médio, extras e a projeção.',
        recurso: 'operacao',
      },
      {
        nome: 'Despesas',
        texto:
          'Fixas que se repetem, compras parceladas e salários, por grupo, com o peso sobre o faturamento.',
        recurso: 'operacao',
      },
      {
        nome: 'Fluxo de caixa',
        texto: 'O que deve entrar, sair e sobrar em três meses, com a reserva sugerida.',
        recurso: 'operacao',
      },
      {
        nome: 'Saúde dos clientes',
        texto: 'Quantos voltaram, quantos faltaram e quem está sumindo, com o que fazer.',
        recurso: 'operacao',
      },
      {
        nome: 'Quanto cobrar',
        texto:
          'O custo da sua hora, o preço que paga as contas e se o clube dá lucro, antes de mudar.',
        recurso: 'operacao',
      },
      {
        nome: 'Arquivo para o contador',
        texto: 'O mês em planilha ou PDF, pronto para mandar.',
        recurso: 'operacao',
      },
      {
        nome: 'Comissão automática',
        texto: 'Item por item, do jeito que você combina, com extrato.',
        recurso: 'comissoes',
      },
      {
        nome: 'Preço por barbeiro',
        texto: 'Cada barbeiro pode ter o próprio preço de um serviço.',
      },
      {
        nome: 'Preço livre',
        texto: 'Para o serviço sem preço fixo: o valor é digitado na comanda, com faixa se quiser.',
        recurso: 'operacao',
      },
      {
        nome: 'Metas',
        texto: 'Meta por unidade e por serviço, com o ritmo do mês.',
        recurso: 'metas',
      },
      {
        nome: 'Lucro por serviço',
        texto: 'O que sobra de cada serviço e produto, de verdade.',
        recurso: 'lucroReal',
      },
    ],
  },
  {
    titulo: 'WhatsApp, Instagram e automações',
    frase:
      'Com o WhatsApp do próprio negócio, pelo QR Code (sem custo por mensagem) ou pela API oficial da Meta, e o Direct do Instagram no mesmo painel, em breve. O assistente com IA é opcional.',
    itens: [
      {
        nome: 'Bot que marca horário',
        texto: 'Menus que você programa, respondendo 24 horas.',
        recurso: 'bot',
      },
      {
        nome: 'Menu desenhado como conversa',
        texto: 'Você vê o fluxo do jeito que o cliente recebe e testa antes de publicar.',
        recurso: 'bot',
      },
      {
        nome: 'Foto e PDF na resposta',
        texto: 'Tabela de preços, catálogo ou a foto do serviço quando o cliente pergunta.',
        recurso: 'bot',
      },
      {
        nome: 'Perguntar e guardar',
        texto: 'O bot pede nome, e-mail ou CPF, confere e guarda na ficha do cliente.',
        recurso: 'bot',
      },
      {
        nome: 'Só para quem você escolher',
        texto:
          'Usa o WhatsApp pessoal? Marque família e amigos e o bot fica quieto com eles, ou responda só a quem tem a etiqueta. Cada etiqueta pode ter um menu próprio.',
        recurso: 'bot',
      },
      {
        nome: 'Conversas pelo tempo que você quiser',
        texto:
          'Guarde por 90, 30 ou 7 dias, ou não guarde. E decida se quem escreve entra em Clientes.',
        recurso: 'bot',
      },
      {
        nome: 'Conversas',
        texto:
          'Quem pediu atendente aparece primeiro, com o histórico do cliente no topo. Conversa parada volta ao bot sozinha.',
        recurso: 'bot',
      },
      {
        nome: `Direct do Instagram${INSTAGRAM_LIBERADO ? '' : ' (em breve)'}`,
        texto: `As mensagens do Instagram no painel, numa aba própria ou junto com o WhatsApp, com o bot respondendo, se você ligar, e um fluxo só dele, se quiser. Nos outros planos, o Instagram sem o bot sai por {{instagram.mensal}} por mês.`,
        plano: 'pro',
      },
      {
        nome: `Postagens no Instagram${INSTAGRAM_LIBERADO ? '' : ' (em breve)'}`,
        texto:
          'Foto ou carrossel com legenda, vendo antes como fica no feed. Publique na hora ou escolha dia e hora, e a postagem sai sozinha. Vem junto com o Instagram, sem outro adicional.',
        plano: 'pro',
      },
      {
        nome: 'Pedido e orçamento',
        texto: 'O cliente escreve o que precisa e a equipe responde pela conversa.',
      },
      {
        nome: 'Assistente com IA (opcional)',
        texto: 'Responde o que o menu não entende, só se você ligar e com limite de gasto.',
        recurso: 'automacoes',
      },
      {
        nome: 'Retorno e aniversário',
        texto: 'Convite para quem sumiu e parabéns no dia.',
        recurso: 'automacoes',
      },
      {
        nome: 'Pesquisa depois do atendimento',
        texto: 'A nota de cada atendimento, com aviso da nota baixa.',
        recurso: 'avaliacoes',
      },
      {
        nome: 'Sem mensagem de madrugada',
        texto:
          'Aviso automático não sai entre 22h e 7h, e o envio segue um ritmo que protege o número.',
      },
    ],
  },
  {
    titulo: 'Ficha, fotos e termo',
    frase:
      'Para estética, tatuagem e quem precisa guardar mais do que o telefone. Você liga o que usa.',
    itens: [
      {
        nome: 'Ficha e anamnese',
        texto:
          'Perguntas antes do atendimento, respondidas no balcão ou pelo link, guardadas cifradas.',
      },
      {
        nome: 'Termo de consentimento',
        texto: 'O cliente lê e assina pelo link, antes de chegar.',
      },
      {
        nome: 'Fotos de antes e depois',
        texto: 'Na ficha do cliente, protegidas, nunca num endereço público.',
      },
    ],
  },
  {
    titulo: 'Clube e equipe',
    frase: 'Receita que se repete todo mês e uma equipe que sabe onde está.',
    itens: [
      {
        nome: 'Clube de assinatura',
        texto:
          'Planos por mês, por semana ou a cada 2 semanas, com cobrança pelo link. Mostra quem teve o cartão recusado ou parou de vir, para você chamar a tempo.',
        recurso: 'clube',
      },
      {
        nome: 'Ficha e ranking dos barbeiros',
        texto: 'Atendimentos, extras e notas de cada um.',
        recurso: 'fichaProfissional',
      },
      {
        nome: 'Papéis e permissões',
        texto: 'Dono, gestor, recepção e barbeiro veem só o que precisam.',
      },
      {
        nome: 'Várias unidades',
        texto: 'Painel da rede, catálogo e preço por unidade.',
        recurso: 'rede',
      },
    ],
  },
  {
    titulo: 'Sua conta',
    frase: 'Começar rápido, sair quando quiser e pedir ajuda sem passar a senha.',
    itens: [
      {
        nome: 'Importar planilha',
        texto:
          'Traga clientes, serviços e preços do Excel ou de outro sistema. O Pente Fino reconhece as colunas e você confere antes.',
      },
      {
        nome: 'Seus dados, quando quiser',
        texto: 'Baixe tudo em planilhas, num arquivo só, quando quiser.',
      },
      {
        nome: 'Dois negócios, um login',
        texto: 'Troque de negócio sem sair, com o mesmo e-mail e senha.',
      },
      {
        nome: 'Avisos no celular',
        texto:
          'Notificação de cliente esperando, horário novo e nota baixa, sem loja de aplicativos.',
      },
      {
        nome: 'Entrar com a digital',
        texto: 'Digital ou rosto do aparelho no lugar da senha, se você quiser.',
      },
      {
        nome: 'Busca rápida',
        texto: 'Ache cliente, tela ou ajuda digitando, de qualquer lugar do painel.',
      },
      {
        nome: 'Acesso do suporte',
        texto: 'Libere o suporte por 24 horas, só para ver, sem passar a senha.',
      },
      {
        nome: 'Indique e ganhe',
        texto: 'Indique outro negócio e ganhe em dinheiro ou em mensalidades.',
      },
    ],
  },
];

export default async function Pagina() {
  const tabela = await tabelaDoSite();
  return (
    <>
      <TrilhaGoogle pagina="Recursos" caminho="/recursos" />
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-8 sm:px-6 md:pt-24">
        <h1 className="max-w-3xl font-denso text-5xl leading-[0.95] font-bold uppercase sm:text-6xl">
          Tudo o que o sistema faz
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-tinta-suave">
          Da agenda ao lucro do mês, num lugar só. O selo mostra quando o recurso começa num plano
          acima do Básico.{' '}
          <Link href="/planos" className="text-tinta underline underline-offset-4">
            Compare os planos
          </Link>
        </p>
      </section>
      {/* Pedido do dono em 04/12/2026: "Ver tudo do sistema" chega aqui; as telas vêm primeiro. */}
      <section aria-label="Telas do sistema" className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
        <SlidesTelas slides={SLIDES_RECURSOS} rotulo="Telas do sistema" />
      </section>
      {comPrecos(GRUPOS, tabela).map((g, n) => (
        <section
          key={g.titulo}
          aria-labelledby={`grupo-${n}`}
          className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
        >
          <h2 id={`grupo-${n}`} className="font-denso text-3xl font-bold uppercase sm:text-4xl">
            {g.titulo}
          </h2>
          <p className="mt-2 mb-6 text-tinta-suave">{g.frase}</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.itens.map((i) => (
              <li
                key={i.nome}
                className="flex flex-col gap-1 rounded-xl border border-borda bg-superficie p-5"
              >
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {i.nome}
                  {i.recurso && <SeloPlano recurso={i.recurso} />}
                  {i.plano && <SeloPlano plano={i.plano} />}
                </span>
                <span className="text-tinta-suave">{i.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="mx-auto flex max-w-6xl flex-col items-start gap-3 px-4 py-16 sm:px-6">
        <p className="text-lg text-tinta-suave">{DIAS_TESTE} dias grátis, sem cartão.</p>
        <LinkCadastro grande extra="origem=recursos">
          Testar {DIAS_TESTE} dias grátis
        </LinkCadastro>
      </section>
    </>
  );
}
