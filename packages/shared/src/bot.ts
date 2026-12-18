// Bot do WhatsApp sem IA (linha de desenvolvimento, Etapa 10): um menu numerado, palavras-chave
// e mensagens prontas que o dono escreve. Tudo aqui é puro: o simulador do painel e o WhatsApp
// de verdade passam pelo mesmo `responder`.
import type { AgendaNaConversa } from './agendar-bot.js';
import { lerNota } from './avaliacao.js';
import type { AulasNaConversa } from './turmas-bot.js';
import { textoClubeNoBot, type ClubeNoBot } from './clube.js';
import { formatarMoeda } from './formatacao.js';
import { MODELO_AVISO_IA, TEXTO_OFERTA_ASSISTENTE } from './ia.js';
import { pedidoDeFoto, perguntaDePreco, servicosCitados } from './pedido-bot.js';
import { lerRespostaGuardada, TEXTO_ANOTADO } from './resposta-guardada.js';
import { comVocabularioEmTudo, vocabulario, type Vocabulario } from './vocabulario.js';

// ─── Menu ─────────────────────────────────────────────────────────────────

export const ACOES_BOT = [
  'agendar',
  'meus_horarios',
  'ver_precos',
  'endereco',
  'falar_com_atendente',
  'voltar_menu',
  'ver_clube',
  'ver_aulas',
] as const;
export type AcaoBot = (typeof ACOES_BOT)[number];

export const NOME_ACAO_BOT: Readonly<Record<AcaoBot, string>> = {
  agendar: 'Agendar horário',
  meus_horarios: 'Ver, remarcar ou cancelar os horários marcados',
  ver_precos: 'Mostrar a tabela de preços',
  endereco: 'Endereço e horário de funcionamento',
  falar_com_atendente: 'Passar para um atendente',
  voltar_menu: 'Voltar ao menu',
  ver_clube: 'Clube: os planos, e para o assinante o que resta no mês',
  ver_aulas: 'Aulas: reservar ou cancelar a vaga numa turma',
};

/** Arquivo que sai junto da resposta da opção (ADR 0025, etapa 3): foto (JPEG) ou PDF. */
export interface AnexoOpcao {
  /** Nome do arquivo em FOTOS_DIR: `<id>-wa.jpg` (foto) ou `<id>.pdf`. */
  id: string;
  tipo: 'imagem' | 'pdf';
  /** Nome do arquivo como o cliente vê (PDF) ou legenda da foto (pode ficar vazia). */
  nome: string;
}

/** O que a opção "Perguntar e guardar" anota (ADR 0025, etapa 3). */
export const CAMPOS_GUARDADOS = ['nome', 'email', 'documento', 'texto'] as const;
export type CampoGuardado = (typeof CAMPOS_GUARDADOS)[number];
export const NOME_CAMPO_GUARDADO: Readonly<Record<CampoGuardado, string>> = {
  nome: 'Nome',
  email: 'E-mail',
  documento: 'CPF ou CNPJ',
  texto: 'Resposta livre',
};

export interface OpcaoMenu {
  id: string;
  /** O que aparece na lista numerada ("Agendar horário"). */
  rotulo: string;
  /** O que o bot responde ao escolher. Ações completam a resposta (preços, link, endereço). */
  resposta: string;
  acao: AcaoBot | null;
  /** Escolher a opção abre outro menu. */
  submenu: MenuNo | null;
  /** Foto ou PDF que sai junto da resposta (ex.: cardápio, tabela). */
  anexo?: AnexoOpcao | null;
  /** A resposta é uma pergunta: o que o cliente responder é conferido e guardado na ficha. */
  guardar?: CampoGuardado | null;
  /** Leva a outro menu que já existe: o id da opção que abre esse submenu. */
  irPara?: string | null;
}

export interface MenuNo {
  /** Texto acima da lista ("Como posso ajudar?"). */
  texto: string;
  opcoes: OpcaoMenu[];
}

export interface GrupoPalavrasChave {
  id: string;
  /** Qualquer uma delas, em qualquer ponto da conversa. Sem diferença de acento e maiúscula. */
  palavras: string[];
  resposta: string;
  acao: AcaoBot | null;
}

export interface MenuBot {
  menu: MenuNo;
  palavrasChave: GrupoPalavrasChave[];
}

/** Variáveis que o dono pode usar nos textos. */
export const VARIAVEIS_BOT = {
  cliente: 'Primeiro nome do cliente, quando ele já está cadastrado',
  negocio: 'Nome [[da estabelecimento]]',
  barbearia: 'O mesmo que {negocio} (o nome antigo continua valendo)',
  unidade: 'Nome da unidade (útil para quem tem mais de uma)',
  endereco: 'Endereço da unidade',
  mapa: 'Link do endereço no mapa',
  horario: 'Horário de funcionamento, por extenso',
  link: 'Link de agendamento pelo site',
  profissional: 'Primeiro nome de quem atendeu (só na pesquisa depois do atendimento)',
  google: 'Link para avaliar a unidade no Google (só no convite depois da nota 5)',
  plano: 'Nome do plano do clube (só no aviso de vencimento)',
  valor: 'Valor da mensalidade (só no aviso de vencimento)',
  vencimento: 'Data em que o plano renova (só no aviso de vencimento)',
  abertura: 'Quando a equipe volta, como "amanhã às 9h" (só fora do horário)',
  assistente: 'Nome do assistente, sempre dizendo que é uma IA (só no aviso do assistente)',
} as const;
export type VariavelBot = keyof typeof VARIAVEIS_BOT;

/** Palavras que o próprio sistema usa e não podem virar palavra-chave. */
export const PALAVRAS_RESERVADAS = ['sair', 'receber', '0'] as const;
export const MAXIMO_OPCOES = 9;
/** Palavras por grupo de palavras-chave (pedido do dono em 16/11/2026: 25 não salvava). */
export const MAXIMO_PALAVRAS_GRUPO = 40;
/** Níveis de menu (o principal e dois de submenu). */
export const PROFUNDIDADE_MAXIMA = 3;

// ─── Mensagens prontas ────────────────────────────────────────────────────

export const TIPOS_MENSAGEM_BOT = [
  'boas_vindas',
  'fora_horario',
  'nao_entendi',
  'nao_entendi_de_novo',
  'transferencia',
  'transferencia_fora_horario',
  'encerramento',
  'saida_avisos',
  'volta_avisos',
  'convite_avisos',
  'pesquisa_atendimento',
  'pesquisa_barbearia',
  'pesquisa_comentario',
  'pesquisa_obrigado',
  'lembrete_primeiro',
  'lembrete_segundo',
  'atendente_sem_resposta',
  'convite_google',
  'convite_retorno',
  'parabens',
  'aviso_clube',
  'cobranca_clube',
  'digite_zero',
  'anotado',
  'por_nada',
  'audio',
  'bot_pausado',
  'oferta_assistente',
  'aviso_ia',
] as const;
export type TipoMensagemBot = (typeof TIPOS_MENSAGEM_BOT)[number];
export type MensagensBot = Record<TipoMensagemBot, string>;

/**
 * As que o dono pode desligar (pedido de 14/12/2026): texto vazio = o bot não manda. Ficam de fora
 * a resposta a SAIR e RECEBER (o cliente precisa saber que a escolha valeu), o aviso de que é uma
 * IA e as que se desligam inteiras em outro lugar (lembretes, pesquisa, retorno, aniversário, clube).
 */
export const MENSAGENS_DESLIGAVEIS: readonly TipoMensagemBot[] = [
  'boas_vindas',
  'fora_horario',
  'nao_entendi',
  'nao_entendi_de_novo',
  'transferencia',
  'transferencia_fora_horario',
  'encerramento',
  'convite_avisos',
  'pesquisa_obrigado',
  'atendente_sem_resposta',
  'convite_google',
  'digite_zero',
  'anotado',
  'por_nada',
  'audio',
  'bot_pausado',
  'oferta_assistente',
];
export const podeDesligarMensagem = (t: TipoMensagemBot) => MENSAGENS_DESLIGAVEIS.includes(t);

/** As mensagens prontas por assunto, na ordem da tela. */
export const GRUPOS_MENSAGEM_BOT: readonly { nome: string; tipos: readonly TipoMensagemBot[] }[] = [
  {
    nome: 'Na conversa',
    tipos: [
      'boas_vindas',
      'fora_horario',
      'nao_entendi',
      'nao_entendi_de_novo',
      'digite_zero',
      'anotado',
      'por_nada',
      'audio',
    ],
  },
  {
    nome: 'Com a equipe',
    tipos: [
      'transferencia',
      'transferencia_fora_horario',
      'bot_pausado',
      'atendente_sem_resposta',
      'encerramento',
    ],
  },
  { nome: 'Assistente com IA', tipos: ['oferta_assistente', 'aviso_ia'] },
  {
    nome: 'Lembretes e avisos',
    tipos: [
      'convite_avisos',
      'volta_avisos',
      'saida_avisos',
      'lembrete_primeiro',
      'lembrete_segundo',
    ],
  },
  {
    nome: 'Pesquisa depois do atendimento',
    tipos: [
      'pesquisa_atendimento',
      'pesquisa_barbearia',
      'pesquisa_comentario',
      'pesquisa_obrigado',
      'convite_google',
    ],
  },
  {
    nome: 'Automações',
    tipos: ['convite_retorno', 'parabens', 'aviso_clube', 'cobranca_clube'],
  },
];

/**
 * O aviso da IA diz que é uma IA? O texto é livre, mas isto é obrigatório: a regra de uso do
 * provedor exige avisar o cliente no começo da conversa (conferida em 14/12/2026, ADR 0020).
 */
export const dizQueEhIa = (texto: string) =>
  texto.includes('{assistente}') ||
  /(?<![\p{L}\d])IA(?![\p{L}\d])|intelig[eê]ncia artificial/iu.test(texto);

type SobreMensagemBot = Record<TipoMensagemBot, { nome: string; quando: string }>;

const MODELO_SOBRE_MENSAGEM_BOT: Readonly<SobreMensagemBot> = {
  boas_vindas: { nome: 'Boas-vindas', quando: 'Primeira mensagem da conversa, antes do menu.' },
  fora_horario: {
    nome: 'Fora do horário',
    quando:
      'Quando a conversa começa fora do horário de funcionamento, no lugar das boas-vindas (desligada, saem as boas-vindas). O menu continua funcionando.',
  },
  nao_entendi: {
    nome: 'Não entendi',
    quando:
      'Quando a resposta não é uma opção do menu nem uma palavra-chave. As opções seguem numa linha só.',
  },
  nao_entendi_de_novo: {
    nome: 'Não entendi de novo',
    quando:
      'No segundo erro seguido. Depois dele o bot fica quieto até o cliente mandar uma opção, uma palavra-chave ou 0, para não encher a conversa.',
  },
  transferencia: {
    nome: 'Passar para atendente',
    quando: 'Quando o cliente pede um atendente. O bot fica quieto até a recepção devolver.',
  },
  transferencia_fora_horario: {
    nome: 'Passar para atendente fora do horário',
    quando:
      'Quando o cliente pede um atendente com a equipe fora do horário. Use {abertura} para quando a equipe volta.',
  },
  encerramento: {
    nome: 'Encerramento',
    quando: 'Quando a recepção termina o atendimento e devolve a conversa ao bot.',
  },
  saida_avisos: {
    nome: 'Parar avisos (SAIR)',
    quando: 'Quando o cliente responde SAIR: confirma que ele não recebe mais lembretes.',
  },
  volta_avisos: {
    nome: 'Aceitar lembretes (RECEBER)',
    quando:
      'Quando o cliente responde RECEBER (depois de sair, pelo convite ou pelo botão "Ativar lembretes" do site).',
  },
  convite_avisos: {
    nome: 'Convite para receber avisos',
    quando:
      'No fim da primeira conversa de um número que ainda não escolheu. Só quem responde RECEBER recebe lembretes.',
  },
  pesquisa_atendimento: {
    nome: 'Pesquisa: nota do atendimento',
    quando:
      'Uma hora depois de fechar a comanda, para quem aceitou avisos. Use {profissional} para o nome de quem atendeu.',
  },
  pesquisa_barbearia: {
    nome: 'Pesquisa: nota [[do estabelecimento]]',
    quando: 'Depois que o cliente dá a nota do atendimento.',
  },
  pesquisa_comentario: {
    nome: 'Pesquisa: comentário',
    quando: 'Depois da nota [[do estabelecimento]]. O cliente escreve ou responde 0 para terminar.',
  },
  pesquisa_obrigado: { nome: 'Pesquisa: agradecimento', quando: 'No fim da pesquisa.' },
  lembrete_primeiro: {
    nome: 'Lembrete (o primeiro)',
    quando:
      'Abre o primeiro lembrete do horário (padrão: 24 h antes). Logo abaixo vão o dia, a hora, os serviços e as opções 1 Confirmo, 2 Remarcar e 3 Cancelar.',
  },
  lembrete_segundo: {
    nome: 'Lembrete (perto do horário)',
    quando:
      'Abre o segundo lembrete (padrão: 2 h antes). Logo abaixo vão o dia, a hora, os serviços e a opção 1 Confirmo.',
  },
  convite_retorno: {
    nome: 'Convite de retorno',
    quando:
      'Automação (Bot → Automações): para quem passou do intervalo habitual de visitas, sem horário marcado. Uma vez por ciclo, às 10 h.',
  },
  aviso_clube: {
    nome: 'Clube: aviso de vencimento',
    quando:
      'Automação (Bot → Automações): 3 dias antes de renovar o plano, às 10 h. Logo depois vai o Pix copia e cola, se a chave estiver cadastrada. Use {plano}, {valor} e {vencimento}. Quem assina pelo link não recebe: o Asaas já cobra.',
  },
  cobranca_clube: {
    nome: 'Clube: cobrança que não passou',
    quando:
      'Automação (Bot → Automações): quando o cartão de quem assina pelo link é recusado ou a cobrança atrasa, às 10 h, uma vez por cobrança. Use {plano}, {valor} e {link} (a página para pagar ou trocar o cartão).',
  },
  parabens: {
    nome: 'Aniversário',
    quando:
      'Automação (Bot → Automações): no dia do aniversário do cliente, às 10 h, uma vez por ano.',
  },
  convite_google: {
    nome: 'Convite para avaliar no Google',
    quando:
      'No fim da pesquisa, para quem deu nota 5, se a unidade tem o link do Google cadastrado (Bot → Mensagens → Pesquisa). Use {google} para o link.',
  },
  atendente_sem_resposta: {
    nome: 'Equipe não respondeu',
    quando:
      'Quando o cliente pediu atendente e ninguém da equipe respondeu no tempo escolhido no começo desta tela (padrão: 2 horas): o bot volta a atender e avisa. Desligada, ele volta sem avisar.',
  },
  digite_zero: {
    nome: 'Como voltar ao menu',
    quando: 'No fim das respostas do menu (preços, endereço e as que você escreveu).',
  },
  anotado: {
    nome: 'Resposta anotada',
    quando: 'Depois que o cliente responde a uma opção “Perguntar e guardar”.',
  },
  por_nada: {
    nome: 'Por nada',
    quando: 'Quando o cliente agradece, uma vez por conversa.',
  },
  audio: {
    nome: 'Áudio recebido',
    quando:
      'Quando o cliente manda um áudio, uma vez por conversa. Desligada, ele fica sem resposta até escrever.',
  },
  bot_pausado: {
    nome: 'Respostas automáticas pausadas',
    quando: 'Logo depois de passar para a equipe: diz como voltar ao menu.',
  },
  oferta_assistente: {
    nome: 'Convite para usar o assistente',
    quando:
      'Embaixo do menu principal, com o assistente ligado para quem pedir. Desligada, o assistente continua respondendo.',
  },
  aviso_ia: {
    nome: 'Aviso de que é uma IA',
    quando:
      'Na primeira resposta do assistente em cada conversa. O texto é seu, mas precisa dizer que é uma IA. Use {assistente} para o nome dele já com essa informação. Se você já avisa seus clientes, dá para não enviar: em Assistente com IA, “Quem avisa que é uma IA?”.',
  },
};

/** Nome e quando sai cada mensagem pronta, no vocabulário do segmento (editor do bot). */
export function sobreMensagemBot(v: Vocabulario): SobreMensagemBot {
  return comVocabularioEmTudo(structuredClone(MODELO_SOBRE_MENSAGEM_BOT) as SobreMensagemBot, v);
}

export const SOBRE_MENSAGEM_BOT: Readonly<SobreMensagemBot> = sobreMensagemBot(
  vocabulario('barbearia'),
);

/** As mensagens prontas com os marcadores do vocabulário ([[o estabelecimento]]...). */
const MODELO_MENSAGENS_BOT: Readonly<MensagensBot> = {
  boas_vindas: 'Olá, {cliente}! Aqui é a {barbearia}.',
  fora_horario:
    'Olá, {cliente}! Aqui é a {negocio}. Agora estamos fechados. Funcionamos {horario}. Você pode agendar pelo menu a qualquer hora.',
  nao_entendi: 'Não entendi. Responda com o número de uma das opções:',
  nao_entendi_de_novo:
    'Ainda não entendi. Digite 0 para ver as opções ou ATENDENTE para falar com a nossa equipe.',
  transferencia: 'Certo! Um atendente vai responder por aqui assim que possível.',
  transferencia_fora_horario:
    'Certo! Nossa equipe está fora do horário agora e volta {abertura}. Deixe aqui o que precisa que respondemos assim que abrir.',
  encerramento: 'Obrigado pelo contato! Quando precisar, é só mandar uma mensagem.',
  saida_avisos:
    'Pronto, você não vai mais receber lembretes nem avisos. Para voltar a receber, responda RECEBER.',
  volta_avisos:
    'Combinado! Você vai receber os lembretes dos seus horários da {barbearia} por aqui. Para parar, responda SAIR.',
  convite_avisos:
    'Quer receber lembretes dos seus horários por aqui? Responda RECEBER. Para parar a qualquer momento, responda SAIR.',
  pesquisa_atendimento:
    'Oi, {cliente}! Obrigado pela visita na {barbearia}. De 1 a 5, que nota você dá para o atendimento de {profissional}? Responda só com o número.',
  pesquisa_barbearia:
    'Valeu! E de 1 a 5, que nota você dá para [[o estabelecimento]] (ambiente, recepção, pontualidade)?',
  pesquisa_comentario: 'Quer deixar um comentário? Escreva aqui, ou responda 0 para terminar.',
  pesquisa_obrigado: 'Obrigado pela avaliação! Ela ajuda a gente a melhorar.',
  lembrete_primeiro: 'Oi, {cliente}! Lembrete do seu horário na {barbearia}:',
  lembrete_segundo: 'Oi, {cliente}! Seu horário na {barbearia} é daqui a pouco:',
  convite_retorno:
    'Oi, {cliente}! Faz um tempinho que você não passa na {barbearia}. Bora marcar? Responda AGENDAR que eu te mostro os horários.',
  aviso_clube:
    'Oi, {cliente}! Seu plano {plano} na {barbearia} renova em {vencimento}: {valor}. Dá para pagar pelo Pix abaixo e mostrar o comprovante na recepção.',
  cobranca_clube:
    'Oi, {cliente}! A mensalidade do seu {plano} na {barbearia} ({valor}) não passou. Para continuar no plano, pague no Pix ou use outro cartão por aqui: {link}',
  parabens:
    'Feliz aniversário, {cliente}! 🎉 A equipe da {barbearia} deseja um dia incrível. Quando quiser marcar um horário, responda AGENDAR.',
  convite_google:
    'Que bom que você gostou! Se puder, deixe sua avaliação da {barbearia} no Google, ajuda muito: {google}',
  atendente_sem_resposta:
    'Desculpe a demora! Nossa equipe não conseguiu responder agora. Voltei a atender por aqui: responda 0 para ver as opções, ou ATENDENTE para tentar de novo mais tarde.',
  digite_zero: 'Digite 0 para ver o menu.',
  anotado: TEXTO_ANOTADO,
  por_nada: 'Por nada! Qualquer coisa, é só chamar. 😉',
  audio:
    'Recebi seu áudio, mas por aqui eu só consigo ler mensagens escritas. 🙂 Escreva o que precisa, ou responda ATENDENTE para falar com a nossa equipe.',
  bot_pausado:
    'Enquanto isso, as respostas automáticas ficam pausadas. Para voltar ao menu antes de alguém responder, mande MENU ou 0.',
  oferta_assistente: TEXTO_OFERTA_ASSISTENTE,
  aviso_ia: MODELO_AVISO_IA,
};

/** Mensagens prontas no vocabulário do segmento da conta. */
export function mensagensBotPadrao(v: Vocabulario): MensagensBot {
  return comVocabularioEmTudo({ ...MODELO_MENSAGENS_BOT }, v);
}

/** As mensagens prontas de uma barbearia (as de sempre). */
export const MENSAGENS_BOT_PADRAO: Readonly<MensagensBot> = mensagensBotPadrao(
  vocabulario('barbearia'),
);

/** Resposta fora de 1 a 5 durante a pesquisa (uma vez só; na segunda, a pesquisa termina). */
export const NOTA_NAO_ENTENDIDA = 'Responda só com um número de 1 a 5, por favor.';

/** Menu que toda conta recebe pronto, para editar à vontade (com os marcadores do vocabulário). */
const MODELO_MENU_BOT: Readonly<MenuBot> = {
  menu: {
    texto: 'Como posso ajudar?',
    opcoes: [
      {
        id: 'agendar',
        rotulo: 'Agendar horário',
        resposta: 'Para agendar, escolha o serviço e o horário por aqui:',
        acao: 'agendar',
        submenu: null,
      },
      {
        id: 'precos',
        rotulo: 'Ver preços',
        resposta: 'Nossos preços:',
        acao: 'ver_precos',
        submenu: null,
      },
      {
        id: 'endereco',
        rotulo: 'Endereço e horário',
        resposta: 'Estamos em {endereco}.\n{mapa}\nFuncionamos {horario}.',
        acao: 'endereco',
        submenu: null,
      },
      {
        id: 'meus-horarios',
        rotulo: 'Meus horários (remarcar ou cancelar)',
        resposta: '',
        acao: 'meus_horarios',
        submenu: null,
      },
      {
        id: 'atendente',
        rotulo: 'Falar com um atendente',
        resposta: 'Certo! Um atendente vai responder por aqui assim que possível.',
        acao: 'falar_com_atendente',
        submenu: null,
      },
    ],
  },
  palavrasChave: [
    {
      id: 'kw-precos',
      palavras: ['preço', 'preços', 'valor', 'quanto custa', 'tabela'],
      resposta: 'Nossos preços:',
      acao: 'ver_precos',
    },
    {
      id: 'kw-meus-horarios',
      palavras: [
        'meus horários',
        'meu horário',
        'remarcar',
        'desmarcar',
        'cancelar horário',
        'mudar horário',
      ],
      resposta: '',
      acao: 'meus_horarios',
    },
    {
      id: 'kw-agendar',
      palavras: [
        'agendar',
        'marcar',
        'agenda',
        'marcar horário',
        'agendar horário',
        'tem horário',
        // Testes de 01/12/2026: "tem vaga hoje?" só mostrava o menu.
        'tem vaga',
        'horário livre',
        'encaixe',
      ],
      resposta: 'Para agendar, escolha o serviço e o horário por aqui:',
      acao: 'agendar',
    },
    {
      id: 'kw-endereco',
      palavras: [
        'endereço',
        'onde fica',
        'localização',
        'como chegar',
        'horário de funcionamento',
        'que horas abre',
        'que horas fecha',
        'abre hoje',
        'abre domingo',
        'funciona',
        // Testes de 01/12/2026: "vocês abrem domingo?" caía no "não entendi".
        'abrem',
        'que horas abrem',
        'que horas fecham',
        'esta aberto',
        'estao abertos',
        'aberto hoje',
        'feriado',
      ],
      resposta: 'Estamos em {endereco}.\n{mapa}\nFuncionamos {horario}.',
      acao: 'endereco',
    },
    {
      id: 'kw-atendente',
      palavras: ['atendente', 'humano', 'pessoa', 'falar com alguém'],
      resposta: 'Certo! Um atendente vai responder por aqui assim que possível.',
      acao: 'falar_com_atendente',
    },
    {
      id: 'kw-menu',
      palavras: ['menu', 'início', 'voltar'],
      resposta: '',
      acao: 'voltar_menu',
    },
  ],
};

// ─── Bot sem a Agenda (ADR 0021) ───────────────────────────────────────────

/** Ações que dependem da agenda: sem ela (Licença Atendimento sem o adicional), saem do menu. */
export const ACOES_DA_AGENDA: readonly AcaoBot[] = ['agendar', 'meus_horarios'];

/**
 * O menu sem marcar horário: tira as opções (também nos submenus) e as palavras-chave das ações
 * da agenda. O bot de quem não contratou a Agenda nunca oferece o que não pode cumprir.
 */
export function menuSemAgenda(m: MenuBot): MenuBot {
  const limpar = (no: MenuNo): MenuNo => ({
    ...no,
    opcoes: no.opcoes
      .filter((o) => !o.acao || !ACOES_DA_AGENDA.includes(o.acao))
      .map((o) => (o.submenu ? { ...o, submenu: limpar(o.submenu) } : o)),
  });
  return {
    ...m,
    menu: limpar(m.menu),
    palavrasChave: m.palavrasChave.filter((k) => !k.acao || !ACOES_DA_AGENDA.includes(k.acao)),
  };
}

/**
 * Menu de fábrica do bot para qualquer negócio (sem a Agenda): o que vende e quanto custa, pedido
 * ou orçamento direto para a equipe, endereço e atendente. O dono edita à vontade.
 */
const MODELO_MENU_BOT_GERAL: Readonly<MenuBot> = {
  menu: {
    texto: 'Como posso ajudar?',
    opcoes: [
      {
        id: 'precos',
        rotulo: 'Produtos e preços',
        resposta: 'Nossos preços:',
        acao: 'ver_precos',
        submenu: null,
      },
      {
        id: 'pedido',
        rotulo: 'Fazer um pedido ou orçamento',
        resposta:
          'Ótimo! Escreva aqui o que você precisa (o que, quantidade e, se for entrega, o endereço). A nossa equipe responde por aqui.',
        acao: 'falar_com_atendente',
        submenu: null,
      },
      {
        id: 'endereco',
        rotulo: 'Endereço e horário',
        resposta: 'Estamos em {endereco}.\n{mapa}\nFuncionamos {horario}.',
        acao: 'endereco',
        submenu: null,
      },
      {
        id: 'atendente',
        rotulo: 'Falar com um atendente',
        resposta: 'Certo! Um atendente vai responder por aqui assim que possível.',
        acao: 'falar_com_atendente',
        submenu: null,
      },
    ],
  },
  palavrasChave: [
    {
      id: 'kw-pedido',
      palavras: ['pedido', 'fazer pedido', 'orçamento', 'encomenda', 'comprar', 'quero comprar'],
      resposta:
        'Ótimo! Escreva aqui o que você precisa (o que, quantidade e, se for entrega, o endereço). A nossa equipe responde por aqui.',
      acao: 'falar_com_atendente',
    },
    ...menuSemAgenda(MODELO_MENU_BOT as MenuBot).palavrasChave,
  ],
};

/**
 * Menu de fábrica do Atendimento de vendas (nicho de 18/12/2026): o cliente pede orçamento ou
 * fala com um vendedor; com a divisão das conversas, quem pede entra no rodízio dos vendedores.
 */
const MODELO_MENU_BOT_VENDAS: Readonly<MenuBot> = {
  menu: {
    texto: 'Como posso ajudar?',
    opcoes: [
      {
        id: 'orcamento',
        rotulo: 'Pedir um orçamento',
        resposta:
          'Ótimo! Escreva aqui o que você procura (modelo, quantidade, prazo). Um [[profissional]] vai responder por aqui com o orçamento.',
        acao: 'falar_com_atendente',
        submenu: null,
      },
      {
        id: 'precos',
        rotulo: 'Produtos e preços',
        resposta: 'Nossos preços:',
        acao: 'ver_precos',
        submenu: null,
      },
      {
        id: 'endereco',
        rotulo: 'Endereço e horário',
        resposta: 'Estamos em {endereco}.\n{mapa}\nFuncionamos {horario}.',
        acao: 'endereco',
        submenu: null,
      },
      {
        id: 'atendente',
        rotulo: 'Falar com [[um profissional]]',
        resposta: 'Certo! Um [[profissional]] vai responder por aqui assim que possível.',
        acao: 'falar_com_atendente',
        submenu: null,
      },
    ],
  },
  palavrasChave: [
    {
      id: 'kw-orcamento',
      palavras: ['orçamento', 'orcamento', 'cotação', 'proposta', 'quero comprar', 'comprar'],
      resposta:
        'Ótimo! Escreva aqui o que você procura (modelo, quantidade, prazo). Um [[profissional]] vai responder por aqui com o orçamento.',
      acao: 'falar_com_atendente',
    },
    ...menuSemAgenda(MODELO_MENU_BOT as MenuBot).palavrasChave,
  ],
};

/**
 * Menu pronto no vocabulário do segmento da conta. Sem a Agenda (bot para qualquer negócio), o
 * modelo geral: produtos e preços, pedido ou orçamento, endereço e atendente; no Atendimento de
 * vendas, o de orçamento e vendedor.
 */
export function menuBotPadrao(v: Vocabulario, agenda = true): MenuBot {
  const modelo = agenda
    ? MODELO_MENU_BOT
    : v.segmento === 'vendas'
      ? MODELO_MENU_BOT_VENDAS
      : MODELO_MENU_BOT_GERAL;
  return comVocabularioEmTudo(structuredClone(modelo) as MenuBot, v);
}

/** O menu pronto de uma barbearia (o de sempre). */
export const MENU_BOT_PADRAO: Readonly<MenuBot> = menuBotPadrao(vocabulario('barbearia'));

// ─── Texto ────────────────────────────────────────────────────────────────

/** "Preço!" → "preco": sem acento, minúsculo, só letras, números e espaços simples. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export type ValoresBot = Partial<Record<VariavelBot, string | null>>;

/** Preposição logo antes de uma variável: sem o valor, a frase não fica de pé ("Estamos em."). */
const PREPOSICAO_ANTES =
  /(?:^|\s)(?:em|no|na|nos|nas|de|do|da|dos|das|pelo|pela|ao|à|às|para)\s+$/i;

/**
 * Troca {variavel} pelo valor. Sem valor, a variável some e a pontuação em volta é arrumada;
 * uma linha que só tinha variáveis vazias sai inteira, e também a que perdeu o complemento de
 * uma preposição (reteste de 06/12/2026: "Estamos em." sem o endereço da unidade).
 */
export function preencher(texto: string, valoresDados: ValoresBot): string {
  // {negocio} é o nome novo de {barbearia} (relatório de 16/12/2026): quem chama passa um ou outro.
  const valores: ValoresBot = {
    ...valoresDados,
    negocio: valoresDados.negocio ?? valoresDados.barbearia,
    barbearia: valoresDados.barbearia ?? valoresDados.negocio,
  };
  const vazia = (nome: string) => nome in VARIAVEIS_BOT && !valores[nome as VariavelBot]?.trim();
  const trocar = (linha: string) =>
    linha.replace(/\{(\w+)\}/g, (inteiro, nome: string) =>
      nome in VARIAVEIS_BOT ? (valores[nome as VariavelBot] ?? '') : inteiro,
    );
  const semComplemento = (linha: string) =>
    [...linha.matchAll(/\{(\w+)\}/g)].some(
      (m) => vazia(m[1]!) && PREPOSICAO_ANTES.test(linha.slice(0, m.index)),
    );
  return texto
    .split('\n')
    .filter(
      (linha) => !/\{\w+\}/.test(linha) || (trocar(linha).trim() !== '' && !semComplemento(linha)),
    )
    .map((linha) =>
      trocar(linha)
        .replace(/[ \t]+([,!?.])/g, '$1')
        .replace(/,([!?.])/g, '$1')
        .replace(/[ \t]{2,}/g, ' ')
        .trimEnd(),
    )
    .join('\n')
    .trim();
}

/**
 * O atalho do 0 numa linha à parte, depois de uma linha em branco (testes da conta de QA,
 * 05/12/2026): o WhatsApp lê "1. ... 2. ... 0. ..." como lista numerada e mostrava o 0 como o
 * próximo número da lista.
 */
export function opcaoZero(acao: string): string[] {
  return ['', `Digite 0 para ${acao}`];
}

/** A mensagem do menu como o cliente vê: texto, opções numeradas e o "0" nos submenus. */
export function textoDoMenu(menu: MenuNo, valores: ValoresBot, submenu: boolean): string {
  const linhas = menu.opcoes.map((o, i) => `${i + 1}. ${preencher(o.rotulo, valores)}`);
  if (submenu) linhas.push(...opcaoZero('voltar'));
  return `${preencher(menu.texto, valores)}\n\n${linhas.join('\n')}`;
}

// ─── Validação do menu ────────────────────────────────────────────────────

export interface ProblemaMenu {
  /** Onde está o problema, em palavras ("Opção 2 do menu principal"). */
  onde: string;
  mensagem: string;
  /**
   * Onde no desenho do fluxo (ADR 0025): o caminho de opções desde o menu principal. No menu,
   * o caminho da opção que o abre ([] = principal); na opção, o dela. Ausente nas palavras-chave.
   */
  caminho?: number[];
  /** O problema é do menu (texto, opções) ou da opção. */
  alvo?: 'menu' | 'opcao';
}

function variaveisDesconhecidas(texto: string): string[] {
  return [...texto.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1]!)
    .filter((nome) => !(nome in VARIAVEIS_BOT));
}

/** Tudo que impede publicar o menu, com o lugar exato. Lista vazia = pode publicar. */
export function validarMenu(m: MenuBot): ProblemaMenu[] {
  const problemas: ProblemaMenu[] = [];
  const checarTexto = (onde: string, texto: string) => {
    for (const v of variaveisDesconhecidas(texto))
      problemas.push({ onde, mensagem: `A variável {${v}} não existe.` });
  };
  // Cada problema leva o lugar no desenho (caminho e alvo), sem mudar o texto de sempre.
  const visitar = (menu: MenuNo, nome: string, profundidade: number, caminho: number[]) => {
    const doMenu = { caminho, alvo: 'menu' as const };
    if (!menu.texto.trim())
      problemas.push({ onde: nome, mensagem: 'Escreva o texto do menu.', ...doMenu });
    for (const v of variaveisDesconhecidas(menu.texto))
      problemas.push({ onde: nome, mensagem: `A variável {${v}} não existe.`, ...doMenu });
    if (menu.opcoes.length === 0)
      problemas.push({
        onde: nome,
        mensagem: 'O menu precisa de pelo menos uma opção.',
        ...doMenu,
      });
    if (menu.opcoes.length > MAXIMO_OPCOES)
      problemas.push({
        onde: nome,
        mensagem: `No máximo ${MAXIMO_OPCOES} opções por menu.`,
        ...doMenu,
      });
    menu.opcoes.forEach((o, i) => {
      const onde = `Opção ${i + 1} ${nome === 'Menu principal' ? 'do menu principal' : `de ${nome}`}`;
      const daOpcao = { caminho: [...caminho, i], alvo: 'opcao' as const };
      const erro = (mensagem: string) => problemas.push({ onde, mensagem, ...daOpcao });
      if (!o.rotulo.trim()) erro('Dê um nome para a opção.');
      if (o.guardar && !o.resposta.trim()) erro('Escreva a pergunta que o bot faz.');
      else if (!o.resposta.trim() && !o.acao && !o.submenu && !o.irPara && !o.anexo)
        erro('Escreva a resposta ou escolha o que a opção faz.');
      if (o.irPara !== undefined && o.irPara !== null && !caminhoAteMenu(m.menu, o.irPara))
        erro('Escolha para qual menu a opção leva.');
      for (const v of [...variaveisDesconhecidas(o.rotulo), ...variaveisDesconhecidas(o.resposta)])
        erro(`A variável {${v}} não existe.`);
      if (o.submenu) {
        if (profundidade >= PROFUNDIDADE_MAXIMA)
          erro(`No máximo ${PROFUNDIDADE_MAXIMA} níveis de menu.`);
        else
          visitar(
            o.submenu,
            `"${o.rotulo || `opção ${i + 1}`}"`,
            profundidade + 1,
            daOpcao.caminho,
          );
      }
    });
  };
  visitar(m.menu, 'Menu principal', 1, []);

  const vistas = new Map<string, number>();
  m.palavrasChave.forEach((g, i) => {
    const onde = `Palavras-chave, grupo ${i + 1}`;
    const palavras = g.palavras.map(normalizar).filter(Boolean);
    if (palavras.length === 0)
      problemas.push({ onde, mensagem: 'Informe pelo menos uma palavra.' });
    if (g.palavras.length > MAXIMO_PALAVRAS_GRUPO)
      problemas.push({
        onde,
        mensagem: `No máximo ${MAXIMO_PALAVRAS_GRUPO} palavras por grupo (este tem ${g.palavras.length}). Divida em dois grupos com a mesma resposta.`,
      });
    for (const p of g.palavras)
      if (p.trim().length > 40)
        problemas.push({ onde, mensagem: `"${p.trim().slice(0, 20)}…" passa de 40 letras.` });
    if (!g.resposta.trim() && !g.acao)
      problemas.push({ onde, mensagem: 'Escreva a resposta ou escolha o que o grupo faz.' });
    checarTexto(onde, g.resposta);
    for (const p of palavras) {
      if ((PALAVRAS_RESERVADAS as readonly string[]).includes(p))
        problemas.push({ onde, mensagem: `"${p}" é uma palavra do sistema e não pode ser usada.` });
      const outro = vistas.get(p);
      if (outro !== undefined && outro !== i)
        problemas.push({ onde, mensagem: `"${p}" já está no grupo ${outro + 1}.` });
      vistas.set(p, i);
    }
  });
  return problemas;
}

// ─── Horário ──────────────────────────────────────────────────────────────

export interface TurnoBot {
  /** 0 = domingo … 6 = sábado. */
  diaSemana: number;
  inicioMin: number;
  fimMin: number;
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_PLURAL = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const hora = (min: number) =>
  min % 60 === 0
    ? `${Math.floor(min / 60)}h`
    : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;

/** "de segunda a sábado, das 9h às 19h" — junta dias seguidos com o mesmo horário. */
export function descreverHorario(turnos: readonly TurnoBot[]): string {
  const porDia = new Map<number, string>();
  for (const t of [...turnos].sort((a, b) => a.inicioMin - b.inicioMin)) {
    const atual = porDia.get(t.diaSemana);
    const faixa = `das ${hora(t.inicioMin)} às ${hora(t.fimMin)}`;
    porDia.set(t.diaSemana, atual ? `${atual} e ${faixa}` : faixa);
  }
  if (porDia.size === 0) return 'com horário a combinar';
  // Semana começando na segunda, como o balcão fala.
  const ordem = [1, 2, 3, 4, 5, 6, 0].filter((d) => porDia.has(d));
  const grupos: { dias: number[]; faixa: string }[] = [];
  for (const d of ordem) {
    const ultimo = grupos[grupos.length - 1];
    const anterior = ultimo?.dias[ultimo.dias.length - 1];
    const seguido = anterior !== undefined && (anterior + 1) % 7 === d;
    if (ultimo && ultimo.faixa === porDia.get(d) && seguido) ultimo.dias.push(d);
    else grupos.push({ dias: [d], faixa: porDia.get(d)! });
  }
  return grupos
    .map(({ dias, faixa }) => {
      const d = dias[0]!;
      const nome =
        dias.length === 1
          ? `${d === 0 || d === 6 ? 'aos' : 'às'} ${DIAS_PLURAL[d]}`
          : `de ${DIAS[d]} a ${DIAS[dias[dias.length - 1]!]}`;
      return `${nome}, ${faixa}`;
    })
    .join('; ');
}

/** Agora está dentro de algum turno? Hora de São Paulo (-03:00). */
export function dentroDoHorario(turnos: readonly TurnoBot[], agora: Date): boolean {
  const local = new Date(agora.getTime() - 3 * 3_600_000);
  const dia = local.getUTCDay();
  const min = local.getUTCHours() * 60 + local.getUTCMinutes();
  return turnos.some((t) => t.diaSemana === dia && min >= t.inicioMin && min < t.fimMin);
}

// ─── Conversa ─────────────────────────────────────────────────────────────

/** Sem resposta por este tempo, a conversa recomeça do menu principal. */
export const EXPIRACAO_SESSAO_MIN = 30;
/** Com atendente, o bot espera mais antes de voltar sozinho: a recepção pode demorar. */
export const EXPIRACAO_ATENDENTE_MIN = 120;
/**
 * Em quanto tempo a conversa parada volta ao bot (pedido do dono em 08/12/2026): esperando
 * atendente sem resposta, assumida e parada, ou o cliente que escreve de novo depois. O dono
 * escolhe em Bot → Mensagens; o padrão segue as 2 horas de antes.
 */
export const TEMPOS_DEVOLVER_AO_BOT_MIN = [30, 60, 120, 240] as const;
export type TempoDevolverAoBot = (typeof TEMPOS_DEVOLVER_AO_BOT_MIN)[number];
export const DEVOLVER_AO_BOT_PADRAO_MIN: TempoDevolverAoBot = 120;

/** "30 minutos", "1 hora", "2 horas". */
export function textoDoTempo(min: number): string {
  if (min < 60) return `${min} minutos`;
  const h = min / 60;
  return h === 1 ? '1 hora' : `${h} horas`;
}
/** Sem ninguém da equipe responder em tanto tempo, o bot volta e avisa o cliente. */
export const ESPERA_ATENDENTE_MAX_MIN = 120;

const DIA_MS = 86_400_000;
const FUSO_MS = 3 * 3_600_000;

/**
 * Quando a espera pela equipe completa `minutos` de horário aberto, contando de `desde`
 * (relatório de 16/12/2026: pedido fora do horário recebia "Equipe não respondeu" com a equipe
 * fechada). Fora do horário o tempo não corre. Sem turnos conhecidos, conta corrido.
 */
export function fimDaEsperaNoHorario(
  turnos: readonly TurnoBot[],
  desde: Date,
  minutos: number,
): Date {
  const corrido = new Date(desde.getTime() + minutos * 60_000);
  if (turnos.length === 0 || minutos <= 0) return corrido;
  const inicioDoDia = Math.floor((desde.getTime() - FUSO_MS) / DIA_MS) * DIA_MS + FUSO_MS;
  let falta = minutos * 60_000;
  for (let i = 0; i < 15; i++) {
    const base = inicioDoDia + i * DIA_MS;
    const diaSemana = new Date(base - FUSO_MS).getUTCDay();
    const doDia = turnos
      .filter((t) => t.diaSemana === diaSemana && t.fimMin > t.inicioMin)
      .sort((a, b) => a.inicioMin - b.inicioMin);
    for (const t of doDia) {
      const ini = Math.max(base + t.inicioMin * 60_000, desde.getTime());
      const fim = base + t.fimMin * 60_000;
      if (fim <= ini) continue;
      if (fim - ini >= falta) return new Date(ini + falta);
      falta -= fim - ini;
    }
  }
  return corrido;
}

export interface SessaoBot {
  /** Ids das opções que abriram submenus, da raiz até o menu atual. */
  caminho: string[];
  /** ISO da última mensagem do cliente. */
  ultimaEm: string;
  /** Pediu atendente: o bot fica quieto até a recepção devolver. */
  comAtendente: boolean;
  /** Respostas seguidas que o bot não entendeu (sessões antigas não têm: conta 0). */
  erros?: number;
  /** Pesquisa depois do atendimento em andamento: vale mesmo depois dos 30 min da sessão. */
  pesquisa?: { avaliacaoId: string; passo: PassoPesquisa; erros?: number };
  /** Agendamento pela conversa em andamento (Etapa 11). */
  agenda?: AgendaNaConversa;
  /** Reserva de vaga em turma pela conversa, em andamento (Fase 1c, A4b). */
  aulas?: AulasNaConversa;
  /** "Perguntar e guardar" em andamento: a próxima resposta vale para esta pergunta. */
  pergunta?: { opcaoId: string; campo: CampoGuardado; rotulo: string; erros?: number };
  /** Lembrete enviado: a próxima resposta 1/2/3 vale para este horário. */
  lembrete?: { agendamentoId: string; tipo: '24h' | '2h' };
  /** Oferta da lista de espera enviada: a próxima resposta 1/2 vale para ela. */
  oferta?: { esperaId: string };
  /**
   * O que o cliente já tinha escolhido quando pediu atendente (serviço, profissional, dia e
   * horário): a equipe vê na conversa (lista do dono em 16/11/2026).
   */
  pedido?: AgendaNaConversa;
  /** A última resposta do bot foi o menu principal ("oi" de novo não repete o menu). */
  menuNaTela?: boolean;
  /** Já avisou que não ouve áudio nesta conversa (cenários de 19/11/2026). */
  avisouAudio?: boolean;
  /** Pediu para mandar de novo a mensagem que chegou ilegível; zera na próxima que dá para ler. */
  avisouIlegivel?: boolean;
  /** Já respondeu "por nada" nesta conversa. */
  agradeceu?: boolean;
  /**
   * Conversando com o assistente (IA, Fase 4): o cliente pediu ASSISTENTE. As mensagens vão para a
   * IA até MENU, ATENDENTE ou a sessão vencer.
   */
  comIa?: boolean;
  /** A IA já se apresentou nesta conversa (o aviso de que é uma IA sai uma vez). */
  iaAvisou?: boolean;
  /** Conversa automática de quem veio de anúncio, em andamento (pedido do dono em 16/11/2026). */
  anuncio?: { etapa: number; respostas: string[] };
  /** Respostas do fluxo do anúncio, para a equipe ver depois da passagem. */
  respostasAnuncio?: string[];
  /** Carteira de clientes (ADR 0040): o bot perguntou com quem o cliente quer falar. */
  escolhendoResponsavel?: { erros: number };
  /**
   * Quando o bot voltou a atender (devolução, fim da espera): a trava contra loop só conta o que
   * veio depois (testes de 19/11/2026).
   */
  botDesde?: string;
}

export type PassoPesquisa = 'atendimento' | 'barbearia' | 'comentario';

/** O que gravar da pesquisa a cada resposta. */
export interface RespostaPesquisa {
  avaliacaoId: string;
  notaAtendimento?: number;
  notaBarbearia?: number;
  comentario?: string | null;
  concluida: boolean;
}

/**
 * Fixo depois de passar para a equipe (testes de 19/11/2026): o cliente sabe que o bot pausou e
 * como voltar. Vale com qualquer texto que a barbearia pôs na opção "Falar com um atendente".
 */
export const TEXTO_BOT_PAUSADO = MODELO_MENSAGENS_BOT.bot_pausado;

// A trava contra loop está em estado-conversa.ts (pareceLoop), refeita nos testes de 19/11/2026.

/** Neste erro seguido, o bot passa a conversa para a equipe (e não responde mais sozinho). */
export const ERROS_ATE_SILENCIO = 3;

/** O texto que a opção "Agendar" traz de fábrica, em qualquer vocabulário (não personalizado). */
// O texto antigo ("..., o profissional e o horário") continua nos menus que o dono já salvou.
const ehTextoPadraoDoAgendar = (t: string) =>
  /^Para agendar, escolha o serviço(?:, .{1,40})? e o horário por aqui:$/.test(t.trim());

/** "Agendar" numa unidade que ainda não marca horário (sem link e sem agendamento pela conversa). */
export const TEXTO_AGENDA_INDISPONIVEL =
  'Ainda não dá para marcar horário por aqui. Para falar com a nossa equipe, responda ATENDENTE.';

/** O 3º "não entendi" seguido vira atendimento humano. */
export const TEXTO_CHAMANDO_EQUIPE =
  'Acho que não estou conseguindo ajudar por aqui. Vou chamar alguém da equipe para responder.';

export interface ContextoConversa {
  agora: Date;
  /** Primeiro nome, se o telefone já é de um cliente. */
  cliente: string | null;
  /** Nome da conta, o que o cliente conhece. */
  barbearia: string;
  unidade: string;
  endereco: string | null;
  /** Link do mapa já pronto (o da barbearia ou a busca pelo endereço completo). */
  mapa?: string | null;
  horario: string;
  dentroDoHorario: boolean;
  link: string | null;
  /** fotoId: a foto do item, só quando o dono deixou o bot mandar fotos (`conta.bot_fotos`). */
  precos: readonly { nome: string; valor: number; duracaoMin?: number; fotoId?: string | null }[];
  /** Fora do horário: quando a recepção volta ("amanhã às 9h"), para o pedido de atendente. */
  proximaAbertura?: string | null;
  /** Número que ainda não escolheu se recebe avisos: a primeira conversa termina com o convite. */
  pedirConsentimento?: boolean;
  /**
   * A unidade agenda pela conversa (tem serviço com preço e profissional): "Agendar" começa
   * o passo a passo em vez de mandar o link do site.
   */
  agendarPelaConversa?: boolean;
  /** Planos da unidade e o plano de quem conversa (opção "Clube"). */
  clube?: ClubeNoBot;
  /** Texto, áudio ou outra mídia sem texto (figurinha, foto) (cenários de 19/11/2026). */
  conteudo?: 'texto' | 'audio' | 'midia' | 'ilegivel';
  /** Fase 4: linha do menu principal que oferece o assistente (IA), quando o dono liberou. */
  ofertaAssistente?: string;
  /** Tempo da conta para a conversa com a equipe voltar ao bot (padrão: 2 horas). */
  devolverMin?: number;
}

/** Fecha as respostas que não são menu: o cliente sabe como voltar. */
export const TEXTO_DIGITE_0 = MODELO_MENSAGENS_BOT.digite_zero;

/** Áudio no meio da conversa: avisa uma vez que o bot só lê texto. */
export const TEXTO_AUDIO = MODELO_MENSAGENS_BOT.audio;
/**
 * Mensagem que chegou sem dar para ler ("Aguardando esta mensagem" no WhatsApp): pede para mandar
 * de novo, uma vez até chegar uma que dê para ler (08/12/2026).
 */
export const TEXTO_ILEGIVEL =
  'Não consegui ler sua última mensagem. 😕 Pode mandar de novo, por favor?';
/** Agradecimento: responde uma vez por conversa. */
export const TEXTO_POR_NADA = MODELO_MENSAGENS_BOT.por_nada;

/** "obrigado", "valeu", "obg", "muito obrigada" (texto já normalizado). */
export function ehAgradecimento(texto: string): boolean {
  return /^(?:muito )?(?:obrigad[oa]|obg|brigad[oa]|valeu|vlw|tmj|grato|grata)(?: (?:demais|mesmo|viu|muito|pela ajuda|ai|meu|mano|irmao))*$/.test(
    texto,
  );
}

/** "ok", "beleza", "certo", "tá bom", "combinado", "tchau": não pede resposta. */
export function ehConfirmacaoSolta(texto: string): boolean {
  return /^(?:ok|okay|okk+|blz|beleza|certo|ta bom|ta|show|top|perfeito|combinado|entendi|joia|otimo|massa|fechou|fechado|tchau|ate mais|ate logo|falou|flw)(?: (?:entao|obrigado|obrigada|valeu))?$/.test(
    texto,
  );
}

/** A foto de um item do catálogo, mandada depois do texto (com o nome e o preço na legenda). */
export interface FotoDoItem {
  fotoId: string;
  legenda: string;
}

export interface ResultadoConversa {
  respostas: string[];
  /** Foto do item que o cliente perguntou (uma só, depois das respostas). */
  fotos?: FotoDoItem[];
  /** Foto ou PDF da opção, depois das respostas. */
  anexos?: AnexoOpcao[];
  /** O que sai depois dos anexos ("Digite 0 para ver o menu."). */
  respostasDepois?: string[];
  /** Resposta de "Perguntar e guardar" já conferida, para quem chamou gravar na ficha. */
  dado?: { campo: CampoGuardado; valor: string; rotulo: string };
  sessao: SessaoBot;
  /** O que aconteceu, para quem chamou registrar (transferência, consentimento). */
  acao: AcaoBot | null;
  /** true = voltou a aceitar avisos; false = pediu para sair. */
  consentimento: boolean | null;
  /** Resposta da pesquisa depois do atendimento, para gravar na avaliação. */
  avaliacao: RespostaPesquisa | null;
  /**
   * A última resposta é o convite dos lembretes: quem acrescenta passos (a agenda) o mantém no
   * fim, para ele não cortar o assunto no meio.
   */
  conviteNoFim?: boolean;
}

function menuNoCaminho(
  menu: MenuNo,
  caminho: readonly string[],
): { menu: MenuNo; caminho: string[] } {
  let atual = menu;
  const valido: string[] = [];
  for (const id of caminho) {
    const opcao = atual.opcoes.find((o) => o.id === id);
    if (!opcao?.submenu) break;
    atual = opcao.submenu;
    valido.push(id);
  }
  return { menu: atual, caminho: valido };
}

/**
 * Os ids das opções desde o menu principal até a opção `id`, que abre um submenu ("Ir para outro
 * menu"). null quando a opção não existe ou não abre submenu.
 */
export function caminhoAteMenu(menu: MenuNo, id: string): string[] | null {
  for (const o of menu.opcoes) {
    if (!o.submenu) continue;
    if (o.id === id) return [o.id];
    const resto = caminhoAteMenu(o.submenu, id);
    if (resto) return [o.id, ...resto];
  }
  return null;
}

function contem(texto: string, palavra: string): boolean {
  const p = normalizar(palavra);
  return !!p && ` ${texto} `.includes(` ${p} `);
}

const NUMEROS_POR_EXTENSO: Readonly<Record<string, number>> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
};

/**
 * Qual opção o cliente quis, aceitando o jeito que as pessoas escrevem: "2", "2.", "opção 2",
 * "a dois", "2 por favor" ou o nome da opção ("precos", "quero ver preços"). Pelo nome, só
 * quando uma opção só combina, para nunca escolher no chute. `texto` já vem normalizado.
 */
export function opcaoEscolhida(
  texto: string,
  menu: MenuNo,
  valores: ValoresBot = {},
): OpcaoMenu | null {
  const t = texto.replace(/^(?:a |o )?(?:opcao|opc|op|numero|num|n)\s+/, '').replace(/^a |^o /, '');
  const digitos = /^(\d{1,2})(?:\s|$)/.exec(t);
  const numero = digitos ? Number(digitos[1]) : NUMEROS_POR_EXTENSO[t];
  if (numero !== undefined) return menu.opcoes[numero - 1] ?? null;
  if (t.length < 4) return null;
  const combinam = menu.opcoes.filter((o) => {
    const rotulo = normalizar(preencher(o.rotulo, valores));
    return !!rotulo && (contem(rotulo, t) || contem(t, rotulo));
  });
  return combinam.length === 1 ? combinam[0]! : null;
}

/**
 * O grupo mais específico que o texto (já normalizado) cita. Vence a frase casada com mais
 * palavras ("horário de funcionamento" ganha de "horário"), depois a com mais letras, depois o
 * grupo com mais palavras casadas; no empate, a ordem dos grupos.
 */
function grupoMaisEspecifico(m: MenuBot, texto: string): GrupoPalavrasChave | null {
  let melhor: { g: GrupoPalavrasChave; nota: [number, number, number] } | null = null;
  for (const g of m.palavrasChave) {
    const casadas = g.palavras.map(normalizar).filter((p) => contem(texto, p));
    if (casadas.length === 0) continue;
    const nota: [number, number, number] = [
      Math.max(...casadas.map((p) => p.split(' ').length)),
      Math.max(...casadas.map((p) => p.length)),
      casadas.length,
    ];
    const ganha =
      !melhor ||
      nota[0] > melhor.nota[0] ||
      (nota[0] === melhor.nota[0] &&
        (nota[1] > melhor.nota[1] || (nota[1] === melhor.nota[1] && nota[2] > melhor.nota[2])));
    if (ganha) melhor = { g, nota };
  }
  return melhor?.g ?? null;
}

/** O grupo de palavras-chave que a mensagem cita (ou null): "atendente", "preço", "menu"… */
export function grupoDaPalavraChave(m: MenuBot, entrada: string): GrupoPalavrasChave | null {
  return grupoMaisEspecifico(m, normalizar(entrada));
}

export interface ConflitoPalavraChave {
  palavra: string;
  /** Índices (0, 1…) dos dois grupos envolvidos. */
  grupos: [number, number];
  mensagem: string;
}

/**
 * Avisos (não impedem publicar): uma palavra de um grupo dentro de uma frase de outro grupo
 * ("horário" em Agendar e "horário de funcionamento" em Endereço). O bot escolhe a frase mais
 * longa, mas o dono deve saber que a palavra solta só vale quando a frase não aparece.
 * A mesma palavra em dois grupos já é erro em `validarMenu`.
 */
export function conflitosPalavrasChave(m: MenuBot): ConflitoPalavraChave[] {
  const nome = (i: number) => {
    const g = m.palavrasChave[i]!;
    return g.acao ? NOME_ACAO_BOT[g.acao] : `o grupo ${i + 1}`;
  };
  const conflitos: ConflitoPalavraChave[] = [];
  m.palavrasChave.forEach((a, i) => {
    for (const pa of a.palavras) {
      const na = normalizar(pa);
      if (!na) continue;
      m.palavrasChave.forEach((b, j) => {
        if (i === j) return;
        for (const pb of b.palavras) {
          const nb = normalizar(pb);
          if (!nb || nb === na || !contem(nb, na)) continue;
          conflitos.push({
            palavra: pa.trim(),
            grupos: [i, j],
            mensagem: `Conflito: "${pa.trim()}" (${nome(i)}) aparece em "${pb.trim()}" (${nome(j)}). Quando a frase inteira vier, vale ${nome(j)}.`,
          });
        }
      });
    }
  });
  return conflitos;
}

/**
 * Só as opções, uma por linha (sem o texto do menu), para o "não entendi": no celular, uma
 * linha corrida com "·" quebra no meio e fica ilegível.
 */
export function opcoesEmLista(menu: MenuNo, valores: ValoresBot, submenu: boolean): string {
  const itens = menu.opcoes.map((o, i) => `${i + 1}. ${preencher(o.rotulo, valores)}`);
  if (submenu) itens.push(...opcaoZero('voltar'));
  return itens.join('\n');
}

/**
 * "Oi", "oiii", "olá", "bom dia", "e aí", "opa", com ou sem um "tudo bem" depois. O cliente
 * cumprimentando no meio da conversa quer o menu de novo, não um "não entendi".
 * `texto` já vem normalizado.
 */
export function ehSaudacao(texto: string): boolean {
  const t = texto.replace(/(.)\1{2,}/g, '$1$1'); // "oiiiii" → "oii"
  return /^(?:o+i+e?|oie|ola+|eai|e ai|opa+|salve|hey|eae|bom dia|boa tarde|boa noite|boa)(?: (?:tudo bem|tudo bom|tudo certo|blz|beleza|td bem|bom dia|boa tarde|boa noite))?$/.test(
    t,
  );
}

/**
 * "Barba custa R$ 35,00 e leva 30 min. Quer marcar?" quando o texto cita um serviço só; a tabela
 * inteira fica para quem pedir (lista do dono em 16/11/2026). Sem serviço citado, null.
 */
export function respostaDePreco(
  texto: string,
  precos: ContextoConversa['precos'],
  podeMarcar = true,
): string | null {
  return respostaDoItem(texto, precos, podeMarcar)?.texto ?? null;
}

/**
 * O item citado: o preço e, se o dono deixou e o item tem foto, a foto (pedido do dono em
 * 07/12/2026). Sem marcar horário (Bot de WhatsApp sem a Agenda), nem duração nem "Quer marcar?".
 */
export function respostaDoItem(
  texto: string,
  precos: ContextoConversa['precos'],
  podeMarcar: boolean,
): { texto: string; foto: FotoDoItem | null } | null {
  const citado = servicosCitados(
    texto,
    precos.map((p, i) => ({ ...p, id: String(i) })),
  )[0];
  if (!citado) return null;
  const preco = formatarMoeda(citado.valor);
  const leva = podeMarcar && citado.duracaoMin ? ` e leva ${citado.duracaoMin} min` : '';
  const marcar = podeMarcar ? ' Quer marcar? Responda MARCAR.' : '';
  return {
    texto: `${citado.nome} custa ${preco}${leva}.${marcar}\nPara ver a tabela inteira, responda PREÇOS.`,
    foto: citado.fotoId ? { fotoId: citado.fotoId, legenda: `${citado.nome}: ${preco}` } : null,
  };
}

/** Uma mensagem do cliente → o que o bot responde e como a conversa fica. */
export function responder(
  m: MenuBot,
  mensagens: MensagensBot,
  sessaoAnterior: SessaoBot | null,
  entrada: string,
  ctx: ContextoConversa,
): ResultadoConversa {
  const valores: ValoresBot = {
    cliente: ctx.cliente?.trim().split(/\s+/)[0] ?? null,
    barbearia: ctx.barbearia,
    unidade: ctx.unidade,
    endereco: ctx.endereco,
    mapa:
      ctx.mapa ??
      (ctx.endereco
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ctx.endereco)}`
        : null),
    horario: ctx.horario,
    link: ctx.link,
    abertura: ctx.dentroDoHorario ? null : (ctx.proximaAbertura ?? null),
  };
  const msg = (t: TipoMensagemBot) => preencher(mensagens[t], valores);
  const texto = normalizar(entrada);
  const agoraIso = ctx.agora.toISOString();
  const limiteMin = sessaoAnterior?.comAtendente
    ? (ctx.devolverMin ?? EXPIRACAO_ATENDENTE_MIN)
    : EXPIRACAO_SESSAO_MIN;
  const expirou =
    !sessaoAnterior ||
    ctx.agora.getTime() - Date.parse(sessaoAnterior.ultimaEm) > limiteMin * 60_000;
  const sessao: SessaoBot = expirou
    ? { caminho: [], ultimaEm: agoraIso, comAtendente: false }
    : { ...sessaoAnterior!, ultimaEm: agoraIso };
  // Qualquer resposta entendida zera a conta; só o "não entendi" lá embaixo soma.
  const errosAntes = expirou ? 0 : (sessao.erros ?? 0);
  sessao.erros = 0;
  // O menu principal como o cliente vê: marca na sessão quando foi a última coisa enviada.
  const menuPrincipal = textoDoMenu(m.menu, valores, false);
  // Marca horário (link ou pela conversa)? Sem isso, o preço do item não oferece MARCAR.
  const podeMarcar = !!(ctx.link || ctx.agendarPelaConversa);
  const resultado = (
    respostas: string[],
    extra: Partial<Omit<ResultadoConversa, 'respostas'>> = {},
  ): ResultadoConversa => {
    const lista = respostas.filter((r) => r.trim());
    // Sem resposta, o que estava na tela continua lá.
    if (lista.length) sessao.menuNaTela = lista.includes(menuPrincipal);
    return { respostas: lista, sessao, acao: null, consentimento: null, avaliacao: null, ...extra };
  };
  // Conversa nova de quem ainda não escolheu: o convite fecha a primeira resposta.
  const comConvite = (r: ResultadoConversa): ResultadoConversa =>
    expirou && ctx.pedirConsentimento && !sessao.comAtendente
      ? {
          ...r,
          respostas: [...r.respostas, msg('convite_avisos')].filter((t) => t.trim()),
          conviteNoFim: true,
        }
      : r;

  // A pesquisa sobrevive à expiração da sessão (a resposta pode vir horas depois).
  if (sessaoAnterior?.pesquisa) sessao.pesquisa = sessaoAnterior.pesquisa;

  // Chegou ilegível ("Aguardando esta mensagem"): pede de novo, uma vez, sem mexer no passo em
  // que a conversa está (pesquisa, pergunta, agenda). Com a equipe, o bot fica calado.
  if (ctx.conteudo === 'ilegivel') {
    if (sessao.avisouIlegivel || sessao.comAtendente) return resultado([]);
    sessao.avisouIlegivel = true;
    return resultado([TEXTO_ILEGIVEL]);
  }
  delete sessao.avisouIlegivel;

  // Avisos: valem sempre, até com atendente. SAIR também encerra a pesquisa.
  if (texto === 'sair') {
    delete sessao.pesquisa;
    return resultado([msg('saida_avisos')], { consentimento: false });
  }
  if (texto === 'receber' || texto === 'receber lembretes')
    return resultado([msg('volta_avisos')], { consentimento: true });

  // Pesquisa depois do atendimento: nota do atendimento → da barbearia → comentário.
  const pesquisa = sessao.pesquisa;
  if (pesquisa) {
    const { avaliacaoId } = pesquisa;
    if (pesquisa.passo === 'comentario') {
      delete sessao.pesquisa;
      const pular = ['0', 'nao', 'n', 'pular', 'nada', 'nenhum', 'sem comentario'].includes(texto);
      return resultado([msg('pesquisa_obrigado')], {
        avaliacao: {
          avaliacaoId,
          comentario: pular || !entrada.trim() ? null : entrada.trim().slice(0, 500),
          concluida: true,
        },
      });
    }
    const nota = lerNota(entrada);
    if (nota !== null) {
      sessao.pesquisa =
        pesquisa.passo === 'atendimento'
          ? { avaliacaoId, passo: 'barbearia' }
          : { avaliacaoId, passo: 'comentario' };
      return resultado(
        [msg(pesquisa.passo === 'atendimento' ? 'pesquisa_barbearia' : 'pesquisa_comentario')],
        {
          avaliacao: {
            avaliacaoId,
            ...(pesquisa.passo === 'atendimento'
              ? { notaAtendimento: nota }
              : { notaBarbearia: nota }),
            concluida: false,
          },
        },
      );
    }
    // Não é nota: pede de novo uma vez; na segunda, larga a pesquisa e segue o menu.
    if (!pesquisa.erros) {
      sessao.pesquisa = { ...pesquisa, erros: 1 };
      return resultado([NOTA_NAO_ENTENDIDA]);
    }
    delete sessao.pesquisa;
  }

  // Com atendente, quem responde é a recepção.
  if (sessao.comAtendente) return resultado([]);

  // Fora do horário sem link nem agendamento pela conversa (relatório de produção, 30/11/2026):
  // o aviso não promete agendar "a qualquer hora".
  const foraDoHorario = () => {
    const t = msg('fora_horario');
    return ctx.link || ctx.agendarPelaConversa
      ? t
      : t.replace(/\s*Você pode agendar pelo menu a qualquer hora\./, '');
  };
  // Fora do horário, o aviso entra no lugar das boas-vindas (relatório de 16/12/2026: saíam duas
  // saudações seguidas); desligado, ficam as boas-vindas.
  const fechado = !ctx.dentroDoHorario ? foraDoHorario() : '';
  const abertura = expirou ? [fechado || msg('boas_vindas')] : [];
  const posicao = menuNoCaminho(m.menu, sessao.caminho);
  sessao.caminho = posicao.caminho;
  const menuAtual = () => {
    const texto = textoDoMenu(
      menuNoCaminho(m.menu, sessao.caminho).menu,
      valores,
      sessao.caminho.length > 0,
    );
    // Fase 4: com a IA liberada para quem pedir, o menu principal oferece o assistente.
    return ctx.ofertaAssistente && sessao.caminho.length === 0
      ? `${texto}\n\n${preencher(ctx.ofertaAssistente, valores)}`
      : texto;
  };

  const executar = (resposta: string, acao: AcaoBot | null): ResultadoConversa => {
    const corpo = preencher(resposta, valores);
    switch (acao) {
      case 'voltar_menu':
        sessao.caminho = [];
        return resultado([...abertura, corpo, menuAtual()], { acao });
      case 'ver_clube':
        return resultado(
          [
            ...abertura,
            `${corpo}\n${textoClubeNoBot(ctx.clube ?? { planos: [], assinatura: null }, formatarMoeda)}`.trim(),
            msg('digite_zero'),
          ],
          { acao },
        );
      case 'ver_aulas':
        // Quem chamou mostra os dias e as vagas (passoDasAulas).
        return resultado([...abertura, corpo], { acao });
      case 'ver_precos': {
        // Lista do dono (16/11): perguntou de um serviço só, responde só ele e oferece marcar.
        const direto = respostaDoItem(texto, ctx.precos, podeMarcar);
        if (direto)
          return resultado([...abertura, direto.texto], {
            acao,
            ...(direto.foto ? { fotos: [direto.foto] } : {}),
          });
        const tabela = ctx.precos.length
          ? ctx.precos.map((p) => `• ${p.nome}: ${formatarMoeda(p.valor)}`).join('\n')
          : 'A tabela de preços ainda não foi cadastrada.';
        return resultado([...abertura, `${corpo}\n${tabela}`.trim(), msg('digite_zero')], {
          acao,
        });
      }
      case 'agendar':
        // Quem chamou começa o passo a passo (serviço → profissional → dia → horário). O texto
        // padrão da opção ("...por aqui:") foi feito para vir antes do link: na conversa, sai.
        if (ctx.agendarPelaConversa)
          return resultado([...abertura, ehTextoPadraoDoAgendar(resposta) ? '' : corpo], { acao });
        // Sem link nem agendamento pela conversa (relatório de produção, 30/11/2026): diz a
        // condição real, sem passar para a equipe como se o cliente tivesse pedido atendente.
        if (!ctx.link)
          return resultado([...abertura, TEXTO_AGENDA_INDISPONIVEL, msg('digite_zero')]);
        return resultado([...abertura, `${corpo}\n${ctx.link}`.trim(), msg('digite_zero')], {
          acao,
        });
      case 'meus_horarios':
        // Quem chamou mostra os horários (remarcar ou cancelar pela conversa).
        if (ctx.agendarPelaConversa) return resultado([...abertura, corpo], { acao });
        return resultado(
          [...abertura, corpo || 'Para ver ou mudar o seu horário, responda ATENDENTE.'],
          { acao },
        );
      case 'falar_com_atendente': {
        sessao.comAtendente = true;
        // Fora do horário, diz quando a recepção volta (lista do dono em 16/11).
        // Fora do horário, o texto próprio (relatório de 16/12/2026) no lugar do da opção.
        // Sem saber quando abre, o texto que fala da volta não fica de pé: sai o comum.
        const fora =
          !ctx.dentroDoHorario &&
          (valores.abertura || !mensagens.transferencia_fora_horario.includes('{abertura}'))
            ? msg('transferencia_fora_horario')
            : '';
        return resultado([...abertura, fora || corpo || msg('transferencia'), msg('bot_pausado')], {
          acao,
        });
      }
      default:
        return resultado([...abertura, corpo, msg('digite_zero')], { acao });
    }
  };

  // Figurinha, foto ou áudio sem texto no meio da conversa: nada de "não entendi" (cenários de
  // 19/11/2026). Áudio ganha um aviso, uma vez por conversa; o resto, silêncio.
  if (!texto && !expirou) {
    if (ctx.conteudo === 'audio' && !sessao.avisouAudio) {
      sessao.avisouAudio = true;
      return resultado([msg('audio')]);
    }
    return resultado([]);
  }

  // "Perguntar e guardar" (ADR 0025, etapa 3): a resposta vai para a ficha. 0, uma palavra-chave
  // ou um "oi" saem da pergunta; resposta que não serve pede de novo uma vez e depois desiste.
  const pergunta = expirou ? undefined : sessao.pergunta;
  delete sessao.pergunta;
  if (pergunta) {
    // Na resposta livre, só a palavra-chave sozinha ("atendente", "menu") sai: "quero saber o
    // preço do bolo" é a resposta (revisão de 08/12/2026).
    const sai =
      texto === '0' ||
      ehSaudacao(texto) ||
      (pergunta.campo === 'texto'
        ? m.palavrasChave.some((g) => g.palavras.some((p) => normalizar(p) === texto))
        : !!grupoMaisEspecifico(m, texto));
    if (!sai) {
      const lido = lerRespostaGuardada(pergunta.campo, entrada);
      if (lido.ok)
        return resultado([msg('anotado'), msg('digite_zero')], {
          dado: { campo: pergunta.campo, valor: lido.valor, rotulo: pergunta.rotulo },
        });
      if (!pergunta.erros) {
        sessao.pergunta = { ...pergunta, erros: 1 };
        return resultado([lido.dica]);
      }
    }
  }

  // Palavra-chave em qualquer ponto da conversa.
  const grupo = grupoMaisEspecifico(m, texto);
  if (grupo) return comConvite(executar(grupo.resposta, grupo.acao));

  // "Quanto é a barba?" sem palavra-chave de preço: responde o serviço citado.
  // "Tem foto do bolo?" também: o item citado, com a foto se tiver (07/12/2026).
  if (perguntaDePreco(texto) || pedidoDeFoto(texto)) {
    const direto = respostaDoItem(texto, ctx.precos, podeMarcar);
    if (direto)
      return comConvite(
        resultado([...abertura, direto.texto], {
          acao: 'ver_precos',
          ...(direto.foto ? { fotos: [direto.foto] } : {}),
        }),
      );
  }

  // Conversa nova sem palavra-chave: abertura, menu e (se for o caso) o convite.
  if (expirou) return comConvite(resultado([...abertura, menuAtual()]));

  // Agradeceu: "por nada", uma vez; "ok", "beleza", "tchau": não pede resposta.
  if (ehAgradecimento(texto)) {
    if (sessao.agradeceu) return resultado([]);
    sessao.agradeceu = true;
    return resultado([msg('por_nada')]);
  }
  if (ehConfirmacaoSolta(texto) && !ehSaudacao(texto)) return resultado([]);

  // Cumprimentou de novo logo depois do menu ("oi" duas vezes): o menu já está na tela.
  if (
    ehSaudacao(texto) &&
    sessaoAnterior?.menuNaTela &&
    ctx.agora.getTime() - Date.parse(sessaoAnterior.ultimaEm) < 2 * 60_000
  )
    return resultado([]);

  // Cumprimentou no meio da conversa: recomeça do menu principal, com as boas-vindas.
  if (ehSaudacao(texto)) {
    sessao.caminho = [];
    return resultado([msg('boas_vindas'), menuAtual()]);
  }

  if (texto === '0') {
    sessao.caminho = sessao.caminho.slice(0, -1);
    return resultado([menuAtual()]);
  }

  const opcao = opcaoEscolhida(texto, posicao.menu, valores);
  if (!opcao) {
    // Não repete o menu a cada erro: 1º, aviso curto com as opções; 2º, oferece ver o menu ou
    // falar com alguém; no 3º, chama a equipe (o cliente nunca fica falando sozinho; antes de
    // 01/12/2026 o bot só se calava) e a recepção recebe o aviso de cliente esperando.
    sessao.erros = errosAntes + 1;
    if (sessao.erros === ERROS_ATE_SILENCIO)
      return executar(TEXTO_CHAMANDO_EQUIPE, 'falar_com_atendente');
    if (sessao.erros > ERROS_ATE_SILENCIO) return resultado([]);
    if (sessao.erros === 2) return resultado([msg('nao_entendi_de_novo')]);
    return resultado([
      `${msg('nao_entendi')}\n\n${opcoesEmLista(posicao.menu, valores, sessao.caminho.length > 0)}`.trim(),
    ]);
  }
  // Foto ou PDF da opção: sai depois do texto e antes do "Digite 0" (ADR 0025, etapa 3).
  const comAnexo = (r: ResultadoConversa): ResultadoConversa => {
    if (!opcao.anexo) return r;
    const voltar = msg('digite_zero');
    const fim = voltar && r.respostas.at(-1) === voltar ? 1 : 0;
    return {
      ...r,
      respostas: r.respostas.slice(0, r.respostas.length - fim),
      anexos: [opcao.anexo],
      respostasDepois: r.respostas.slice(r.respostas.length - fim),
    };
  };
  const intro = opcao.resposta.trim() ? [preencher(opcao.resposta, valores)] : [];
  // "Ir para outro menu": abre um submenu que já existe, onde ele estiver.
  const destino = opcao.irPara ? caminhoAteMenu(m.menu, opcao.irPara) : null;
  if (destino) {
    sessao.caminho = destino;
    return comAnexo(resultado([...intro, menuAtual()]));
  }
  if (opcao.submenu) {
    sessao.caminho = [...sessao.caminho, opcao.id];
    return comAnexo(resultado([...intro, menuAtual()]));
  }
  if (opcao.guardar && intro.length) {
    sessao.pergunta = {
      opcaoId: opcao.id,
      campo: opcao.guardar,
      rotulo: preencher(opcao.rotulo, valores).trim() || 'Resposta',
    };
    return comAnexo(resultado(intro));
  }
  return comAnexo(executar(opcao.resposta, opcao.acao));
}
