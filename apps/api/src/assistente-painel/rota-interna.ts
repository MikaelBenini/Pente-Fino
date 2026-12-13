// O assistente do painel (IA5, ADR 0027) nunca consulta o banco por conta própria: ele chama as
// mesmas rotas da API com o login de quem perguntou. Papel, unidade, plano, RLS, validação e
// auditoria são os de sempre, sem um segundo caminho para manter.
import type { Request } from 'express';
import { randomBytes } from 'node:crypto';
import { Contexto } from '../comum/contexto.js';
import { ErroApp, type RespostaErro } from '../comum/erros.js';

export const CABECALHO_ASSISTENTE = 'x-pente-fino-assistente';
/** Sorteado a cada subida: de fora ninguém marca uma mudança como "do assistente". */
export const SEGREDO_ASSISTENTE = randomBytes(32).toString('hex');

export type ChamarRota = <T>(metodo: string, rota: string, corpo?: unknown) => Promise<T>;

/** Chama a própria API pelo endereço local, com o token da requisição em andamento. */
export function chamadorDaRequisicao(req: Request): ChamarRota {
  const porta = req.socket.localPort;
  const ip = Contexto.atual()?.ip;
  const cabecalhos: Record<string, string> = {
    authorization: req.get('authorization') ?? '',
    'content-type': 'application/json',
    'user-agent': 'assistente-do-painel',
    [CABECALHO_ASSISTENTE]: SEGREDO_ASSISTENTE,
    ...(ip ? { 'x-forwarded-for': ip } : {}),
  };
  return async <T>(metodo: string, rota: string, corpo?: unknown): Promise<T> => {
    const r = await fetch(`http://127.0.0.1:${porta}${rota}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(20_000),
    });
    const texto = await r.text();
    const json = texto ? (JSON.parse(texto) as unknown) : undefined;
    if (!r.ok) {
      const erro = (json as RespostaErro | undefined)?.erro;
      const campos = erro?.campos?.map((c) => c.mensagem).join(' ');
      throw new ErroApp(
        r.status,
        erro?.codigo ?? 'erro',
        campos || erro?.mensagem || 'A consulta falhou.',
      );
    }
    return json as T;
  };
}

/** Monta a consulta da rota, sem os campos vazios. */
export function comConsulta(rota: string, q: Record<string, string | null | undefined>): string {
  const p = new URLSearchParams(
    Object.entries(q).filter((e): e is [string, string] => !!e[1]),
  ).toString();
  return p ? `${rota}?${p}` : rota;
}
