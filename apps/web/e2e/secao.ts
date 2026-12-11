import type { Page } from '@playwright/test';

/**
 * Escolhe uma seção de Configurações (separadas por setores): no computador pelo menu do lado,
 * no celular pela lista de escolha.
 */
export async function abrirSecao(page: Page, rotulo: string): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) >= 768)
    await page
      .getByRole('navigation', { name: 'Configurações' })
      .getByRole('button', { name: rotulo, exact: true })
      .click();
  else await page.getByRole('combobox', { name: 'Configurações' }).selectOption({ label: rotulo });
}
