// Reserva de vaga pelo link (Fase 1c, A4): o mesmo QR fixo da unidade abre /turmas; o aluno digita
// o celular do cadastro, vê as aulas dos próximos 7 dias e reserva ou cancela. Só com o plano de
// acesso em dia (sem ele, vê as aulas e o motivo). Sem login.
import { Controller, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { lerQrCheckin, type Transacao } from '@pente-fino/db';
import {
  aulasDoLinkSchema,
  cancelarDoLinkSchema,
  dataLocal,
  formatarHora,
  proximasAulas,
  reservaDoLinkSchema,
  telefoneCanonico,
  TEXTO_SEM_CHECKIN,
  variantesTelefone,
  type AulasDoLink,
  type DataISO,
} from '@pente-fino/shared';
import { z } from 'zod';
import { LimiteAutenticacao, Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { ErroApp, Erros } from '../comum/erros.js';
import { data } from '../comum/escopo.js';
import { Corpo, PipeZod } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { conferirPlanoDoAluno } from '../checkin/checkin.controller.js';
import { exigirFuncaoTurmas, reservarVaga } from './turmas.controller.js';

const tokenParam = new PipeZod(z.string().regex(/^[A-Za-z0-9_-]{60,70}$/, 'Link inválido.'));
const LINK_INVALIDO = 'Este link não vale mais. Peça o novo à recepção.';

@ApiTags('Público (sem login)')
@Controller('publico/turmas')
export class TurmasPublicoController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  private qr(token: string) {
    const q = lerQrCheckin(this.config.plataforma.chave, token);
    if (!q) throw Erros.naoEncontrado(LINK_INVALIDO);
    return q;
  }

  /** O aluno pelo celular do cadastro (com ou sem o 55 e o nono dígito). */
  private async aluno(tx: Transacao, telefone: string) {
    const c = await tx.cliente.findFirst({
      where: {
        telefone: {
          in: [
            ...new Set([
              ...variantesTelefone(telefone),
              ...variantesTelefone(telefoneCanonico(telefone)),
            ]),
          ],
        },
      },
      select: { id: true, nome: true },
    });
    if (!c) throw Erros.naoEncontrado('Não achamos esse celular no cadastro. Fale com a recepção.');
    return c;
  }

  private async unidade(tx: Transacao, unidadeId: string) {
    await exigirFuncaoTurmas(tx);
    const u = await tx.unidade.findUnique({ where: { id: unidadeId } });
    if (!u?.ativa) throw Erros.naoEncontrado(LINK_INVALIDO);
    return u;
  }

  @Post(':token/aulas')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Aulas dos próximos 7 dias, com as vagas e as reservas do aluno' })
  aulas(
    @Param('token', tokenParam) token: string,
    @Corpo(aulasDoLinkSchema) d: z.infer<typeof aulasDoLinkSchema>,
  ): Promise<AulasDoLink> {
    const { contaId, unidadeId } = this.qr(token);
    return this.banco.naConta(contaId, async (tx) => {
      const u = await this.unidade(tx, unidadeId);
      const aluno = await this.aluno(tx, d.telefone);
      const agora = new Date();
      const hoje = dataLocal(agora) as DataISO;
      const hora = formatarHora(agora);
      const plano = await conferirPlanoDoAluno(tx, aluno.id, unidadeId, hoje);
      const turmas = await tx.turma.findMany({
        where: { unidadeId, ativa: true },
        include: { profissional: { select: { usuario: { select: { nome: true } } } } },
      });
      const dias = [...new Set(turmas.flatMap((t) => proximasAulas(t, hoje)))];
      const reservas = await tx.reservaTurma.findMany({
        where: {
          turmaId: { in: turmas.map((t) => t.id) },
          dia: { in: dias.map(data) },
          status: { not: 'cancelada' },
        },
        select: { id: true, turmaId: true, dia: true, clienteId: true },
      });
      const conta = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { nome: true },
      });
      const aulas = turmas
        .flatMap((t) =>
          proximasAulas(t, hoje)
            .filter((dia) => dia > hoje || t.horaInicio > hora)
            .map((dia) => {
              const daAula = reservas.filter(
                (r) => r.turmaId === t.id && r.dia.toISOString().slice(0, 10) === dia,
              );
              return {
                turmaId: t.id,
                nome: t.nome,
                instrutor: t.profissional?.usuario.nome.split(' ')[0] ?? null,
                dia,
                horaInicio: t.horaInicio,
                duracaoMin: t.duracaoMin,
                restam: Math.max(0, t.vagas - daAula.length),
                minhaReservaId: daAula.find((r) => r.clienteId === aluno.id)?.id ?? null,
              };
            }),
        )
        .sort((a, b) => (a.dia + a.horaInicio).localeCompare(b.dia + b.horaInicio));
      return {
        negocio: conta.nome,
        unidade: u.nome,
        primeiroNome: aluno.nome.split(' ')[0] ?? '',
        semReserva: plano.ok ? null : `${TEXTO_SEM_CHECKIN[plano.motivo]} Fale com a recepção.`,
        aulas,
      };
    });
  }

  @Post(':token/reservar')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'O aluno reserva a vaga (com o plano de acesso em dia)' })
  reservar(
    @Param('token', tokenParam) token: string,
    @Corpo(reservaDoLinkSchema) d: z.infer<typeof reservaDoLinkSchema>,
  ): Promise<{ id: string; restam: number }> {
    const { contaId, unidadeId } = this.qr(token);
    return this.banco.naConta(contaId, async (tx) => {
      await this.unidade(tx, unidadeId);
      const aluno = await this.aluno(tx, d.telefone);
      const turma = await tx.turma.findUnique({ where: { id: d.turmaId } });
      if (!turma || turma.unidadeId !== unidadeId)
        throw Erros.naoEncontrado('Turma não encontrada.');
      const plano = await conferirPlanoDoAluno(
        tx,
        aluno.id,
        unidadeId,
        dataLocal(new Date()) as DataISO,
      );
      if (!plano.ok)
        throw new ErroApp(
          HttpStatus.CONFLICT,
          plano.motivo,
          `${TEXTO_SEM_CHECKIN[plano.motivo]} Fale com a recepção.`,
        );
      return reservarVaga(
        tx,
        { turmaId: d.turmaId, clienteId: aluno.id, dia: d.dia },
        'link',
        null,
      );
    });
  }

  @Post(':token/cancelar')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'O aluno cancela a própria reserva (antes da aula)' })
  async cancelar(
    @Param('token', tokenParam) token: string,
    @Corpo(cancelarDoLinkSchema) d: z.infer<typeof cancelarDoLinkSchema>,
  ): Promise<void> {
    const { contaId, unidadeId } = this.qr(token);
    await this.banco.naConta(contaId, async (tx) => {
      await this.unidade(tx, unidadeId);
      const aluno = await this.aluno(tx, d.telefone);
      const r = await tx.reservaTurma.findUnique({
        where: { id: d.reservaId },
        include: { turma: true },
      });
      if (!r || r.clienteId !== aluno.id || r.turma.unidadeId !== unidadeId)
        throw Erros.naoEncontrado('Reserva não encontrada.');
      const agora = new Date();
      const dia = r.dia.toISOString().slice(0, 10);
      const hoje = dataLocal(agora);
      if (
        r.status !== 'reservada' ||
        dia < hoje ||
        (dia === hoje && formatarHora(agora) >= r.turma.horaInicio)
      )
        throw Erros.conflito('Esta aula já começou. Fale com a recepção.');
      await tx.reservaTurma.update({ where: { id: r.id }, data: { status: 'cancelada' } });
    });
  }
}
