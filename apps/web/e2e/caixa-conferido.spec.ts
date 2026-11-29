import { expect, test } from '@playwright/test';

// Fase 2 (I4): ao fechar o caixa, a recepção digita o dinheiro da gaveta e, se quiser, o total do
// Pix e da maquininha; cada um mostra na hora se bateu, quanto falta ou quanto sobra. (Não fecha:
// o caixa de hoje fica aberto para os outros testes.)
test('caixa conferido: dinheiro e Pix mostram se bateu antes de fechar', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('recepcao.centro@demo.pentefino.dev');
  await page.getByLabel('Senha').fill('pentefino123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/agenda/);

  await page.goto('/caixa');
  const gaveta = page.getByLabel('Dinheiro contado na gaveta (R$)');
  const troco = page.getByLabel('Troco na gaveta (R$)');
  // Espera a tela decidir (caixa aberto ou ainda não aberto) antes de olhar.
  await expect(gaveta.or(troco)).toBeVisible();
  if (!(await gaveta.isVisible())) {
    // Caixa de hoje ainda não aberto (no CI): abre com troco zero.
    await troco.fill('0');
    await page.getByRole('button', { name: 'Abrir caixa' }).click();
  }
  await expect(gaveta).toBeVisible();
  await gaveta.fill('0,01');
  await page.getByLabel('Pix', { exact: true }).fill('999999,00');
  const conferencia = page.getByRole('region', { name: 'Conferência' });
  await expect(conferencia.getByText(/^Gaveta:/)).toBeVisible();
  await expect(conferencia.getByText(/^Sobra R\$/).first()).toBeVisible();
  await page.getByLabel('Pix', { exact: true }).fill('');
  await expect(conferencia.getByText(/^Pix:/)).toHaveCount(0);
});
