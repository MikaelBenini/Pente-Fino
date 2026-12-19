// Entradas e respostas da API do bot (Etapa 10). Mesma validação no painel e na API.
import { respostasDadasSchema } from './perguntas-agendamento.js';
import { z } from 'zod';
import { clienteNovoSchema } from './esquemas-operacao.js';
import type { StatusConexaoWhatsapp } from './filas.js';
import { PASSOS_AGENDA } from './agendar-bot.js';
import {
  ACOES_BOT,
  CAMPOS_GUARDADOS,
  TEMPOS_DEVOLVER_AO_BOT_MIN,
  MAXIMO_OPCOES,
  MAXIMO_PALAVRAS_GRUPO,
  dizQueEhIa,
  podeDesligarMensagem,
  TIPOS_MENSAGEM_BOT,
  VARIAVEIS_BOT,
  type AnexoOpcao,
  type CampoGuardado,
  type GrupoPalavrasChave,
  type MensagensBot,
  type MenuBot,
  type MenuNo,
  type OpcaoMenu,
  type ProblemaMenu,
  type SessaoBot,
  type TipoMensagemBot,
  type TurnoBot,
} from './bot.js';
import type { SaudeDoNumero } from './whatsapp-oficial.js';
import type { HistoricoNaConversa } from './cliente-na-conversa.js';
import type { Etiqueta, ModoEtiqueta } from './etiquetas.js';
import type { PrivacidadeConversas } from './privacidade-conversas.js';
import type { FluxoInstagram, ModoBotInstagram } from './instagram.js';
import type { SituacaoModelo, TipoModelo } from './modelos-whatsapp.js';

const acao = z.enum(ACOES_BOT).nullable();
const id = z.string().trim().min(1).max(40);
const textoLivre = z.string().max(1000, { error: 'Texto muito longo (até 1.000 caracteres).' });

const opcaoSchema: z.ZodType<OpcaoMenu> = z.object({
  id,
  rotulo: z.string().trim().max(60, { error: 'Nome da opção com até 60 caracteres.' }),
  resposta: textoLivre,
  acao,
  get submenu() {
    return menuNoSchema.nullable();
  },
  // Etapa 3 do fluxo (ADR 0025): opcionais, o menu salvo antes continua valendo.
  anexo: z
    .object({
      id: z.uuid(),
      tipo: z.enum(['imagem', 'pdf']),
      nome: z.string().trim().max(80),
    })
    .nullable()
    .optional(),
  guardar: z.enum(CAMPOS_GUARDADOS).nullable().optional(),
  irPara: z.string().trim().max(40).nullable().optional(),
});

const menuNoSchema: z.ZodType<MenuNo> = z.object({
  texto: textoLivre,
  opcoes: z.array(opcaoSchema).max(MAXIMO_OPCOES, { error: `No máximo ${MAXIMO_OPCOES} opções.` }),
});

const grupoSchema: z.ZodType<GrupoPalavrasChave> = z.object({
  id,
  palavras: z
    .array(z.string().trim().min(1).max(40, { error: 'Cada palavra-chave com até 40 letras.' }))
    .max(MAXIMO_PALAVRAS_GRUPO, {
      error: `No máximo ${MAXIMO_PALAVRAS_GRUPO} palavras por grupo de palavras-chave.`,
    }),
  resposta: textoLivre,
  acao,
});

/** Rascunho: pode estar incompleto. Para publicar, `validarMenu` tem que voltar vazio. */
/** PDF do menu: até 4 MB (cardápio, tabela). A foto segue o limite das fotos do site. */
export const MAXIMO_BYTES_PDF_MENU = 4 * 1024 * 1024;

/** Foto ou PDF para a opção do menu (ADR 0025, etapa 3), em base64. */
export const envioAnexoMenuSchema = z.object({
  tipo: z.enum(['image/webp', 'image/jpeg', 'image/png', 'application/pdf']),
  nome: z.string().trim().max(80).default(''),
  dados: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, { error: 'Arquivo inválido.' })
    .max(Math.ceil((MAXIMO_BYTES_PDF_MENU * 4) / 3) + 4, {
      error: 'Arquivo grande demais: até 4 MB.',
    }),
});
export type EnvioAnexoMenu = z.infer<typeof envioAnexoMenuSchema>;

/** Em quanto tempo a conversa parada volta ao bot (Bot → Mensagens). */
export const devolverAoBotSchema = z.object({
  minutos: z.union(
    TEMPOS_DEVOLVER_AO_BOT_MIN.map((m) => z.literal(m)),
    {
      error: 'Escolha 30 minutos, 1, 2 ou 4 horas.',
    },
  ),
});
export type DevolverAoBotEntrada = z.infer<typeof devolverAoBotSchema>;

export const menuBotSchema: z.ZodType<MenuBot> = z.object({
  menu: menuNoSchema,
  palavrasChave: z.array(grupoSchema).max(30, { error: 'No máximo 30 grupos de palavras-chave.' }),
});

const variaveisValidas = (t: string) =>
  [...t.matchAll(/\{(\w+)\}/g)].every((m) => (m[1] as string) in VARIAVEIS_BOT);

export const mensagensBotSchema = z.object({
  mensagens: z
    .partialRecord(
      z.enum(TIPOS_MENSAGEM_BOT),
      z
        .string()
        .trim()
        .max(1000)
        .refine(variaveisValidas, { error: 'Use só as variáveis da lista.' }),
    )
    .superRefine((m, ctx) => {
      // Vazio é o "desligado", só para as que podem ser desligadas (pedido do dono em 14/12/2026).
      for (const [tipo, texto] of Object.entries(m))
        if (!texto && !podeDesligarMensagem(tipo as TipoMensagemBot))
          ctx.addIssue({
            code: 'custom',
            path: [tipo],
            message: 'A mensagem não pode ficar vazia.',
          });
      if (m.aviso_ia && !dizQueEhIa(m.aviso_ia))
        ctx.addIssue({
          code: 'custom',
          path: ['aviso_ia'],
          message: 'O aviso precisa dizer que é uma IA. Use {assistente} ou escreva “IA”.',
        });
    }),
});
export type MensagensBotEntrada = z.infer<typeof mensagensBotSchema>;

const turnoSchema: z.ZodType<TurnoBot> = z
  .object({
    diaSemana: z.number().int().min(0).max(6),
    inicioMin: z.number().int().min(0).max(1439),
    fimMin: z.number().int().min(1).max(1440),
  })
  .refine((t) => t.fimMin > t.inicioMin, { error: 'O fim vem depois do início.' });

/** null = o bot segue o expediente da equipe. */
export const horarioBotSchema = z.object({
  turnos: z.array(turnoSchema).max(21).nullable(),
});
export type HorarioBotEntrada = z.infer<typeof horarioBotSchema>;

/** Agendamento em andamento no simulador (o painel devolve a sessão a cada mensagem). */
const agendaSchema = z.object({
  passo: z.enum(PASSOS_AGENDA),
  servicoIds: z.array(z.uuid()).max(10),
  profissionalId: z.uuid().nullable(),
  dia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  opcoes: z.array(z.string().max(120)).max(60),
  pagina: z.number().int().min(0).max(50),
  escolha: z
    .object({ inicio: z.iso.datetime({ offset: true }), profissionalId: z.uuid() })
    .nullable(),
  erros: z.number().int().min(0).max(5),
  remarcarId: z.uuid().nullable().default(null),
  temMais: z.boolean().optional(),
  respostas: respostasDadasSchema.optional(),
});

const sessaoSchema: z.ZodType<SessaoBot> = z.object({
  caminho: z.array(id).max(5),
  ultimaEm: z.iso.datetime({ offset: true }),
  comAtendente: z.boolean(),
  erros: z.number().int().min(0).max(10).optional(),
  agenda: agendaSchema.optional(),
  // Lista do dono (16/11): o pedido guardado na passagem e o fluxo do anúncio no simulador.
  pedido: agendaSchema.optional(),
  anuncio: z
    .object({
      etapa: z.number().int().min(0).max(10),
      respostas: z.array(z.string().max(300)).max(10),
    })
    .optional(),
  respostasAnuncio: z.array(z.string().max(300)).max(10).optional(),
  escolhendoResponsavel: z.object({ erros: z.number().int().min(0).max(5) }).optional(),
  menuNaTela: z.boolean().optional(),
  avisouAudio: z.boolean().optional(),
  avisouIlegivel: z.boolean().optional(),
  agradeceu: z.boolean().optional(),
  // "Perguntar e guardar" em andamento (etapa 3 do fluxo): o Testar segue a pergunta.
  pergunta: z
    .object({
      opcaoId: id,
      campo: z.enum(CAMPOS_GUARDADOS),
      rotulo: z.string().max(80),
      erros: z.number().int().min(0).max(5).optional(),
    })
    .optional(),
});

export const simularBotSchema = z.object({
  unidadeId: z.uuid({ error: 'Unidade inválida.' }),
  entrada: z.string().trim().min(1, { error: 'Escreva uma mensagem.' }).max(500),
  sessao: sessaoSchema.nullable(),
  versao: z.enum(['rascunho', 'publicado']).default('rascunho'),
  /** Simular como cliente cadastrado (mostra o {cliente} preenchido). */
  cliente: z.string().trim().max(60).nullable().default(null),
  /** Testar a mensagem de fora do horário sem esperar a barbearia fechar. */
  foraDoHorario: z.boolean().default(false),
  /** Simular a mensagem chegando por um anúncio (fluxo automático do anúncio). */
  doAnuncio: z.boolean().default(false),
  /** "Como no Instagram" (ADR 0026, I3): sem o convite de avisos, foto e PDF como link. */
  canal: z.enum(['whatsapp', 'instagram']).default('whatsapp'),
  /** Testar como quem tem esta etiqueta (o fluxo dela). */
  etiquetaId: z.uuid({ error: 'Etiqueta inválida.' }).optional(),
});
export type SimularBotEntrada = z.input<typeof simularBotSchema>;
export type SimularBotDados = z.output<typeof simularBotSchema>;

// ─── Respostas ────────────────────────────────────────────────────────────

export interface UnidadeDoBot {
  id: string;
  nome: string;
  /** Horário próprio do bot; null = segue o expediente. */
  horario: TurnoBot[] | null;
  /** Expediente da equipe (turnos dos profissionais, nos dias da unidade). */
  expediente: TurnoBot[];
  /** Como o cliente lê o horário que vale. */
  descricao: string;
  aberto: boolean;
  link: string | null;
  /** Link do Google para o convite depois da nota 5; null = sem convite. */
  linkGoogle: string | null;
  conexao: {
    status: StatusConexaoWhatsapp;
    tipo: TipoConexaoWhatsapp;
    numero: string | null;
    /** Caiu sem ninguém pedir: o painel avisa até reconectar. */
    caiuEm: string | null;
    /** Proteção do número contra restrição (só conectado). */
    protecao?: ProtecaoDoNumero | null;
  } | null;
  /** Conta do Instagram conectada na unidade e quando o bot responde nela (ADR 0026, I3). */
  instagram: { usuario: string; conectado: boolean; botModo: ModoBotInstagram } | null;
  /** A etiqueta que decide a quem o bot responde (ADR 0028); nulo = a todos. */
  soEtiqueta: Etiqueta | null;
  /** Com a etiqueta: só a quem tem, ou a todos menos a quem tem. */
  modoEtiqueta: ModoEtiqueta;
  /** Prazo das conversas e cadastro de quem escreve (ADR 0029). */
  privacidade: PrivacidadeConversas;
}

/** Conexão do WhatsApp de uma unidade, como a tela Bot mostra. */
export interface ConexaoBot {
  unidadeId: string;
  status: StatusConexaoWhatsapp;
  numero: string | null;
  /** QR Code (data URL de imagem) enquanto aguarda a leitura pelo celular. */
  qr: string | null;
  caiuEm: string | null;
  /** O provedor não respondeu: o estado mostrado é o último conhecido. */
  erro: string | null;
  /** WhatsApp de teste (sem celular): o QR é de mentira. */
  teste: boolean;
  /** Proteção do número (protecao-whatsapp.ts): só com o número conectado. */
  protecao?: ProtecaoDoNumero | null;
  /** Quando o provedor confirmou este estado (nulo: não respondeu, é o último conhecido). */
  verificadoEm?: string | null;
  /**
   * Última mensagem que não saiu depois do último envio que deu certo (testes da conta de QA,
   * 05/12/2026): o painel mostra que o número não está enviando, mesmo dizendo "conectado".
   */
  ultimaFalha?: { em: string; motivo: string } | null;
  /** qr = QR Code (Evolution); oficial = API da Meta (ADR 0038). */
  tipo: TipoConexaoWhatsapp;
  /** Só na API oficial. */
  oficial?: ConexaoOficial | null;
}

export type TipoConexaoWhatsapp = 'qr' | 'oficial';

export interface ConexaoOficial {
  modelos: {
    tipo: TipoModelo;
    nome: string;
    /** Com valores de exemplo no lugar das variáveis. */
    texto: string;
    marketing: boolean;
    situacao: SituacaoModelo | 'nao_enviado';
  }[];
  /** O que o dono precisa resolver na Meta. */
  problema: string | null;
  /** Estimativa deste mês; a conta de verdade está na Meta. */
  gasto: { respostas: number; avisos: number; marketing: number; centavos: number };
  ultimoWebhookEm: string | null;
  /** Limite diário, qualidade e verificação da empresa, como a Meta informou. */
  saude: SaudeDoNumero;
  /**
   * Agendar numa tela dentro do WhatsApp (ADR 0039); `problema`: a Meta suspendeu a tela;
   * `disponivel`: a Meta deixa publicar (empresa verificada ou número fora do primeiro limite).
   * Nula nos números a mais (ADR 0042): a tela é só do principal.
   */
  tela: { ligada: boolean; problema: string | null; disponivel: boolean } | null;
}

/** Ligar ou desligar a tela de agendamento da unidade. */
export const telaAgendamentoSchema = z.object({ ligada: z.boolean() });
export type TelaAgendamentoEntrada = z.infer<typeof telaAgendamentoSchema>;

export interface JanelaDaMeta {
  appId: string;
  configId: string;
  versao: string;
  /** Meta de mentira: o botão conecta sem abrir a janela. */
  teste: boolean;
}

/** O que a janela da Meta devolve. O número vem só em algumas versões dela. */
export const conectarOficialSchema = z.object({
  codigo: z.string().trim().min(1).max(2000),
  wabaId: z.string().regex(/^\d{5,30}$/, { error: 'A Meta não informou a conta do WhatsApp.' }),
  telefoneId: z
    .string()
    .regex(/^\d{5,30}$/)
    .optional(),
});
export type ConectarOficialEntrada = z.infer<typeof conectarOficialSchema>;

/** Retomar as automáticas pausadas pela proteção (o dono resolveu a causa). */
export const retomarAutomaticasSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, { error: 'Conte em poucas palavras o que foi resolvido (pelo menos 5 letras).' })
    .max(300),
});
export type RetomarAutomaticasEntrada = z.infer<typeof retomarAutomaticasSchema>;

/** O que a tela do Bot mostra sobre a proteção do número contra restrição. */
export interface ProtecaoDoNumero {
  /** Mensagens automáticas (para quem não escreveu em 24 h) enviadas hoje e o limite de hoje. */
  proativasHoje: number;
  limiteHoje: number;
  /** Número em aquecimento: o limite sobe até este dia (ISO); null = já aquecido. */
  aquecendoAte: string | null;
  /** Automáticas pausadas por sinal de risco até esta hora (ISO), e o porquê. */
  pausadoAte: string | null;
  pausaMotivo: string | null;
}

/** Uma mensagem do WhatsApp no histórico do cliente. */
export interface MensagemDoCliente {
  id: string;
  direcao: 'entrada' | 'saida';
  texto: string;
  /** `aguardando`: API oficial, depois das 24 horas; sai quando o cliente responder. */
  status: 'recebida' | 'pendente' | 'aguardando' | 'enviada' | 'falhou' | 'descartada';
  /** Por que não saiu (falhou ou descartada), em palavras de quem usa (motivoDaFalha). */
  motivo?: string | null;
  /** Saída escrita pela equipe (painel ou celular); falso = o bot ou uma automática mandou. */
  daEquipe?: boolean;
  unidade: string;
  criadoEm: string;
}

// ─── Conversas (recepção) ─────────────────────────────────────────────────

/** Por onde a conversa chega (ADR 0026): o WhatsApp da unidade ou o Direct do Instagram. */
export type CanalConversa = 'whatsapp' | 'instagram';

export interface ConversaResumo {
  /** Id da sessão do número na unidade. */
  id: string;
  unidadeId: string;
  /** No Instagram, "ig:" + o id do contato na Meta (não é telefone: não mostrar nem ligar). */
  telefone: string;
  canal: CanalConversa;
  /** @usuario do contato no Instagram, quando a Meta devolve. */
  contatoNome: string | null;
  /**
   * Instagram: se a equipe ainda pode responder (regras da Meta, `podeEnviarNoInstagram`) e,
   * se não, o porquê em palavras de quem usa. `botModo`: quando o bot responde nesta unidade
   * (desligado também quando o plano não tem o bot). Null no WhatsApp.
   */
  instagram: { podeResponder: boolean; motivo: string | null; botModo: ModoBotInstagram } | null;
  /** API oficial (ADR 0038): por que a equipe não pode escrever agora (passou das 24 horas). */
  foraDaJanela?: string | null;
  /** API oficial depois das 24 horas: dá para escrever, e a mensagem espera o cliente responder. */
  aguardaResposta?: string | null;
  /**
   * O bot desta unidade só responde a quem tem esta etiqueta, e este contato não tem (ADR 0028).
   * Nulo = o bot responde. Sem `clienteId`, a mensagem dele não foi guardada.
   */
  semEtiqueta: Etiqueta | null;
  /** A etiqueta que tira este contato do bot e de Conversas (unidade em "todos, menos"). */
  etiquetaPessoal: Etiqueta | null;
  clienteId: string | null;
  cliente: string | null;
  /**
   * bot: o menu está respondendo; aguardando: pediu atendente (ou escreveu de novo) e ninguém
   * respondeu; atendimento: a equipe respondeu e o bot está quieto.
   */
  situacao: 'bot' | 'aguardando' | 'atendimento';
  /** Desde quando espera resposta da equipe (ISO). */
  aguardandoDesde: string | null;
  /** O WhatsApp (ou o Instagram, no Direct) da unidade desta conversa está conectado. */
  conectado: boolean;
  ultimaMensagem: { texto: string; direcao: 'entrada' | 'saida'; criadoEm: string } | null;
  atualizadoEm: string;
  /**
   * O que o cliente já tinha escolhido no bot quando pediu atendente ("Corte + Barba · com
   * Diego · sábado às 15h"); null quando não estava marcando (lista do dono em 16/11/2026).
   */
  pedido: string | null;
  /**
   * A última resposta da equipe: quem (pelo painel) ou pelo celular, e quando (sugestão aprovada
   * em 16/11/2026: para ninguém responder em dobro).
   */
  equipe: { quem: string | null; peloCelular: boolean; em: string } | null;
  /** O mesmo pedido em dados, para "Agendar" já abrir preenchido (sugestão de 16/11/2026). */
  pedidoDados: {
    servicoIds: string[];
    profissionalId: string | null;
    dia: string | null;
    inicio: string | null;
  } | null;
  /** Chegou por anúncio: desde quando e o título do anúncio, quando o WhatsApp manda. */
  anuncio: { desde: string; titulo: string | null } | null;
  /**
   * A última mudança de estado e o motivo ("O cliente pediu atendente", "Trava contra loop..."),
   * para o operador saber por que o bot parou (testes de 19/11/2026).
   */
  ultimoEstado: { em: string; origem: string; origemTexto: string; quem: string | null } | null;
  /** Quem é o cliente: atendimentos, último, próximo horário e a primeira conversa (08/12/2026). */
  historico: HistoricoNaConversa;
  /** Carteira de clientes (ADR 0040): quem atende esta conversa; null = sem responsável. */
  responsavel?: { id: string; nome: string } | null;
  /**
   * Por qual número da unidade a conversa chegou (ADR 0042). Só quando a unidade tem mais de um
   * número; null no Instagram e com um número só.
   */
  numero?: { id: string; nome: string } | null;
}

/** Uma mudança de estado da conversa, no histórico (testes de 19/11/2026). */
export interface EstadoConversaRegistro {
  id: string;
  em: string;
  de: 'bot' | 'aguardando' | 'atendimento' | null;
  para: 'bot' | 'aguardando' | 'atendimento';
  origem: string;
  origemTexto: string;
  /** Primeiro nome de quem fez, quando foi alguém da equipe pelo painel. */
  quem: string | null;
}

export interface ListaConversas {
  conversas: ConversaResumo[];
  /**
   * Os números de WhatsApp das unidades que a pessoa vê, para o filtro "Número" (ADR 0042). Vazio
   * quando nenhuma unidade tem mais de um número.
   */
  numeros?: { id: string; unidadeId: string; nome: string; principal: boolean }[];
  /** Quantas esperam atendente nas unidades que a pessoa vê (aviso no menu). */
  aguardando: number;
  /** A unidade tem WhatsApp conectado (sem isso, a resposta não sai). */
  conectado: boolean;
  /** A unidade tem Instagram conectado (ADR 0026): o Direct aparece aqui também. */
  instagram: boolean;
  /**
   * Carteira de clientes (ADR 0040), quando ligada: quem pode receber conversas e se quem pede
   * vê todas (dono e gestor) ou só as suas.
   */
  carteira?: {
    ligada: boolean;
    veTodas: boolean;
    pessoas: { id: string; nome: string }[];
  };
}

/** Passar a conversa para alguém (ADR 0040); null = sem responsável. */
export const responsavelConversaSchema = z.object({
  usuarioId: z.uuid().nullable(),
});
export type ResponsavelConversaEntrada = z.infer<typeof responsavelConversaSchema>;

/** Uma troca de responsável no histórico da conversa (ADR 0040). */
export interface TrocaDeResponsavel {
  id: string;
  em: string;
  de: string | null;
  para: string | null;
  quem: string | null;
  origem: string;
  origemTexto: string;
}

/** Tela "Dividir as conversas" (ADR 0040): a escolha da conta e quem atende. */
export interface CarteiraNaTela {
  carteira: { ligada: boolean; novos: 'cliente_escolhe' | 'distribuir' | 'rodizio' };
  pessoas: { id: string; nome: string; papeis: string[]; atende: boolean; clientes: number }[];
}

export const atendeConversasSchema = z.object({ atende: z.boolean() });

export const responderConversaSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(1, { error: 'Escreva a mensagem.' })
    .max(1000, { error: 'No máximo 1.000 caracteres.' }),
});
export type ResponderConversaEntrada = z.infer<typeof responderConversaSchema>;

/** "Vincular a um cliente" (Instagram, ADR 0026): o contato do Direct não traz telefone. */
export const vincularConversaSchema = z
  .object({
    clienteId: z.uuid().optional(),
    clienteNovo: clienteNovoSchema.optional(),
  })
  .refine((d) => !!d.clienteId !== !!d.clienteNovo, {
    error: 'Escolha um cliente ou cadastre um novo.',
  });
export type VincularConversaEntrada = z.infer<typeof vincularConversaSchema>;

export interface EstadoBot {
  publicado: { menu: MenuBot; publicadoEm: string | null; publicadoPor: string | null };
  rascunho: { menu: MenuBot; atualizadoEm: string; problemas: ProblemaMenu[] } | null;
  /** Existe versão anterior para voltar. */
  temAnterior: boolean;
  mensagens: MensagensBot;
  unidades: UnidadeDoBot[];
  /** Dono edita menu e mensagens; gestor vê, testa e ajusta o horário da unidade dele. */
  podeEditar: boolean;
  /** Pesquisa de 1 a 5 depois do atendimento ligada para a conta. */
  pesquisaAtiva: boolean;
  /** O bot manda a foto do item quando o cliente pede (ligado por padrão). */
  fotosAtivas: boolean;
  /** Minutos para a conversa parada com a equipe voltar ao bot (TEMPOS_DEVOLVER_AO_BOT_MIN). */
  devolverMin: number;
  /**
   * O que está sendo editado (decisão do dono em 16/11/2026): o padrão da barbearia
   * (unidadeId nulo) ou uma unidade, que usa o padrão até personalizar.
   */
  escopo: EscopoBot;
  /** "proprio": o Direct tem um fluxo só dele, editado com o escopo do Instagram. */
  fluxoInstagram: FluxoInstagram;
  /** O que impede o bot de funcionar bem em cada unidade (aparece antes de publicar). */
  avisos: AvisoDoBot[];
  /** API oficial (ADR 0038): o que a janela da Meta precisa; nulo = não liberada para esta pessoa. */
  janelaOficial: JanelaDaMeta | null;
}

export interface EscopoBot {
  unidadeId: string | null;
  nome: string;
  /** A unidade tem menu próprio (rascunho ou publicado). No padrão, sempre true. */
  menuProprio: boolean;
  /** Mensagens que a unidade personalizou; as outras vêm do padrão. */
  mensagensProprias: TipoMensagemBot[];
  /** Editando o fluxo próprio do Instagram (só o menu; mensagens e horário são os do padrão). */
  canal?: 'instagram';
  /** Editando o fluxo de uma etiqueta; `menuProprio` diz se ele já existe. */
  etiquetaId?: string;
}

export interface AvisoDoBot {
  unidadeId: string;
  unidade: string;
  mensagem: string;
}

/** Escolha do que editar: sem unidade, o padrão da barbearia. */
export const escopoBotSchema = z.object({
  unidadeId: z.uuid({ error: 'Unidade inválida.' }).optional(),
});
export type EscopoBotEntrada = z.infer<typeof escopoBotSchema>;

/** Rotas do menu: além da unidade, "instagram" é o fluxo próprio do Direct (da conta toda). */
export const escopoMenuSchema = escopoBotSchema.extend({
  canal: z.enum(['instagram']).optional(),
  /** Fluxo de quem tem a etiqueta (ADR 0028), da conta toda. */
  etiquetaId: z.uuid({ error: 'Etiqueta inválida.' }).optional(),
});
export type EscopoMenuEntrada = z.infer<typeof escopoMenuSchema>;

export interface RespostaSimulacao {
  respostas: string[];
  /** Foto ou PDF da opção (etapa 3 do fluxo) e o que sai depois deles. */
  anexos?: AnexoOpcao[];
  respostasDepois?: string[];
  /** O que o bot guardaria na ficha (no teste, nada é gravado). */
  dado?: { campo: CampoGuardado; valor: string; rotulo: string };
  sessao: SessaoBot;
  acao: string | null;
  consentimento: boolean | null;
  /** De onde veio o menu que o simulador usou (lista 16/11/2026: "rascunho sem opções"). */
  diagnostico: DiagnosticoSimulacao;
}

export interface DiagnosticoSimulacao {
  versao: 'rascunho' | 'publicado';
  /** Menu da própria unidade ou o padrão da barbearia. */
  deQuem: 'unidade' | 'padrao' | 'instagram' | 'etiqueta';
  /** As opções do menu principal carregado, na ordem. */
  opcoes: string[];
  /** Pediu o rascunho e não havia (usou o publicado), ou o menu está sem opções. */
  aviso: string | null;
}

export const listarConversasSchema = z.object({
  unidadeId: z.uuid({ error: 'Unidade inválida.' }).optional(),
  /** Aba Instagram: só o Direct. Sem o canal (tela Conversas), o Direct entra se o dono quis. */
  canal: z.enum(['instagram']).optional(),
  /** Só as conversas de um número (o id da conexão, ADR 0042). */
  numero: z.uuid({ error: 'Número inválido.' }).optional(),
});

// ─── Mensagem para um cliente, pelo bot ou pelo link ──────────────────────

/** Se dá para mandar pelo número da barbearia e, se não, por quê (a tela oferece o link). */
export interface EnvioParaCliente {
  podeBot: boolean;
  motivo: string | null;
  /** Unidade por onde sai: a que o cliente escreveu por último. */
  unidadeId: string | null;
  unidade: string | null;
}

export const enviarParaClienteSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(1, { error: 'Escreva a mensagem.' })
    .max(1000, { error: 'No máximo 1.000 caracteres.' }),
  unidadeId: z.uuid({ error: 'Unidade inválida.' }).optional(),
});
export type EnviarParaClienteEntrada = z.infer<typeof enviarParaClienteSchema>;

export const pesquisaBotSchema = z.object({ ativa: z.boolean() });

/** Link do Google da unidade para o convite depois da nota 5 (vazio = sem convite). */
export const linkGoogleSchema = z.object({
  link: z
    .union([
      z.url({ protocol: /^https$/, error: 'Cole o link completo, começando com https://' }),
      z.literal(''),
    ])
    .transform((v) => v || null),
});
export type LinkGoogleEntrada = z.infer<typeof linkGoogleSchema>;
export type PesquisaBotEntrada = z.infer<typeof pesquisaBotSchema>;
