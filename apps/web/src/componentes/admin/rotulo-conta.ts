import {
  formatarData,
  NOME_PLANO,
  NOME_PRODUTO,
  produtoDaConta,
  type ContaNaPlataforma,
} from '@pente-fino/shared';

/**
 * Nome da conta nas listas do admin. Com nomes repetidos (auditoria de 04/12/2026: três "teste"
 * no filtro), junta o produto, o plano e a data de criação para cada um ser reconhecível.
 */
export function rotulosDasContas(contas: readonly ContaNaPlataforma[]): Map<string, string> {
  const vezes = new Map<string, number>();
  for (const c of contas)
    vezes.set(c.nome.trim().toLowerCase(), (vezes.get(c.nome.trim().toLowerCase()) ?? 0) + 1);
  return new Map(
    contas.map((c) => [
      c.id,
      (vezes.get(c.nome.trim().toLowerCase()) ?? 0) > 1
        ? `${c.nome} · ${NOME_PRODUTO[produtoDaConta(c.licenca, c.segmento)]}${c.licenca === 'atendimento' ? '' : ` · ${NOME_PLANO[c.plano]}`} · desde ${formatarData(c.criadaEm)}`
        : c.nome,
    ]),
  );
}
