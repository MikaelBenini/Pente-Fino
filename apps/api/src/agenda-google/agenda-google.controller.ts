import { Controller, Delete, Get, HttpCode, Inject, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  agendaGoogleSchema,
  retornoGoogleSchema,
  type AgendaGoogleEntrada,
  type RetornoGoogleEntrada,
} from '@pente-fino/shared';
import { Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { TODOS } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';
import { AgendaGoogleService } from './agenda-google.service.js';

@ApiTags('Área do barbeiro')
@ApiBearerAuth()
@Controller('me/agenda-google')
@Papeis(...TODOS)
export class AgendaGoogleController {
  constructor(@Inject(AgendaGoogleService) private readonly servico: AgendaGoogleService) {}

  @Get()
  @ApiOperation({ summary: 'A Agenda Google de quem está logado: conectada, situação e opções' })
  estado() {
    return this.servico.estado();
  }

  @Post('entrar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Endereço do login do Google para conectar a própria agenda' })
  entrar() {
    return this.servico.comecarLogin();
  }

  @Post('retorno')
  @Auditada()
  @HttpCode(200)
  @ApiOperation({ summary: 'Volta do login do Google: troca o código pelo acesso e conecta' })
  retorno(@Corpo(retornoGoogleSchema) d: RetornoGoogleEntrada) {
    return this.servico.terminarLogin(d);
  }

  @Put()
  @Auditada()
  @ApiOperation({ summary: 'Liga ou desliga os compromissos do Google como horário ocupado' })
  mudar(@Corpo(agendaGoogleSchema) d: AgendaGoogleEntrada) {
    return this.servico.mudar(d.ocupar);
  }

  @Delete()
  @Auditada()
  @ApiOperation({ summary: 'Desconecta e apaga o calendário do Pente Fino da conta Google' })
  desconectar() {
    return this.servico.desconectar();
  }
}
