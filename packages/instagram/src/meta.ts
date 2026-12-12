import { z } from 'zod';
import {
  ErroInstagram,
  type AplicativoMeta,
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
 * Códigos de limite de uso da Meta (4: do aplicativo, 17: do usuário, 32: da página, 613: de
 * chamadas por tempo) e o 429: o sistema para e tenta mais tarde.
 */
export const CODIGOS_LIMITE_META = [4, 17, 32, 613] as const;
export const ehLimiteDaMeta = (status: number, codigo?: number) =>
  status === 429 ||
  (codigo !== undefined && (CODIGOS_LIMITE_META as readonly number[]).includes(codigo));

/** Versão da API da Meta usada em todas as chamadas (documentação conferida em 12/12/2026). */
export const VERSAO_API_META = 'v27.0';

const contasAtribuidas = z.object({
  data: z.array(z.object({ id: z.string().min(1), username: z.string().min(1) })),
});
const tokenNovo = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().int().positive(),
});
const tokenDoLogin = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().int().nonnegative().optional(),
});
const enviada = z.object({ message_id: z.string().min(1) });
const contato = z.object({ username: z.string().min(1) });
const contaAntiga = z.object({
  user_id: z.union([z.string(), z.number()]).optional(),
  id: z.string().optional(),
  username: z.string().min(1),
});

const comId = z.object({ id: z.string().min(1) });
const cota = z.object({
  data: z
    .array(
      z.object({
        quota_usage: z.number(),
        config: z.object({ quota_total: z.number() }).optional(),
      }),
    )
    .min(1),
});
/** Sem a cota na resposta, vale o número da referência da Meta: 50 postagens em 24 horas. */
const COTA_PADRAO = 50;
const SITUACOES: Record<string, SituacaoMidia> = {
  FINISHED: 'pronta',
  IN_PROGRESS: 'processando',
  PUBLISHED: 'publicada',
  ERROR: 'erro',
  EXPIRED: 'vencida',
};
/**
 * A Meta marca quase todo erro como OAuthException. Nas postagens isso não quer dizer token ruim (a
 * foto pode não ter aberto): só estes códigos são do token ou da permissão.
 */
const ehCodigoDeToken = (c?: number) =>
  c === 190 || c === 102 || c === 10 || (c !== undefined && c >= 200 && c < 300);

type Busca = typeof fetch;

/**
 * API da Meta. O token pode ser do login unificado (painel do aplicativo, `graph.facebook.com`,
 * a conta vem de `me/assigned_instagram_accounts`) ou do login do Instagram de antes
 * (`graph.instagram.com/me`): tenta os dois, nessa ordem.
 */
export class ProvedorInstagramMeta implements ProvedorInstagram {
  constructor(
    private readonly busca: Busca = fetch,
    private readonly tempoMs = 10_000,
    private readonly aplicativo?: AplicativoMeta,
  ) {}

  private async pedir(url: string, init: RequestInit = {}): Promise<unknown> {
    let r: Response;
    try {
      r = await this.busca(url, { ...init, signal: AbortSignal.timeout(this.tempoMs) });
    } catch {
      throw new ErroInstagram('A Meta não respondeu. Tente de novo em instantes.');
    }
    const corpo: unknown = await r.json().catch(() => null);
    if (!r.ok) {
      const erro = (corpo as { error?: { code?: number; type?: string } } | null)?.error;
      if (ehLimiteDaMeta(r.status, erro?.code))
        throw new ErroInstagram('A Meta pediu para esperar um pouco.', false, true, erro?.code);
      // 190 = token inválido ou vencido; OAuthException = sem permissão para o que pediu.
      const recusado = r.status === 401 || erro?.code === 190 || erro?.type === 'OAuthException';
      throw new ErroInstagram(
        recusado ? 'A Meta recusou o token.' : `A Meta respondeu ${r.status}.`,
        recusado,
        false,
        erro?.code,
      );
    }
    return corpo;
  }

  async conta(token: string): Promise<ContaInstagram> {
    return (await this.contas(token))[0]!;
  }

  async contas(token: string): Promise<ContaInstagram[]> {
    const t = encodeURIComponent(token);
    try {
      const r = contasAtribuidas.safeParse(
        await this.pedir(
          `https://graph.facebook.com/${VERSAO_API_META}/me/assigned_instagram_accounts?fields=id,username&access_token=${t}`,
        ),
      );
      if (r.success && r.data.data.length)
        return r.data.data.map((c) => ({ id: c.id, usuario: c.username }));
    } catch (e) {
      // Limite da Meta: para aqui (tentar o outro caminho seria insistir).
      if (!(e instanceof ErroInstagram) || e.limite) throw e;
    }
    const r = contaAntiga.safeParse(
      await this.pedir(
        `https://graph.instagram.com/${VERSAO_API_META}/me?fields=user_id,username&access_token=${t}`,
      ),
    );
    const id = r.success ? String(r.data.user_id ?? r.data.id ?? '') : '';
    if (!r.success || !id)
      throw new ErroInstagram('O token não abre uma conta do Instagram.', true);
    return [{ id, usuario: r.data.username }];
  }

  /** Login unificado da Meta (documentação lida em 12/12/2026): o dono entra e escolhe a conta. */
  urlDoLogin(d: { retorno: string; estado: string }): string | null {
    if (!this.aplicativo) return null;
    const q = new URLSearchParams({
      client_id: this.aplicativo.id,
      config_id: this.aplicativo.configId,
      redirect_uri: d.retorno,
      response_type: 'code',
      // Como na "URL de login" que o painel da Meta gera para a configuração (12/12/2026): o
      // primeiro faz valer o response_type=code; o segundo mostra sempre as opções de entrar com o
      // Instagram e com o Facebook (sem ele, quem já está no Facebook segue direto com essa conta).
      override_default_response_type: 'true',
      prompt: 'login',
      state: d.estado,
    });
    return `https://www.facebook.com/dialog/oauth?${q}`;
  }

  async trocarCodigo(
    d: { codigo: string; retorno: string },
    agora = new Date(),
  ): Promise<TokenDoLogin> {
    if (!this.aplicativo) throw new ErroInstagram('O login da Meta não está configurado.');
    const q = new URLSearchParams({
      client_id: this.aplicativo.id,
      client_secret: this.aplicativo.segredo,
      redirect_uri: d.retorno,
      code: d.codigo,
    });
    const r = tokenDoLogin.safeParse(
      await this.pedir(`https://graph.facebook.com/${VERSAO_API_META}/oauth/access_token?${q}`),
    );
    if (!r.success) throw new ErroInstagram('A Meta não devolveu o acesso.');
    const s = r.data.expires_in;
    return {
      token: r.data.access_token,
      expiraEm: s ? new Date(agora.getTime() + s * 1000) : null,
    };
  }

  async renovarToken(token: string, agora = new Date()): Promise<TokenRenovado> {
    const r = tokenNovo.safeParse(
      await this.pedir(
        `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`,
      ),
    );
    if (!r.success) throw new ErroInstagram('A Meta não devolveu um token novo.');
    return {
      token: r.data.access_token,
      expiraEm: new Date(agora.getTime() + r.data.expires_in * 1000),
    };
  }

  async enviarTexto(e: EnvioInstagram, a: AutorizacaoInstagram): Promise<Enviada> {
    const corpo = JSON.stringify({
      recipient: { id: e.contato },
      message: { text: e.texto },
      // Fora das 24 horas, só a resposta de uma pessoa da equipe, marcada (até 7 dias).
      ...(a.tag ? { messaging_type: 'MESSAGE_TAG', tag: a.tag } : {}),
    });
    const init = (host: string): [string, RequestInit] => [
      `https://${host}/${VERSAO_API_META}/${encodeURIComponent(e.contaIg)}/messages`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${e.token}`, 'content-type': 'application/json' },
        body: corpo,
      },
    ];
    let resposta: unknown;
    try {
      resposta = await this.pedir(...init('graph.instagram.com'));
    } catch (erro) {
      // Token do login unificado: o envio é pelo graph.facebook.com. Limite: não insiste.
      if (!(erro instanceof ErroInstagram) || erro.limite || !erro.tokenRecusado) throw erro;
      resposta = await this.pedir(...init('graph.facebook.com'));
    }
    const r = enviada.safeParse(resposta);
    if (!r.success) throw new ErroInstagram('A Meta não confirmou o envio.');
    return { idExterno: r.data.message_id };
  }

  async usuarioDoContato(igsid: string, token: string): Promise<string | null> {
    // Token do login do Instagram de antes ou, recusado ali, do login unificado (facebook.com).
    for (const host of ['graph.instagram.com', 'graph.facebook.com']) {
      try {
        const r = contato.safeParse(
          await this.pedir(
            `https://${host}/${VERSAO_API_META}/${encodeURIComponent(igsid)}?fields=username&access_token=${encodeURIComponent(token)}`,
          ),
        );
        return r.success ? r.data.username : null;
      } catch (e) {
        if (!(e instanceof ErroInstagram) || e.limite || !e.tokenRecusado) return null;
      }
    }
    return null;
  }

  async assinarWebhook(contaId: string, token: string): Promise<void> {
    const caminho = `${encodeURIComponent(contaId)}/subscribed_apps?subscribed_fields=messages&access_token=${encodeURIComponent(token)}`;
    try {
      await this.pedir(`https://graph.facebook.com/${VERSAO_API_META}/${caminho}`, {
        method: 'POST',
      });
    } catch {
      await this.pedir(`https://graph.instagram.com/${VERSAO_API_META}/${caminho}`, {
        method: 'POST',
      });
    }
  }

  /**
   * Pedido das postagens: pelo graph.instagram.com e, se o token for do login unificado, pelo
   * graph.facebook.com. O token vai no cabeçalho, nunca no endereço.
   */
  private async pedirPostagem(
    caminho: string,
    token: string,
    corpo?: Record<string, string | boolean>,
  ): Promise<unknown> {
    const init: RequestInit = {
      method: corpo ? 'POST' : 'GET',
      headers: {
        authorization: `Bearer ${token}`,
        ...(corpo ? { 'content-type': 'application/json' } : {}),
      },
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
    };
    const em = (host: string) => this.pedir(`https://${host}/${VERSAO_API_META}/${caminho}`, init);
    try {
      return await em('graph.instagram.com');
    } catch (e) {
      if (!(e instanceof ErroInstagram) || e.limite || !e.tokenRecusado) throw e;
      if (e.codigo !== undefined && !ehCodigoDeToken(e.codigo)) throw this.semCulpaDoToken(e);
    }
    try {
      return await em('graph.facebook.com');
    } catch (e) {
      if (e instanceof ErroInstagram && e.codigo !== undefined && !ehCodigoDeToken(e.codigo))
        throw this.semCulpaDoToken(e);
      throw e;
    }
  }

  /** Código 9 na publicação: passou do limite de postagens do dia. */
  private semCulpaDoToken(e: ErroInstagram): ErroInstagram {
    return new ErroInstagram(
      `A Meta recusou o pedido (código ${e.codigo}).`,
      false,
      e.limite || e.codigo === 9,
      e.codigo,
    );
  }

  async cotaDePostagens(contaIg: string, token: string): Promise<CotaPostagens | null> {
    const r = cota.safeParse(
      await this.pedirPostagem(
        `${encodeURIComponent(contaIg)}/content_publishing_limit?fields=quota_usage,config`,
        token,
      ),
    );
    const d = r.success ? r.data.data[0] : undefined;
    return d ? { usadas: d.quota_usage, total: d.config?.quota_total ?? COTA_PADRAO } : null;
  }

  async prepararPostagem(e: NovaPostagem): Promise<string> {
    const criar = async (corpo: Record<string, string | boolean>) => {
      const r = comId.safeParse(
        await this.pedirPostagem(`${encodeURIComponent(e.contaIg)}/media`, e.token, corpo),
      );
      if (!r.success) throw new ErroInstagram('A Meta não confirmou a foto.');
      return r.data.id;
    };
    const legenda: Record<string, string> = e.legenda ? { caption: e.legenda } : {};
    if (e.fotos.length === 1) return criar({ image_url: e.fotos[0]!, ...legenda });
    const filhos: string[] = [];
    for (const image_url of e.fotos)
      filhos.push(await criar({ image_url, is_carousel_item: true }));
    return criar({ media_type: 'CAROUSEL', children: filhos.join(','), ...legenda });
  }

  async situacaoDaMidia(midiaId: string, token: string): Promise<SituacaoMidia> {
    const r = z
      .object({ status_code: z.string() })
      .safeParse(
        await this.pedirPostagem(`${encodeURIComponent(midiaId)}?fields=status_code`, token),
      );
    return (r.success && SITUACOES[r.data.status_code]) || 'processando';
  }

  async publicarMidia(contaIg: string, midiaId: string, token: string): Promise<string> {
    const r = comId.safeParse(
      await this.pedirPostagem(`${encodeURIComponent(contaIg)}/media_publish`, token, {
        creation_id: midiaId,
      }),
    );
    if (!r.success) throw new ErroInstagram('A Meta não confirmou a publicação.');
    return r.data.id;
  }

  async linkDaPostagem(publicacaoId: string, token: string): Promise<string | null> {
    try {
      const r = z
        .object({ permalink: z.url({ protocol: /^https$/ }) })
        .safeParse(
          await this.pedirPostagem(`${encodeURIComponent(publicacaoId)}?fields=permalink`, token),
        );
      return r.success ? r.data.permalink : null;
    } catch {
      return null;
    }
  }
}
