// Check-in pelo próprio aluno (Fase 1c, A2): ele lê o QR fixo do balcão, digita o celular do
// cadastro e entra, conferido contra o plano de acesso como na recepção. Sem login e sem liberar
// fora da regra: nesses casos, a resposta manda falar com a recepção.
import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { lerQrCheckin } from '@pente-fino/db';
import {
  checkinAlunoSchema,
  telefoneCanonico,
  variantesTelefone,
  type CheckinAlunoEntrada,
  type CheckinDoAluno,
  type QrDoCheckin,
} from '@pente-fino/shared';
import { z } from 'zod';
import { LimiteAutenticacao, Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { ErroApp, Erros } from '../comum/erros.js';
import { Corpo, PipeZod } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { exigirFuncaoCheckin, registrarCheckin } from './checkin.controller.js';

const tokenParam = new PipeZod(z.string().regex(/^[A-Za-z0-9_-]{60,70}$/, 'QR inválido.'));
const QR_INVALIDO = 'Este QR não vale mais. Peça o novo à recepção.';

@ApiTags('Público (sem login)')
@Controller('publico/checkin')
export class CheckinPublicoController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  private qr(token: string) {
    const q = lerQrCheckin(this.config.plataforma.chave, token);
    if (!q) throw Erros.naoEncontrado(QR_INVALIDO);
    return q;
  }

  @Get(':token')
  @Publico()
  @ApiOperation({ summary: 'O negócio e a unidade do QR do balcão' })
  ver(@Param('token', tokenParam) token: string): Promise<QrDoCheckin> {
    const { contaId, unidadeId } = this.qr(token);
    return this.banco.naConta(contaId, async (tx) => {
      await exigirFuncaoCheckin(tx);
      const u = await tx.unidade.findUnique({ where: { id: unidadeId } });
      if (!u?.ativa) throw Erros.naoEncontrado(QR_INVALIDO);
      const conta = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { nome: true },
      });
      return { negocio: conta.nome, unidade: u.nome };
    });
  }

  @Post(':token')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'O aluno faz o próprio check-in pelo celular do cadastro' })
  entrar(
    @Param('token', tokenParam) token: string,
    @Corpo(checkinAlunoSchema) d: CheckinAlunoEntrada,
  ): Promise<CheckinDoAluno> {
    const { contaId, unidadeId } = this.qr(token);
    return this.banco.naConta(contaId, async (tx) => {
      const u = await tx.unidade.findUnique({ where: { id: unidadeId } });
      if (!u?.ativa) throw Erros.naoEncontrado(QR_INVALIDO);
      const cliente = await tx.cliente.findFirst({
        // Com ou sem o 55 e o nono dígito: o aluno digita como lembra.
        where: {
          telefone: {
            in: [
              ...new Set([
                ...variantesTelefone(d.telefone),
                ...variantesTelefone(telefoneCanonico(d.telefone)),
              ]),
            ],
          },
        },
        select: { id: true },
      });
      if (!cliente)
        throw Erros.naoEncontrado('Não achamos esse celular no cadastro. Fale com a recepção.');
      try {
        const r = await registrarCheckin(tx, { unidadeId, clienteId: cliente.id }, 'aluno', null);
        return {
          primeiroNome: r.checkin.cliente.nome.split(' ')[0] ?? '',
          hora: r.checkin.hora,
          repetido: r.repetido,
          restam: r.restam,
          vencidaEm: r.vencidaEm,
        };
      } catch (e) {
        if (e instanceof ErroApp && e.getStatus() === HttpStatus.CONFLICT)
          throw new ErroApp(HttpStatus.CONFLICT, e.codigo, `${e.message} Fale com a recepção.`);
        throw e;
      }
    });
  }
}
