/**
 * Erro do Google: `acessoRecusado` quando a pessoa tirou a permissão (ou ela venceu); `limite`
 * quando o Google pediu para ir mais devagar; `naoEncontrado` quando o calendário ou o evento não
 * existe mais; `jaExiste` quando o id do evento já foi usado.
 */
export class ErroGoogle extends Error {
  constructor(
    mensagem: string,
    readonly motivo: 'acessoRecusado' | 'limite' | 'naoEncontrado' | 'jaExiste' | 'outro' = 'outro',
  ) {
    super(mensagem);
    this.name = 'ErroGoogle';
  }
}

export interface EventoGoogle {
  /** Letras de "a" a "v" e números, de 5 a 1.024 (o id do agendamento sem os traços serve). */
  id: string;
  titulo: string;
  descricao: string;
  inicio: Date;
  fim: Date;
}

/** Como o evento está no Google agora; sem horário quando virou compromisso de dia inteiro. */
export interface EventoNoGoogle {
  id: string;
  /** A pessoa apagou (o Google guarda o evento como cancelado). */
  apagado: boolean;
  inicio: Date | null;
  fim: Date | null;
}

export interface AcessoConcedido {
  /** Token de renovação: guardar cifrado. */
  token: string;
  /** A pessoa pode desmarcar cada permissão na tela do Google. */
  criarAgenda: boolean;
  verOcupado: boolean;
}

/** Tudo o que o sistema pede ao Google passa por aqui (ADR 0030). */
export interface ProvedorAgendaGoogle {
  /** Endereço do login do Google; null sem as chaves do aplicativo. */
  urlDoLogin(d: { retorno: string; estado: string }): string | null;
  trocarCodigo(d: { codigo: string; retorno: string }): Promise<AcessoConcedido>;
  /** Acesso de curta duração, a partir do token de renovação. */
  acesso(token: string): Promise<string>;
  criarCalendario(acesso: string, nome: string): Promise<string>;
  apagarCalendario(acesso: string, calendarioId: string): Promise<void>;
  criarEvento(acesso: string, calendarioId: string, e: EventoGoogle): Promise<void>;
  /** Grava o evento inteiro por cima, até o que tinha sido apagado. */
  mudarEvento(acesso: string, calendarioId: string, e: EventoGoogle): Promise<void>;
  apagarEvento(acesso: string, calendarioId: string, eventoId: string): Promise<void>;
  /** O que está no calendário do sistema entre as duas datas; o que foi apagado não vem. */
  listarEventos(
    acesso: string,
    calendarioId: string,
    de: Date,
    ate: Date,
  ): Promise<EventoNoGoogle[]>;
  /** Um evento pelo id, até o apagado; null quando o Google não o conhece mais. */
  buscarEvento(
    acesso: string,
    calendarioId: string,
    eventoId: string,
  ): Promise<EventoNoGoogle | null>;
  /** Períodos ocupados do calendário principal da pessoa: só início e fim, sem título. */
  ocupados(acesso: string, de: Date, ate: Date): Promise<{ inicio: Date; fim: Date }[]>;
}
