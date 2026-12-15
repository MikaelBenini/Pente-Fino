import type { Page } from '@playwright/test';

/**
 * Escolhe uma seção de uma tela separada por setores (Configurações, Agendamento online): no
 * computador pelo menu do lado, no celular pela lista de escolha.
 */
export async function abrirSecao(
  page: Page,
  rotulo: string,
  tela = 'Configurações',
): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) >= 768)
    await page
      .getByRole('navigation', { name: tela })
      .getByRole('button', { name: rotulo, exact: true })
      .click();
  else await page.getByRole('combobox', { name: tela }).selectOption({ label: rotulo });
}
