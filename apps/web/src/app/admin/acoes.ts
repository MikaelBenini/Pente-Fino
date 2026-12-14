'use server';

import { updateTag } from 'next/cache';

/**
 * Depois que a administração grava ou desiste de uma tabela de preços: as páginas do site deixam
 * de usar o preço guardado. Só limpa o cache; quem decide o preço é a API.
 */
export async function renovarPrecosDoSite(): Promise<void> {
  updateTag('precos-do-site');
}
