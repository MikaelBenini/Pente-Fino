import { Controller, Get, HttpCode, HttpStatus, Inject, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  aplicarPadroesDoNicho,
  MODELO_SERVICOS,
  modelosDeServico,
  textosProntosNoVocabulario,
} from '@pente-fino/db';
import {
  dataLocal,
  SEGMENTOS,
  segmentosParaEscolher,
  servicoSchema,
  type Segmento,
  temAgenda,
} from '@pente-fino/shared';
import { z } from 'zod';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { data } from '../comum/escopo.js';
import { Corpo } from '../comum/validacao.js';
import { emSequencia } from '../comum/sequencia.js';

const servicosIniciaisSchema = z.object({
  servicos: z
    .array(servicoSchema.extend({ preco: z.number().int().min(0).max(10_000_000) }))
    .min(1, { error: 'Escolha pelo menos um serviço.' })
    .max(60),
});

export interface EstadoConfiguracao {
  configurada: boolean;
  unidades: number;
  servicos: number;
  servicosComPreco: number;
  profissionais: number;
  /** Modelos sugeridos (nome, duração, custo, extra, peso e preço). */
  modelos: typeof MODELO_SERVICOS;
  /** Tipo de negócio da conta e os que a licença aceita (mais de um: o primeiro acesso pergunta). */
  segmento: Segmento;
  segmentosDaLicenca: readonly Segmento[];
}

@ApiTags('Configuração guiada')
@ApiBearerAuth()
@Controller('configuracao')
export class ConfiguracaoController {
  constructor(@Inject(BancoService) private readonly banco: BancoService) {}

  @Get('estado')
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Em que ponto está a configuração da conta' })
  estado(): Promise<EstadoConfiguracao> {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findUniqueOrThrow({ where: { id: Contexto.usuario().contaId } });
      const [unidades, servicos, comPreco, profissionais] = await emSequencia([
        tx.unidade.count({ where: { ativa: true } }),
        tx.servico.count({ where: { ativo: true } }),
        tx.servico.count({ where: { ativo: true, precos: { some: {} } } }),
        tx.profissional.count({ where: { ativo: true } }),
      ]);
      return {
        configurada: conta.configuradaEm !== null,
        unidades,
        servicos,
        servicosComPreco: comPreco,
        profissionais,
        // Os serviços prontos do tipo de negócio da conta (Fase 1b).
        modelos: modelosDeServico(conta.segmento),
        segmento: conta.segmento,
        segmentosDaLicenca: segmentosParaEscolher(conta.licenca, conta.segmento),
      };
    });
  }

  @Post('servicos')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Criar os serviços escolhidos com preço em todas as unidades (a partir de hoje)',
  })
  servicos(@Corpo(servicosIniciaisSchema) { servicos }: z.infer<typeof servicosIniciaisSchema>) {
    const hoje = dataLocal(new Date());
    return this.banco.daConta(async (tx) => {
      const unidades = await tx.unidade.findMany({ where: { ativa: true } });
      const existentes = new Set(
        (await tx.servico.findMany({ where: { excluidoEm: null }, select: { nome: true } })).map(
          (s) => s.nome.toLowerCase(),
        ),
      );
      const repetidos = servicos
        .filter((s) => existentes.has(s.nome.toLowerCase()))
        .map((s) => s.nome);
      if (repetidos.length) throw Erros.conflito(`Já cadastrado: ${repetidos.join(', ')}.`);
      for (const { preco, ...dados } of servicos) {
        const s = await tx.servico.create({
          data: { ...dados, unidadeIds: unidades.map((u) => u.id) },
        });
        await tx.precoServico.createMany({
          data: unidades.map((u) => ({
            servicoId: s.id,
            unidadeId: u.id,
            valor: preco,
            vigenciaInicio: data(hoje),
          })),
        });
      }
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: Contexto.usuario().contaId,
        acao: 'servicos_iniciais',
        depois: { servicos: servicos.map((s) => s.nome) },
      });
      return { criados: servicos.length };
    });
  }

  /**
   * Primeiro acesso (Fase 1b, S7): o dono confirma o tipo de negócio dentro da licença (Beleza:
   * salão ou unhas; Atendimento: qualquer um). Só antes de concluir a configuração; depois, só a
   * administração troca (ADR 0015). O menu e as mensagens prontas do bot que ninguém editou
   * passam para o vocabulário novo.
   */
  @Put('segmento')
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Primeiro acesso: confirmar o tipo de negócio dentro da licença' })
  segmento(@Corpo(z.object({ segmento: z.enum(SEGMENTOS) })) { segmento }: { segmento: Segmento }) {
    return this.banco.daConta(async (tx) => {
      const conta = await tx.conta.findUniqueOrThrow({ where: { id: Contexto.usuario().contaId } });
      if (conta.configuradaEm)
        throw Erros.conflito(
          'A configuração inicial já foi concluída. Para mudar o tipo de negócio, fale com o suporte.',
        );
      if (!segmentosParaEscolher(conta.licenca, conta.segmento).includes(segmento))
        throw Erros.validacao([
          { campo: 'segmento', mensagem: 'Esse tipo de negócio não faz parte da sua licença.' },
        ]);
      await tx.conta.update({ where: { id: conta.id }, data: { segmento } });
      // Nicho do Bot de WhatsApp (recepção ou vendas): a Agenda ou a divisão das conversas.
      const agendaDepois = await aplicarPadroesDoNicho(tx);
      // Bot: o menu e as mensagens prontas que ninguém editou passam para o vocabulário novo.
      await textosProntosNoVocabulario(
        tx,
        { segmento: conta.segmento, agenda: temAgenda(conta.licenca, conta.agendaContratada) },
        { segmento, agenda: agendaDepois },
      );
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: conta.id,
        acao: 'segmento_inicial',
        antes: { segmento: conta.segmento },
        depois: { segmento },
      });
      return { segmento, modelos: modelosDeServico(segmento) };
    });
  }

  @Post('concluir')
  @Papeis('dono')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marcar a configuração guiada como concluída' })
  concluir() {
    return this.banco.daConta(async (tx) => {
      await tx.conta.update({
        where: { id: Contexto.usuario().contaId },
        data: { configuradaEm: new Date() },
      });
      return { configurada: true };
    });
  }
}
