/** "Barbearia do Zé (Centro)" → "BZ": até duas palavras do nome, sem "do", "da" e sinais. */
export function iniciaisDoNegocio(nome: string): string {
  const palavras = nome.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (
    palavras
      .filter((p) => p.length > 2 || /^[\p{Lu}\p{N}]/u.test(p))
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || (palavras[0]?.[0] ?? '').toUpperCase()
  );
}
