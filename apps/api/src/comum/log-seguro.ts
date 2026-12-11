/** Tira o token de verificação da Meta (hub.verify_token) do endereço e da consulta no registro. */
export function semTokenDaMeta<T extends { url?: string; query?: Record<string, unknown> }>(
  r: T,
): T {
  if (!r.url?.includes('verify_token')) return r;
  const query = { ...r.query };
  for (const k of ['hub.verify_token', 'hub_verify_token']) if (k in query) query[k] = '[oculto]';
  return { ...r, url: r.url.replace(/(hub[._]verify_token=)[^&]*/g, '$1[oculto]'), query };
}
