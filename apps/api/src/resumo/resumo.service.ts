import { Inject, Injectable } from '@nestjs/common';
import { calcularLivres, type Transacao } from '@pente-fino/db';
import {
  calcularIndicadores,
  contarDia,
  dataLocal,
  diasDeTrabalho,
  fazAniversario,
  instanteLocal,
  resumoDaAgenda,
  ultimoDiaDe,
  type ResumoDaAgenda,
  proximoAtendimento,
  resumoPorDia,
  situacaoNoDia,
  statusEfetivo,
  type ItemDoDia,
  type Ocupacao,
  type ResumoDoDia,
  type ResumoDoMes,
  type SaudeDaConta,
  type StatusComanda,
  type NegocioNoResumo,
  VAGA_MIN,
  vagasNosInicios,
} from '@pente-fino/shared';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { Contexto } from '../comum/contexto.js';
import { data, dataTexto, exigirUnidade, filtroUnidade, GESTAO } from '../comum/escopo.js';
import { DesempenhoService } from '../desempenho/desempenho.service.js';
import {
  escopoUnidades,
  ResultadosService,
  somarDias,
  ultimoDiaDoMes,
} from '../resultados/resultados.service.js';

const inicioDoDia = (d: string) => new Date(`${d}T00:00:00-03:00`);
const doDia = (d: string) => ({ gte: inicioDoDia(d), lt: inicioDoDia(somarDias(d, 1)) });
const somar = (xs: readonly Ocupacao[]): Ocupacao => {
  const disponivelMin = xs.reduce((s, o) => s + o.disponivelMin, 0);
  const agendadoMin = xs.reduce((s, o) => s + o.agendadoMin, 0);
  return { disponivelMin, agendadoMin, fracao: disponivelMin ? agendadoMin / disponivelMin : 0 };
};

@Injectable()
export class ResumoService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(DesempenhoService) private readonly desempenho: DesempenhoService,
    @Inject(ResultadosService) private readonly resultados: ResultadosService,
  ) {}

  /**
   * Os negócios do mesmo login lado a lado (só onde a pessoa é dona): cada um lido dentro da
   * própria conta, com o RLS de sempre. Com um negócio só, a lista vem vazia (o Início não mostra).
   */
  async negocios(): Promise<NegocioNoResumo[]> {
    const quem = Contexto.usuario();
    const { email } = await this.banco.daConta((tx) =>
      tx.usuario.findUniqueOrThrow({ where: { id: quem.id }, select: { email: true } }),
    );
    const usuarios = await this.banco.semConta({ loginEmail: email }, (tx) =>
      tx.usuario.findMany({
        where: { email, ativo: true },
        include: { conta: { select: { id: true, nome: true, licenca: true, status: true } } },
        orderBy: { criadoEm: 'asc' },
      }),
    );
    const ativos = usuarios.filter(
      (u) => u.conta.status !== 'suspensa' && u.conta.status !== 'cancelada',
    );
    if (ativos.length < 2) return [];
    const hoje = dataLocal(new Date());
    const mes = hoje.slice(0, 7);
    const de = `${mes}-01`;
    const periodo = { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(hoje, 1)) };
    const negocios: NegocioNoResumo[] = [];
    for (const u of ativos) {
      const linha = await this.banco.naConta(u.contaId, async (tx) => {
        const dono = await tx.papelUsuario.findFirst({
          where: { usuarioId: u.id, papel: 'dono' },
          select: { id: true },
        });
        if (!dono) return null;
        const agendamentosHoje = await tx.agendamento.count({
          where: {
            inicio: { gte: inicioDoDia(hoje), lt: inicioDoDia(somarDias(hoje, 1)) },
            status: { in: ['agendado', 'confirmado'] },
          },
        });
        let faturamentoMes: number | null = null;
        if (u.conta.licenca !== 'atendimento') {
          const fechadas = await tx.comanda.findMany({
            where: { status: 'fechada', fechadaEm: periodo },
            include: { itens: true },
          });
          faturamentoMes = calcularIndicadores(
            fechadas,
            [],
            await this.resultados.clube(tx, de, hoje, {}),
          ).faturamento;
        }
        return {
          contaId: u.contaId,
          nome: u.conta.nome,
          licenca: u.conta.licenca,
          atual: u.contaId === quem.contaId,
          faturamentoMes,
          agendamentosHoje,
        };
      });
      if (linha) negocios.push(linha);
    }
    return negocios.length > 1 ? negocios : [];
  }

  /** Filtro de unidade e, se pedido, de um profissional (conferido contra o escopo). */
  private async escopo(tx: Transacao, unidadeId?: string, profissionalId?: string) {
    const { filtro } = escopoUnidades(unidadeId, GESTAO);
    if (!profissionalId) return { filtro, unidadeDoProfissional: null as string | null };
    const p = await tx.profissional.findUnique({ where: { id: profissionalId } });
    if (!p) throw Erros.naoEncontrado('Profissional não encontrado.');
    exigirUnidade(p.unidadeId, GESTAO);
    if (unidadeId && p.unidadeId !== unidadeId)
      throw Erros.validacao([
        { campo: 'profissionalId', mensagem: 'Este profissional é de outra unidade.' },
      ]);
    return { filtro: { ...filtro, id: profissionalId }, unidadeDoProfissional: p.unidadeId };
  }

  async dia(dia: string, unidadeId?: string, profissionalId?: string): Promise<ResumoDoDia> {
    return this.banco.daConta(async (tx) => {
      const { filtro } = await this.escopo(tx, unidadeId, profissionalId);
      const todos = await tx.profissional.findMany({
        where: filtro,
        include: { usuario: { select: { nome: true } }, horarios: true },
        orderBy: { usuario: { nome: 'asc' } },
      });
      const ids = todos.map((p) => p.id);
      const periodo = doDia(dia);
      const incluir = {
        cliente: { select: { id: true, nome: true, aniversario: true } },
        itens: {
          include: { servico: { select: { nome: true } }, produto: { select: { nome: true } } },
        },
      } as const;
      const agendamentos = await tx.agendamento.findMany({
        where: { profissionalId: { in: ids }, inicio: periodo },
        include: {
          comanda: { include: incluir },
          cliente: { select: { id: true, nome: true, aniversario: true } },
        },
        orderBy: { inicio: 'asc' },
      });
      const avulsas = await tx.comanda.findMany({
        where: { profissionalId: { in: ids }, agendamentoId: null, criadoEm: periodo },
        include: incluir,
      });
      const fechadas = await tx.comanda.findMany({
        where: { profissionalId: { in: ids }, status: 'fechada', fechadaEm: periodo },
        include: { itens: true },
      });
      const clienteIds = [
        ...new Set(
          [...agendamentos.map((a) => a.clienteId), ...avulsas.map((c) => c.clienteId)].filter(
            (x): x is string => !!x,
          ),
        ),
      ];
      const jaVieram = new Set(
        (
          await tx.comanda.findMany({
            where: {
              clienteId: { in: clienteIds },
              status: 'fechada',
              fechadaEm: { lt: periodo.gte },
            },
            select: { clienteId: true },
            distinct: ['clienteId'],
          })
        ).map((c) => c.clienteId),
      );

      const agora = new Date();
      const nomeItens = (
        itens: {
          tipo: string;
          servico: { nome: string } | null;
          produto: { nome: string } | null;
          descricao: string | null;
        }[],
      ) =>
        itens
          .filter((i) => i.tipo !== 'nao_operacional')
          .map((i) => i.servico?.nome ?? i.produto?.nome ?? i.descricao ?? 'Item');
      const cliente = (c: { id: string; nome: string; aniversario: Date | null } | null) => ({
        cliente: c?.nome ?? null,
        clienteId: c?.id ?? null,
        primeiraVez: !!c && !jaVieram.has(c.id),
        aniversario: !!c && fazAniversario(c.aniversario ? dataTexto(c.aniversario) : null, dia),
      });
      const itens: (ItemDoDia & { _inicio: Date; _fim: Date })[] = [
        ...agendamentos.map((a) => {
          const status = statusEfetivo(
            (a.comanda?.status ?? 'prevista') as StatusComanda,
            a.fim,
            agora,
          );
          return {
            agendamentoId: a.id,
            comandaId: a.comanda?.id ?? null,
            profissionalId: a.profissionalId,
            inicio: a.inicio.toISOString(),
            fim: a.fim.toISOString(),
            ...cliente(a.cliente),
            servicos: a.comanda ? nomeItens(a.comanda.itens) : [],
            valor: a.comanda?.totalLiquido ?? 0,
            situacao: situacaoNoDia(status, a.status),
            status,
            pendente: status === 'pendente',
            origem: a.origem,
            observacao: a.observacao,
            _inicio: a.inicio,
            _fim: a.fim,
          };
        }),
        ...avulsas.map((c) => {
          const inicio = c.iniciadaEm ?? c.criadoEm;
          const fim = c.confirmadaEm ?? c.fechadaEm ?? new Date(inicio.getTime() + 30 * 60_000);
          const status = statusEfetivo(c.status as StatusComanda, null, agora);
          return {
            agendamentoId: null,
            comandaId: c.id,
            profissionalId: c.profissionalId,
            inicio: inicio.toISOString(),
            fim: fim.toISOString(),
            ...cliente(c.cliente),
            servicos: nomeItens(c.itens),
            valor: c.totalLiquido,
            situacao: situacaoNoDia(status),
            status,
            pendente: status === 'pendente',
            origem: 'sem_agendamento',
            observacao: null,
            _inicio: inicio,
            _fim: fim,
          };
        }),
      ].sort((a, b) => a._inicio.getTime() - b._inicio.getTime());

      const ocupacoes = await this.desempenho.ocupacoes(tx, todos, dia, dia, false);
      const limpar = ({ _inicio, _fim, ...i }: (typeof itens)[number]): ItemDoDia => i;
      const entrada = (i: (typeof itens)[number]) => ({ ...i, inicio: i._inicio, fim: i._fim });

      const profissionais = todos
        .map((p) => {
          const meus = itens.filter((i) => i.profissionalId === p.id);
          const ind = calcularIndicadores(fechadas.filter((c) => c.profissionalId === p.id));
          const proximo = proximoAtendimento(meus.map(entrada), agora);
          return {
            profissionalId: p.id,
            nome: p.usuario.nome,
            unidadeId: p.unidadeId,
            contagem: contarDia(meus.map(entrada)),
            faturamento: ind.faturamento,
            comissao: ind.comissoes,
            clientes: ind.clientes,
            ocupacao: ocupacoes.get(p.id) ?? { disponivelMin: 0, agendadoMin: 0, fracao: 0 },
            proximo: proximo
              ? limpar(
                  meus.find(
                    (m) =>
                      m.agendamentoId === proximo.agendamentoId &&
                      m.comandaId === proximo.comandaId,
                  )!,
                )
              : null,
            itens: meus.map(limpar),
            ativo: p.ativo,
          };
        })
        .filter((p) => p.ativo || p.itens.length > 0 || p.clientes > 0)
        .map(({ ativo: _ativo, ...p }) => p);

      // A mensalidade do clube paga hoje entra no faturamento do dia (não é de um barbeiro só).
      const ind = calcularIndicadores(
        fechadas,
        [],
        profissionalId ? null : await this.resultados.clube(tx, dia, dia, filtro),
      );
      const visiveis = itens.filter((i) => i.situacao !== 'cancelada');
      // O que pede ação hoje (auditoria de 06/12/2026): horários ainda sem a confirmação do
      // cliente, vagas livres daqui em diante e quem espera por elas.
      const ehHoje = dia === dataLocal(agora);
      let vagasAbertas: number | null = null;
      let naEspera = 0;
      if (ehHoje) {
        vagasAbertas = 0;
        for (const p of todos.filter((x) => x.ativo))
          for (const l of await calcularLivres(tx, p.unidadeId, dia, VAGA_MIN, p.id, agora))
            vagasAbertas += vagasNosInicios(l.inicios);
        naEspera = await tx.listaEspera.count({
          where: {
            unidadeId: { in: [...new Set(todos.map((p) => p.unidadeId))] },
            dia: data(dia),
            status: 'aguardando',
            ...(profissionalId ? { OR: [{ profissionalId }, { profissionalId: null }] } : {}),
          },
        });
      }
      return {
        data: dia,
        totais: {
          ...contarDia(itens.map(entrada)),
          faturamento: ind.faturamento,
          comissao: ind.comissoes,
          clientes: ind.clientes,
          ticketMedio: ind.ticketMedio,
          ocupacao: somar(profissionais.map((p) => p.ocupacao)),
          primeiraVez: visiveis.filter((i) => i.primeiraVez).length,
          aniversariantes: visiveis.filter((i) => i.aniversario).length,
          aConfirmar: ehHoje
            ? agendamentos.filter((a) => a.status === 'agendado' && a.inicio > agora).length
            : 0,
          vagasAbertas,
          naEspera,
        },
        profissionais,
      };
    });
  }

  async mes(mes: string, unidadeId?: string, profissionalId?: string): Promise<ResumoDoMes> {
    return this.banco.daConta(async (tx) => {
      const { filtro, unidadeDoProfissional } = await this.escopo(tx, unidadeId, profissionalId);
      const de = `${mes}-01`;
      const ate = ultimoDiaDoMes(mes);
      const periodo = { gte: inicioDoDia(de), lt: inicioDoDia(somarDias(ate, 1)) };
      // Escopo das unidades: a pedida, as do gestor ou todas (dono).
      const unidadesDoEscopo = (filtro as { unidadeId?: string | { in: string[] } }).unidadeId;
      const filtroComanda: { profissionalId?: string; unidadeId?: string | { in: string[] } } =
        profissionalId
          ? { profissionalId }
          : unidadesDoEscopo
            ? { unidadeId: unidadesDoEscopo }
            : {};
      const fechadas = await tx.comanda.findMany({
        where: { ...filtroComanda, status: 'fechada', fechadaEm: periodo },
        include: { itens: true },
      });
      const agendamentos = await tx.agendamento.findMany({
        where: { ...filtroComanda, inicio: periodo },
        select: { inicio: true, status: true },
      });
      const unidadeAlvo = unidadeDoProfissional ?? unidadeId;
      const unidades = await tx.unidade.findMany({
        where: unidadeAlvo
          ? { id: unidadeAlvo }
          : { ativa: true, ...(unidadesDoEscopo ? { id: unidadesDoEscopo } : {}) },
      });
      const excecoes = await tx.calendarioUnidade.findMany({
        where: {
          unidadeId: { in: unidades.map((u) => u.id) },
          data: { gte: data(de), lte: data(ate) },
        },
      });
      // Com várias unidades, o dia conta como de trabalho se alguma abriu.
      const trabalho = new Set(
        unidades.flatMap((u) =>
          diasDeTrabalho(
            mes,
            u.diasTrabalho,
            excecoes
              .filter((e) => e.unidadeId === u.id)
              .map((e) => ({ data: dataTexto(e.data), trabalha: e.trabalha })),
          ),
        ),
      );
      const dias: string[] = [];
      for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
      // Clube e pacotes entram no dia em que são pagos (o desempenho do barbeiro não leva).
      const mensalidades = profissionalId
        ? []
        : await this.resultados.pagamentosClube(tx, de, ate, filtroComanda);
      const pacotes = profissionalId
        ? []
        : await this.resultados.pagamentosPacote(tx, de, ate, filtroComanda);
      const linhas = resumoPorDia(
        dias,
        [...trabalho],
        fechadas.map((c) => ({ data: dataLocal(c.fechadaEm!), comanda: c })),
        agendamentos.map((a) => ({ data: dataLocal(a.inicio), status: a.status })),
        [...mensalidades, ...pacotes],
      );
      const total = calcularIndicadores(fechadas, [], {
        mensalidades: mensalidades.reduce((s, m) => s + m.valor, 0),
        pacotes: pacotes.reduce((s, m) => s + m.valor, 0),
      });
      const hoje = dataLocal(new Date());
      return {
        mes,
        dias: linhas,
        totais: {
          agendados: linhas.reduce((s, l) => s + l.agendados, 0),
          faltas: linhas.reduce((s, l) => s + l.faltas, 0),
          cancelados: linhas.reduce((s, l) => s + l.cancelados, 0),
          clientes: total.clientes,
          atendimentos: total.atendimentos,
          faturamento: total.faturamento,
          ticketMedio: total.ticketMedio,
          comissao: total.comissoes,
          diasTrabalhados: linhas.filter((l) => l.trabalha && l.data <= hoje).length,
        },
      };
    });
  }

  /**
   * Saúde da conta no Início (seção 7): o caixa mais recente de um dia anterior que ficou aberto
   * e as comandas de dias anteriores que não foram fechadas nem canceladas.
   */
  async saude(unidadeId?: string): Promise<SaudeDaConta> {
    if (unidadeId) exigirUnidade(unidadeId, GESTAO);
    const hoje = dataLocal(new Date());
    const inicioDeHoje = instanteLocal(hoje, 0);
    return this.banco.daConta(async (tx) => {
      const filtro = unidadeId ? { unidadeId } : filtroUnidade(GESTAO);
      const caixa = await tx.caixaDia.findFirst({
        where: { ...filtro, fechadoEm: null, data: { lt: data(hoje) } },
        orderBy: { data: 'desc' },
        include: { unidade: { select: { nome: true } } },
      });
      const comandasParadas = await tx.comanda.count({
        where: {
          ...filtro,
          OR: [
            {
              status: { in: ['em_atendimento', 'confirmada', 'pendente', 'reaberta'] },
              criadoEm: { lt: inicioDeHoje },
            },
            // Horário de dia anterior que ninguém atendeu nem marcou como falta.
            { status: 'prevista', agendamento: { inicio: { lt: inicioDeHoje } } },
          ],
        },
      });
      return {
        caixaAnterior: caixa ? { data: dataTexto(caixa.data), unidade: caixa.unidade.nome } : null,
        comandasParadas,
      };
    });
  }

  /**
   * Plano Agenda: os números da agenda do mês para o Início, no lugar do faturamento (marcados,
   * atendidos, faltas, cancelados, clientes novos e marcados pelo próprio cliente).
   */
  async agenda(mes: string, unidadeId?: string): Promise<ResumoDaAgenda> {
    if (unidadeId) exigirUnidade(unidadeId, GESTAO);
    const de = instanteLocal(`${mes}-01`, 0);
    const ate = instanteLocal(ultimoDiaDe(mes), 24 * 60);
    return this.banco.daConta(async (tx) => {
      const filtro = unidadeId ? { unidadeId } : filtroUnidade(GESTAO);
      const horarios = await tx.agendamento.findMany({
        where: { ...filtro, inicio: { gte: de, lt: ate } },
        select: {
          status: true,
          inicio: true,
          origem: true,
          cliente: { select: { criadoEm: true } },
        },
      });
      return resumoDaAgenda(
        horarios.map((h) => ({
          status: h.status,
          inicio: h.inicio.toISOString(),
          origem: h.origem,
          clienteNovo: !!h.cliente && h.cliente.criadoEm >= de,
        })),
        new Date(),
      );
    });
  }
}
