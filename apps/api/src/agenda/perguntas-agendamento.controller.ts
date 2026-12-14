// Perguntas antes de marcar (ADR 0031): a lista da conta, que vale para o bot, a IA e o link público.
import { Controller, Get, Inject, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  lerPerguntasAgendamento,
  perguntasAgendamentoSchema,
  type PerguntasAgendamento,
} from '@pente-fino/shared';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Corpo } from '../comum/validacao.js';

@ApiTags('Agenda')
@ApiBearerAuth()
@Controller('conta/perguntas-agendamento')
export class PerguntasAgendamentoController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  @Get()
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Perguntas feitas ao cliente antes de marcar (WhatsApp e link)' })
  ver(): Promise<PerguntasAgendamento> {
    return this.banco.daConta(async (tx) =>
      lerPerguntasAgendamento(
        (await tx.conta.findFirstOrThrow({ select: { perguntasAgendamento: true } }))
          .perguntasAgendamento,
      ),
    );
  }

  @Put()
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Salvar as perguntas de antes de marcar e onde o cliente responde' })
  salvar(
    @Corpo(perguntasAgendamentoSchema) d: PerguntasAgendamento,
  ): Promise<PerguntasAgendamento> {
    return this.banco.daConta(async (tx) => {
      const id = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({
        where: { id },
        select: { perguntasAgendamento: true },
      });
      await tx.conta.update({ where: { id }, data: { perguntasAgendamento: d } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: id,
        acao: 'perguntas_agendamento',
        antes: lerPerguntasAgendamento(antes.perguntasAgendamento),
        depois: d,
      });
      return d;
    });
  }
}
