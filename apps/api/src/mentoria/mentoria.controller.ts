// Mentoria financeira (Fase 3, F1 e F2). Junta os dados da unidade; as contas ficam no shared
// (mentoria.ts), e a tela recalcula na hora quando o dono muda a margem alvo.
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { precoServicoVigente, regraComissaoVigente, type Transacao } from '@pente-fino/db';
import {
  comissaoTipica,
  custoDaHora,
  dataLocal,
  diasDeTrabalho,
  disponivelNaUnidade,
  MESES_BASE_CUSTO_HORA,
  minutosDoProfissional,
  type DataISO,
  type DadosMentoriaClube,
  type DadosMentoriaPrecos,
  type PlanoParaSimular,
} from '@pente-fino/shared';
import { z } from 'zod';
import { ExigeRecurso, Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { data, exigirUnidade } from '../comum/escopo.js';
import { Consulta } from '../comum/validacao.js';

const GESTAO = ['dono', 'gestor'] as const;
const consulta = z.object({ unidadeId: z.uuid() });

/** AAAA-MM de n meses antes do mês de `dia`. */
function mesAntes(dia: string, n: number): string {
  const d = new Date(`${dia.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

@ApiTags('Mentoria financeira')
@ApiBearerAuth()
@ExigeRecurso('operacao')
@Controller('mentoria')
export class MentoriaController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  /** Custo da hora e comissão típica da unidade (base de todas as perguntas da mentoria). */
  private async base(tx: Transacao, unidadeId: string, hoje: DataISO) {
    const mes = hoje.slice(0, 7);
    const u = await tx.unidade.findUnique({ where: { id: unidadeId } });
    if (!u) throw Erros.naoEncontrado('Unidade não encontrada.');

    // Despesas fixas e de manutenção dos últimos meses: as da unidade e a parte dela nas da
    // conta (sem unidade), divididas igualmente entre as unidades ativas.
    const meses = Array.from({ length: MESES_BASE_CUSTO_HORA + 1 }, (_, i) => mesAntes(hoje, i));
    const unidadesAtivas = Math.max(1, await tx.unidade.count({ where: { ativa: true } }));
    const despesas = await tx.despesa.findMany({
      where: {
        competencia: { in: meses.map((m) => data(`${m}-01`)) },
        categoria: { grupo: { in: ['fixa', 'manutencao'] } },
        OR: [{ unidadeId: u.id }, { unidadeId: null }],
      },
      select: { valor: true, unidadeId: true, competencia: true },
    });
    // O mês corrente só entra se os anteriores não tiverem nada (conta nova).
    const porMes = meses.map((m) =>
      Math.round(
        despesas
          .filter((d) => d.competencia.toISOString().slice(0, 7) === m)
          .reduce((s, d) => s + (d.unidadeId ? d.valor : d.valor / unidadesAtivas), 0),
      ),
    );
    const anteriores = porMes.slice(1);
    const despesasPorMes = anteriores.some((v) => v > 0) ? anteriores : porMes.slice(0, 1);

    // Horas do mês: horário de cada profissional ativo nos dias em que a unidade abre.
    const [excecoes, profissionais] = await Promise.all([
      tx.calendarioUnidade.findMany({
        where: { unidadeId: u.id, data: { gte: data(`${mes}-01`), lte: data(`${mes}-31`) } },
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
    const minutosMes = profissionais.reduce(
      (s, p) => s + minutosDoProfissional(dias, p.horarios),
      0,
    );

    const regras = await Promise.all(
      profissionais.map((p) => regraComissaoVigente(tx, p.id, 'servico', hoje)),
    );
    return {
      u,
      custoHora: custoDaHora({ despesasPorMes, minutosMes }),
      comissao: comissaoTipica(regras.map((r) => r ?? null)),
    };
  }

  @Get('precos')
  @Papeis(...GESTAO)
  @ApiOperation({
    summary: 'Quanto cobrar: custo da hora, comissão típica e os serviços da unidade',
  })
  precos(@Consulta(consulta) q: z.infer<typeof consulta>): Promise<DadosMentoriaPrecos> {
    exigirUnidade(q.unidadeId, [...GESTAO]);
    const hoje = dataLocal(new Date()) as DataISO;
    return this.banco.daConta(async (tx) => {
      const { u, custoHora, comissao } = await this.base(tx, q.unidadeId, hoje);
      // Serviços da unidade, com o preço de tabela de hoje e quanto saíram em 3 meses.
      const servicos = (
        await tx.servico.findMany({ where: { ativo: true }, orderBy: { nome: 'asc' } })
      ).filter((s) => disponivelNaUnidade(s, u.id));
      const desde = new Date(Date.now() - 90 * 86_400_000);
      const vendidos = await tx.itemComanda.groupBy({
        by: ['servicoId'],
        where: {
          servicoId: { in: servicos.map((s) => s.id) },
          comanda: { unidadeId: u.id, status: 'fechada', fechadaEm: { gte: desde } },
        },
        _sum: { quantidade: true },
      });
      const lista = [];
      for (const s of servicos)
        lista.push({
          id: s.id,
          nome: s.nome,
          duracaoMin: s.duracaoMin,
          preco: (await precoServicoVigente(tx, s.id, u.id, hoje)) ?? null,
          produto: s.custoProduto,
          vendidos: vendidos.find((v) => v.servicoId === s.id)?._sum.quantidade ?? 0,
        });

      return {
        unidadeId: u.id,
        custoHora,
        comissao,
        // Os mais vendidos primeiro: é onde o preço errado mais pesa.
        servicos: lista.sort((a, b) => b.vendidos - a.vendidos || a.nome.localeCompare(b.nome)),
      };
    });
  }

  @Get('clube')
  @Papeis(...GESTAO)
  @ApiOperation({
    summary: 'Meu clube dá lucro: planos da unidade com o uso real e o custo dos atendimentos',
  })
  clube(@Consulta(consulta) q: z.infer<typeof consulta>): Promise<DadosMentoriaClube> {
    exigirUnidade(q.unidadeId, [...GESTAO]);
    const hoje = dataLocal(new Date()) as DataISO;
    return this.banco.daConta(async (tx) => {
      const { u, custoHora, comissao } = await this.base(tx, q.unidadeId, hoje);
      const desde = new Date(Date.now() - 90 * 86_400_000);
      const planos = await tx.itemClube.findMany({
        where: { unidadeId: u.id, ativo: true },
        orderBy: { nome: 'asc' },
        include: {
          servicos: {
            include: {
              servico: { select: { nome: true, duracaoMin: true, custoProduto: true } },
            },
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
            preco: (await precoServicoVigente(tx, s.servicoId, u.id, hoje)) ?? 0,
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
          valor: p.valor,
          ativos,
          usoMedioMes: ativos > 0 && total > 0 ? Math.round((total / 3 / ativos) * 10) / 10 : null,
          servicos,
        });
      }
      return { unidadeId: u.id, custoHora, comissao, planos: lista };
    });
  }
}
