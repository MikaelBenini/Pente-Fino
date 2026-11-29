// Fotos de antes e depois do cliente (Fase 1d, E3; ADR 0017). Quem atende envia (a foto é
// refeita sem os dados da câmera e cifrada com a chave da conta); ver exige a permissão "ver ficha
// clínica", e cada visualização fica em leitura_ficha. Função "fotos" da conta.
import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { chaveDaConta, type Transacao } from '@pente-fino/db';
import {
  envioFotoClienteSchema,
  funcoesDaConta,
  LIMITE_FOTOS_CLIENTE,
  TAMANHOS_FOTO,
  type EnvioFotoCliente,
  type FotoClienteResumo,
  type MomentoFoto,
} from '@pente-fino/shared';
import { z } from 'zod';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { Corpo, PipeZod } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import {
  apagarFotoPrivada,
  gravarFotoPrivada,
  lerFotoPrivada,
  processarFoto,
} from '../site/fotos.js';
import { podeVerFichaClinica } from './fichas.controller.js';

const QUEM_ATENDE = ['dono', 'gestor', 'recepcao', 'profissional'] as const;
const tamanhoParam = new PipeZod(
  z.coerce
    .number()
    .refine((t) => (TAMANHOS_FOTO as readonly number[]).includes(t), 'Tamanho inválido.'),
);

/** A função "Fotos de antes e depois" precisa estar ligada. */
async function exigirFuncaoFotos(tx: Transacao): Promise<void> {
  const conta = await tx.conta.findFirst({ select: { segmento: true, funcoes: true } });
  const ligadas = funcoesDaConta(
    conta?.segmento,
    Array.isArray(conta?.funcoes) ? (conta.funcoes as string[]) : null,
  );
  if (!ligadas.includes('fotos'))
    throw Erros.requisicaoInvalida(
      'funcao_desligada',
      'As fotos de antes e depois estão desligadas. Ligue em Configurações → Funções.',
    );
}

@ApiTags('Ficha e anamnese')
@ApiBearerAuth()
@Controller('fotos-cliente')
export class FotosClienteController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  private chave(contaId: string) {
    return chaveDaConta(this.config.plataforma.chave, contaId, 'foto-cliente');
  }

  @Get('cliente/:clienteId')
  @Papeis(...QUEM_ATENDE)
  @ApiOperation({ summary: 'Fotos do cliente (só a lista; ver exige a permissão)' })
  lista(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
  ): Promise<{ fotos: FotoClienteResumo[]; podeVer: boolean }> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoFotos(tx);
      const fotos = await tx.fotoCliente.findMany({
        where: { clienteId },
        orderBy: { criadoEm: 'desc' },
        include: { enviadaPor: { select: { nome: true } } },
      });
      return {
        podeVer: await podeVerFichaClinica(tx),
        fotos: fotos.map((f) => ({
          id: f.id,
          momento: f.momento as MomentoFoto,
          legenda: f.legenda,
          enviadaEm: f.criadoEm.toISOString(),
          enviadaPor: f.enviadaPor?.nome ?? null,
        })),
      };
    });
  }

  @Post('cliente/:clienteId')
  @Papeis(...QUEM_ATENDE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Enviar foto de antes ou depois (refeita sem dados da câmera, cifrada)',
  })
  async enviar(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
    @Corpo(envioFotoClienteSchema) d: EnvioFotoCliente,
  ): Promise<{ id: string }> {
    const foto = await processarFoto(d.dados);
    const quem = Contexto.usuario();
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoFotos(tx);
      if (!(await tx.cliente.findUnique({ where: { id: clienteId } })))
        throw Erros.naoEncontrado('Cliente não encontrado.');
      if ((await tx.fotoCliente.count({ where: { clienteId } })) >= LIMITE_FOTOS_CLIENTE)
        throw Erros.requisicaoInvalida(
          'limite_fotos',
          `Este cliente já tem ${LIMITE_FOTOS_CLIENTE} fotos. Apague as antigas para enviar mais.`,
        );
      const linha = await tx.fotoCliente.create({
        data: {
          clienteId,
          momento: d.momento,
          legenda: d.legenda || null,
          largura: foto.largura,
          altura: foto.altura,
          bytes: foto.bytes,
          enviadaPorId: quem.id,
        },
      });
      // Dentro da transação: se gravar o arquivo falhar, a linha também não fica.
      await gravarFotoPrivada(this.config.fotosDir, linha.id, foto, this.chave(quem.contaId));
      return { id: linha.id };
    });
  }

  @Get(':id/:tamanho')
  @Papeis(...QUEM_ATENDE)
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'A foto (permissão "ver ficha clínica"; a abertura fica registrada)' })
  async ver(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('tamanho', tamanhoParam) tamanho: number,
  ): Promise<StreamableFile> {
    const quem = Contexto.usuario();
    const f = await this.banco.daConta(async (tx) => {
      await exigirFuncaoFotos(tx);
      if (!(await podeVerFichaClinica(tx)))
        throw Erros.semPermissao('Você não tem permissão para ver as fotos. Peça ao dono.');
      const foto = await tx.fotoCliente.findUnique({ where: { id } });
      if (!foto) throw Erros.naoEncontrado('Foto não encontrada.');
      // A miniatura da lista não conta; abrir a foto grande, sim.
      if (tamanho === TAMANHOS_FOTO[TAMANHOS_FOTO.length - 1])
        await tx.leituraFicha.create({
          data: { clienteId: foto.clienteId, usuarioId: quem.id, acao: 'ver_foto' },
        });
      return foto;
    });
    const dados = await lerFotoPrivada(
      this.config.fotosDir,
      f.id,
      tamanho,
      this.chave(quem.contaId),
    );
    if (!dados) throw Erros.naoEncontrado('Foto não encontrada.');
    return new StreamableFile(dados);
  }

  @Delete(':id')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Apagar a foto (o arquivo também)' })
  async apagar(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.banco.daConta(async (tx) => {
      const f = await tx.fotoCliente.findUnique({ where: { id } });
      if (!f) throw Erros.naoEncontrado('Foto não encontrada.');
      await tx.fotoCliente.delete({ where: { id } });
      await auditar(tx, {
        entidade: 'foto_cliente',
        entidadeId: id,
        acao: 'apagar',
        antes: { clienteId: f.clienteId, momento: f.momento },
      });
    });
    await apagarFotoPrivada(this.config.fotosDir, id);
  }
}
