// Etiquetas do WhatsApp Business (ADR 0032): o dono vê as que existem no número da unidade e liga as
// que quer no sistema. Quem lê o WhatsApp é o worker.
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  etiquetaDoNomeWhatsapp,
  ligarEtiquetaWhatsappSchema,
  MAXIMO_ETIQUETAS,
  nomeDaEtiquetaWhatsapp,
  type EtiquetasWhatsapp,
  type LigarEtiquetaWhatsappEntrada,
} from '@pente-fino/shared';
import { auditar, Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade, GESTAO } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';

@ApiTags('Etiquetas')
@ApiBearerAuth()
@Controller('bot/etiquetas-whatsapp/:unidadeId')
export class EtiquetasWhatsappController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  @Get()
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Etiquetas do WhatsApp Business no número da unidade' })
  async listar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string): Promise<EtiquetasWhatsapp> {
    exigirUnidade(unidadeId, GESTAO);
    return this.banco.daConta(async (tx) => {
      const conexao = await tx.botConexao.findUnique({ where: { unidadePrincipalId: unidadeId } });
      const es = await tx.etiquetaWhatsapp.findMany({
        where: { unidadeId },
        orderBy: [{ contatos: 'desc' }, { nome: 'asc' }],
        include: { etiqueta: { select: { id: true, nome: true } } },
      });
      return {
        conectado: conexao?.status === 'conectado',
        etiquetas: es.map((e) => ({
          id: e.id,
          nome: nomeDaEtiquetaWhatsapp(e.nome, e.labelId),
          contatos: e.contatos,
          semNumero: e.semNumero,
          encontrada: e.encontrada,
          etiqueta: e.etiqueta,
        })),
      };
    });
  }

  @Put(':id')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ligar ou desligar uma etiqueta do WhatsApp no sistema' })
  async ligar(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(ligarEtiquetaWhatsappSchema) d: LigarEtiquetaWhatsappEntrada,
  ): Promise<void> {
    exigirUnidade(unidadeId, GESTAO);
    await this.banco.daConta(async (tx) => {
      const e = await tx.etiquetaWhatsapp.findFirst({ where: { id, unidadeId } });
      if (!e) throw Erros.naoEncontrado('Etiqueta do WhatsApp não encontrada.');
      if (d.ligada === !!e.etiquetaId) return;
      let etiquetaId: string | null = null;
      if (d.ligada) {
        const nome = nomeDaEtiquetaWhatsapp(e.nome, e.labelId);
        const nossas = await tx.etiqueta.findMany({ select: { id: true, nome: true } });
        const igual = etiquetaDoNomeWhatsapp(nome, nossas);
        if (!igual && nossas.length >= MAXIMO_ETIQUETAS)
          throw Erros.conflito(
            `A conta já tem ${MAXIMO_ETIQUETAS} etiquetas, o máximo. Apague uma em Clientes antes.`,
          );
        etiquetaId = (igual ?? (await tx.etiqueta.create({ data: { nome } }))).id;
      }
      // Ligar de novo lê todos outra vez; desligar deixa a etiqueta em quem já tem.
      await tx.etiquetaWhatsapp.update({ where: { id }, data: { etiquetaId, vistos: [] } });
      if (!d.ligada)
        await tx.clienteEtiqueta.updateMany({
          where: { doWhatsappId: id },
          data: { doWhatsappId: null },
        });
      await auditar(tx, {
        entidade: 'etiqueta_whatsapp',
        entidadeId: id,
        acao: d.ligada ? 'ligar' : 'desligar',
        antes: { etiquetaId: e.etiquetaId },
        depois: { etiquetaId, nome: e.nome },
      });
    });
  }
}
