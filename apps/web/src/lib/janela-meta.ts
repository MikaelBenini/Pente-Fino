// Janela da Meta que liga o WhatsApp pela API oficial (ADR 0038).
export interface EscolhidoNaMeta {
  wabaId: string;
  telefoneId?: string;
}

/** O que a janela da Meta conta enquanto está aberta. Null = não é dela. */
export function lerAvisoDaJanela(
  origem: string,
  dados: unknown,
): { escolhido: EscolhidoNaMeta } | { erro: string } | null {
  let dominio: string;
  try {
    const u = new URL(origem);
    if (u.protocol !== 'https:') return null;
    dominio = u.hostname;
  } catch {
    return null;
  }
  if (dominio !== 'facebook.com' && !dominio.endsWith('.facebook.com')) return null;
  let d: { type?: unknown; event?: unknown; data?: Record<string, unknown> } | null;
  try {
    d = typeof dados === 'string' ? JSON.parse(dados) : (dados as typeof d);
  } catch {
    return null;
  }
  if (d?.type !== 'WA_EMBEDDED_SIGNUP') return null;
  const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  const wabaId = texto(d.data?.waba_id);
  if (wabaId) {
    const telefoneId = texto(d.data?.phone_number_id);
    return { escolhido: { wabaId, ...(telefoneId ? { telefoneId } : {}) } };
  }
  if (d.event === 'CANCEL' && d.data?.error_message)
    return { erro: `A Meta parou no meio: ${texto(d.data.error_message)}` };
  return null;
}
