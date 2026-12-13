// Assistente do painel (Fase 4, IA5; ADR 0027): dono e gestor perguntam sobre os próprios números e
// pedem mudanças, que só acontecem com a confirmação na tela. Separado do chat com o suporte e do
// assistente da equipe no WhatsApp.
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AlteracaoDoAssistente,
  confirmarAlteracaoSchema,
  type PerguntaAssistente,
  perguntaAssistenteSchema,
  type RespostaAssistente,
  type SituacaoAssistentePainel,
} from '@pente-fino/shared';
import type { Request } from 'express';
import type { z } from 'zod';
import { Auditada } from '../auditoria/auditoria.js';
import { ExigeRecurso, Papeis } from '../auth/decoradores.js';
import { Contexto } from '../comum/contexto.js';
import { GESTAO } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';
import {
  type AcaoDaAlteracao,
  ACOES_DA_ALTERACAO,
  AssistentePainelService,
} from './assistente-painel.service.js';
import { chamadorDaRequisicao } from './rota-interna.js';

@ApiTags('Assistente do painel')
@ApiBearerAuth()
@ExigeRecurso('automacoes', { soEscrita: true })
@Controller('assistente-painel')
export class AssistentePainelController {
  constructor(@Inject(AssistentePainelService) private readonly servico: AssistentePainelService) {}

  @Get()
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Se o assistente do painel responde agora e as últimas alterações' })
  situacao(): Promise<SituacaoAssistentePainel> {
    return this.servico.situacao();
  }

  @Post('perguntas')
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Perguntar ao assistente: responde com os dados que a pessoa vê e pode propor mudanças',
  })
  perguntar(
    @Corpo(perguntaAssistenteSchema) d: PerguntaAssistente,
    @Req() req: Request,
  ): Promise<RespostaAssistente> {
    return this.servico.perguntar(d, chamadorDaRequisicao(req));
  }

  @Post('alteracoes/:id/recusar')
  @Papeis(...GESTAO)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Recusar a proposta (nada muda)' })
  recusar(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.servico.recusar(id);
  }

  @Post('alteracoes/:id/:acao')
  @Papeis(...GESTAO)
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirmar, desfazer ou refazer uma alteração proposta (só quem pediu)',
  })
  executar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('acao', new ParseEnumPipe(ACOES_DA_ALTERACAO)) acao: AcaoDaAlteracao,
    @Corpo(confirmarAlteracaoSchema) d: z.infer<typeof confirmarAlteracaoSchema>,
    @Req() req: Request,
  ): Promise<AlteracaoDoAssistente> {
    const contexto = Contexto.atual();
    if (contexto) contexto.origem = 'assistente';
    return this.servico.executar(id, acao, d.conferido, chamadorDaRequisicao(req));
  }
}
