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
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  alterarItemSchema,
  cancelarSchema,
  devolverSinalSchema,
  receberSinalSchema,
  consultaComandasSchema,
  fecharComandaSchema,
  novaComandaSchema,
  novoItemSchema,
  reabrirSchema,
  type FecharComandaEntrada,
  type NovaComandaEntrada,
  type NovoItemEntrada,
  lancamentoRapidoSchema,
  type LancamentoRapidoEntrada,
} from '@pente-fino/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { Auditada } from '../auditoria/auditoria.js';
import { Papeis, ExigeRecurso, LivreDoPlano } from '../auth/decoradores.js';
import { TODOS } from '../comum/escopo.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { ComandasService } from './comandas.service.js';

const impressaoSchema = z.object({
  unidadeId: z.uuid({ error: 'Unidade inválida.' }),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida.' }),
  porFolha: z.coerce
    .number()
    .pipe(z.union([z.literal(4), z.literal(6)]))
    .default(4),
});

@ApiTags('Comandas')
@ApiBearerAuth()
// Plano Agenda: lançar, receber e fechar vêm do Básico em diante; começar, confirmar, "não
// veio" e cancelar ficam livres (são o dia a dia da agenda).
@ExigeRecurso('operacao', { soEscrita: true })
@Controller('comandas')
export class ComandasController {
  constructor(@Inject(ComandasService) private readonly servico: ComandasService) {}

  @Get()
  @Papeis(...TODOS)
  @ApiOperation({
    summary: 'Comandas do dia (barbeiro vê só as dele). status: lista separada por vírgula',
  })
  listar(@Consulta(consultaComandasSchema) filtro: z.infer<typeof consultaComandasSchema>) {
    return this.servico.listar(filtro);
  }

  @Get('impressao')
  @Papeis('dono', 'gestor', 'recepcao')
  @ApiOperation({ summary: 'PDF A4 das comandas do dia (4 ou 6 por folha), com QR code' })
  async impressao(
    @Consulta(impressaoSchema) c: z.infer<typeof impressaoSchema>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const pdf = await this.servico.impressao(c.unidadeId, c.data, c.porFolha);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="comandas-${c.data}.pdf"`,
    });
    return new StreamableFile(Buffer.from(pdf));
  }

  @Get(':id/historico')
  @Papeis(...TODOS)
  @ApiOperation({
    summary: 'Linha do tempo da comanda: abertura, itens, pagamentos, fechar e reabrir',
  })
  historico(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.historico(id);
  }

  @Get(':id')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Comanda com itens e pagamentos' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.buscar(id);
  }

  @Post()
  @Papeis('dono', 'gestor', 'recepcao')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Abrir comanda na hora (cliente sem horário)' })
  abrir(@Corpo(novaComandaSchema) d: NovaComandaEntrada) {
    return this.servico.abrir(d);
  }

  @Post('rapido')
  @Papeis('dono', 'gestor', 'recepcao')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Lançamento rápido: cada atendimento contado vira uma comanda fechada sem cliente',
  })
  lancarRapido(@Corpo(lancamentoRapidoSchema) d: LancamentoRapidoEntrada) {
    return this.servico.lancarRapido(d);
  }

  @Post(':id/itens')
  @Papeis(...TODOS)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Lançar serviço, produto ou receita não operacional' })
  adicionarItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(novoItemSchema) item: NovoItemEntrada,
  ) {
    return this.servico.adicionarItem(id, item);
  }

  @Patch(':id/itens/:itemId')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Ajustar quantidade, desconto ou trocar o serviço' })
  alterarItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Corpo(alterarItemSchema) d: z.infer<typeof alterarItemSchema>,
  ) {
    return this.servico.alterarItem(id, itemId, d);
  }

  @Delete(':id/itens/:itemId')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Remover item' })
  removerItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.servico.removerItem(id, itemId);
  }

  @LivreDoPlano()
  @Post(':id/iniciar')
  @Papeis(...TODOS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Começar o atendimento' })
  iniciar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.iniciar(id);
  }

  @LivreDoPlano()
  @Post(':id/confirmar')
  @Papeis(...TODOS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Barbeiro confirma o que foi feito' })
  confirmar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.confirmar(id);
  }

  @LivreDoPlano()
  @Post(':id/nao-veio')
  @Papeis(...TODOS)
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Passou da tolerância e o cliente não veio: cancela como atraso' })
  naoVeio(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.naoVeio(id);
  }

  @LivreDoPlano()
  @Post(':id/desfazer-nao-veio')
  @Papeis(...TODOS)
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desfazer o "Não veio" em até 5 min (o cliente chegou)' })
  desfazerNaoVeio(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.desfazerNaoVeio(id);
  }

  @Post(':id/fechar')
  @Papeis('dono', 'gestor', 'recepcao')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receber (várias formas) e fechar: entra no faturamento e na comissão' })
  fechar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(fecharComandaSchema) d: FecharComandaEntrada,
  ) {
    return this.servico.fechar(id, d);
  }

  @LivreDoPlano()
  @Post(':id/cancelar')
  @Papeis('dono', 'gestor', 'recepcao')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancelar (falta: true quando o cliente não veio)' })
  cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(cancelarSchema) d: z.infer<typeof cancelarSchema>,
  ) {
    return this.servico.cancelar(id, d.motivo, d.falta, d.avisarCliente, d.devolverSinal);
  }

  @Post(':id/sinal')
  @Papeis('dono', 'gestor', 'recepcao')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Receber adiantado (sinal): entra no caixa de hoje e abate ao fechar' })
  receberSinal(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(receberSinalSchema) d: z.infer<typeof receberSinalSchema>,
  ) {
    return this.servico.receberSinal(id, d);
  }

  @Post(':id/sinal/:pagamentoId/devolver')
  @Papeis('dono', 'gestor', 'recepcao')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Devolver o sinal ao cliente (sai do caixa de hoje)' })
  devolverSinal(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('pagamentoId', ParseUUIDPipe) pagamentoId: string,
    @Corpo(devolverSinalSchema) d: z.infer<typeof devolverSinalSchema>,
  ) {
    return this.servico.devolverSinal(id, pagamentoId, d.motivo);
  }

  @Post(':id/reabrir')
  @Papeis('dono', 'gestor')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reabrir comanda fechada (motivo obrigatório, auditado)' })
  reabrir(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(reabrirSchema) d: z.infer<typeof reabrirSchema>,
  ) {
    return this.servico.reabrir(id, d.motivo);
  }
}
