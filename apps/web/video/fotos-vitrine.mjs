// Fotos do bot e das conversas para a vitrine da página inicial (public/site/bot.webp e
// conversas.webp), tiradas da conta de demonstração. Mesmo preparo de telas.mjs:
//   ./video/banco.sh && ./video/servidores.sh   (em outro terminal)
//   node video/fotos-vitrine.mjs
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { gerarVariantes } from './variantes.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DESTINO = path.resolve(AQUI, '../public/site');
const B = process.env.VIDEO_BASE ?? 'http://localhost:3200';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const navegador = await chromium.launch();
const ctx = await navegador.newContext({
  colorScheme: 'dark',
  locale: 'pt-BR',
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
const p = await ctx.newPage();
await p.goto(`${B}/entrar`);
await p.getByLabel('E-mail').fill('dono@demo.pentefino.dev');
await p.getByLabel('Senha').fill('pentefino123');
await p.getByRole('button', { name: 'Entrar' }).click();
await p.waitForURL(/inicio|agenda|dia/);

async function salvar(nome) {
  // Sem as faixas do topo (avisos, implantação) nas fotos.
  await p.evaluate(() => {
    for (const el of document.querySelectorAll('[role="status"], [aria-label="Implantação"]'))
      el.remove();
    // O WhatsApp de teste não fica conectado na demonstração: o aviso não vai para a foto.
    for (const el of document.querySelectorAll('span, a'))
      if (/whatsapp desconectado|^Conectar$/i.test(el.textContent?.trim() ?? '')) el.remove();
  });
  await espera(800);
  // Só a área da tela, sem o menu lateral: no cartão da vitrine, o que importa aparece maior.
  const png = await p.screenshot({ clip: { x: 300, y: 0, width: 1140, height: 712 } });
  await sharp(png)
    .resize({ width: 1600, height: 1000, fit: 'cover', position: 'top' })
    .webp({ quality: 84 })
    .toFile(path.join(DESTINO, `${nome}.webp`));
  console.log(`site/${nome}.webp`);
}

await p.goto(`${B}/bot?aba=respostas`);
await p.getByRole('tab').first().waitFor();
await espera(1500);
await salvar('bot');

await p.goto(`${B}/conversas`);
await espera(1500);
// Abre a primeira conversa da lista, se houver.
const primeira = p.getByRole('listitem').getByRole('button').first();
if (await primeira.count()) await primeira.click();
await espera(1200);
await salvar('conversas');

await navegador.close();
await gerarVariantes(['bot', 'conversas']);
