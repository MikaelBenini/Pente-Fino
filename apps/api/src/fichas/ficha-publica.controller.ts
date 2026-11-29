// O cliente responde a ficha sozinho, pelo link, antes do atendimento (Fase 1d, E1; pedido do dono
// em 28/11/2026: não passar o roteiro de perguntas na mão). Sem login: o token assinado leva a
// conta e o link; o link vale 7 dias e uma vez só. As respostas saem cifradas como na recepção.
import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { lerLinkFicha, type Transacao } from '@pente-fino/db';
import type { FichaDoLink, Pergunta } from '@pente-fino/shared';
import { z } from 'zod';
import { LimiteAutenticacao, Publico } from '../auth/decoradores.js';
import { BancoService } from '../comum/banco.service.js';
import { Erros } from '../comum/erros.js';
import { Corpo, PipeZod } from '../comum/validacao.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { exigirFuncaoAnamnese, gravarFicha } from './fichas.controller.js';

const tokenParam = new PipeZod(z.string().regex(/^[A-Za-z0-9_-]{60,70}$/, 'Link inválido.'));
const NAO_ABRE = 'Este link não abre mais. Peça um novo à equipe.';
const respostasSchema = z.object({
  aceitouTermo: z.boolean().optional(),
  respostas: z.record(z.string(), z.union([z.boolean(), z.string().max(2000)])),
});

@ApiTags('Público (sem login)')
@Controller('publico/ficha')
export class FichaPublicaController {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
  ) {}

  private conta(token: string) {
    const l = lerLinkFicha(this.config.plataforma.chave, token);
    if (!l) throw Erros.naoEncontrado(NAO_ABRE);
    return l;
  }

  private async link(tx: Transacao, linkId: string) {
    const l = await tx.linkFicha.findUnique({
      where: { id: linkId },
      include: { modelo: true, cliente: { select: { nome: true } } },
    });
    if (!l || l.usadoEm || l.expiraEm < new Date() || !l.modelo.ativo)
      throw Erros.naoEncontrado(NAO_ABRE);
    return l;
  }

  @Get(':token')
  @Publico()
  @ApiOperation({ summary: 'A ficha do link: perguntas e o nome do negócio' })
  ver(@Param('token', tokenParam) token: string): Promise<FichaDoLink> {
    const { contaId, linkId } = this.conta(token);
    return this.banco.naConta(contaId, async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const l = await this.link(tx, linkId);
      const conta = await tx.conta.findUniqueOrThrow({
        where: { id: contaId },
        select: { nome: true },
      });
      return {
        negocio: conta.nome,
        cliente: l.cliente.nome.split(' ')[0] ?? '',
        nome: l.modelo.nome,
        perguntas: l.modelo.perguntas as Pergunta[],
        termo: l.modelo.termo,
        privacidade: `Suas respostas são usadas só para o seu atendimento, ficam protegidas e só a equipe autorizada de ${conta.nome} pode ver. Você pode pedir para apagar quando quiser. (Texto em revisão.)`,
      };
    });
  }

  @Post(':token')
  @Publico()
  @LimiteAutenticacao()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Enviar as respostas (uma vez só)' })
  enviar(
    @Param('token', tokenParam) token: string,
    @Corpo(respostasSchema) d: z.infer<typeof respostasSchema>,
  ): Promise<{ ok: true }> {
    const { contaId, linkId } = this.conta(token);
    return this.banco.naConta(contaId, async (tx) => {
      await exigirFuncaoAnamnese(tx);
      const l = await this.link(tx, linkId);
      // Marca o uso antes de gravar: dois envios ao mesmo tempo não criam duas fichas.
      const marcado = await tx.linkFicha.updateMany({
        where: { id: l.id, usadoEm: null },
        data: { usadoEm: new Date() },
      });
      if (marcado.count === 0) throw Erros.naoEncontrado(NAO_ABRE);
      await gravarFicha(tx, this.config.plataforma.chave, {
        contaId,
        clienteId: l.clienteId,
        modelo: l.modelo,
        respostas: d.respostas,
        aceitouTermo: d.aceitouTermo,
        usuarioId: null,
      });
      return { ok: true };
    });
  }
}
