// Configuração da IA do bot (Fase 4, ADR 0020): modo (chave própria ou créditos), quando entra,
// limite do mês, o gasto e a estimativa antes de ligar. Só onde o bot já responde sozinho (decisão
// do dono em 01/12/2026: recurso "automacoes"). A chave própria nunca volta para a tela.
import { Controller, Delete, Get, HttpCode, HttpStatus, Inject, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { cifrarChaveIa, gastoESaldoDaIa, type Transacao } from '@pente-fino/db';
import {
  estimativaMensalIa,
  lerConfigIa,
  comprarCreditosIaSchema,
  salvarConfigIaSchema,
  type SituacaoIa,
  type SalvarConfigIa,
} from '@pente-fino/shared';
import { Auditada, auditar } from '../auditoria/auditoria.js';
import { ExigeRecurso, Papeis } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { Corpo } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { CreditosIaService } from './creditos-ia.service.js';
import { z } from 'zod';

const comprarSchema = comprarCreditosIaSchema.extend({ documento: z.string().max(20).optional() });

/** Parte das mensagens que chega à IA em cada uso (estimativa conservadora, IA3). */
const FRACAO_NAO_ENTENDER = 0.1;
const FRACAO_CONVERSA = 0.5;

@ApiTags('Assistente com IA')
@ApiBearerAuth()
@ExigeRecurso('automacoes', { soEscrita: true })
@Controller('conta/ia')
export class IaController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(CreditosIaService) private readonly creditos: CreditosIaService,
  ) {}

  private async situacao(tx: Transacao): Promise<SituacaoIa> {
    const agora = new Date();
    const conta = await tx.conta.findFirstOrThrow({ select: { ia: true, iaChaveCifrada: true } });
    const { gastoMesCentavos, saldoMilesimos } = await gastoESaldoDaIa(tx, agora);
    const mensagensMes = await tx.mensagem.count({
      where: {
        direcao: 'entrada',
        criadoEm: { gte: new Date(agora.getTime() - 30 * 86_400_000) },
      },
    });
    return {
      config: lerConfigIa(conta.ia),
      temChave: !!conta.iaChaveCifrada,
      gastoMesCentavos,
      saldoCentavos: Math.max(0, Math.floor(saldoMilesimos / 1000)),
      mensagensMes,
      estimativa: {
        soNaoEntender: estimativaMensalIa({ mensagensMes, fracaoParaIa: FRACAO_NAO_ENTENDER }),
        conversa: estimativaMensalIa({ mensagensMes, fracaoParaIa: FRACAO_CONVERSA }),
      },
    };
  }

  @Get()
  @Papeis('dono', 'gestor')
  @ApiOperation({ summary: 'Assistente com IA: configuração, gasto do mês, saldo e estimativa' })
  ver(): Promise<SituacaoIa> {
    return this.banco.daConta((tx) => this.situacao(tx));
  }

  @Put()
  @Papeis('dono')
  @Auditada()
  @ApiOperation({ summary: 'Ligar, desligar ou ajustar o assistente com IA (a chave é cifrada)' })
  salvar(@Corpo(salvarConfigIaSchema) d: SalvarConfigIa): Promise<SituacaoIa> {
    const { chave, ...config } = d;
    return this.banco.daConta(async (tx) => {
      const contaId = Contexto.usuario().contaId;
      const antes = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { ia: true, iaChaveCifrada: true },
      });
      if (config.modo === 'chave_propria' && !chave && !antes.iaChaveCifrada)
        throw Erros.requisicaoInvalida(
          'chave',
          'Cole a chave da Anthropic para usar a chave própria.',
        );
      await tx.conta.update({
        where: { id: contaId },
        data: {
          ia: config,
          ...(chave
            ? { iaChaveCifrada: cifrarChaveIa(this.config.plataforma.chave, contaId, chave) }
            : {}),
        },
      });
      // A chave nunca vai para a auditoria: só se mudou.
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: contaId,
        acao: 'ia',
        antes: { config: lerConfigIa(antes.ia), temChave: !!antes.iaChaveCifrada },
        depois: { config, chaveNova: !!chave },
      });
      return this.situacao(tx);
    });
  }

  @Post('creditos')
  @Papeis('dono')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Comprar créditos: cria a cobrança no Asaas e devolve o link de pagamento',
  })
  comprarCreditos(@Corpo(comprarSchema) d: z.infer<typeof comprarSchema>) {
    return this.creditos.comprar(d.valorCentavos, d.documento);
  }

  @Delete('chave')
  @Papeis('dono')
  @Auditada()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apagar a chave própria (a IA para, se estiver nesse modo)' })
  apagarChave(): Promise<SituacaoIa> {
    return this.banco.daConta(async (tx) => {
      const contaId = Contexto.usuario().contaId;
      await tx.conta.update({ where: { id: contaId }, data: { iaChaveCifrada: null } });
      await auditar(tx, { entidade: 'conta', entidadeId: contaId, acao: 'ia_chave_apagada' });
      return this.situacao(tx);
    });
  }
}
