// Página de venda de cada licença (Fase 5, L2): o texto fica aqui e a página é desenhada por
// componentes/site/pagina-ramo.tsx. Barbearia tem a própria (/barbearia). Regras: palavras do ramo,
// nada de número ou depoimento inventado, e toda promessa que não vem em todo plano leva o selo.
import {
  DIAS_TESTE,
  formatarMoeda,
  PRECO_AGENDA_ATENDIMENTO,
  PRECO_NUMERO_EXTRA_ATENDIMENTO,
  type Licenca,
  type PlanoConta,
  type Recurso,
  type Segmento,
} from '@pente-fino/shared';
import type { Pergunta } from '@/componentes/site/perguntas';

/** O que não vem em todos os planos: um recurso da API ou o plano a partir do qual vem. */
interface ComSelo {
  recurso?: Recurso;
  plano?: PlanoConta;
}

export interface PaginaRamo {
  caminho: `/${string}`;
  nome: string;
  titulo: string;
  descricao: string;
  h1: string;
  resposta: string;
  licenca: Exclude<Licenca, 'barbearia' | 'fitness'>;
  /** Quem chega por aqui já começa com as palavras do ramo. */
  segmento?: Segmento;
  conversa: {
    nome: string;
    iniciais: string;
    descricao: string;
    mensagens: readonly { de: 'cliente' | 'bot'; texto: string }[];
    nota?: string;
  };
  /** Um dia de trabalho, na ordem em que acontece. */
  dia: {
    titulo: string;
    momentos: readonly ({ hora: string; titulo: string; texto: string } & ComSelo)[];
  };
  /** O que é próprio do ramo. */
  funcoes: {
    titulo: string;
    itens: readonly ({ titulo: string; texto: string } & ComSelo)[];
  };
  perguntas: readonly Pergunta[];
}

const SEM_FIDELIDADE: Pergunta = {
  pergunta: 'Tem fidelidade ou multa?',
  resposta: `Não. São ${DIAS_TESTE} dias grátis, sem cartão. Depois, no mensal, você cancela quando quiser; no anual, paga de uma vez com desconto.`,
};

export const PAGINAS_RAMO: readonly PaginaRamo[] = [
  {
    caminho: '/sistema-para-salao-de-beleza',
    nome: 'Sistema para salão de beleza',
    titulo: 'Sistema para salão de beleza, unhas e sobrancelhas',
    descricao: `Agenda por profissional, comanda, comissão e caixa para salão de beleza, unhas e sobrancelhas. O cliente marca pelo link, e você vê quanto sobra no mês. ${DIAS_TESTE} dias grátis.`,
    h1: 'O salão cheio e a conta fechando no fim do mês',
    resposta:
      'O Pente Fino cuida da agenda de cada profissional, da comanda, da comissão e do caixa do salão. O horário marcado já vira comanda, a comissão sai sozinha e você vê quanto sobrou, não só quanto entrou.',
    licenca: 'beleza',
    segmento: 'salao',
    conversa: {
      nome: 'Studio Marina',
      iniciais: 'SM',
      descricao: 'Exemplo de conversa: a cliente marca escova e manicure pelo WhatsApp do salão',
      mensagens: [
        { de: 'cliente', texto: 'oi, tem horário sexta pra escova?' },
        {
          de: 'bot',
          texto: 'Olá, Paula! Escova, sexta, 18/12. Com quem?\n1. Marina\n2. Jéssica\n3. Tanto faz',
        },
        { de: 'cliente', texto: '1' },
        { de: 'bot', texto: 'Horários com a Marina:\n1. 10:00\n2. 14:30\n3. 16:00' },
        { de: 'cliente', texto: '2' },
        {
          de: 'bot',
          texto: 'Marcado: escova, sexta às 14:30, com a Marina. Um dia antes eu lembro você.',
        },
      ],
      nota: 'O bot que marca pela conversa vem no Pro e no Premium; no Básico, com as Automações.',
    },
    dia: {
      titulo: 'Um dia no salão, do primeiro horário ao caixa',
      momentos: [
        {
          hora: '8:00',
          titulo: 'A agenda já está montada',
          texto:
            'Uma coluna por profissional, com o que entrou pelo link, pelo WhatsApp e pelo balcão. Os lembretes de ontem já disseram quem vem.',
        },
        {
          hora: '10:30',
          titulo: 'A coloração tem outro preço hoje',
          texto:
            'Serviço com preço livre aceita o valor da vez, dentro da faixa que você definiu. A comissão acompanha o valor cobrado.',
          plano: 'basico',
        },
        {
          hora: '14:00',
          titulo: 'Uma cliente desmarcou',
          texto:
            'O horário que vagou vai, pelo WhatsApp, para quem estava na lista de espera. Você não precisa ligar para ninguém.',
          recurso: 'listaEspera',
        },
        {
          hora: '17:00',
          titulo: 'Pé, mão e sobrancelha na mesma comanda',
          texto:
            'Cada item sai no nome de quem fez, com a comissão dela. A recepção recebe uma vez só, no Pix, no cartão ou no dinheiro.',
          plano: 'basico',
        },
        {
          hora: '19:30',
          titulo: 'O caixa fecha e bate',
          texto:
            'Contou a gaveta, conferiu o Pix e o cartão: se faltou, aparece na hora em qual forma. Nada de refazer a conta em casa.',
          plano: 'basico',
        },
      ],
    },
    funcoes: {
      titulo: 'Feito para salão, unhas e sobrancelhas',
      itens: [
        {
          titulo: 'Preço de cada profissional',
          texto: 'Quem tem preço próprio cobra o dela. O cliente vê o valor certo ao marcar.',
        },
        {
          titulo: 'Pacote de sessões',
          texto:
            'Venda quatro escovas ou quatro manutenções de unha e deixe o saldo com o sistema. A cada visita, ele baixa uma.',
          plano: 'basico',
        },
        {
          titulo: 'Retorno por serviço',
          texto:
            'Manutenção de unha em 21 dias, raiz em 40: passou do prazo, o convite para voltar sai sozinho.',
          recurso: 'automacoes',
        },
        {
          titulo: 'Site do salão incluído',
          texto: 'Serviços, preços, equipe, fotos e o botão de agendar, sem pagar hospedagem.',
        },
        {
          titulo: 'Comissão que a equipe confere',
          texto: 'Cada profissional vê no celular o extrato dela, item por item, e só o dela.',
          plano: 'basico',
        },
        {
          titulo: 'Lucro de cada serviço',
          texto:
            'Descontados o produto e a comissão, o que sobra de uma progressiva? Está na tela.',
          recurso: 'lucroReal',
        },
      ],
    },
    perguntas: [
      {
        pergunta: 'Serve para esmalteria e designer de sobrancelhas?',
        resposta:
          'Serve, inclusive para quem trabalha sozinho. Ao criar a conta, escolha "Unhas e sobrancelhas": o sistema muda as palavras e já traz os pacotes de sessões ligados.',
      },
      {
        pergunta: 'Cobra por profissional?',
        resposta:
          'Não existe valor por cabeça. O limite de profissionais muda de plano para plano, e no Premium não há limite.',
      },
      {
        pergunta: 'Dá para trazer as clientes da minha planilha?',
        resposta:
          'Dá. A configuração guiada importa clientes, serviços e preços da sua planilha e mostra a conferência antes de gravar.',
      },
      SEM_FIDELIDADE,
    ],
  },
  {
    caminho: '/sistema-para-clinica-de-estetica',
    nome: 'Sistema para clínica de estética',
    titulo: 'Sistema para clínica de estética: ficha, sessões e agenda',
    descricao: `Agenda, pacotes de sessões com saldo, anamnese, termo assinado pelo link e fotos de antes e depois protegidas. Para clínica de estética, com ${DIAS_TESTE} dias grátis.`,
    h1: 'Cada sessão contada, cada ficha guardada',
    resposta:
      'O Pente Fino junta a agenda da clínica, o saldo das sessões, a anamnese, o termo e as fotos de antes e depois. A cliente responde a ficha pelo link antes de chegar, e só quem você liberar abre.',
    licenca: 'estetica',
    segmento: 'estetica',
    conversa: {
      nome: 'Clínica Aurora',
      iniciais: 'CA',
      descricao:
        'Exemplo de conversa: a cliente marca limpeza de pele e recebe o link da ficha para responder antes',
      mensagens: [
        { de: 'cliente', texto: 'boa tarde, quero marcar limpeza de pele' },
        {
          de: 'bot',
          texto: 'Olá, Renata! Limpeza de pele, 1h. Que dia?\n1. Quarta, 16/12\n2. Quinta, 17/12',
        },
        { de: 'cliente', texto: '2' },
        { de: 'bot', texto: 'Quinta, 17/12:\n1. 9:00\n2. 11:00\n3. 15:30' },
        { de: 'cliente', texto: '3' },
        {
          de: 'bot',
          texto:
            'Marcado: limpeza de pele, quinta às 15:30.\nAntes de vir, responda umas perguntas rapidinho pelo link.',
        },
      ],
      nota: 'O bot que marca pela conversa vem no Pro e no Premium; no Básico, com as Automações.',
    },
    dia: {
      titulo: 'A jornada de uma cliente, do agendamento à última sessão',
      momentos: [
        {
          hora: 'Antes',
          titulo: 'A ficha chega respondida',
          texto:
            'O link vai na confirmação do horário. A cliente responde no celular, e o que pede atenção (alergia, gestação, remédio) aparece destacado.',
        },
        {
          hora: '1ª visita',
          titulo: 'Termo assinado e foto do antes',
          texto:
            'O termo guarda o texto que ela aceitou, com dia e hora. A foto fica cifrada e nunca vai para um endereço público.',
        },
        {
          hora: '1ª visita',
          titulo: 'Pacote vendido',
          texto:
            'Dez drenagens, com preço e validade. O valor entra no caixa do dia; o saldo fica no cadastro dela.',
          plano: 'basico',
        },
        {
          hora: 'Toda sessão',
          titulo: 'O saldo baixa sozinho',
          texto:
            'Fechou a comanda, saiu uma sessão. A esteticista recebe a comissão sobre a tabela, mesmo com a sessão já paga.',
          plano: 'basico',
        },
        {
          hora: 'No fim',
          titulo: 'Antes e depois lado a lado',
          texto:
            'Com as fotos na mesma ficha, a conversa sobre continuar o tratamento parte do resultado.',
        },
      ],
    },
    funcoes: {
      titulo: 'Cuidado com o que é da cliente',
      itens: [
        {
          titulo: 'Ficha cifrada, com acesso liberado por você',
          texto:
            'Respostas de saúde e fotos são guardadas cifradas. Cada abertura fica registrada: quem viu e quando.',
        },
        {
          titulo: 'Fichas prontas por procedimento',
          texto: 'Comece por um modelo e mude as perguntas do jeito da sua clínica.',
        },
        {
          titulo: 'Pediu para apagar, apaga',
          texto: 'Ao anonimizar a cliente, as fichas e as fotos dela também saem do sistema.',
        },
        {
          titulo: 'Sinal para horário longo',
          texto:
            'Receba uma parte antes e abata no dia. Se ela não vier, você decide: devolve ou retém.',
          plano: 'basico',
        },
        {
          titulo: 'Quanto custa a sua hora',
          texto:
            'Aluguel, equipe e produto viram o custo por hora da clínica, e daí o preço mínimo de cada procedimento.',
          plano: 'basico',
        },
        {
          titulo: 'Site da clínica incluído',
          texto: 'Procedimentos, preços, equipe e agendamento, com domínio próprio se você quiser.',
        },
      ],
    },
    perguntas: [
      {
        pergunta: 'A recepção consegue abrir a ficha de saúde?',
        resposta:
          'Só se você liberar. O dono sempre vê; para os outros, é uma permissão à parte, pessoa por pessoa. Toda leitura fica registrada.',
      },
      {
        pergunta: 'O que acontece com a sessão que vence?',
        resposta:
          'Cada pacote tem a validade que você definir na venda. O sistema usa primeiro o pacote que vence antes e mostra o saldo de cada cliente.',
      },
      {
        pergunta: 'O sistema substitui o prontuário do profissional de saúde?',
        resposta:
          'Não. A ficha é um cadastro para o atendimento estético. Se o seu conselho profissional exige prontuário próprio, continue com ele.',
      },
      SEM_FIDELIDADE,
    ],
  },
  {
    caminho: '/sistema-para-estudio-de-tatuagem',
    nome: 'Sistema para estúdio de tatuagem',
    titulo: 'Sistema para estúdio de tatuagem e piercing',
    descricao: `Agenda por tatuador, sinal, termo de consentimento pelo link, fotos e comissão para estúdio de tatuagem e piercing. ${DIAS_TESTE} dias grátis, sem cartão.`,
    h1: 'Agenda de estúdio, com sinal e termo assinado',
    resposta:
      'O Pente Fino organiza a agenda de cada tatuador, registra o sinal, guarda o termo assinado e calcula a parte de cada um. Quem pede orçamento no WhatsApp não fica sem resposta.',
    licenca: 'tatuagem',
    segmento: 'tatuagem',
    conversa: {
      nome: 'Estúdio Corvo',
      iniciais: 'EC',
      descricao:
        'Exemplo de conversa: o cliente pede orçamento de tatuagem e o bot recolhe a ideia, o local e o tamanho',
      mensagens: [
        { de: 'cliente', texto: 'salve, quanto fica uma no antebraço?' },
        {
          de: 'bot',
          texto:
            'Salve! Aqui é o Estúdio Corvo.\n1. Orçamento de tatuagem\n2. Piercing e preços\n3. Cuidados depois de tatuar\n4. Falar com o estúdio',
        },
        { de: 'cliente', texto: '1' },
        { de: 'bot', texto: 'Conta a ideia: desenho, tamanho em centímetros e se é colorida.' },
        { de: 'cliente', texto: 'uma raposa fine line, uns 12 cm, preto' },
        { de: 'bot', texto: 'Anotado. O tatuador responde por aqui com o valor e os horários.' },
      ],
      nota: 'O bot vem no Pro e no Premium; no Básico, com as Automações.',
    },
    dia: {
      titulo: 'Uma tatuagem, do orçamento à comissão',
      momentos: [
        {
          hora: 'Pedido',
          titulo: 'O orçamento chega organizado',
          texto:
            'O bot pergunta a ideia, o tamanho e o local do corpo, e passa a conversa para o estúdio com as respostas.',
          recurso: 'bot',
        },
        {
          hora: 'Reserva',
          titulo: 'Sinal recebido, horário fechado',
          texto:
            'O sinal entra no caixa do dia em que foi pago e abate do total na hora de fechar. Sumiu sem avisar? Ele fica retido.',
          plano: 'basico',
        },
        {
          hora: 'Antes',
          titulo: 'Termo e ficha pelo link',
          texto:
            'O cliente responde sobre alergia e saúde e aceita o termo no celular dele, antes de sentar na maca.',
        },
        {
          hora: 'No dia',
          titulo: 'Preço fechado na comanda',
          texto:
            'Cada peça tem um valor. O serviço com preço livre aceita o combinado, e a comissão é calculada sobre ele.',
          plano: 'basico',
        },
        {
          hora: 'Depois',
          titulo: 'A parte de cada um, sem discussão',
          texto: 'Cada tatuador vê o próprio extrato no celular: peça, valor e a porcentagem dele.',
          plano: 'basico',
        },
      ],
    },
    funcoes: {
      titulo: 'O que um estúdio precisa',
      itens: [
        {
          titulo: 'Sessões longas na agenda',
          texto:
            'Cada serviço com a sua duração e um intervalo entre clientes, para limpar e montar a bancada.',
        },
        {
          titulo: 'Fechamento em várias sessões',
          texto:
            'Venda o projeto como pacote e acompanhe quantas sessões faltam. Ligue em Configurações quando quiser.',
          plano: 'basico',
        },
        {
          titulo: 'Fotos da peça, protegidas',
          texto:
            'Guarde a foto cicatrizada na ficha do cliente. Ela não aparece em nenhum endereço público.',
        },
        {
          titulo: 'Site do estúdio com galeria',
          texto: 'Mostre os trabalhos e a equipe, com o botão de agendar, sem pagar hospedagem.',
        },
        {
          titulo: 'Piercing e joia na mesma comanda',
          texto: 'Serviço e produto juntos, cada um com a comissão que você define.',
          plano: 'basico',
        },
        {
          titulo: 'Quanto sobrou no mês',
          texto: 'Faturamento menos comissão, material e contas do estúdio, sem planilha.',
          plano: 'basico',
        },
      ],
    },
    perguntas: [
      {
        pergunta: 'Funciona com tatuador residente e convidado?',
        resposta:
          'Funciona. Cada um tem a própria agenda e a própria regra de comissão, com a data em que começa a valer. Quando o convidado vai embora, você desativa e o histórico fica.',
      },
      {
        pergunta: 'O termo tem validade?',
        resposta:
          'O sistema guarda o texto exato que o cliente aceitou, com data e hora. O conteúdo do termo é do estúdio: peça para o seu advogado revisar.',
      },
      {
        pergunta: 'O sinal é cobrado online?',
        resposta:
          'Hoje, não: você recebe o sinal no seu Pix, cartão ou dinheiro e registra na comanda. O sistema abate na hora de fechar.',
      },
      SEM_FIDELIDADE,
    ],
  },
  {
    caminho: '/bot-de-whatsapp',
    nome: 'Bot de WhatsApp',
    titulo: 'Bot de WhatsApp para pequenos negócios, sem custo por mensagem',
    descricao: `Bot de WhatsApp que mostra preços, recebe pedidos e orçamentos e chama a equipe quando precisa. Usa o número que você já tem. ${DIAS_TESTE} dias grátis, sem cartão.`,
    h1: 'Bot de WhatsApp para quem vende e atende ao mesmo tempo',
    resposta:
      'Enquanto você trabalha, o bot responde quanto custa, onde fica e que horas abre, anota o pedido e chama você quando o cliente quer falar com uma pessoa. É o seu número de sempre, conectado pelo QR Code.',
    licenca: 'atendimento',
    conversa: {
      nome: 'Oficina do Beto',
      iniciais: 'OB',
      descricao: 'Exemplo de conversa: o cliente pede orçamento de revisão numa oficina mecânica',
      mensagens: [
        { de: 'cliente', texto: 'bom dia, vcs fazem revisão de moto?' },
        {
          de: 'bot',
          texto:
            'Bom dia! Aqui é a Oficina do Beto.\n1. Serviços e preços\n2. Pedir um orçamento\n3. Endereço e horário\n4. Falar com o Beto',
        },
        { de: 'cliente', texto: '2' },
        { de: 'bot', texto: 'Qual é a moto, o ano e o que ela está apresentando?' },
        { de: 'cliente', texto: 'CG 160, 2021, freio fazendo barulho' },
        { de: 'bot', texto: 'Anotado! O Beto responde por aqui com o valor.' },
      ],
    },
    dia: {
      titulo: 'Para ligar o bot, quatro passos',
      momentos: [
        {
          hora: '1',
          titulo: 'Crie a conta',
          texto: 'Nome, e-mail e o tipo do seu negócio. Sem cartão.',
        },
        {
          hora: '2',
          titulo: 'Conecte o número',
          texto:
            'Leia o QR Code com o celular do negócio, como no WhatsApp Web. O celular continua funcionando igual.',
        },
        {
          hora: '3',
          titulo: 'Ajuste o menu',
          texto:
            'Ele já vem com produtos e preços, pedido ou orçamento, endereço e atendente. Troque os textos e ponha foto ou PDF.',
        },
        {
          hora: '4',
          titulo: 'Deixe atender',
          texto:
            'A conversa que precisa de você aparece na frente das outras, com aviso no celular.',
        },
      ],
    },
    funcoes: {
      titulo: 'O que ele faz no seu lugar',
      itens: [
        {
          titulo: 'Entende palavras, não só números',
          texto: 'Escreveu "quanto custa" ou "onde fica"? Vai direto para a resposta certa.',
        },
        {
          titulo: 'Pergunta e guarda a resposta',
          texto: 'Sabor, tamanho, endereço de entrega: o pedido chega completo para a equipe.',
        },
        {
          titulo: 'Sai da conversa quando você entra',
          texto: 'Respondeu pelo painel ou pelo celular, o bot para naquela conversa.',
        },
        {
          titulo: 'Respeita o seu número',
          texto:
            'Nada automático de madrugada, ritmo controlado e "digitando..." antes de responder.',
        },
        {
          titulo: 'Assistente com IA, se você quiser',
          texto:
            'Entra só no que o menu não entende, com um limite de gasto por mês que você define.',
        },
        {
          titulo: `Agenda por mais ${formatarMoeda(PRECO_AGENDA_ATENDIMENTO.mensal)} por mês`,
          texto: 'Atende com hora marcada? O cliente marca pela conversa e recebe o lembrete.',
        },
      ],
    },
    perguntas: [
      {
        pergunta: 'Preciso da API oficial do WhatsApp?',
        resposta:
          'Não. O bot usa o seu WhatsApp comum ou Business, conectado pelo QR Code, e por isso não há cobrança por mensagem. Recomendamos um número que já é usado pelo negócio.',
      },
      {
        pergunta: 'Posso ter mais de um número?',
        resposta: `Pode. Cada número a mais custa ${formatarMoeda(PRECO_NUMERO_EXTRA_ATENDIMENTO.mensal)} por mês, e cada um pode ter o próprio menu.`,
      },
      {
        pergunta: 'Serve para restaurante e loja?',
        resposta:
          'Serve para qualquer negócio que atende pelo WhatsApp. O bot mostra o cardápio ou o catálogo, anota o pedido e passa para a equipe confirmar. Ele não cobra nem calcula o frete.',
      },
      SEM_FIDELIDADE,
    ],
  },
];

/** A página de cada caminho (quebra no build se o caminho não existir). */
export function paginaRamo(caminho: PaginaRamo['caminho']): PaginaRamo {
  const p = PAGINAS_RAMO.find((x) => x.caminho === caminho);
  if (!p) throw new Error(`Página de ramo sem conteúdo: ${caminho}`);
  return p;
}

/** O link do cadastro já na licença (e nas palavras) do ramo. */
export const extraDoCadastro = (licenca: Licenca, segmento?: Segmento, plano?: PlanoConta) =>
  [
    `licenca=${licenca}`,
    ...(segmento ? [`segmento=${segmento}`] : []),
    ...(plano ? [`plano=${plano}`] : []),
  ].join('&');
