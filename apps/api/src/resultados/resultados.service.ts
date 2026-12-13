import { Inject, Injectable } from '@nestjs/common';
import type { Transacao } from '@pente-fino/db';
import {
  calcularIndicadores,
  type ClubeNoPeriodo,
  dataLocal,
  diasDeTrabalho,
  lucratividadePorProduto,
  lucratividadePorServico,
  periodoAnterior,
  projetar,
  unidadesPermitidas,
  type ComandaFechada,
  type DespesaValor,
  type MetaDetalhe,
  type Papel,
  type Projecao,
  type RespostaIndicadores,
  calcularFluxoDeCaixa,
  mesesDoFluxo,
  type FluxoDeCaixa,
  type MesDoFluxo,
  analisarClientes,
  taxaDeFaltas,
  type DataISO,
  type SaudeDoNegocio,
  lerCicloClube,
  valorPorMes,
} from '@pente-fino/shared';
import { BancoService } from '../comum/banco.service.js';
import { clientesParaRecuperar } from '../clientes/recuperar.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { data, dataTexto, exigirUnidade } from '../comum/escopo.js';

export function somarDias(d: string, n: number): string {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const inicioDoDia = (d: string) => new Date(`${d}T00:00:00-03:00`);
const diasEntre = (de: string, ate: string) =>
  Math.round(
    (new Date(`${ate}T12:00:00Z`).getTime() - new Date(`${de}T12:00:00Z`).getTime()) / 86_400_000,
  ) + 1;
export const ultimoDiaDoMes = (mes: string) =>
  somarDias(`${somarDias(`${mes}-01`, 32).slice(0, 7)}-01`, -1);

/** Unidades do escopo: a pedida (conferida) ou todas as que o papel alcança. */
export function escopoUnidades(
  unidadeId: string | undefined,
  aceitos: Papel[],
): { filtro: Record<string, unknown>; incluiConta: boolean } {
  if (unidadeId) {
    exigirUnidade(unidadeId, aceitos);
    return { filtro: { unidadeId }, incluiConta: false };
  }
  const alcance = unidadesPermitidas(Contexto.usuario().papeis, aceitos);
  return alcance === 'todas'
    ? { filtro: {}, incluiConta: true }
    : { filtro: { unidadeId: { in: alcance } }, incluiConta: false };
}

type ComandaComItens = ComandaFechada & {
  id: string;
  unidadeId: string;
  profissionalId: string;
  fechadaEm: Date | null;
};

/** Os campos de `ItemFechado` (indicadores.ts). */
const CAMPOS_ITEM_FECHADO = {
  tipo: true,
  servicoId: true,
  produtoId: true,
  quantidade: true,
  precoUnitario: true,
  desconto: true,
  ehExtra: true,
  pesoAtendimento: true,
  custoUnitario: true,
  comissaoValor: true,
  cobertoClube: true,
  pacoteClienteId: true,
} as const;

@Injectable()
export class ResultadosService {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  /** Comandas fechadas no período (data do fechamento, em São Paulo). */
  async fechadas(
    tx: Transacao,
    de: string,
    ate: string,
    filtro: Record<string, unknown>,
  ): Promise<ComandaComItens[]> {
    const comandas = await tx.comanda.findMany({
      where: {
        ...filtro,
        status: 'fechada',
        fechadaEm: { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(ate, 1)) },
      },
      // Só o que o cálculo usa: menos dados do banco para a API nos meses grandes.
      select: {
        id: true,
        unidadeId: true,
        profissionalId: true,
        fechadaEm: true,
        itens: { select: CAMPOS_ITEM_FECHADO },
      },
    });
    return comandas;
  }

  /**
   * Mensalidades do clube recebidas no período (dia do pagamento), nas unidades do escopo. Entram
   * no faturamento (decisão do dono, 11/11/2026). Online: o que chega na conta da barbearia, já sem
   * as taxas, para bater com o extrato.
   */
  async clube(
    tx: Transacao,
    de: string,
    ate: string,
    filtro: Record<string, unknown>,
  ): Promise<ClubeNoPeriodo> {
    const pagos = await this.pagamentosClube(tx, de, ate, filtro);
    // Pacotes: só a soma (uma consulta leve; o detalhe por dia fica em pagamentosPacote).
    const pacotes = await tx.pacoteCliente.aggregate({
      where: {
        pagoEm: { gte: data(de), lte: data(ate) },
        ...(filtro.unidadeId ? { unidadeId: filtro.unidadeId as string | { in: string[] } } : {}),
      },
      _sum: { valorPago: true },
    });
    return {
      mensalidades: pagos.reduce((s, p) => s + p.valor, 0),
      pacotes: pacotes._sum.valorPago ?? 0,
    };
  }

  /**
   * Pacotes de sessões pagos no período (Fase 1d, igual ao clube): entram no dia do pagamento,
   * numa linha própria. Cancelar depois não tira o que já foi recebido.
   */
  async pagamentosPacote(
    tx: Transacao,
    de: string,
    ate: string,
    filtro: Record<string, unknown>,
  ): Promise<{ data: string; valor: number; unidadeId: string }[]> {
    const pagos = await tx.pacoteCliente.findMany({
      where: {
        pagoEm: { gte: data(de), lte: data(ate) },
        ...(filtro.unidadeId ? { unidadeId: filtro.unidadeId as string | { in: string[] } } : {}),
      },
      select: { valorPago: true, pagoEm: true, unidadeId: true },
      orderBy: { pagoEm: 'asc' },
    });
    return pagos.map((p) => ({
      data: dataTexto(p.pagoEm),
      valor: p.valorPago,
      unidadeId: p.unidadeId,
    }));
  }

  /** As mensalidades do período, uma por pagamento, com o dia (para o resumo dia a dia). */
  async pagamentosClube(
    tx: Transacao,
    de: string,
    ate: string,
    filtro: Record<string, unknown>,
  ): Promise<{ data: string; valor: number; unidadeId: string }[]> {
    const pagos = await tx.pagamentoClube.findMany({
      where: {
        pagoEm: { gte: data(de), lte: data(ate) },
        ...(filtro.unidadeId
          ? { adesao: { itemClube: { unidadeId: filtro.unidadeId as string | { in: string[] } } } }
          : {}),
      },
      select: {
        valor: true,
        repasse: true,
        pagoEm: true,
        adesao: { select: { itemClube: { select: { unidadeId: true } } } },
      },
      orderBy: { pagoEm: 'asc' },
    });
    return pagos.map((p) => ({
      data: dataTexto(p.pagoEm),
      valor: p.repasse ?? p.valor,
      unidadeId: p.adesao.itemClube.unidadeId,
    }));
  }

  /** Despesas cuja competência cai nos meses do período. Despesa da conta (sem unidade) só no escopo da rede. */
  async despesas(
    tx: Transacao,
    de: string,
    ate: string,
    filtro: Record<string, unknown>,
    incluiConta: boolean,
  ): Promise<DespesaValor[]> {
    const lista = await tx.despesa.findMany({
      where: {
        competencia: { gte: data(`${de.slice(0, 7)}-01`), lte: data(`${ate.slice(0, 7)}-01`) },
        ...(incluiConta ? {} : filtro),
      },
      include: { categoria: true },
    });
    return lista.map((d) => ({ grupo: d.categoria.grupo, valor: d.valor }));
  }

  async indicadores(
    unidadeId: string | undefined,
    de: string,
    ate: string,
  ): Promise<RespostaIndicadores> {
    if (diasEntre(de, ate) > 366)
      throw Erros.validacao([{ campo: 'ate', mensagem: 'Período de até um ano.' }]);
    const { filtro, incluiConta } = escopoUnidades(unidadeId, ['dono', 'gestor']);
    // Mesma base de comparação do sistema inteiro (mês corrente: os mesmos dias do anterior).
    const { de: antDe, ate: antAte } = periodoAnterior(de, ate, dataLocal(new Date()));
    return this.banco.daConta(async (tx) => {
      if (unidadeId && !(await tx.unidade.findUnique({ where: { id: unidadeId } })))
        throw Erros.naoEncontrado('Unidade não encontrada.');
      const atuais = await this.fechadas(tx, de, ate, filtro);
      const anteriores = await this.fechadas(tx, antDe, antAte, filtro);
      const despAtual = await this.despesas(tx, de, ate, filtro, incluiConta);
      const despAnterior = await this.despesas(tx, antDe, antAte, filtro, incluiConta);
      const atual = calcularIndicadores(atuais, despAtual, await this.clube(tx, de, ate, filtro));
      const hoje = dataLocal(new Date());
      const mesCorrente = de === `${hoje.slice(0, 7)}-01` && ate >= hoje;
      return {
        de,
        ate,
        atual,
        anterior: calcularIndicadores(
          anteriores,
          despAnterior,
          await this.clube(tx, antDe, antAte, filtro),
        ),
        projecao: mesCorrente
          ? await this.projecao(tx, hoje.slice(0, 7), hoje, filtro, atuais)
          : null,
      };
    });
  }

  /** Projeção somando unidade por unidade, cada uma com o próprio calendário. */
  async projecao(
    tx: Transacao,
    mes: string,
    hoje: string,
    filtro: Record<string, unknown>,
    fechadas: ComandaComItens[],
  ): Promise<Projecao> {
    const unidades = await tx.unidade.findMany({
      where: {
        ativa: true,
        ...(filtro.unidadeId ? { id: filtro.unidadeId as string | { in: string[] } } : {}),
      },
    });
    // Uma consulta de cada para todas as unidades (antes era uma por unidade: lento na rede).
    const ids = unidades.map((u) => u.id);
    const [excecoes, mensalidades, pacotes] = await Promise.all([
      tx.calendarioUnidade.findMany({
        where: {
          unidadeId: { in: ids },
          data: { gte: data(`${mes}-01`), lte: data(ultimoDiaDoMes(mes)) },
        },
      }),
      this.pagamentosClube(tx, `${mes}-01`, hoje, filtro),
      this.pagamentosPacote(tx, `${mes}-01`, hoje, filtro),
    ]);
    let projecao = 0;
    let diasDoMes = 0;
    let diasTrabalhados = 0;
    for (const u of unidades) {
      const dias = diasDeTrabalho(
        mes,
        u.diasTrabalho,
        excecoes
          .filter((e) => e.unidadeId === u.id)
          .map((e) => ({ data: dataTexto(e.data), trabalha: e.trabalha })),
      );
      const vendido = calcularIndicadores(fechadas.filter((c) => c.unidadeId === u.id)).faturamento;
      const p = projetar(vendido, dias, hoje);
      // Mensalidade do clube e pacote não seguem o ritmo das comandas: entram como vieram.
      const recebido = [...mensalidades, ...pacotes]
        .filter((m) => m.unidadeId === u.id)
        .reduce((soma, m) => soma + m.valor, 0);
      projecao += p.projecao + recebido;
      diasDoMes += p.diasDoMes;
      diasTrabalhados += p.diasTrabalhados;
    }
    return {
      projecao,
      diasDoMes,
      diasTrabalhados,
      fracaoDoMes: diasDoMes > 0 ? diasTrabalhados / diasDoMes : 0,
    };
  }

  async lucratividade(unidadeId: string | undefined, de: string, ate: string) {
    const { filtro } = escopoUnidades(unidadeId, ['dono', 'gestor']);
    return this.banco.daConta(async (tx) => {
      const fechadas = await this.fechadas(tx, de, ate, filtro);
      const lista = lucratividadePorServico(fechadas);
      const nomes = new Map(
        (await tx.servico.findMany({ where: { id: { in: lista.map((l) => l.servicoId) } } })).map(
          (s) => [s.id, s.nome],
        ),
      );
      // Produtos ativos entram para aparecer como "parado" quando não venderam.
      const ativos = await tx.produto.findMany({ where: { ativo: true }, select: { id: true } });
      const produtos = lucratividadePorProduto(
        fechadas,
        ativos.map((a) => a.id),
      );
      const nomesProduto = new Map(
        (
          await tx.produto.findMany({ where: { id: { in: produtos.map((l) => l.produtoId) } } })
        ).map((p) => [p.id, p.nome]),
      );
      return {
        servicos: lista.map((l) => ({ ...l, nome: nomes.get(l.servicoId) ?? 'Serviço' })),
        produtos: produtos.map((l) => ({ ...l, nome: nomesProduto.get(l.produtoId) ?? 'Produto' })),
      };
    });
  }

  /** Metas do mês com o atual calculado das comandas fechadas. */
  async metas(tx: Transacao, mes: string, filtro: Record<string, unknown>): Promise<MetaDetalhe[]> {
    const metas = await tx.meta.findMany({
      where: { ...filtro, mes: data(`${mes}-01`) },
      include: { servico: true },
    });
    if (metas.length === 0) return [];
    const fim = ultimoDiaDoMes(mes);
    const fechadas = await this.fechadas(tx, `${mes}-01`, fim, filtro);
    const hoje = dataLocal(new Date());
    const r: MetaDetalhe[] = [];
    for (const m of metas) {
      const daUnidade = fechadas.filter((c) => c.unidadeId === m.unidadeId);
      const atual =
        m.tipo === 'faturamento'
          ? calcularIndicadores(
              daUnidade,
              [],
              await this.clube(tx, `${mes}-01`, fim, { unidadeId: m.unidadeId }),
            ).faturamento
          : daUnidade
              .flatMap((c) => c.itens)
              .filter((i) => i.servicoId === m.servicoId)
              .reduce((s, i) => s + i.quantidade, 0);
      const unidade = await tx.unidade.findUniqueOrThrow({ where: { id: m.unidadeId } });
      const excecoes = await tx.calendarioUnidade.findMany({
        where: { unidadeId: m.unidadeId, data: { gte: data(`${mes}-01`), lte: data(fim) } },
      });
      const dias = diasDeTrabalho(
        mes,
        unidade.diasTrabalho,
        excecoes.map((e) => ({ data: dataTexto(e.data), trabalha: e.trabalha })),
      );
      r.push({
        id: m.id,
        unidadeId: m.unidadeId,
        mes,
        tipo: m.tipo,
        servicoId: m.servicoId,
        servico: m.servico?.nome ?? null,
        objetivo: m.objetivo,
        atual,
        fracaoDoMes: projetar(0, dias, hoje < `${mes}-01` ? `${mes}-00` : hoje).fracaoDoMes,
      });
    }
    return r;
  }

  /**
   * Fluxo de caixa dos próximos 3 meses (Fase 2, I6). Base: os 3 meses fechados anteriores
   * (faturamento médio, proporção da comissão e custo fixo médio) e a projeção do mês atual.
   */
  async fluxoDeCaixa(
    unidadeId: string | undefined,
  ): Promise<FluxoDeCaixa & { faturamentoMedio: number; taxaComissao: number; mesesBase: number }> {
    const { filtro, incluiConta } = escopoUnidades(unidadeId, ['dono', 'gestor']);
    const hoje = dataLocal(new Date());
    const mesAtual = hoje.slice(0, 7);
    const meses = mesesDoFluxo(hoje);
    const anteriores = [1, 2, 3].map((n) =>
      somarDias(`${mesAtual}-01`, -1 - 31 * (n - 1)).slice(0, 7),
    );
    return this.banco.daConta(async (tx) => {
      if (unidadeId && !(await tx.unidade.findUnique({ where: { id: unidadeId } })))
        throw Erros.naoEncontrado('Unidade não encontrada.');
      // Os meses fechados anteriores: faturamento, comissões e custo fixo de cada um.
      const base: { faturamento: number; comissoes: number; fixo: number }[] = [];
      for (const m of [...new Set(anteriores)]) {
        const de = `${m}-01`;
        const ate = ultimoDiaDoMes(m);
        const ind = calcularIndicadores(
          await this.fechadas(tx, de, ate, filtro),
          await this.despesas(tx, de, ate, filtro, incluiConta),
          await this.clube(tx, de, ate, filtro),
        );
        base.push({
          faturamento: ind.faturamento,
          comissoes: ind.comissoes,
          fixo: ind.despesasPorGrupo.fixa + ind.despesasPorGrupo.manutencao,
        });
      }
      const comMovimento = base.filter((b) => b.faturamento > 0);
      const soma = (k: 'faturamento' | 'comissoes' | 'fixo', l = base) =>
        l.reduce((t, b) => t + b[k], 0);
      const faturamentoMedio = comMovimento.length
        ? Math.round(soma('faturamento', comMovimento) / comMovimento.length)
        : 0;
      const taxaComissao =
        soma('faturamento', comMovimento) > 0
          ? soma('comissoes', comMovimento) / soma('faturamento', comMovimento)
          : 0;
      const comFixo = base.filter((b) => b.fixo > 0);
      const custoFixoMes = comFixo.length ? soma('fixo', comFixo) / comFixo.length : 0;

      const atuais = await this.fechadas(tx, `${mesAtual}-01`, hoje, filtro);
      const projecao = (await this.projecao(tx, mesAtual, hoje, filtro, atuais)).projecao;

      // O que se repete: as fixas com "repetir" do mês atual e os salários da equipe.
      const escopoDespesa = incluiConta ? {} : filtro;
      const repetidasHoje = await tx.despesa.aggregate({
        where: { competencia: data(`${mesAtual}-01`), repetir: true, ...escopoDespesa },
        _sum: { valor: true },
      });
      const salarios = await tx.profissional.aggregate({
        where: { ...filtro, ativo: true, dataSaida: null, custoFixoMensal: { gt: 0 } },
        _sum: { custoFixoMensal: true },
      });
      const linhas: MesDoFluxo[] = [];
      for (const m of meses) {
        const doMes = await tx.despesa.findMany({
          where: { competencia: data(`${m}-01`), ...escopoDespesa },
          select: { valor: true, origemId: true, profissionalId: true },
        });
        const lancadas = doMes.reduce((t, d) => t + d.valor, 0);
        // No mês atual tudo já foi lançado; nos seguintes, o que ainda não veio entra previsto.
        const copias = doMes.filter((d) => d.origemId).reduce((t, d) => t + d.valor, 0);
        const salariosLancados = doMes
          .filter((d) => d.profissionalId)
          .reduce((t, d) => t + d.valor, 0);
        const previstas =
          m === mesAtual
            ? 0
            : Math.max(0, (repetidasHoje._sum.valor ?? 0) - copias) +
              Math.max(0, (salarios._sum.custoFixoMensal ?? 0) - salariosLancados);
        linhas.push({ mes: m, despesasLancadas: lancadas, despesasPrevistas: previstas });
      }
      return {
        ...calcularFluxoDeCaixa({
          meses: linhas,
          projecaoMesAtual: projecao,
          faturamentoMedio,
          taxaComissao,
          custoFixoMes,
        }),
        faturamentoMedio,
        taxaComissao: Math.round(taxaComissao * 1000) / 1000,
        mesesBase: comMovimento.length,
      };
    });
  }

  /**
   * Saúde dos clientes no período (Fase 2, I8): retorno, faltas, quem está para sumir e o clube.
   * O retorno usa `analisarClientes` (a conta do desempenho por profissional) na unidade toda.
   */
  async saudeDosClientes(
    unidadeId: string | undefined,
    de: string,
    ate: string,
  ): Promise<SaudeDoNegocio> {
    if (diasEntre(de, ate) > 366)
      throw Erros.validacao([{ campo: 'ate', mensagem: 'Período de até um ano.' }]);
    const { filtro } = escopoUnidades(unidadeId, ['dono', 'gestor']);
    const hoje = dataLocal(new Date());
    const fim = ate > hoje ? ate : hoje;
    return this.banco.daConta(async (tx) => {
      if (unidadeId && !(await tx.unidade.findUnique({ where: { id: unidadeId } })))
        throw Erros.naoEncontrado('Unidade não encontrada.');
      // Um ano de histórico: o costume de voltar de cada cliente sai das visitas dele.
      const visitas = await tx.comanda.findMany({
        where: {
          ...filtro,
          status: 'fechada',
          clienteId: { not: null },
          fechadaEm: { gte: inicioDoDia(somarDias(fim, -365)), lt: inicioDoDia(somarDias(fim, 1)) },
        },
        select: { clienteId: true, fechadaEm: true },
      });
      const analise = analisarClientes(
        visitas.map((v) => ({ clienteId: v.clienteId!, data: dataLocal(v.fechadaEm!) as DataISO })),
        { de: de as DataISO, ate: ate as DataISO, hoje: hoje as DataISO },
      );
      const agendamentos = await tx.agendamento.findMany({
        where: {
          ...filtro,
          inicio: { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(ate, 1)) },
        },
        select: { status: true },
      });
      const recuperar = await clientesParaRecuperar(tx, filtro, new Date());
      const planoDoEscopo = filtro.unidadeId ? { itemClube: { unidadeId: filtro.unidadeId } } : {};
      const periodo = { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(ate, 1)) };
      const [ativas, novos, cancelamentos] = await Promise.all([
        tx.adesaoClube.findMany({
          where: { status: 'ativa', ...planoDoEscopo },
          select: { itemClube: { select: { valor: true, ciclo: true } } },
        }),
        tx.adesaoClube.count({ where: { criadoEm: periodo, ...planoDoEscopo } }),
        tx.adesaoClube.count({ where: { canceladaEm: periodo, ...planoDoEscopo } }),
      ]);
      const r = analise.resumo;
      return {
        retorno: {
          atendidos: r.atendidos,
          novos: r.novos,
          voltaramNoPrazo: r.voltaramNoPrazo,
          taxa: r.taxaRetorno,
        },
        faltas: taxaDeFaltas(agendamentos.map((a) => a.status)),
        emRisco: recuperar.filter((c) => c.motivos.includes('sumiu')).length,
        clube: {
          ativos: ativas.length,
          novos,
          cancelamentos,
          recorrenteMes: ativas.reduce(
            (t, a) => t + valorPorMes(a.itemClube.valor, lerCicloClube(a.itemClube.ciclo)),
            0,
          ),
        },
      };
    });
  }
}
