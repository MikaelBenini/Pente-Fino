// Mentoria financeira (Fase 3). Os dados da unidade saem de `@pente-fino/db` (mentoria.ts, os
// mesmos dos alertas da segunda-feira); as contas ficam no shared, e a tela recalcula na hora
// quando o dono muda a margem, o uso ou o cenário.
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  baseDaMentoria,
  planosDaMentoria,
  servicosDaMentoria,
  type Transacao,
} from '@pente-fino/db';
import {
  dataLocal,
  type DataISO,
  type DadosMentoriaClube,
  type DadosMentoriaPrecos,
} from '@pente-fino/shared';
import { z } from 'zod';
import { ExigeRecurso, Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade } from '../comum/escopo.js';
import { Consulta } from '../comum/validacao.js';

const GESTAO = ['dono', 'gestor'] as const;
const consulta = z.object({ unidadeId: z.uuid() });

@ApiTags('Mentoria financeira')
@ApiBearerAuth()
@ExigeRecurso('operacao')
@Controller('mentoria')
export class MentoriaController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  private async base(tx: Transacao, unidadeId: string, hoje: DataISO) {
    const b = await baseDaMentoria(tx, unidadeId, hoje);
    if (!b) throw Erros.naoEncontrado('Unidade não encontrada.');
    return b;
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
      const b = await this.base(tx, q.unidadeId, hoje);
      return { ...b, servicos: await servicosDaMentoria(tx, q.unidadeId, hoje) };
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
      const b = await this.base(tx, q.unidadeId, hoje);
      return { ...b, planos: await planosDaMentoria(tx, q.unidadeId, hoje) };
    });
  }
}
