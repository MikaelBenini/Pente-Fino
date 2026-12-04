'use client';

// Cliente da administração: fala só com /admin-api (a ponte própria, com o cookie da plataforma).
import { ErroApi, MENSAGEM_SEM_CONEXAO } from '@/lib/api';
import type { CampoInvalido } from '@/lib/tipos';

/**
 * Sessão da administração expirou (auditoria de 04/12/2026: a tela dizia só "Não deu para
 * carregar"). A tela inicial ouve este evento, volta ao login com o aviso e, ao entrar, a aba
 * do endereço (#saude...) continua a mesma.
 */
export const EVENTO_SESSAO_ADMIN_EXPIROU = 'pf-admin-sessao-expirou';
export const CHAVE_SESSAO_ADMIN_EXPIROU = 'pf-admin-expirou';

export async function adminApi<T>(
  caminho: string,
  opcoes: { metodo?: string; corpo?: unknown } = {},
): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/admin-api/${caminho.replace(/^\//, '')}`, {
      method: opcoes.metodo ?? (opcoes.corpo === undefined ? 'GET' : 'POST'),
      headers: opcoes.corpo === undefined ? undefined : { 'content-type': 'application/json' },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      credentials: 'same-origin',
    });
  } catch {
    throw new ErroApi(0, 'sem_conexao', MENSAGEM_SEM_CONEXAO);
  }
  if (r.status === 204) return undefined as T;
  const corpo = (await r.json().catch(() => null)) as {
    erro?: { codigo: string; mensagem: string; campos?: CampoInvalido[] };
  } | null;
  if (
    r.status === 401 &&
    // Login, código e saída respondem 401 por senha errada: não é sessão expirada.
    !/^\/?(auth\/|eu(\?|$))/.test(caminho)
  ) {
    try {
      sessionStorage.setItem(CHAVE_SESSAO_ADMIN_EXPIROU, '1');
    } catch {
      // Sem armazenamento: o aviso some, o login aparece igual.
    }
    window.dispatchEvent(new Event(EVENTO_SESSAO_ADMIN_EXPIROU));
    throw new ErroApi(401, 'sessao_expirada', 'Sua sessão expirou. Entre de novo para continuar.');
  }
  if (!r.ok)
    throw new ErroApi(
      r.status,
      corpo?.erro?.codigo ?? 'erro',
      corpo?.erro?.mensagem ?? 'Não foi possível concluir. Tente de novo.',
      corpo?.erro?.campos,
    );
  return corpo as T;
}
