// Reteste de 06/12/2026: "a abertura direta de Conversas deu erro uma vez". A tela aberta antes de
// um deploy pede pedaços da versão anterior, que não existem mais no servidor. Nesse caso, uma
// recarga resolve: carrega a versão nova.

const CHAVE = 'pf-recarregou-versao';
/** Uma recarga automática a cada 5 minutos, no máximo (evita laço se o erro for outro). */
const INTERVALO_MS = 5 * 60_000;

/** O erro é de pedaço da página que sumiu com a versão nova? */
export function ehVersaoAntiga(erro: { name?: string; message?: string } | null | undefined) {
  if (!erro) return false;
  return (
    erro.name === 'ChunkLoadError' ||
    /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
      erro.message ?? '',
    )
  );
}

/** Recarrega uma vez quando a versão mudou; devolve se recarregou. */
export function recarregarSeVersaoNova(
  erro: { name?: string; message?: string } | null | undefined,
  agora = Date.now(),
): boolean {
  if (!ehVersaoAntiga(erro)) return false;
  try {
    const ultima = Number(sessionStorage.getItem(CHAVE) ?? 0);
    if (agora - ultima < INTERVALO_MS) return false;
    sessionStorage.setItem(CHAVE, String(agora));
  } catch {
    // Sem armazenamento: recarrega mesmo assim (uma vez por erro).
  }
  window.location.reload();
  return true;
}
