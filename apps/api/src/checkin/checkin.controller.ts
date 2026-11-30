// Check-in na entrada (Fase 1c, A2): a recepção procura o aluno e registra a entrada, conferida
// contra o plano de acesso dele na unidade (regra em packages/shared/src/checkin.ts).
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { assinarQrCheckin, checkinsDoCiclo, type Transacao } from '@pente-fino/db';
import {
  checkinSchema,
  conferirCheckin,
  dataLocal,
  formatarHora,
  frequenciaDoAluno,
  funcoesDaConta,
  TEXTO_SEM_CHECKIN,
  type CheckinDetalhe,
  type CheckinEntrada,
  type ConferenciaCheckin,
  type DataISO,
  type FrequenciaDoAluno,
  type ResultadoCheckin,
} from '@pente-fino/shared';
import { z } from 'zod';
import { auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { ErroApp, Erros } from '../comum/erros.js';
import { data, dataTexto, exigirUnidade, filtroUnidade } from '../comum/escopo.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';

const BALCAO = ['dono', 'gestor', 'recepcao'] as const;
const consultaDia = z.object({ unidadeId: z.uuid(), data: z.iso.date().optional() });

/** A função "Check-in" precisa estar ligada (padrão da academia e do personal). */
export async function exigirFuncaoCheckin(tx: Transacao): Promise<void> {
  const conta = await tx.conta.findFirst({ select: { segmento: true, funcoes: true } });
  const ligadas = funcoesDaConta(
    conta?.segmento,
    Array.isArray(conta?.funcoes) ? (conta.funcoes as string[]) : null,
  );
  if (!ligadas.includes('checkin'))
    throw Erros.requisicaoInvalida(
      'funcao_desligada',
      'O check-in está desligado. Ligue em Configurações → Funções.',
    );
}

const INCLUIR = {
  cliente: { select: { id: true, nome: true } },
  adesao: { select: { itemClube: { select: { nome: true } } } },
} as const;

function detalhe(c: {
  id: string;
  criadoEm: Date;
  origem: 'recepcao' | 'aluno';
  liberadoMotivo: string | null;
  cliente: { id: string; nome: string };
  adesao: { itemClube: { nome: string } } | null;
}): CheckinDetalhe {
  return {
    id: c.id,
    cliente: c.cliente,
    hora: formatarHora(c.criadoEm),
    origem: c.origem,
    plano: c.adesao?.itemClube.nome ?? null,
    liberadoMotivo: c.liberadoMotivo,
  };
}

/** Confere o plano de acesso do aluno na unidade (usado no check-in e na reserva pelo link). */
export async function conferirPlanoDoAluno(
  tx: Transacao,
  clienteId: string,
  unidadeId: string,
  hoje: DataISO,
): Promise<ConferenciaCheckin> {
  // O clube guarda um plano ativo por cliente; os vencidos ainda explicam o motivo.
  const adesoes = await tx.adesaoClube.findMany({
    where: { clienteId, status: { not: 'cancelada' }, itemClube: { tipo: 'acesso', unidadeId } },
    orderBy: { vencimento: 'desc' },
    include: { itemClube: { select: { limiteUsoMes: true } } },
  });
  const paraConferir = [];
  for (const a of adesoes) {
    const vencimento = dataTexto(a.vencimento) as DataISO;
    paraConferir.push({
      id: a.id,
      status: a.status,
      vencimento,
      limite: a.itemClube.limiteUsoMes,
      usadas: await checkinsDoCiclo(tx, a.id, vencimento),
    });
  }
  const conta = await tx.conta.findFirstOrThrow({ select: { checkinCarenciaDias: true } });
  return conferirCheckin(paraConferir, hoje, conta.checkinCarenciaDias);
}

/**
 * Registra a entrada de um aluno. Usado pela recepção e, na próxima etapa, pelo próprio aluno
 * (origem "aluno", sem poder liberar).
 */
export async function registrarCheckin(
  tx: Transacao,
  d: CheckinEntrada,
  origem: 'recepcao' | 'aluno',
  criadoPorId: string | null,
): Promise<ResultadoCheckin> {
  await exigirFuncaoCheckin(tx);
  const hoje = dataLocal(new Date()) as DataISO;
  const cliente = await tx.cliente.findUnique({ where: { id: d.clienteId } });
  if (!cliente) throw Erros.naoEncontrado('Aluno não encontrado.');
  const ja = await tx.checkIn.findUnique({
    where: {
      clienteId_unidadeId_dia: { clienteId: d.clienteId, unidadeId: d.unidadeId, dia: data(hoje) },
    },
    include: INCLUIR,
  });
  if (ja) return { checkin: detalhe(ja), repetido: true, restam: null, vencidaEm: null };

  const r = await conferirPlanoDoAluno(tx, d.clienteId, d.unidadeId, hoje);
  if (!r.ok && !d.liberar)
    throw new ErroApp(HttpStatus.CONFLICT, r.motivo, TEXTO_SEM_CHECKIN[r.motivo]);
  const criado = await tx.checkIn.create({
    data: {
      unidadeId: d.unidadeId,
      clienteId: d.clienteId,
      adesaoId: r.adesaoId,
      dia: data(hoje),
      origem,
      liberadoMotivo: r.ok ? null : d.liberar!.motivo,
      criadoPorId,
    },
    include: INCLUIR,
  });
  if (!r.ok)
    await auditar(tx, {
      entidade: 'check_in',
      entidadeId: criado.id,
      acao: 'liberar',
      depois: { motivo: r.motivo, liberado: d.liberar!.motivo },
    });
  return {
    checkin: detalhe(criado),
    repetido: false,
    restam: r.ok ? r.restam : null,
    vencidaEm: r.ok ? r.vencidaEm : null,
  };
}

@ApiTags('Check-in')
@ApiBearerAuth()
@Controller('checkins')
export class CheckinController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  @Get('qr')
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Link fixo do QR do balcão (para imprimir): o aluno entra sozinho' })
  qr(@Consulta(consultaDia) q: z.infer<typeof consultaDia>): Promise<{ link: string }> {
    exigirUnidade(q.unidadeId, ['dono', 'gestor']);
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoCheckin(tx);
      const u = await tx.unidade.findUnique({ where: { id: q.unidadeId } });
      if (!u) throw Erros.naoEncontrado('Unidade não encontrada.');
      const token = assinarQrCheckin(this.config.plataforma.chave, u.contaId, u.id);
      return { link: `${this.config.appUrl}/entrada?t=${token}` };
    });
  }

  @Get('cliente/:clienteId')
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Frequência do aluno: entradas nos últimos 30 dias e por semana' })
  frequencia(@Param('clienteId', ParseUUIDPipe) clienteId: string): Promise<FrequenciaDoAluno> {
    const hoje = dataLocal(new Date()) as DataISO;
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoCheckin(tx);
      const entradas = await tx.checkIn.findMany({
        where: {
          clienteId,
          ...filtroUnidade([...BALCAO]),
          dia: { gte: data(dataTexto(new Date(Date.now() - 365 * 86_400_000))) },
        },
        select: { dia: true },
      });
      return frequenciaDoAluno(
        entradas.map((e) => dataTexto(e.dia) as DataISO),
        hoje,
      );
    });
  }

  @Get()
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Quem entrou na unidade no dia (padrão: hoje)' })
  doDia(@Consulta(consultaDia) q: z.infer<typeof consultaDia>): Promise<CheckinDetalhe[]> {
    exigirUnidade(q.unidadeId, [...BALCAO]);
    const dia = q.data ?? dataLocal(new Date());
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoCheckin(tx);
      const lista = await tx.checkIn.findMany({
        where: { unidadeId: q.unidadeId, dia: data(dia) },
        orderBy: { criadoEm: 'desc' },
        include: INCLUIR,
      });
      return lista.map(detalhe);
    });
  }

  @Post()
  @Papeis(...BALCAO)
  // Sem @Auditada: a entrada comum já fica no próprio check_in (quem e quando); só a liberação
  // fora da regra vai para a auditoria.
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Registrar a entrada do aluno (conferida contra o plano de acesso; o balcão libera)',
  })
  registrar(@Corpo(checkinSchema) d: CheckinEntrada): Promise<ResultadoCheckin> {
    exigirUnidade(d.unidadeId, [...BALCAO]);
    return this.banco.daConta((tx) => registrarCheckin(tx, d, 'recepcao', Contexto.usuario().id));
  }
}
