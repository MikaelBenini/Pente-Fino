import { ErroInstagram, type ContaInstagram, type ProvedorInstagram } from './provedor.js';

/**
 * Instagram de mentira para testes e desenvolvimento: token "token-<id>-<usuario>" abre a conta
 * <id> com o @<usuario>; qualquer outro é recusado.
 */
export class ProvedorInstagramFalso implements ProvedorInstagram {
  readonly assinados: string[] = [];

  async conta(token: string): Promise<ContaInstagram> {
    const m = /^token-(\w+)-(\w[\w.]*)$/.exec(token);
    if (!m) throw new ErroInstagram('A Meta recusou o token.', true);
    return { id: m[1]!, usuario: m[2]! };
  }

  async assinarWebhook(contaId: string): Promise<void> {
    this.assinados.push(contaId);
  }
}
