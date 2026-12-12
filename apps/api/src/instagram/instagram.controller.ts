import { Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  conectarInstagramSchema,
  lugarDirectSchema,
  type ConectarInstagramEntrada,
  type LugarDirectEntrada,
} from '@pente-fino/shared';
import { Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { Corpo } from '../comum/validacao.js';
import { InstagramService } from './instagram.service.js';

@ApiTags('Instagram')
@ApiBearerAuth()
@Controller('instagram')
export class InstagramController {
  constructor(@Inject(InstagramService) private readonly servico: InstagramService) {}

  @Get()
  @Papeis('dono')
  @ApiOperation({ summary: 'URL do webhook e a conta do Instagram de cada unidade' })
  estado() {
    return this.servico.estado();
  }

  @Put('direct')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Onde as conversas do Direct aparecem (Conversas ou só a aba Instagram)',
  })
  directEm(@Corpo(lugarDirectSchema) d: LugarDirectEntrada) {
    return this.servico.salvarDirectEm(d.lugar);
  }

  @Put(':unidadeId')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Conectar o Instagram da unidade com o token gerado na Meta' })
  conectar(
    @Param('unidadeId', ParseUUIDPipe) unidadeId: string,
    @Corpo(conectarInstagramSchema) d: ConectarInstagramEntrada,
  ) {
    return this.servico.conectar(unidadeId, d.token);
  }

  @Delete(':unidadeId')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Desconectar o Instagram da unidade (apaga o token)' })
  desconectar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string) {
    return this.servico.desconectar(unidadeId);
  }
}
