// O que chega sozinho para o dono (Etapa 23.1): o relatório do mês no dia 1º (PDF, com 3 frases
// do que mudou) e o raio-X da semana na segunda. Regras puras; a API calcula os números, desenha o
// PDF e põe na fila (apps/api/src/resultados/envio-relatorios.service.ts).
import { formatarFracao, formatarMoeda } from './formatacao.js';
import { compararMeses, frasesDoMes, type RelatorioDoMes } from './relatorio.js';
import { nomeDoMesPorExtenso } from './relatorio-arquivo.js';
import { comVocabulario, vocabulario, type Vocabulario } from './vocabulario.js';

/** Pasta dos PDFs dentro de FOTOS_DIR: a API grava, o worker manda e nenhuma rota pública lê. */
export const PASTA_RELATORIOS = 'relatorios';

/** Até que dia do mês o relatório ainda sai (o worker ou o WhatsApp fora do ar no dia 1º). */
export const RELATORIO_MENSAL_ATE_DIA = 3;

/** Mês anterior ao dia, "AAAA-MM", quando é dia de mandar o relatório (1º a 3); senão, null. */
export function mesDoEnvio(hoje: string): string | null {
  const [ano, mes, dia] = hoje.split('-').map(Number) as [number, number, number];
  if (dia > RELATORIO_MENSAL_ATE_DIA) return null;
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, '0')}`;
}

/** Na segunda, a semana que acabou (segunda a domingo) e a anterior; nos outros dias, null. */
export function semanaDoEnvio(
  hoje: string,
): { de: string; ate: string; deAntes: string; ateAntes: string } | null {
  const base = new Date(`${hoje}T12:00:00Z`);
  if (base.getUTCDay() !== 1) return null;
  const menos = (n: number) => new Date(base.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  return { de: menos(7), ate: menos(1), deAntes: menos(14), ateAntes: menos(8) };
}

/** Até 3 frases: a que mais melhorou, a que mais piorou e a próxima que houver. */
export function frasesDoEnvio(r: Pick<RelatorioDoMes, 'atual' | 'anterior'>): string[] {
  const { melhorou, piorou } = frasesDoMes(compararMeses(r.atual, r.anterior), 3);
  const ordem = [melhorou[0], piorou[0], melhorou[1], piorou[1], melhorou[2], piorou[2]];
  return ordem.filter((f): f is string => !!f).slice(0, 3);
}

export const nomeDoArquivoMensal = (mes: string) => `Relatório de ${nomeDoMesPorExtenso(mes)}.pdf`;

/** Mensagem do WhatsApp antes do PDF. */
export function textoRelatorioMensal(d: {
  nome: string;
  conta: string;
  mes: string;
  faturamento: number;
  lucro: number | null;
  frases: readonly string[];
}): string {
  return [
    `Oi, ${d.nome.trim().split(/\s+/)[0]}! Fechou ${nomeDoMesPorExtenso(d.mes)} em ${d.conta}.`,
    '',
    `Entrou ${formatarMoeda(d.faturamento)}${d.lucro === null ? '' : ` e ${d.lucro >= 0 ? `sobrou ${formatarMoeda(d.lucro)}` : `faltou ${formatarMoeda(-d.lucro)}`}`}.`,
    ...(d.frases.length ? ['', ...d.frases.map((f) => `• ${f}`)] : []),
    '',
    'O relatório completo vai no PDF abaixo. Para parar de receber: Perfil → Notificações.',
  ].join('\n');
}

export interface NumerosDaSemana {
  faturamento: number;
  /** Faturamento − comissão − custo de produto; null sem lucro real no plano. */
  sobrou: number | null;
  clientes: number;
  ticketMedio: number;
  percentualExtras: number;
  faltas: number;
  descontos: number;
}

/**
 * Raio-X da semana: quanto sobrou, o serviço que mais deu lucro, onde vazou (faltas, desconto e
 * extra abaixo da semana anterior) e quem foi destaque. Semana sem cliente: null, nada sai.
 */
export function raioXDaSemana(d: {
  nome: string;
  de: string;
  ate: string;
  atual: NumerosDaSemana;
  anterior: NumerosDaSemana;
  melhorServico: { nome: string; lucro: number } | null;
  destaque: { nome: string; faturamento: number } | null;
  link: string;
  vocabulario?: Vocabulario;
}): string | null {
  const a = d.atual;
  if (a.clientes === 0 && a.faturamento === 0) return null;
  const v = d.vocabulario ?? vocabulario('barbearia');
  const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  const antes = d.anterior.faturamento;
  const pct = antes > 0 ? Math.round(((a.faturamento - antes) / antes) * 100) : null;
  const contra =
    pct === null
      ? ''
      : pct === 0
        ? ', igual à semana anterior'
        : `, ${Math.abs(pct)}% ${pct > 0 ? 'acima' : 'abaixo'} da semana anterior`;

  const vazou: string[] = [];
  if (a.faltas > 0)
    vazou.push(
      `${a.faltas} ${a.faltas === 1 ? 'falta' : 'faltas'}${a.ticketMedio > 0 ? ` (cerca de ${formatarMoeda(a.faltas * a.ticketMedio)} que não entraram)` : ''}`,
    );
  if (a.descontos > 0) vazou.push(`${formatarMoeda(a.descontos)} em descontos`);
  if (d.anterior.percentualExtras - a.percentualExtras >= 0.05)
    vazou.push(
      `extras caíram de ${formatarFracao(d.anterior.percentualExtras, 0)} para ${formatarFracao(a.percentualExtras, 0)} dos clientes`,
    );

  return [
    `Oi, ${d.nome.trim().split(/\s+/)[0]}! Raio-X da semana, de ${ddmm(d.de)} a ${ddmm(d.ate)}:`,
    '',
    `• Entrou: ${formatarMoeda(a.faturamento)}${contra}`,
    ...(a.sobrou === null
      ? []
      : [`• Sobrou: ${formatarMoeda(a.sobrou)}, já sem comissão e produto (antes das despesas)`]),
    ...(d.melhorServico
      ? [
          `• Serviço que mais deu lucro: ${d.melhorServico.nome} (${formatarMoeda(d.melhorServico.lucro)})`,
        ]
      : []),
    `• Onde vazou: ${vazou.length ? vazou.join('; ') : 'nada fora do normal'}`,
    ...(d.destaque
      ? [
          `• ${comVocabulario('[[Profissional]]', v)} destaque: ${d.destaque.nome} (${formatarMoeda(d.destaque.faturamento)})`,
        ]
      : []),
    '',
    `Ver tudo: ${d.link}`,
  ].join('\n');
}
