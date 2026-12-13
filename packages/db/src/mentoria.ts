// Mentoria financeira (Fase 3): os dados de cada unidade, num lugar só para a API (telas) e o
// worker (alertas da segunda-feira). As contas ficam no shared (mentoria.ts).
import {
  comissaoTipica,
  custoDaHora,
  diasDeTrabalho,
  disponivelNaUnidade,
  lerCicloClube,
  MESES_BASE_CUSTO_HORA,
  minutosDoProfissional,
  valorPorMes,
  type ComissaoTipica,
  type CustoDaHora,
  type DataISO,
  type PlanoParaSimular,
  type ServicoParaMentoria,
} from '@pente-fino/shared';
import type { Prisma } from './generated/prisma/client.js';
import { precoServicoVigente, regraComissaoVigente } from './vigencia.js';

type Tx = Prisma.TransactionClient;

const dia = (d: string) => new Date(`${d}T00:00:00.000Z`);

/** AAAA-MM de n meses antes do mês de `hoje`. */
export function mesAntes(hoje: string, n: number): string {
  const d = new Date(`${hoje.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

export interface BaseDaMentoria {
  unidadeId: string;
  custoHora: CustoDaHora;
  comissao: ComissaoTipica;
}

/** Custo da hora e comissão típica da unidade; null se a unidade não existe. */
export async function baseDaMentoria(
  tx: Tx,
  unidadeId: string,
  hoje: DataISO,
): Promise<BaseDaMentoria | null> {
  const mes = hoje.slice(0, 7);
  const u = await tx.unidade.findUnique({ where: { id: unidadeId } });
  if (!u) return null;

  // Despesas fixas e de manutenção dos últimos meses: as da unidade e a parte dela nas da conta
  // (sem unidade), divididas igualmente entre as unidades ativas.
  const meses = Array.from({ length: MESES_BASE_CUSTO_HORA + 1 }, (_, i) => mesAntes(hoje, i));
  const unidadesAtivas = Math.max(1, await tx.unidade.count({ where: { ativa: true } }));
  const despesas = await tx.despesa.findMany({
    where: {
      competencia: { in: meses.map((m) => dia(`${m}-01`)) },
      categoria: { grupo: { in: ['fixa', 'manutencao'] } },
      OR: [{ unidadeId: u.id }, { unidadeId: null }],
    },
    select: { valor: true, unidadeId: true, competencia: true },
  });
  const porMes = meses.map((m) =>
    Math.round(
      despesas
        .filter((d) => d.competencia.toISOString().slice(0, 7) === m)
        .reduce((s, d) => s + (d.unidadeId ? d.valor : d.valor / unidadesAtivas), 0),
    ),
  );
  // O mês corrente só entra se os anteriores não tiverem nada (conta nova).
  const anteriores = porMes.slice(1);
  const despesasPorMes = anteriores.some((v) => v > 0) ? anteriores : porMes.slice(0, 1);

  // Horas do mês: horário de cada profissional ativo nos dias em que a unidade abre.
  const [excecoes, profissionais] = await Promise.all([
    tx.calendarioUnidade.findMany({
      where: { unidadeId: u.id, data: { gte: dia(`${mes}-01`), lte: dia(`${mes}-31`) } },
    }),
    tx.profissional.findMany({
      where: { unidadeId: u.id, ativo: true, dataSaida: null },
      include: { horarios: true },
    }),
  ]);
  const dias = diasDeTrabalho(
    mes,
    u.diasTrabalho,
    excecoes.map((e) => ({ data: e.data.toISOString().slice(0, 10), trabalha: e.trabalha })),
  );
  const minutosMes = profissionais.reduce((s, p) => s + minutosDoProfissional(dias, p.horarios), 0);
  const regras = await Promise.all(
    profissionais.map((p) => regraComissaoVigente(tx, p.id, 'servico', hoje)),
  );
  return {
    unidadeId: u.id,
    custoHora: custoDaHora({ despesasPorMes, minutosMes }),
    comissao: comissaoTipica(regras.map((r) => r ?? null)),
  };
}

/** Serviços da unidade com o preço de tabela de hoje e quanto saíram em 3 meses. */
export async function servicosDaMentoria(
  tx: Tx,
  unidadeId: string,
  hoje: DataISO,
): Promise<ServicoParaMentoria[]> {
  const servicos = (
    await tx.servico.findMany({ where: { ativo: true }, orderBy: { nome: 'asc' } })
  ).filter((s) => disponivelNaUnidade(s, unidadeId));
  const desde = new Date(Date.now() - 90 * 86_400_000);
  const vendidos = await tx.itemComanda.groupBy({
    by: ['servicoId'],
    where: {
      servicoId: { in: servicos.map((s) => s.id) },
      comanda: { unidadeId, status: 'fechada', fechadaEm: { gte: desde } },
    },
    _sum: { quantidade: true },
  });
  const lista: ServicoParaMentoria[] = [];
  for (const s of servicos)
    lista.push({
      id: s.id,
      nome: s.nome,
      duracaoMin: s.duracaoMin,
      preco: (await precoServicoVigente(tx, s.id, unidadeId, hoje)) ?? null,
      produto: s.custoProduto,
      vendidos: vendidos.find((v) => v.servicoId === s.id)?._sum.quantidade ?? 0,
    });
  // Os mais vendidos primeiro: é onde o preço errado mais pesa.
  return lista.sort((a, b) => b.vendidos - a.vendidos || a.nome.localeCompare(b.nome));
}

/** Planos ativos do clube na unidade, com o uso real em 3 meses e o custo de cada serviço. */
export async function planosDaMentoria(
  tx: Tx,
  unidadeId: string,
  hoje: DataISO,
): Promise<PlanoParaSimular[]> {
  const desde = new Date(Date.now() - 90 * 86_400_000);
  const planos = await tx.itemClube.findMany({
    // O plano de acesso (check-in) não cobre serviço: fica fora da simulação do clube.
    where: { unidadeId, ativo: true, tipo: { not: 'acesso' } },
    orderBy: { nome: 'asc' },
    include: {
      servicos: {
        include: { servico: { select: { nome: true, duracaoMin: true, custoProduto: true } } },
      },
      _count: { select: { adesoes: { where: { status: 'ativa' } } } },
    },
  });
  const lista: PlanoParaSimular[] = [];
  for (const p of planos) {
    // Uso real: itens cobertos pelo plano nas comandas não canceladas dos últimos 3 meses.
    const usos = await tx.itemComanda.groupBy({
      by: ['servicoId'],
      where: {
        cobertoClube: true,
        adesao: { itemClubeId: p.id },
        comanda: { status: { not: 'cancelada' }, criadoEm: { gte: desde } },
      },
      _sum: { quantidade: true },
    });
    const servicos = [];
    for (const s of p.servicos)
      servicos.push({
        servicoId: s.servicoId,
        nome: s.servico.nome,
        preco: (await precoServicoVigente(tx, s.servicoId, unidadeId, hoje)) ?? 0,
        duracaoMin: s.servico.duracaoMin,
        produto: s.servico.custoProduto,
        comissaoValorFixo: s.comissaoValorFixo,
        usos: usos.find((x) => x.servicoId === s.servicoId)?._sum.quantidade ?? 0,
      });
    const total = servicos.reduce((soma, x) => soma + x.usos, 0);
    const ativos = p._count.adesoes;
    lista.push({
      id: p.id,
      nome: p.nome,
      // A simulação é por mês: o plano semanal ou quinzenal entra pelo que rende no mês.
      valor: valorPorMes(p.valor, lerCicloClube(p.ciclo)),
      ativos,
      usoMedioMes: ativos > 0 && total > 0 ? Math.round((total / 3 / ativos) * 10) / 10 : null,
      servicos,
    });
  }
  return lista;
}

/**
 * Despesas da unidade por categoria nos 3 meses fechados anteriores (do mais antigo ao mais
 * recente), para o alerta de despesa subindo.
 */
export async function despesasPorCategoria(
  tx: Tx,
  unidadeId: string,
  hoje: DataISO,
): Promise<{ categoria: string; valores: number[] }[]> {
  const meses = [3, 2, 1].map((n) => mesAntes(hoje, n));
  const lista = await tx.despesa.findMany({
    where: {
      unidadeId,
      competencia: { in: meses.map((m) => dia(`${m}-01`)) },
      categoria: { grupo: { in: ['fixa', 'variavel', 'manutencao'] } },
    },
    select: { valor: true, competencia: true, categoria: { select: { nome: true } } },
  });
  const porCategoria = new Map<string, number[]>();
  for (const d of lista) {
    const valores = porCategoria.get(d.categoria.nome) ?? [0, 0, 0];
    valores[meses.indexOf(d.competencia.toISOString().slice(0, 7))]! += d.valor;
    porCategoria.set(d.categoria.nome, valores);
  }
  return [...porCategoria].map(([categoria, valores]) => ({ categoria, valores }));
}
