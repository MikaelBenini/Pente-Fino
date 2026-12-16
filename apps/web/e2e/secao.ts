import type { Page } from '@playwright/test';

/**
 * Escolhe uma seção de uma tela separada por setores (Configurações, Agendamento online): no
 * computador pelo menu do lado, no celular pelo botão que mostra as outras partes.
 */
export async function abrirSecao(
  page: Page,
  rotulo: string,
  tela = 'Configurações',
): Promise<void> {
  if ((page.viewportSize()?.width ?? 1280) >= 768) {
    await page
      .getByRole('navigation', { name: tela })
      .getByRole('button', { name: rotulo, exact: true })
      .click();
  } else {
    // Celular: o botão "Ver as outras partes desta tela" abre a lista.
    await page.getByRole('button', { name: /Ver as outras partes desta tela/ }).click();
    await page
      .getByRole('navigation', { name: tela })
      .getByRole('button', { name: rotulo, exact: true })
      .click();
  }
}
