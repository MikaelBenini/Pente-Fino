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
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma, usadasDoPacote, type Transacao } from '@pente-fino/db';
import {
  dataLocal,
  envioFotoSchema,
  erroNaFaixaPrecoLivre,
  type EnvioFoto,
  novosPrecosSchema,
  type ConfigPrecoLivre,
  servicoSchema,
  temAlgumPapel,
  type NovosPrecosEntrada,
  type PrecoVigente,
  type ServicoDetalhe,
  type ServicoEntrada,
  type TabelaPrecos,
  urlDaFoto,
} from '@pente-fino/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { data, dataTexto, filtroUnidade, TODOS } from '../comum/escopo.js';
import { Consulta, Corpo } from '../comum/validacao.js';
import { emSequencia } from '../comum/sequencia.js';
import { unidadesDoCatalogo } from '../comum/catalogo.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { apagarFoto, gravarFoto, gravarFotoWhatsapp, processarFoto } from '../site/fotos.js';

const servicoParcialSchema = servicoSchema.partial();
const consultaPrecosSchema = z.object({
  data: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida.' })
    .optional(),
});

/** Recepção e barbeiro veem preço, mas não custo (docs: matriz de permissões). */
function podeVerCusto(): boolean {
  return temAlgumPapel(Contexto.usuario().papeis, ['dono', 'gestor']);
}

const configPrecoLivreSchema = z.object({ barbeiroDigita: z.boolean() });

/** O serviço como a tela recebe (o custo de produto só para dono e gestor). */
function paraDetalhe(
  s: {
    id: string;
    nome: string;
    categoria: string | null;
    descricao: string | null;
    retornoDias: number | null;
    duracaoMin: number;
    custoProduto: number;
    ehExtra: boolean;
    pesoAtendimento: number;
    ativo: boolean;
    precoLivre: boolean;
    precoMinimo: number | null;
    precoMaximo: number | null;
    unidadeIds: string[];
    fotoId?: string | null;
  },
  custo = true,
): ServicoDetalhe {
  return {
    id: s.id,
    nome: s.nome,
    categoria: s.categoria,
    descricao: s.descricao,
    retornoDias: s.retornoDias,
    duracaoMin: s.duracaoMin,
    custoProduto: custo ? s.custoProduto : 0,
    ehExtra: s.ehExtra,
    pesoAtendimento: s.pesoAtendimento,
    ativo: s.ativo,
    precoLivre: s.precoLivre,
    precoMinimo: s.precoMinimo,
    precoMaximo: s.precoMaximo,
    unidadeIds: s.unidadeIds,
    fotoUrl: s.fotoId ? urlDaFoto(s.fotoId, 640) : null,
  };
}

/** Faixa do preço livre: mínimo até o máximo (400 com o campo, como a validação do formulário). */
function conferirFaixa(regra: {
  precoLivre: boolean;
  precoMinimo: number | null;
  precoMaximo: number | null;
}): void {
  const erro = erroNaFaixaPrecoLivre(regra);
  if (erro) throw Erros.validacao([{ campo: 'precoMinimo', mensagem: erro }]);
}

/** Cliente que já pagou (clube ou pacote) não pode ficar sem o serviço: diz o que resolver antes. */
async function conferirUsoDoServico(tx: Transacao, servicoId: string): Promise<void> {
  const planos = await tx.itemClube.findMany({
    where: {
      servicos: { some: { servicoId } },
      OR: [{ ativo: true }, { adesoes: { some: { canceladaEm: null } } }],
    },
    select: { nome: true },
  });
  if (planos.length)
    throw Erros.conflito(
      `Este serviço está no clube (${planos.map((p) => p.nome).join(', ')}). Tire o serviço do plano antes de excluir.`,
    );
  const aVenda = await tx.pacote.findMany({
    where: { servicoId, ativo: true },
    select: { nome: true },
  });
  if (aVenda.length)
    throw Erros.conflito(
      `Este serviço está em pacotes à venda (${aVenda.map((p) => p.nome).join(', ')}). Desative o pacote antes de excluir.`,
    );
  const vendidos = await tx.pacoteCliente.findMany({
    where: { servicoId, canceladoEm: null, validoAte: { gte: data(dataLocal(new Date())) } },
    select: { id: true, sessoes: true },
  });
  for (const v of vendidos)
    if ((await usadasDoPacote(tx, v.id)) < v.sessoes)
      throw Erros.conflito(
        'Há clientes com sessões deste serviço para usar, já pagas. Exclua quando os pacotes deles terminarem, ou só desative.',
      );
}

function nomeRepetido(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
    throw Erros.conflito('Já existe um serviço com esse nome.');
  }
  throw e;
}

@ApiTags('Serviços e preços')
@ApiBearerAuth()
@Controller()
export class ServicosController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  @Get('servicos')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Catálogo de serviços (custo só para dono e gestor)' })
  async listar(): Promise<ServicoDetalhe[]> {
    const servicos = await this.banco.daConta((tx) =>
      tx.servico.findMany({
        where: { excluidoEm: null },
        orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
      }),
    );
    const custo = podeVerCusto();
    return servicos.map((s) => paraDetalhe(s, custo));
  }

  @Get('servicos/preco-livre')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Quem digita o valor dos serviços com preço livre' })
  async configPrecoLivre(): Promise<ConfigPrecoLivre> {
    const conta = await this.banco.daConta((tx) =>
      tx.conta.findFirstOrThrow({ select: { precoLivreBarbeiro: true } }),
    );
    return { barbeiroDigita: conta.precoLivreBarbeiro };
  }

  @Put('servicos/preco-livre')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Liberar (ou não) o barbeiro para digitar o preço livre' })
  async salvarConfigPrecoLivre(
    @Corpo(configPrecoLivreSchema) d: ConfigPrecoLivre,
  ): Promise<ConfigPrecoLivre> {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findFirstOrThrow();
      await tx.conta.update({
        where: { id: conta.id },
        data: { precoLivreBarbeiro: d.barbeiroDigita },
      });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'preco_livre_barbeiro',
        antes: { barbeiroDigita: conta.precoLivreBarbeiro },
        depois: d,
      });
      return d;
    });
  }

  @Post('servicos')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Novo serviço' })
  async criar(@Corpo(servicoSchema) dados: ServicoEntrada): Promise<ServicoDetalhe> {
    conferirFaixa(dados);
    return this.banco
      .daConta(async (tx) => {
        const unidadeIds = await unidadesDoCatalogo(tx, dados.unidadeIds);
        const s = await tx.servico.create({ data: { ...dados, unidadeIds } });
        await auditar(tx, { entidade: 'servico', entidadeId: s.id, acao: 'criar', depois: dados });
        return paraDetalhe(s);
      })
      .catch(nomeRepetido);
  }

  @Patch('servicos/:id')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Alterar serviço (não muda comandas já lançadas)' })
  async alterar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(servicoParcialSchema) dados: z.infer<typeof servicoParcialSchema>,
  ): Promise<ServicoDetalhe> {
    return this.banco
      .daConta(async (tx) => {
        const antes = await tx.servico.findUnique({ where: { id, excluidoEm: null } });
        if (!antes) throw Erros.naoEncontrado('Serviço não encontrado.');
        conferirFaixa({
          precoLivre: dados.precoLivre ?? antes.precoLivre,
          precoMinimo: dados.precoMinimo !== undefined ? dados.precoMinimo : antes.precoMinimo,
          precoMaximo: dados.precoMaximo !== undefined ? dados.precoMaximo : antes.precoMaximo,
        });
        const unidadeIds =
          dados.unidadeIds === undefined
            ? undefined
            : await unidadesDoCatalogo(tx, dados.unidadeIds);
        const s = await tx.servico.update({ where: { id }, data: { ...dados, unidadeIds } });
        await auditar(tx, {
          entidade: 'servico',
          entidadeId: id,
          acao: 'alterar',
          antes,
          depois: s,
        });
        return paraDetalhe(s);
      })
      .catch(nomeRepetido);
  }

  @Delete('servicos/:id')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Excluir serviço: sai de todas as telas; histórico, relatórios e horários já marcados ficam',
  })
  async excluir(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const foto = await this.banco.daConta(async (tx) => {
      const antes = await tx.servico.findUnique({ where: { id, excluidoEm: null } });
      if (!antes) throw Erros.naoEncontrado('Serviço não encontrado.');
      await conferirUsoDoServico(tx, id);
      // Sem unidade, nenhum catálogo, cópia ou plano consegue usar de novo.
      await tx.servico.update({
        where: { id },
        data: { excluidoEm: new Date(), ativo: false, unidadeIds: [], fotoId: null },
      });
      await auditar(tx, { entidade: 'servico', entidadeId: id, acao: 'excluir', antes });
      return antes.fotoId;
    });
    if (foto) await apagarFoto(this.config.fotosDir, foto);
  }

  @Post('servicos/:id/foto')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Foto do item (o bot manda quando o cliente pede); refeita sem os dados da câmera',
  })
  async enviarFoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(envioFotoSchema) envio: EnvioFoto,
  ): Promise<ServicoDetalhe> {
    const existe = await this.banco.daConta((tx) =>
      tx.servico.findUnique({ where: { id, excluidoEm: null }, select: { id: true } }),
    );
    if (!existe) throw Erros.naoEncontrado('Serviço não encontrado.');
    const foto = await processarFoto(envio.dados);
    const fotoId = randomUUID();
    await gravarFoto(this.config.fotosDir, fotoId, foto);
    await gravarFotoWhatsapp(this.config.fotosDir, fotoId, foto);
    // Se a gravação no banco falhar, os arquivos novos não ficam soltos no disco.
    const { antiga, s } = await this.banco
      .daConta(async (tx) => {
        const antes = await tx.servico.findUniqueOrThrow({
          where: { id },
          select: { fotoId: true },
        });
        const s = await tx.servico.update({ where: { id }, data: { fotoId } });
        await auditar(tx, {
          entidade: 'servico',
          entidadeId: id,
          acao: 'foto',
          antes: { fotoId: antes.fotoId },
          depois: { fotoId },
        });
        return { antiga: antes.fotoId, s };
      })
      .catch(async (e: unknown) => {
        await apagarFoto(this.config.fotosDir, fotoId);
        throw e;
      });
    if (antiga) await apagarFoto(this.config.fotosDir, antiga);
    return paraDetalhe(s);
  }

  @Delete('servicos/:id/foto')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Tirar a foto do item' })
  async tirarFoto(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const antiga = await this.banco.daConta(async (tx) => {
      const antes = await tx.servico.findUnique({ where: { id }, select: { fotoId: true } });
      if (!antes) throw Erros.naoEncontrado('Serviço não encontrado.');
      if (!antes.fotoId) return null;
      await tx.servico.update({ where: { id }, data: { fotoId: null } });
      await auditar(tx, {
        entidade: 'servico',
        entidadeId: id,
        acao: 'tirar_foto',
        antes: { fotoId: antes.fotoId },
      });
      return antes.fotoId;
    });
    if (antiga) await apagarFoto(this.config.fotosDir, antiga);
  }

  @Get('precos')
  @Papeis(...TODOS)
  @ApiOperation({
    summary: 'Tabela de preços vigente numa data (padrão: hoje) e mudanças programadas',
  })
  async tabela(
    @Consulta(consultaPrecosSchema) consulta: z.infer<typeof consultaPrecosSchema>,
  ): Promise<TabelaPrecos> {
    const dia = consulta.data ?? dataLocal(new Date());
    const precos = await this.banco.daConta((tx) =>
      tx.precoServico.findMany({
        where: { ...filtroUnidade(TODOS), servico: { excluidoEm: null } },
        orderBy: { vigenciaInicio: 'desc' },
      }),
    );
    const vigentes = new Map<string, PrecoVigente>();
    const programados: PrecoVigente[] = [];
    for (const p of precos) {
      const linha = {
        servicoId: p.servicoId,
        unidadeId: p.unidadeId,
        valor: p.valor,
        vigenciaInicio: dataTexto(p.vigenciaInicio),
      };
      if (linha.vigenciaInicio > dia) programados.push(linha);
      else if (!vigentes.has(`${p.servicoId}|${p.unidadeId}`))
        vigentes.set(`${p.servicoId}|${p.unidadeId}`, linha);
    }
    return { data: dia, vigentes: [...vigentes.values()], programados: programados.reverse() };
  }

  @Get('servicos/:id/precos')
  @Papeis(...TODOS)
  @ApiOperation({ summary: 'Histórico de preços do serviço por unidade' })
  async historico(@Param('id', ParseUUIDPipe) id: string): Promise<PrecoVigente[]> {
    const precos = await this.banco.daConta((tx) =>
      tx.precoServico.findMany({
        where: { servicoId: id, ...filtroUnidade(TODOS) },
        orderBy: { vigenciaInicio: 'desc' },
      }),
    );
    return precos.map((p) => ({
      servicoId: p.servicoId,
      unidadeId: p.unidadeId,
      valor: p.valor,
      vigenciaInicio: dataTexto(p.vigenciaInicio),
    }));
  }

  @Post('precos')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Novos preços a partir de uma data (hoje ou depois). O passado não muda.',
  })
  async novosPrecos(
    @Corpo(novosPrecosSchema) { vigenciaInicio, precos }: NovosPrecosEntrada,
  ): Promise<{ gravados: number }> {
    if (vigenciaInicio < dataLocal(new Date())) {
      throw Erros.validacao([
        {
          campo: 'vigenciaInicio',
          mensagem: 'O novo preço vale de hoje em diante; o passado não muda.',
        },
      ]);
    }
    return this.banco.daConta(async (tx) => {
      const servicos = new Set(precos.map((p) => p.servicoId));
      const unidades = new Set(precos.map((p) => p.unidadeId));
      const [nServ, nUni] = await emSequencia([
        tx.servico.count({ where: { id: { in: [...servicos] }, excluidoEm: null } }),
        tx.unidade.count({ where: { id: { in: [...unidades] } } }),
      ]);
      if (nServ !== servicos.size || nUni !== unidades.size)
        throw Erros.naoEncontrado('Serviço ou unidade não encontrado.');

      for (const p of precos) {
        await tx.precoServico.upsert({
          where: {
            contaId_servicoId_unidadeId_vigenciaInicio: {
              contaId: Contexto.usuario().contaId,
              servicoId: p.servicoId,
              unidadeId: p.unidadeId,
              vigenciaInicio: data(vigenciaInicio),
            },
          },
          create: {
            servicoId: p.servicoId,
            unidadeId: p.unidadeId,
            valor: p.valor,
            vigenciaInicio: data(vigenciaInicio),
          },
          update: { valor: p.valor },
        });
      }
      // Preço numa unidade põe o serviço nela ("Disponível em"), se ainda não estava.
      for (const servicoId of servicos) {
        const sv = await tx.servico.findUniqueOrThrow({
          where: { id: servicoId },
          select: { unidadeIds: true },
        });
        const novas = precos
          .filter((p) => p.servicoId === servicoId && !sv.unidadeIds.includes(p.unidadeId))
          .map((p) => p.unidadeId);
        if (novas.length)
          await tx.servico.update({
            where: { id: servicoId },
            data: { unidadeIds: [...new Set([...sv.unidadeIds, ...novas])] },
          });
      }
      await auditar(tx, {
        entidade: 'preco_servico',
        entidadeId: Contexto.usuario().contaId,
        acao: 'novos_precos',
        depois: { vigenciaInicio, precos },
      });
      return { gravados: precos.length };
    });
  }
}
