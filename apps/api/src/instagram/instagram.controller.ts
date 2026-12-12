import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  conectarInstagramSchema,
  escolhaInstagramSchema,
  retornoInstagramSchema,
  type EscolhaInstagramEntrada,
  type RetornoInstagramEntrada,
  fluxoInstagramSchema,
  type FluxoInstagramEntrada,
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

  @Put('fluxo')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({
    summary: 'Fluxo do bot no Direct: o mesmo menu do WhatsApp ou um fluxo próprio do Instagram',
  })
  fluxo(@Corpo(fluxoInstagramSchema) d: FluxoInstagramEntrada) {
    return this.servico.salvarFluxo(d.fluxo);
  }

  @Post('retorno')
  @Papeis('dono')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Volta do login da Meta: troca o código pelo token e conecta (ou pede a conta)',
  })
  retorno(@Corpo(retornoInstagramSchema) d: RetornoInstagramEntrada) {
    return this.servico.terminarLogin(d);
  }

  @Post('retorno/escolha')
  @Papeis('dono')
  @Auditada()
  @HttpCode(200)
  @ApiOperation({ summary: 'O login liberou mais de uma conta: conecta a escolhida' })
  escolher(@Corpo(escolhaInstagramSchema) d: EscolhaInstagramEntrada) {
    return this.servico.escolherConta(d.contaIg);
  }

  @Post(':unidadeId/entrar')
  @Papeis('dono')
  @HttpCode(200)
  @ApiOperation({ summary: 'Endereço do login da Meta para conectar o Instagram da unidade' })
  entrar(@Param('unidadeId', ParseUUIDPipe) unidadeId: string) {
    return this.servico.comecarLogin(unidadeId);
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
