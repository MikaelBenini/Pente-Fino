import { Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  envioFotoSchema,
  postagemInstagramSchema,
  type EnvioFoto,
  type PostagemInstagramEntrada,
} from '@pente-fino/shared';
import { Auditada } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { GESTAO } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';
import { PostagensInstagramService } from './postagens.service.js';

@ApiTags('Instagram')
@ApiBearerAuth()
@Controller('instagram/postagens')
export class PostagensInstagramController {
  constructor(
    @Inject(PostagensInstagramService) private readonly servico: PostagensInstagramService,
  ) {}

  @Get()
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Rascunhos, agendadas, as que falharam e as últimas publicadas' })
  listar() {
    return this.servico.listar();
  }

  @Post('fotos')
  @Papeis(...GESTAO)
  @ApiOperation({ summary: 'Enviar uma foto de postagem (vira JPEG na proporção do Instagram)' })
  foto(@Corpo(envioFotoSchema) d: EnvioFoto) {
    return this.servico.enviarFoto(d.dados);
  }

  @Post()
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Nova postagem: guardar rascunho, publicar agora ou agendar' })
  criar(@Corpo(postagemInstagramSchema) d: PostagemInstagramEntrada) {
    return this.servico.salvar(null, d);
  }

  @Put(':id')
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Mudar a postagem que ainda não saiu' })
  mudar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(postagemInstagramSchema) d: PostagemInstagramEntrada,
  ) {
    return this.servico.salvar(id, d);
  }

  @Delete(':id')
  @Papeis(...GESTAO)
  @Auditada()
  @ApiOperation({ summary: 'Apagar a postagem que ainda não saiu' })
  apagar(@Param('id', ParseUUIDPipe) id: string) {
    return this.servico.apagar(id);
  }
}
