// Ficha e anamnese (Fase 1d, E1 e E5; ADR 0017). O dono monta os modelos (ou usa as fichas prontas
// do tipo de negócio); a recepção preenche com o cliente ou manda o link para ele responder
// sozinho. As respostas ficam cifradas com a chave da conta; abrir exige a permissão "ver ficha
// clínica" (o dono sempre tem) e toda abertura fica em leitura_ficha.
import { createHash } from 'node:crypto';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { assinarLinkFicha, chaveDaConta, cifrar, decifrar, type Transacao } from '@pente-fino/db';
import {
  alertasDaFicha,
  conferirRespostas,
  temTermo,
  DIAS_LINK_FICHA,
  fichaModeloSchema,
  fichasProntas,
  funcoesDaConta,
  type FichaAberta,
  type FichaModeloDetalhe,
  type FichaModeloEntrada,
  type FichaResumo,
  type Pergunta,
  type Respostas,
} from '@pente-fino/shared';
import { z } from 'zod';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { Corpo } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';

const BALCAO = ['dono', 'gestor', 'recepcao'] as const;

const respostasSchema = z.object({
  modeloId: z.uuid(),
  aceitouTermo: z.boolean().optional(),
  respostas: z.record(z.string(), z.union([z.boolean(), z.string().max(2000)])),
});
const linkSchema = z.object({ clienteId: z.uuid(), modeloId: z.uuid() });
const permissaoSchema = z.object({ veFichaClinica: z.boolean() });

/** A função "Ficha e anamnese" precisa estar ligada. */
export async function exigirFuncaoAnamnese(tx: Transacao): Promise<{ segmento: string }> {
  const conta = await tx.conta.findFirst({ select: { segmento: true, funcoes: true } });
  const ligadas = funcoesDaConta(
    conta?.segmento,
    Array.isArray(conta?.funcoes) ? (conta.funcoes as string[]) : null,
  );
  if (!ligadas.includes('anamnese'))
    throw Erros.requisicaoInvalida(
      'funcao_desligada',
      'A ficha e anamnese está desligada. Ligue em Configurações → Funções.',
    );
  return { segmento: conta!.segmento };
}

/** Pode abrir a ficha clínica e as fotos: o dono sempre; os demais, com a permissão do dono. */
export async function podeVerFichaClinica(tx: Transacao): Promise<boolean> {
  const quem = Contexto.usuario();
  if (quem.papeis.some((p) => p.papel === 'dono')) return true;
  const u = await tx.usuario.findUnique({
    where: { id: quem.id },
    select: { veFichaClinica: true },
  });
  return u?.veFichaClinica ?? false;
}

/** Grava uma ficha preenchida (pela recepção ou pelo link): confere e cifra as respostas. */
export async function gravarFicha(
  tx: Transacao,
  chave: Buffer,
  d: {
    contaId: string;
    clienteId: string;
    modelo: { id: string; nome: string; perguntas: unknown; termo: string | null };
    respostas: Respostas;
    aceitouTermo?: boolean;
    usuarioId: string | null;
  },
): Promise<string> {
  const perguntas = d.modelo.perguntas as Pergunta[];
  const r = conferirRespostas(perguntas, d.respostas);
  // Termo de consentimento (E4): sem o aceite, a ficha não grava.
  const termo = temTermo(d.modelo.termo) ? d.modelo.termo.trim() : null;
  if (termo && !d.aceitouTermo)
    r.erros.push({ campo: 'aceitouTermo', mensagem: 'Para continuar, leia e aceite o termo.' });
  if (r.erros.length) throw Erros.validacao(r.erros);
  const f = await tx.fichaCliente.create({
    data: {
      clienteId: d.clienteId,
      modeloId: d.modelo.id,
      nome: d.modelo.nome,
      perguntas: perguntas as object[],
      respostas: cifrar(JSON.stringify(r.respostas), chaveDaConta(chave, d.contaId)),
      preenchidaPorId: d.usuarioId,
      ...(termo
        ? {
            termoTexto: termo,
            termoHash: createHash('sha256').update(termo, 'utf8').digest('hex'),
            termoAceitoEm: new Date(),
          }
        : {}),
    },
  });
  await tx.leituraFicha.create({
    data: { fichaId: f.id, clienteId: d.clienteId, usuarioId: d.usuarioId, acao: 'preencher' },
  });
  return f.id;
}

@ApiTags('Ficha e anamnese')
@ApiBearerAuth()
@Controller('fichas')
export class FichasController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  /** Pode abrir a ficha clínica: o dono sempre; os demais, com a permissão dada pelo dono. */
  private podeVer(tx: Transacao): Promise<boolean> {
    return podeVerFichaClinica(tx);
  }

  @Get('modelos')
  @Papeis(...BALCAO)
  @ApiOperation({ summary: 'Modelos de ficha da conta, com os serviços que pedem cada um' })
  modelos(): Promise<FichaModeloDetalhe[]> {
    return this.banco.daConta(async (tx) => {
      const lista = await tx.fichaModelo.findMany({
        orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
      });
      const ids = [...new Set(lista.flatMap((m) => m.servicoIds))];
      const servicos = ids.length
        ? await tx.servico.findMany({
            where: { id: { in: ids } },
            select: { id: true, nome: true },
          })
        : [];
      return lista.map((m) => ({
        id: m.id,
        nome: m.nome,
        perguntas: m.perguntas as Pergunta[],
        servicoIds: m.servicoIds,
        ativo: m.ativo,
        termo: m.termo,
        servicos: m.servicoIds
          .map((id) => servicos.find((s) => s.id === id)?.nome)
          .filter((n): n is string => !!n),
      }));
    });
  }

  @Get('prontas')
  @Papeis('dono')
  @ApiOperation({ summary: 'Fichas prontas do tipo de negócio, para usar com um clique' })
  prontas(): Promise<FichaModeloEntrada[]> {
    return this.banco.daConta(async (tx) => {
      const { segmento } = await exigirFuncaoAnamnese(tx);
      return [...fichasProntas(segmento)];
    });
  }

  private async conferirServicos(tx: Transacao, ids: string[]) {
    if (!ids.length) return;
    const n = await tx.servico.count({ where: { id: { in: ids } } });
    if (n !== new Set(ids).size) throw Erros.naoEncontrado('Serviço não encontrado.');
  }

  @Post('modelos')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Novo modelo de ficha (ou uma ficha pronta, ajustada)' })
  criar(@Corpo(fichaModeloSchema) d: FichaModeloEntrada): Promise<{ id: string }> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      await this.conferirServicos(tx, d.servicoIds);
      const m = await tx.fichaModelo.create({
        data: {
          ...d,
          termo: temTermo(d.termo) ? d.termo.trim() : null,
          perguntas: d.perguntas as object[],
        },
      });
      await auditar(tx, { entidade: 'ficha_modelo', entidadeId: m.id, acao: 'criar', depois: d });
      return { id: m.id };
    });
  }

  @Put('modelos/:id')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Alterar o modelo (as fichas já preenchidas guardam as perguntas delas)',
  })
  async alterar(
    @Param('id', ParseUUIDPipe) id: string,
    @Corpo(fichaModeloSchema) d: FichaModeloEntrada,
  ): Promise<void> {
    await this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const antes = await tx.fichaModelo.findUnique({ where: { id } });
      if (!antes) throw Erros.naoEncontrado('Modelo não encontrado.');
      await this.conferirServicos(tx, d.servicoIds);
      await tx.fichaModelo.update({
        where: { id },
        data: {
          ...d,
          termo: temTermo(d.termo) ? d.termo.trim() : null,
          perguntas: d.perguntas as object[],
        },
      });
      await auditar(tx, {
        entidade: 'ficha_modelo',
        entidadeId: id,
        acao: 'alterar',
        antes,
        depois: d,
      });
    });
  }

  @Get('cliente/:clienteId')
  @Papeis(...BALCAO, 'profissional')
  @ApiOperation({ summary: 'Fichas do cliente (só nome e data; abrir exige a permissão)' })
  doCliente(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
  ): Promise<{ fichas: FichaResumo[]; podeVer: boolean }> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const fichas = await tx.fichaCliente.findMany({
        where: { clienteId },
        orderBy: { criadoEm: 'desc' },
        include: { preenchidaPor: { select: { nome: true } } },
        take: 50,
      });
      return {
        podeVer: await this.podeVer(tx),
        fichas: fichas.map((f) => ({
          id: f.id,
          nome: f.nome,
          preenchidaEm: f.criadoEm.toISOString(),
          preenchidaPor:
            f.preenchidaPor?.nome ?? (f.preenchidaPorId ? null : 'O cliente, pelo link'),
        })),
      };
    });
  }

  @Post('cliente/:clienteId')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Preencher a ficha com o cliente, na recepção' })
  preencher(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
    @Corpo(respostasSchema) d: z.infer<typeof respostasSchema>,
  ): Promise<{ id: string }> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const modelo = await tx.fichaModelo.findUnique({ where: { id: d.modeloId } });
      if (!modelo || !modelo.ativo) throw Erros.naoEncontrado('Modelo de ficha não encontrado.');
      if (!(await tx.cliente.findUnique({ where: { id: clienteId } })))
        throw Erros.naoEncontrado('Cliente não encontrado.');
      const quem = Contexto.usuario();
      const id = await gravarFicha(tx, this.config.plataforma.chave, {
        contaId: quem.contaId,
        clienteId,
        modelo,
        respostas: d.respostas,
        aceitouTermo: d.aceitouTermo,
        usuarioId: quem.id,
      });
      return { id };
    });
  }

  @Post('link')
  @Papeis(...BALCAO)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Link para o cliente responder a ficha sozinho (uso único, 7 dias)' })
  link(
    @Corpo(linkSchema) d: z.infer<typeof linkSchema>,
  ): Promise<{ link: string; expiraEm: string }> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const modelo = await tx.fichaModelo.findUnique({ where: { id: d.modeloId } });
      if (!modelo || !modelo.ativo) throw Erros.naoEncontrado('Modelo de ficha não encontrado.');
      if (!(await tx.cliente.findUnique({ where: { id: d.clienteId } })))
        throw Erros.naoEncontrado('Cliente não encontrado.');
      const expiraEm = new Date(Date.now() + DIAS_LINK_FICHA * 86_400_000);
      const l = await tx.linkFicha.create({
        data: { clienteId: d.clienteId, modeloId: d.modeloId, expiraEm },
      });
      const token = assinarLinkFicha(
        this.config.plataforma.chave,
        Contexto.usuario().contaId,
        l.id,
      );
      return { link: `${this.config.appUrl}/ficha?t=${token}`, expiraEm: expiraEm.toISOString() };
    });
  }

  @Get('permissoes')
  @Papeis('dono')
  @ApiOperation({ summary: 'Quem da equipe pode ver as fichas clínicas' })
  permissoes(): Promise<{ id: string; nome: string; dono: boolean; veFichaClinica: boolean }[]> {
    return this.banco.daConta(async (tx) => {
      const lista = await tx.usuario.findMany({
        where: { ativo: true },
        orderBy: { nome: 'asc' },
        select: { id: true, nome: true, veFichaClinica: true, papeis: { select: { papel: true } } },
      });
      return lista.map((u) => {
        const dono = u.papeis.some((p) => p.papel === 'dono');
        return { id: u.id, nome: u.nome, dono, veFichaClinica: dono || u.veFichaClinica };
      });
    });
  }

  @Put('permissao/:usuarioId')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Dar ou tirar a permissão "ver ficha clínica" de alguém da equipe' })
  async permissao(
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Corpo(permissaoSchema) d: z.infer<typeof permissaoSchema>,
  ): Promise<void> {
    await this.banco.daConta(async (tx) => {
      const u = await tx.usuario.findUnique({ where: { id: usuarioId } });
      if (!u) throw Erros.naoEncontrado('Usuário não encontrado.');
      await tx.usuario.update({
        where: { id: usuarioId },
        data: { veFichaClinica: d.veFichaClinica },
      });
      await auditar(tx, {
        entidade: 'usuario',
        entidadeId: usuarioId,
        acao: 'permissao_ficha_clinica',
        antes: { veFichaClinica: u.veFichaClinica },
        depois: d,
      });
    });
  }

  @Get('leituras/cliente/:clienteId')
  @Papeis('dono')
  @ApiOperation({ summary: 'Quem abriu ou preencheu as fichas do cliente, e quando (LGPD)' })
  leituras(
    @Param('clienteId', ParseUUIDPipe) clienteId: string,
  ): Promise<{ acao: string; quem: string; em: string; ficha: string | null }[]> {
    return this.banco.daConta(async (tx) => {
      const lista = await tx.leituraFicha.findMany({
        where: { clienteId },
        orderBy: { criadoEm: 'desc' },
        include: { usuario: { select: { nome: true } }, ficha: { select: { nome: true } } },
        take: 200,
      });
      return lista.map((l) => ({
        acao: l.acao,
        quem: l.usuario?.nome ?? 'O cliente, pelo link',
        em: l.criadoEm.toISOString(),
        ficha: l.ficha?.nome ?? null,
      }));
    });
  }

  // Por último: senão "permissoes" e as outras rotas fixas cairiam aqui como id.
  @Get(':id')
  @Papeis(...BALCAO, 'profissional')
  @ApiOperation({
    summary: 'Abrir a ficha (permissão "ver ficha clínica"; a leitura fica registrada)',
  })
  abrir(@Param('id', ParseUUIDPipe) id: string): Promise<FichaAberta> {
    return this.banco.daConta(async (tx) => {
      await exigirFuncaoAnamnese(tx);
      if (!(await this.podeVer(tx)))
        throw Erros.semPermissao('Você não tem permissão para ver fichas clínicas. Peça ao dono.');
      const f = await tx.fichaCliente.findUnique({
        where: { id },
        include: { preenchidaPor: { select: { nome: true } } },
      });
      if (!f) throw Erros.naoEncontrado('Ficha não encontrada.');
      const quem = Contexto.usuario();
      await tx.leituraFicha.create({
        data: { fichaId: f.id, clienteId: f.clienteId, usuarioId: quem.id, acao: 'ver' },
      });
      const perguntas = f.perguntas as Pergunta[];
      const respostas = JSON.parse(
        decifrar(f.respostas, chaveDaConta(this.config.plataforma.chave, quem.contaId)),
      ) as Respostas;
      return {
        id: f.id,
        nome: f.nome,
        preenchidaEm: f.criadoEm.toISOString(),
        preenchidaPor: f.preenchidaPor?.nome ?? (f.preenchidaPorId ? null : 'O cliente, pelo link'),
        perguntas,
        respostas,
        alertas: alertasDaFicha(perguntas, respostas),
        termo:
          f.termoTexto && f.termoHash && f.termoAceitoEm
            ? { texto: f.termoTexto, hash: f.termoHash, aceitoEm: f.termoAceitoEm.toISOString() }
            : null,
      };
    });
  }
}
