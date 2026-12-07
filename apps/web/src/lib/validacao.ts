import type { z } from 'zod';

/**
 * Erros por campo com o mesmo esquema zod que a API usa (Configurações do admin, reteste de
 * 07/12/2026: taxa de 21%, preço "abc" e cupom de 101% deixavam o Salvar ativo, sem erro no campo).
 * A chave é o caminho do campo ("fim", "planos.pro.mensal"); vale a primeira mensagem de cada um.
 */
export function errosPorCampo(schema: z.ZodType, dados: unknown): Record<string, string> {
  const r = schema.safeParse(dados);
  if (r.success) return {};
  const erros: Record<string, string> = {};
  for (const i of r.error.issues) erros[i.path.join('.')] ??= i.message;
  return erros;
}
