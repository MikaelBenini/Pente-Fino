// Campo datetime-local no horário de São Paulo (sem horário de verão desde 2019).

/** datetime-local incompleto ou inválido → null (em vez de lançar erro na edição). */
export const deCampoSeguro = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
/** ISO → datetime-local (horário de São Paulo). */
export const paraCampo = (iso: string) =>
  new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 16);
