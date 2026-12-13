/** Campo CSV seguro: aspas quando precisa e sem fórmula (=, +, -, @ no início viram texto). */
export function campoCsv(v: string): string {
  const t = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
