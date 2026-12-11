/** A conta do Instagram que o token abre (ADR 0026). */
export interface ContaInstagram {
  /** Id da conta do Instagram na Meta: o mesmo que chega no webhook (entry.id). */
  id: string;
  usuario: string;
}

/**
 * Erro da Meta: `tokenRecusado` quando o token não vale (vencido, revogado ou de outra conta);
 * `limite` quando a Meta pediu para ir mais devagar (quem chama espera e tenta depois, nunca
 * insiste na hora).
 */
export class ErroInstagram extends Error {
  constructor(
    mensagem: string,
    readonly tokenRecusado = false,
    readonly limite = false,
  ) {
    super(mensagem);
    this.name = 'ErroInstagram';
  }
}

/**
 * Tudo o que o sistema pede à Meta passa por aqui, para a troca de versão ou de regra ficar num
 * lugar só. As próximas fases somam mensagens (I2/I3) e postagens (I4).
 */
export interface ProvedorInstagram {
  /** Quem é a conta do token. Recusa com `ErroInstagram(tokenRecusado)` se o token não vale. */
  conta(token: string): Promise<ContaInstagram>;
  /** Liga o webhook do aplicativo a esta conta (campo messages). Falha não impede conectar. */
  assinarWebhook(contaId: string, token: string): Promise<void>;
  /**
   * Troca o token de longa duração (60 dias) do login do Instagram por um novo, com mais 60 dias.
   * Só vale para token com 24 horas ou mais; o do login unificado não se renova por aqui (erro).
   */
  renovarToken(token: string, agora?: Date): Promise<TokenRenovado>;
}

export interface TokenRenovado {
  token: string;
  expiraEm: Date;
}
