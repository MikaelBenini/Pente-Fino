import { expect, test } from '@playwright/test';

// Pedido do dono em 14/12/2026: no Bot de WhatsApp com a Agenda, "Personalizar a página de
// agendamento" levava a Minha página, que a licença não tem. Sem o site, o editor fica aqui.
for (const semSite of [true, false])
  test(`aparência da página de agendamento ${semSite ? 'sem' : 'com'} o site`, async ({
    page,
  }, info) => {
    await page.goto('/entrar');
    await page.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
    await page.getByLabel('Senha').fill('pentefino123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.waitForURL(/inicio/);
    if (semSite)
      await page.route('**/api/auth/eu', async (r) => {
        const resposta = await r.fetch();
        await r.fulfill({
          response: resposta,
          json: { ...((await resposta.json()) as object), licenca: 'atendimento', agenda: true },
        });
      });
    let gravado: Record<string, unknown> | null = null;
    await page.route('**/agendamento-visual', async (r) => {
      if (r.request().method() !== 'PUT') return r.continue();
      gravado = r.request().postDataJSON() as Record<string, unknown>;
      return r.fulfill({ json: gravado });
    });
    await page.goto('/configuracoes?aba=pagina-publica');
    const secao = page.getByRole('region', { name: 'Página pública' });
    const atalho = secao.getByRole('link', { name: 'Personalizar a página de agendamento' });
    if (!semSite) {
      await atalho.click();
      await expect(page.getByRole('heading', { name: 'Minha página' })).toBeVisible();
      await expect(page.getByLabel('Usar o seu visual na página de agendamento')).toBeVisible();
      return;
    }
    const usar = secao.getByLabel('Usar o seu visual na página de agendamento');
    await expect(usar).toBeVisible();
    await expect(atalho).toHaveCount(0);
    await usar.check();
    await expect(secao.getByText('Padrão', { exact: true })).toBeVisible();
    await expect(secao.getByText('Ver o site')).toHaveCount(0);
    await secao.getByLabel('Título (opcional)').fill('Marque aqui');
    await page.screenshot({ path: info.outputPath('aparencia.png'), fullPage: true });
    await secao.getByRole('button', { name: 'Salvar página de agendamento' }).click();
    await expect(secao.getByText('Salvo.')).toBeVisible();
    expect(gravado).toMatchObject({ ativo: true, titulo: 'Marque aqui' });
  });
