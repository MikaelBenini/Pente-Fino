import {
  ErroInstagram,
  type ContaInstagram,
  type ProvedorInstagram,
  type Enviada,
  type EnvioInstagram,
  type TokenRenovado,
} from './provedor.js';
import type { AutorizacaoInstagram } from '@pente-fino/shared';

/**
 * Instagram de mentira para testes e desenvolvimento: token "token-<id>-<usuario>" abre a conta
 * <id> com o @<usuario>; qualquer outro é recusado.
 */
export class ProvedorInstagramFalso implements ProvedorInstagram {
  readonly assinados: string[] = [];
  /** O que saiu no Direct, com a marca (null dentro das 24 horas). */
  readonly enviadas: (EnvioInstagram & { tag: string | null; idExterno: string })[] = [];
  private seq = 0;

  async conta(token: string): Promise<ContaInstagram> {
    const m = /^token-(\w+)-(\w[\w.]*)$/.exec(token);
    if (!m) throw new ErroInstagram('A Meta recusou o token.', true);
    return { id: m[1]!, usuario: m[2]! };
  }

  async assinarWebhook(contaId: string): Promise<void> {
    this.assinados.push(contaId);
  }

  async enviarTexto(e: EnvioInstagram, a: AutorizacaoInstagram): Promise<Enviada> {
    await this.conta(e.token);
    const idExterno = `mid.falso.${++this.seq}.${Date.now()}`;
    this.enviadas.push({ ...e, tag: a.tag, idExterno });
    return { idExterno };
  }

  async usuarioDoContato(contato: string): Promise<string | null> {
    return `contato.${contato}`;
  }

  /** Renova com mais 60 dias o mesmo token (que segue abrindo a mesma conta). */
  async renovarToken(token: string, agora = new Date()): Promise<TokenRenovado> {
    await this.conta(token);
    return { token, expiraEm: new Date(agora.getTime() + 60 * 86_400_000) };
  }
}
