// Turmas (Fase 1c, A4): cadastro (dono e gestor), aulas do dia com as reservas e a lista de
// presença (balcão). A reserva pelo balcão não exige plano (aula experimental); pelo link, sim.
// Regras em packages/shared/src/turmas.ts.
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { assinarQrCheckin, type Transacao } from '@pente-fino/db';
import {
  conferirReserva,
  dataLocal,
  diaDaSemana,
  formatarHora,
  funcoesDaConta,
  presencaDaTurma,
  presencaSchema,
  reservaSchema,
  TEXTO_SEM_RESERVA,
  turmaSchema,
  type AulaDoDia,
  type DataISO,
  type OrigemReserva,
  type ReservaEntrada,
  type TurmaDetalhe,
  type TurmaEntrada,
} from '@pente-fino/shared';
import { z } from 'zod';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { ErroApp, Erros } from '../comum/erros.js';
import { data, dataTexto, exigirUnidade, filtroUnidade } from '../comum/escopo.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';

const BALCAO = ['dono', 'gestor', 'recepcao'] as const;
const CADASTRO = ['dono', 'gestor'] as const;
const consultaAulas = z.object({ unidadeId: z.uuid(), dia: z.iso.date().optional() });

/** A função "Turmas" precisa estar ligada (padrão da academia). */
export async function exigirFuncaoTurmas(tx: Transacao): Promise<void> {
  const conta = await tx.conta.findFirst({ select: { segmento: true, funcoes: true } });
  const ligadas = funcoesDaConta(
    conta?.segmento,
    Array.isArray(conta?.funcoes) ? (conta.funcoes as string[]) : null,
  );
  if (!ligadas.includes('turmas'))
    throw Erros.requisicaoInvalida(
      'funcao_desligada',
      'As turmas estão desligadas. Ligue em Configurações → Funções.',
    );
}

const INCLUIR_TURMA = {
  profissional: { select: { id: true, usuario: { select: { nome: true } } } },
} as const;

type TurmaComInstrutor = {
  id: string;
  unidadeId: string;
  nome: string;
  diasSemana: number[];
  horaInicio: string;
  duracaoMin: number;
  vagas: number;
  ativa: boolean;
  profissional: { id: string; usuario: { nome: string } } | null;
};

function detalheTurma(
  t: TurmaComInstrutor,
  presenca: TurmaDetalhe['presenca'] = { presentes: 0, faltas: 0, percentual: null },
): TurmaDetalhe {
  return {
    id: t.id,
    unidadeId: t.unidadeId,
    nome: t.nome,
    profissional: t.profissional
      ? { id: t.profissional.id, nome: t.profissional.usuario.nome }
      : null,
    diasSemana: t.diasSemana,
    horaInicio: t.horaInicio,
    duracaoMin: t.duracaoMin,
    vagas: t.vagas,
    ativa: t.ativa,
    presenca,
  };
}

/**
 * Reserva a vaga (balcão ou link). Cancelada antes, volta a valer. Usado também pelo link público
 * (sem `balcao`: até 7 dias à frente).
 */
export async function reservarVaga(
  tx: Transacao,
  d: ReservaEntrada,
  origem: OrigemReserva,
  criadoPorId: string | null,
): Promise<{ id: string; restam: number }> {
  await exigirFuncaoTurmas(tx);
  const turma = await tx.turma.findUnique({ where: { id: d.turmaId } });
  if (!turma) throw Erros.naoEncontrado('Turma não encontrada.');
  const agora = new Date();
  const existente = await tx.reservaTurma.findUnique({
    where: {
      turmaId_clienteId_dia: { turmaId: d.turmaId, clienteId: d.clienteId, dia: data(d.dia) },
    },
  });
  const ocupadas = await tx.reservaTurma.count({
    where: { turmaId: d.turmaId, dia: data(d.dia), status: { not: 'cancelada' } },
  });
  const r = conferirReserva({
    turma,
    dia: d.dia as DataISO,
    hoje: dataLocal(agora) as DataISO,
    horaAgora: formatarHora(agora),
    ocupadas,
    jaReservou: !!existente && existente.status !== 'cancelada',
    balcao: origem === 'recepcao',
  });
  if (!r.ok) throw new ErroApp(HttpStatus.CONFLICT, r.motivo, TEXTO_SEM_RESERVA[r.motivo]);
  const reserva = existente
    ? await tx.reservaTurma.update({
        where: { id: existente.id },
        data: { status: 'reservada', origem, criadoPorId },
      })
    : await tx.reservaTurma.create({
        data: {
          turmaId: d.turmaId,
          clienteId: d.clienteId,
          dia: data(d.dia),
          origem,
          criadoPorId,
        },
      });
  return { id: reserva.id, restam: r.restam };
}

@ApiTags('Turmas')
@ApiBearerAuth()
@Controller('turmas')
export class TurmasController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  @Get('link')
  @Papeis(...BALCAO)
  @ApiOperation({
    summary: 'Link fixo da unidade para o aluno reservar a vaga (mandar no WhatsApp)',
  })
  link(@Consulta(consultaAulas) q: z.infer<typeof consultaAulas>): Promise<{ link: string }> {
    exigirUnidade(q.unidadeId, [...BALCAO]);
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const u = await tx.unidade.findUnique({ where: { id: q.unidadeId } });
      if (!u) throw Erros.naoEncontrado('Unidade não encontrada.');
      const token = assinarQrCheckin(this.config.plataforma.chave, u.contaId, u.id);
      return { link: `${this.config.appUrl}/aulas?t=${token}` };
    });
  }

  private async turma(tx: Transacao, id: string) {
    const t = await tx.turma.findUnique({ where: { id } });
    if (!t) throw Erros.naoEncontrado('Turma não encontrada.');
    return t;
  }

  /** O instrutor precisa ser um profissional ativo da unidade da turma. */
  private async instrutorNaUnidade(tx: Transacao, d: TurmaEntrada): Promise<void> {
    if (!d.profissionalId) return;
    const p = await tx.profissional.findUnique({ where: { id: d.profissionalId } });
    if (!p || !p.ativo || p.unidadeId !== d.unidadeId)
      throw Erros.requisicaoInvalida('profissionalId', 'Escolha um instrutor desta unidade.');
  }

  @Get()
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Turmas por unidade, com a presença dos últimos 30 dias' })
  listar(): Promise<TurmaDetalhe[]> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const turmas = await tx.turma.findMany({
        where: filtroUnidade([...BALCAO]),
        orderBy: [{ ativa: 'desc' }, { horaInicio: 'asc' }, { nome: 'asc' }],
        include: INCLUIR_TURMA,
      });
      const desde = data(dataTexto(new Date(Date.now() - 30 * 86_400_000)));
      const reservas = await tx.reservaTurma.findMany({
        where: { turmaId: { in: turmas.map((t) => t.id) }, dia: { gte: desde } },
        select: { turmaId: true, status: true },
      });
      return turmas.map((t) =>
        detalheTurma(t, presencaDaTurma(reservas.filter((r) => r.turmaId === t.id))),
      );
    });
  }

  @Post()
  @Papeis(...CADASTRO)
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Nova turma' })
  criar(@Corpo(turmaSchema) d: TurmaEntrada): Promise<{ id: string }> {
    exigirUnidade(d.unidadeId, [...CADASTRO]);
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      await this.instrutorNaUnidade(tx, d);
      const t = await tx.turma.create({ data: d });
      await auditar(tx, { entidade: 'turma', entidadeId: t.id, acao: 'criar', depois: d });
      return { id: t.id };
    });
  }

  @Put(':id')
  @Papeis(...CADASTRO)
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Alterar a turma (as reservas feitas continuam)' })
  async alterar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(turmaSchema) d: TurmaEntrada,
  ): Promise<void> {
    await this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const antes = await this.turma(tx, id);
      exigirUnidade(antes.unidadeId, [...CADASTRO]);
      if (d.unidadeId !== antes.unidadeId)
        throw Erros.requisicaoInvalida('unidade', 'A turma não muda de unidade. Crie outra.');
      await this.instrutorNaUnidade(tx, d);
      await tx.turma.update({ where: { id }, data: d });
      await auditar(tx, { entidade: 'turma', entidadeId: id, acao: 'alterar', antes, depois: d });
    });
  }

  @Get('aulas')
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Aulas do dia na unidade, com as reservas e a presença' })
  aulas(@Consulta(consultaAulas) q: z.infer<typeof consultaAulas>): Promise<AulaDoDia[]> {
    exigirUnidade(q.unidadeId, [...BALCAO]);
    const dia = (q.dia ?? dataLocal(new Date())) as DataISO;
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const turmas = await tx.turma.findMany({
        where: { unidadeId: q.unidadeId, ativa: true, diasSemana: { has: diaDaSemana(dia) } },
        orderBy: { horaInicio: 'asc' },
        include: INCLUIR_TURMA,
      });
      const reservas = await tx.reservaTurma.findMany({
        where: { turmaId: { in: turmas.map((t) => t.id) }, dia: data(dia) },
        orderBy: { criadoEm: 'asc' },
        include: { cliente: { select: { id: true, nome: true } } },
      });
      return turmas.map((t) => {
        const daTurma = reservas.filter((r) => r.turmaId === t.id);
        return {
          turma: detalheTurma(t),
          dia,
          reservas: daTurma.map((r) => ({
            id: r.id,
            cliente: r.cliente,
            status: r.status,
            origem: r.origem,
          })),
          ocupadas: daTurma.filter((r) => r.status !== 'cancelada').length,
        };
      });
    });
  }

  @Post('reservas')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Reservar a vaga do aluno numa aula (o balcão reserva sem plano)' })
  reservar(@Corpo(reservaSchema) d: ReservaEntrada): Promise<{ id: string; restam: number }> {
    return this.banco.daConta(async (tx) => {
      const t = await this.turma(tx, d.turmaId);
      exigirUnidade(t.unidadeId, [...BALCAO]);
      return reservarVaga(tx, d, 'recepcao', Contexto.usuario().id);
    });
  }

  @Post('reservas/:id/cancelar')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancelar a reserva (a vaga volta para a turma)' })
  async cancelar(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const r = await tx.reservaTurma.findUnique({ where: { id }, include: { turma: true } });
      if (!r) throw Erros.naoEncontrado('Reserva não encontrada.');
      exigirUnidade(r.turma.unidadeId, [...BALCAO]);
      await tx.reservaTurma.update({ where: { id }, data: { status: 'cancelada' } });
    });
  }

  @Put('reservas/:id/presenca')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Lista de presença: presente, faltou ou volta para reservada' })
  async presenca(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(presencaSchema) d: z.infer<typeof presencaSchema>,
  ): Promise<void> {
    await this.banco.daConta(async (tx) => {
      await exigirFuncaoTurmas(tx);
      const r = await tx.reservaTurma.findUnique({ where: { id }, include: { turma: true } });
      if (!r) throw Erros.naoEncontrado('Reserva não encontrada.');
      exigirUnidade(r.turma.unidadeId, [...BALCAO]);
      if (r.status === 'cancelada') throw Erros.conflito('Esta reserva foi cancelada.');
      if (dataTexto(r.dia) > dataLocal(new Date()))
        throw Erros.conflito('A presença é marcada no dia da aula.');
      await tx.reservaTurma.update({ where: { id }, data: { status: d.status } });
    });
  }
}
