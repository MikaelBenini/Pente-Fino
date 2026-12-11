import { z } from 'zod';
import {
  ErroInstagram,
  type ContaInstagram,
  type ProvedorInstagram,
  type Enviada,
  type EnvioInstagram,
  type TokenRenovado,
} from './provedor.js';
import type { AutorizacaoInstagram } from '@pente-fino/shared';

/** Versão da API da Meta usada em todas as chamadas (documentação conferida em 11/12/2026). */
/**
 * Códigos de limite de uso da Meta (4: do aplicativo, 17: do usuário, 32: da página, 613: de
 * chamadas por tempo) e o 429: o sistema para e tenta mais tarde.
 */
export const CODIGOS_LIMITE_META = [4, 17, 32, 613] as const;
export const ehLimiteDaMeta = (status: number, codigo?: number) =>
  status === 429 ||
  (codigo !== undefined && (CODIGOS_LIMITE_META as readonly number[]).includes(codigo));

export const VERSAO_API_META = 'v27.0';

const contasAtribuidas = z.object({
  data: z.array(z.object({ id: z.string().min(1), username: z.string().min(1) })),
});
const tokenNovo = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().int().positive(),
});
const enviada = z.object({ message_id: z.string().min(1) });
const contato = z.object({ username: z.string().min(1) });
const contaAntiga = z.object({
  user_id: z.union([z.string(), z.number()]).optional(),
  id: z.string().optional(),
  username: z.string().min(1),
});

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
        throw new ErroInstagram('A Meta pediu para esperar um pouco.', false, true);
      // 190 = token inválido ou vencido; OAuthException = sem permissão para o que pediu.
      const recusado = r.status === 401 || erro?.code === 190 || erro?.type === 'OAuthException';
      throw new ErroInstagram(
        recusado ? 'A Meta recusou o token.' : `A Meta respondeu ${r.status}.`,
        recusado,
      );
    }
    return corpo;
  }

  async conta(token: string): Promise<ContaInstagram> {
    const t = encodeURIComponent(token);
    try {
      const r = contasAtribuidas.safeParse(
        await this.pedir(
          `https://graph.facebook.com/${VERSAO_API_META}/me/assigned_instagram_accounts?fields=id,username&access_token=${t}`,
        ),
      );
      const primeira = r.success ? r.data.data[0] : undefined;
      if (primeira) return { id: primeira.id, usuario: primeira.username };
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
    return { id, usuario: r.data.username };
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
    try {
      const r = contato.safeParse(
        await this.pedir(
          `https://graph.instagram.com/${VERSAO_API_META}/${encodeURIComponent(igsid)}?fields=username&access_token=${encodeURIComponent(token)}`,
        ),
      );
      return r.success ? r.data.username : null;
    } catch {
      return null;
    }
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
}
