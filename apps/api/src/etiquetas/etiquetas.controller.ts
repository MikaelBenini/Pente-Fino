// Etiquetas de cliente (ADR 0028): criar, renomear, apagar e pôr nos clientes.
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@pente-fino/db';
import {
  etiquetasDoClienteSchema,
  etiquetaSchema,
  MAXIMO_ETIQUETAS,
  type Etiqueta,
  type EtiquetaDetalhe,
  type EtiquetaEntrada,
  type EtiquetasDoClienteEntrada,
} from '@pente-fino/shared';
import { auditar, Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { GESTAO } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';

const BALCAO = ['dono', 'gestor', 'recepcao'] as const;
type Tx = Prisma.TransactionClient;

function nomeRepetido(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
    throw Erros.conflito('Já existe uma etiqueta com esse nome.');
  throw e;
}

@ApiTags('Etiquetas')
@ApiBearerAuth()
@Controller()
export class EtiquetasController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  private async etiqueta(tx: Tx, id: string): Promise<Etiqueta> {
    const e = await tx.etiqueta.findUnique({ where: { id }, select: { id: true, nome: true } });
    if (!e) throw Erros.naoEncontrado('Etiqueta não encontrada.');
    return e;
  }

  @Get('etiquetas')
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Etiquetas da conta, com quantos clientes têm e onde o bot as usa' })
  async listar(): Promise<EtiquetaDetalhe[]> {
    return this.banco.daConta(async (tx) => {
      const es = await tx.etiqueta.findMany({
        orderBy: { nome: 'asc' },
        include: {
          _count: { select: { clientes: true } },
          unidadesDoBot: {
            select: { nome: true, botEtiquetaModo: true },
            orderBy: { nome: 'asc' },
          },
          menus: { where: { status: { in: ['rascunho', 'publicado'] } }, select: { id: true } },
        },
      });
      return es.map((e) => ({
        id: e.id,
        nome: e.nome,
        clientes: e._count.clientes,
        unidades: e.unidadesDoBot.filter((u) => u.botEtiquetaModo === 'so').map((u) => u.nome),
        unidadesExceto: e.unidadesDoBot
          .filter((u) => u.botEtiquetaModo === 'exceto')
          .map((u) => u.nome),
        temFluxo: e.menus.length > 0,
      }));
    });
  }

  @Post('etiquetas')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar uma etiqueta (nome único na conta)' })
  async criar(@Corpo(etiquetaSchema) d: EtiquetaEntrada): Promise<Etiqueta> {
    return this.banco
      .daConta(async (tx) => {
        if ((await tx.etiqueta.count()) >= MAXIMO_ETIQUETAS)
          throw Erros.conflito(`A conta já tem ${MAXIMO_ETIQUETAS} etiquetas, o máximo.`);
        return tx.etiqueta.create({ data: { nome: d.nome }, select: { id: true, nome: true } });
      })
      .catch(nomeRepetido);
  }

  @Patch('etiquetas/:id')
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Renomear a etiqueta' })
  async renomear(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(etiquetaSchema) d: EtiquetaEntrada,
  ): Promise<Etiqueta> {
    return this.banco
      .daConta(async (tx) => {
        await this.etiqueta(tx, id);
        return tx.etiqueta.update({
          where: { id },
          data: { nome: d.nome },
          select: { id: true, nome: true },
        });
      })
      .catch(nomeRepetido);
  }

  @Delete('etiquetas/:id')
  @Papeis(...GESTAO)
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apagar a etiqueta (recusa enquanto o bot a usa)' })
  async apagar(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.banco.daConta(async (tx) => {
      const e = await this.etiqueta(tx, id);
      const unidades = await tx.unidade.findMany({
        where: { botEtiquetaId: id },
        select: { nome: true },
      });
      if (unidades.length)
        throw Erros.conflito(
          `A escolha de quem o bot responde usa esta etiqueta em ${unidades.map((u) => u.nome).join(', ')}. Troque isso em Bot, Conexão, antes de apagar.`,
        );
      if (
        await tx.botMenu.count({
          where: { etiquetaId: id, status: { in: ['rascunho', 'publicado'] } },
        })
      )
        throw Erros.conflito(
          'Esta etiqueta tem um fluxo próprio no bot. Apague o fluxo antes, na tela Bot.',
        );
      const clientes = await tx.clienteEtiqueta.count({ where: { etiquetaId: id } });
      await tx.etiqueta.delete({ where: { id } });
      await auditar(tx, {
        entidade: 'etiqueta',
        entidadeId: id,
        acao: 'apagar',
        antes: { nome: e.nome, clientes },
        depois: {},
      });
    });
  }

  @Post('etiquetas/:id/atendidos')
  @Papeis(...GESTAO)
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pôr a etiqueta em todos os clientes que já foram atendidos' })
  async marcarAtendidos(@Param('id', ParseUUIDPipe) id: string): Promise<{ clientes: number }> {
    return this.banco.daConta(async (tx) => {
      const e = await this.etiqueta(tx, id);
      const atendidos = await tx.cliente.findMany({
        where: { comandas: { some: { status: 'fechada' } } },
        select: { id: true },
      });
      const r = await tx.clienteEtiqueta.createMany({
        data: atendidos.map((c) => ({ clienteId: c.id, etiquetaId: id })),
        skipDuplicates: true,
      });
      await auditar(tx, {
        entidade: 'etiqueta',
        entidadeId: id,
        acao: 'marcar_atendidos',
        antes: {},
        depois: { nome: e.nome, clientes: r.count },
      });
      return { clientes: r.count };
    });
  }

  @Put('clientes/:id/etiquetas')
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Trocar as etiquetas do cliente pela lista enviada' })
  async doCliente(
    @Param('id', ParseUUIDPipe) clienteId: string,
    @Corpo(etiquetasDoClienteSchema) d: EtiquetasDoClienteEntrada,
  ): Promise<Etiqueta[]> {
    return this.banco.daConta(async (tx) => {
      if (!(await tx.cliente.findUnique({ where: { id: clienteId }, select: { id: true } })))
        throw Erros.naoEncontrado('Cliente não encontrado.');
      const ids = [...new Set(d.etiquetaIds)];
      const es = await tx.etiqueta.findMany({
        where: { id: { in: ids } },
        orderBy: { nome: 'asc' },
        select: { id: true, nome: true },
      });
      if (es.length !== ids.length) throw Erros.naoEncontrado('Etiqueta não encontrada.');
      await tx.clienteEtiqueta.deleteMany({ where: { clienteId, etiquetaId: { notIn: ids } } });
      await tx.clienteEtiqueta.createMany({
        data: ids.map((etiquetaId) => ({ clienteId, etiquetaId })),
        skipDuplicates: true,
      });
      return es;
    });
  }
}
