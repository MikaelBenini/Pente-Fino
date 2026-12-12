import {
  ErroInstagram,
  type ContaInstagram,
  type TokenDoLogin,
  type CotaPostagens,
  type NovaPostagem,
  type SituacaoMidia,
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
    const m = /^token-(\w+)-(\w[\w.]*)(?:\+.*)?$/.exec(token);
    if (!m) throw new ErroInstagram('A Meta recusou o token.', true);
    return { id: m[1]!, usuario: m[2]! };
  }

  /** "token-<id>-<usuario>+token-<id>-<usuario>" abre as duas contas. */
  async contas(token: string): Promise<ContaInstagram[]> {
    return Promise.all(token.split('+').map((t) => this.conta(t)));
  }

  /** O login de mentira volta na hora, com um código que o trocarCodigo entende. */
  urlDoLogin(d: { retorno: string; estado: string }): string {
    const codigo = `token-${Date.now()}-demo.login`;
    return `${d.retorno}?${new URLSearchParams({ code: codigo, state: d.estado })}`;
  }

  async trocarCodigo(d: { codigo: string }): Promise<TokenDoLogin> {
    await this.contas(d.codigo);
    return { token: d.codigo, expiraEm: null };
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

  /** O que foi publicado (para os testes). */
  readonly publicadas: { contaIg: string; midiaId: string }[] = [];
  readonly preparadas: NovaPostagem[] = [];
  cota: CotaPostagens = { usadas: 0, total: 50 };

  async cotaDePostagens(_contaIg: string, token: string): Promise<CotaPostagens | null> {
    await this.conta(token);
    return this.cota;
  }

  async prepararPostagem(e: NovaPostagem): Promise<string> {
    await this.conta(e.token);
    this.preparadas.push(e);
    return `midia.falsa.${this.preparadas.length}`;
  }

  async situacaoDaMidia(midiaId: string, _token?: string): Promise<SituacaoMidia> {
    return this.publicadas.some((p) => p.midiaId === midiaId) ? 'publicada' : 'pronta';
  }

  async publicarMidia(contaIg: string, midiaId: string, _token?: string): Promise<string> {
    this.publicadas.push({ contaIg, midiaId });
    return `postagem.falsa.${this.publicadas.length}`;
  }

  async linkDaPostagem(publicacaoId: string, _token?: string): Promise<string | null> {
    return `https://www.instagram.com/p/${publicacaoId.replace(/\W/g, '')}/`;
  }
}
