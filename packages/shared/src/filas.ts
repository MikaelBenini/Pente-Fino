// Filas do BullMQ compartilhadas entre a API (produz) e o worker (consome).

export const FILA_EMAILS = 'emails';
export const FILA_EVENTOS = 'eventos';
/** Webhook do provedor de WhatsApp, já lido e conferido pela API. */
export const FILA_WHATSAPP_ENTRADA = 'whatsapp-entrada';
/**
 * Rotinas que passam por todas as contas (avisos de 15 em 15 min, automações às 10 h, avisos da
 * assinatura às 9 h). Fila própria (verificação final, V1): antes dividiam a fila das mensagens dos
 * clientes, e uma rotina longa segurava a resposta do bot de todas as barbearias.
 */
export const FILA_WHATSAPP_ROTINAS = 'whatsapp-rotinas';
/**
 * Relatório do mês (dia 1º) e raio-X da semana (segunda) para o dono. Única fila que a API consome:
 * o cálculo e o PDF do relatório moram lá; o worker só dispara, uma vez por conta.
 */
export const FILA_RELATORIOS = 'relatorios';
/**
 * Fase 4 (ADR 0020): respostas da IA do bot. Fila própria: a chamada ao provedor leva segundos e não
 * pode segurar as mensagens das outras barbearias.
 */
export const FILA_WHATSAPP_IA = 'whatsapp-ia';

export interface TrabalhoIa {
  contaId: string;
  unidadeId: string;
  instancia: string;
  /** O número da conversa (ADR 0042); sem ela (trabalho antigo), o principal. */
  linha?: string;
  telefone: string;
  /** A mensagem do cliente que a IA responde. */
  mensagemId: string;
}

/** Mensagens para enviar, uma por trabalho, espaçadas por número da barbearia. */
export const FILA_WHATSAPP_SAIDA = 'whatsapp-saida';
/** Instagram (ADR 0026): o Direct que chega pelo webhook e as respostas que saem. */
export const FILA_INSTAGRAM_ENTRADA = 'instagram-entrada';
export const FILA_INSTAGRAM_SAIDA = 'instagram-saida';
/** Postagens (I4): "publicar agora" e a rotina de minuto em minuto das agendadas. */
export const FILA_INSTAGRAM_POSTAGENS = 'instagram-postagens';
/** Agenda Google (ADR 0030): a rotina de minuto em minuto e a de quem acabou de conectar. */
export const FILA_AGENDA_GOOGLE = 'agenda-google';
/** Etiquetas do WhatsApp Business (ADR 0032): de minuto em minuto. */
export const FILA_ETIQUETAS_WHATSAPP = 'etiquetas-whatsapp';
export interface TrabalhoAgendaGoogle {
  contaId?: string;
  conexaoId?: string;
}
/** Notificações no celular (push do PWA). */
export const FILA_NOTIFICACOES = 'notificacoes';
/** Rotina diária de limpeza de dados (Etapa 15.4). */
export const FILA_LIMPEZA = 'limpeza';
/** Admin F3: alertas da equipe da plataforma, de hora em hora. */
export const FILA_ALERTAS_EQUIPE = 'alertas-equipe';
/** Admin F6: push no celular da equipe da plataforma (conversa e mensagem nova do chat). */
export const FILA_PUSH_EQUIPE = 'push-equipe';

/** Um push para quem da equipe atende o chat e ligou o aviso no aparelho. */
export interface TrabalhoPushEquipe {
  titulo: string;
  corpo: string;
  /** Endereço que abre ao tocar (ex.: /admin#chat). */
  url: string;
  /** Mesma etiqueta substitui a notificação anterior (uma por conversa). */
  etiqueta: string;
}

/**
 * Novas tentativas para o que pode ser repetido sem efeito duplo (V2): a mensagem do cliente
 * (o bot descarta a repetida pelo id do WhatsApp) e o lembrete (o worker confere se já saiu).
 * Sem isso, um tropeço do banco perde a mensagem ou o lembrete.
 */
export const TENTATIVAS_REPETIVEIS = {
  attempts: 4,
  backoff: { type: 'exponential' as const, delay: 3_000 },
};

// ─── Batimento do worker e última execução das rotinas (V3) ───────────────

/** Chave do Redis com a hora do último batimento do worker (ISO). */
export const CHAVE_BATIMENTO_WORKER = 'worker:batimento';
/** Hash do Redis: rotina → {"quando": ISO, "resultado": texto}. */
export const CHAVE_ROTINAS_WORKER = 'worker:rotinas';
/** O worker bate a cada 30 s; sem batimento por mais que isto, está parado. */
export const BATIMENTO_WORKER_MAX_S = 120;
/** Arquivo que o healthcheck do Docker confere (data de modificação = último batimento). */
export const ARQUIVO_BATIMENTO_WORKER = '/tmp/pente-fino-worker-batimento';

/** Rotinas agendadas e o prazo máximo entre duas execuções antes de virar "atrasada". */
export const ROTINAS_WORKER = [
  { rotina: 'avisos', nome: 'Central de avisos e lembretes perdidos', prazoMin: 45 },
  { rotina: 'automacoes', nome: 'Automações (retorno e aniversário)', prazoMin: 24 * 60 + 30 },
  { rotina: 'cobranca_manual', nome: 'Avisos da assinatura', prazoMin: 24 * 60 + 30 },
  { rotina: 'relatorios', nome: 'Relatório do mês e raio-X da semana', prazoMin: 24 * 60 + 30 },
  { rotina: 'limpeza', nome: 'Limpeza de dados', prazoMin: 24 * 60 + 30 },
  { rotina: 'despesas_fixas', nome: 'Despesas que repetem todo mês', prazoMin: 24 * 60 + 30 },
  { rotina: 'instagram_tokens', nome: 'Renovação dos tokens do Instagram', prazoMin: 24 * 60 + 30 },
  { rotina: 'instagram_postagens', nome: 'Postagens agendadas do Instagram', prazoMin: 15 },
  { rotina: 'agenda_google', nome: 'Sincronização com a Agenda Google', prazoMin: 15 },
  {
    rotina: 'etiquetas_whatsapp',
    nome: 'Leitura das etiquetas do WhatsApp Business',
    prazoMin: 15,
  },
  // Verificação final: os alertas da equipe (de hora em hora) não apareciam na Saúde do sistema.
  { rotina: 'alertas', nome: 'Alertas da equipe da administração', prazoMin: 90 },
] as const;
export type RotinaWorker = (typeof ROTINAS_WORKER)[number]['rotina'];

/** Uma notificação para todos os aparelhos que a pessoa ligou. */
export interface TrabalhoNotificacao {
  contaId: string;
  usuarioId: string;
  titulo: string;
  corpo: string;
  /** Tela que abre ao tocar (caminho do app). */
  url: string;
  /** Mesma etiqueta substitui a notificação anterior no aparelho. */
  etiqueta?: string;
  /** Só este aparelho (o teste do Perfil); sem ele, todos os aparelhos da pessoa. */
  endpoint?: string;
}

export type StatusConexaoWhatsapp = 'desconectado' | 'aguardando_qr' | 'conectado';

/** O que chega do provedor, num formato que não depende dele. */
export type EventoWhatsapp =
  | {
      /**
       * Mensagem que saiu do próprio número da barbearia (pedido do dono em 16/11/2026): se não foi
       * o bot nem o painel, é alguém da equipe respondendo pelo celular, e o bot sai da conversa.
       */
      tipo: 'propria';
      instancia: string;
      idExterno: string;
      telefone: string;
      texto: string;
      recebidaEm: string;
    }
  | {
      tipo: 'mensagem';
      instancia: string;
      /** Id da mensagem no WhatsApp: a mesma mensagem entregue duas vezes é descartada. */
      idExterno: string;
      telefone: string;
      /** Nome do perfil do WhatsApp, quando vem. */
      nome: string | null;
      /** Texto da mensagem; vazio para áudio, foto e figurinha. */
      texto: string;
      /** Texto, áudio ou outra mídia (o webhook já descarta reação, apagada e editada). */
      conteudo?: 'texto' | 'audio' | 'midia' | 'ilegivel';
      recebidaEm: string;
      /**
       * Chegou por um anúncio do Facebook/Instagram (clique para o WhatsApp): o título do
       * anúncio e o id dele, quando o WhatsApp manda (pedido do dono em 16/11/2026).
       */
      anuncio?: { titulo: string | null; origemId: string | null } | null;
      /**
       * Tocou num botão ou numa lista (API oficial, ADR 0038): o `texto` é o número da opção, aqui
       * vêm o que estava escrito nela e a mensagem em que estava (a lista antiga continua tocável).
       */
      toque?: { rotulo: string; mensagemId: string | null } | null;
      /** Terminou de escolher na tela do WhatsApp (ADR 0039): o código da tela que mandamos. */
      tela?: string | null;
    }
  | {
      tipo: 'conexao';
      instancia: string;
      status: StatusConexaoWhatsapp;
      /** Número conectado (só dígitos), quando o provedor informa. */
      numero: string | null;
    };

/**
 * Mensagens escritas no painel (resposta da recepção, "devolver ao bot"): passam pela fila de
 * entrada para o worker espaçá-las junto com as do bot, no mesmo relógio por número.
 */
export interface EnvioDoPainel {
  tipo: 'enviar';
  contaId: string;
  instancia: string;
  mensagemIds: string[];
}

/** Hora de mandar a pesquisa depois do atendimento (trabalho atrasado, criado no fechamento). */
export interface InicioDePesquisa {
  tipo: 'pesquisa';
  contaId: string;
  avaliacaoId: string;
}

/** Hora de lembrar o cliente do horário (trabalho atrasado, criado ao marcar ou remarcar). */
export interface LembreteDeHorario {
  tipo: 'lembrete';
  contaId: string;
  agendamentoId: string;
  lembrete: '24h' | '2h';
  /** Horário quando o lembrete foi agendado: se remarcaram, este fica para trás e não sai. */
  inicio: string;
}

/** O que vai na fila `whatsapp-entrada`: eventos do provedor, envios do painel, pesquisas e lembretes. */
/** Assistente da equipe: "próximo cliente em 15 minutos" (trabalho atrasado por agendamento). */
export interface ProximoClienteDaEquipe {
  tipo: 'proximo_cliente';
  contaId: string;
  agendamentoId: string;
  inicio: string;
}

/** Assistente da equipe: agenda do dia ou resumo; ao rodar, agenda o próximo. */
export interface RotinaDaEquipe {
  tipo: 'rotina_equipe';
  contaId: string;
  assistenteId: string;
  rotina: 'agenda' | 'resumo' | 'gestao';
  dia: string;
}

/** Nota 1 ou 2: aviso para dono e gestor (no fim da pesquisa ou depois da espera). */
export interface NotaBaixaParaGestao {
  tipo: 'nota_baixa';
  contaId: string;
  avaliacaoId: string;
}

/** 2 h depois do pedido de atendente: se ninguém respondeu, o bot volta e avisa o cliente. */
export interface FimDaEsperaDoAtendente {
  tipo: 'atendente_expira';
  contaId: string;
  unidadeId: string;
  /** O número da conversa (ADR 0042); sem ela (trabalho antigo), o principal. */
  linha?: string;
  telefone: string;
  /** Início da espera (ISO): outra espera depois desta não é encerrada por este trabalho. */
  desde: string;
}

/** Rotina diária das automações (retorno e aniversário) em todas as contas que ligaram. */
export interface RotinaDasAutomacoes {
  tipo: 'automacoes';
}

/** Vagou um horário (cancelamento, falta, remarcação): oferecer para a lista de espera. */
export interface VagaLiberada {
  tipo: 'vaga';
  contaId: string;
  unidadeId: string;
  profissionalId: string;
  inicio: string;
  fim: string;
}

/** "Não veio" por atraso: 5 min depois (tempo de desfazer), manda a remarcação rápida. */
export interface RemarcacaoPorAtraso {
  tipo: 'atraso';
  contaId: string;
  agendamentoId: string;
}

/** A barbearia moveu o horário: avisa o cliente depois do tempo de desfazer, se nada mudou de novo. */
export interface HorarioMudou {
  tipo: 'horario_mudou';
  contaId: string;
  agendamentoId: string;
  /** Horário e barbeiro depois do movimento: se mudaram de novo (desfazer), o aviso não sai. */
  inicio: string;
  profissionalId: string;
  mudouHorario: boolean;
}

/** A barbearia cancelou o horário e pediu para avisar o cliente. */
export interface HorarioCancelado {
  tipo: 'horario_cancelado';
  contaId: string;
  agendamentoId: string;
}

/** Rotina dos avisos da equipe (a cada 15 min): comandas pendentes para a recepção. */
export interface RotinaDosAvisos {
  tipo: 'avisos';
}

/** Rotina diária dos avisos da assinatura: fim do teste, vencimento da conta manual e cobrança vencida. */
export interface RotinaCobrancaManual {
  tipo: 'cobranca_manual';
}

/** Rotina diária que dispara o relatório do mês (dia 1º) e o raio-X da semana (segunda). */
export interface RotinaDosRelatorios {
  tipo: 'relatorios';
}

/** Um relatório de uma conta para os donos dela (fila `relatorios`). */
export interface TrabalhoRelatorio {
  tipo: 'mensal' | 'semanal';
  contaId: string;
  /** Dia do disparo (AAAA-MM-DD, São Paulo): dele saem o mês ou a semana. */
  dia: string;
}

export type TrabalhoWhatsappEntrada =
  | EventoWhatsapp
  | EnvioDoPainel
  | InicioDePesquisa
  | LembreteDeHorario
  | ProximoClienteDaEquipe
  | RotinaDaEquipe
  | NotaBaixaParaGestao
  | FimDaEsperaDoAtendente
  | RotinaDasAutomacoes
  | VagaLiberada
  | RemarcacaoPorAtraso
  | HorarioMudou
  | HorarioCancelado
  | RotinaDosAvisos
  | RotinaCobrancaManual
  | RotinaDosRelatorios;

/** Uma mensagem já gravada (tabela mensagem) esperando a vez de sair. */
export interface TrabalhoWhatsappSaida {
  contaId: string;
  mensagemId: string;
  /** Vaga reservada no ritmo das proativas do número (protecao-whatsapp.ts), em ms. */
  vagaProativaMs?: number;
}

/** E-mail pronto para envio; o worker só entrega. */
export interface TrabalhoEmail {
  para: string;
  assunto: string;
  texto: string;
  html?: string;
  /** Modelo que gerou o e-mail (chave de modelos-email.ts): a Saúde do sistema mostra o nome. */
  modelo?: string;
  /** Arquivos pequenos anexados (o PDF do relatório do mês), em base64. */
  anexos?: { nome: string; tipo: string; base64: string }[];
}

/** Eventos de domínio (docs/documentacao-do-produto.md, seção 5). */
export const EVENTOS = [
  'agendamento.criado',
  'comanda.confirmada',
  'comanda.fechada',
  'comanda.reaberta',
  'mensagem.recebida',
  'adesao.vencida',
  'usuario.convidado',
  'usuario.senha_alterada',
] as const;
export type NomeEvento = (typeof EVENTOS)[number];

/** Envelope de todo evento: a conta vai junto para o worker abrir naConta(). */
export interface EventoDominio<D = Record<string, unknown>> {
  nome: NomeEvento;
  contaId: string;
  ocorridoEm: string;
  dados: D;
}
