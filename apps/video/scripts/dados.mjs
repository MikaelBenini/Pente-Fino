// Preços e teste grátis do vídeo saem da mesma fonte do site (@pente-fino/shared, já compilado):
// nunca digitados na cena. Rode depois de mudar preço: node scripts/dados.mjs
/* global URL, console */
import { writeFile } from 'node:fs/promises';
import {
  DIAS_TESTE,
  formatarMoeda,
  precoPorMes,
  TABELA_ATUAL,
} from '../../../packages/shared/dist/index.js';

const dados = {
  diasTeste: DIAS_TESTE,
  basicoMensal: formatarMoeda(precoPorMes('basico', 'mensal')),
  // Vitrine (04/12/2026): o bot de WhatsApp para qualquer negócio e a Agenda adicional.
  botMensal: formatarMoeda(TABELA_ATUAL.bot.numero.mensal),
  agendaAdicional: formatarMoeda(TABELA_ATUAL.bot.agenda.mensal),
};
await writeFile(
  new URL('../src/dados.json', import.meta.url),
  `${JSON.stringify(dados, null, 2)}\n`,
);
console.log(dados);
