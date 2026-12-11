import { Inject, Injectable, Logger } from '@nestjs/common';
import { chaveDaConta, cifrar } from '@pente-fino/db';
import { ErroInstagram, type ProvedorInstagram } from '@pente-fino/instagram';
import type { EstadoInstagram } from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { PROVEDOR_INSTAGRAM } from './provedor.js';

/** Conta do Instagram de cada unidade (ADR 0026): conectar pelo token, ver e desconectar. */
@Injectable()
export class InstagramService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(PROVEDOR_INSTAGRAM) private readonly provedor: ProvedorInstagram,
  ) {}

  private readonly logger = new Logger('Instagram');

  async estado(): Promise<EstadoInstagram> {
    const { appSecret, webhookToken, webhookUrl } = this.config.instagram;
    const unidades = await this.banco.daConta((tx) =>
      tx.unidade.findMany({
        orderBy: { criadoEm: 'asc' },
        select: { id: true, nome: true, instagramConexao: true },
      }),
    );
    return {
      webhook: { url: webhookUrl, pronto: !!appSecret && !!webhookToken },
      unidades: unidades.map((u) => {
        const c = u.instagramConexao;
        return {
          unidadeId: u.id,
          unidade: u.nome,
          conectada: c
            ? {
                usuario: c.usuario,
                status: c.status === 'desconectado' ? 'desconectado' : 'conectado',
                tokenExpiraEm: c.tokenExpiraEm?.toISOString() ?? null,
                ultimoWebhookEm: c.ultimoWebhookEm?.toISOString() ?? null,
                conectadaEm: c.atualizadoEm.toISOString(),
              }
            : null,
        };
      }),
    };
  }

  async conectar(unidadeId: string, token: string): Promise<EstadoInstagram> {
    const { contaId } = Contexto.usuario();
    let conta;
    try {
      conta = await this.provedor.conta(token);
    } catch (e) {
      if (e instanceof ErroInstagram)
        throw Erros.requisicaoInvalida(
          'token_instagram',
          e.tokenRecusado
            ? 'A Meta não aceitou esse token. Gere outro no painel do aplicativo e cole de novo.'
            : e.message,
        );
      throw e;
    }
    const tokenCifrado = cifrar(
      token,
      chaveDaConta(this.config.plataforma.chave, contaId, 'instagram'),
    );
    await this.banco.daConta(async (tx) => {
      const unidade = await tx.unidade.findFirst({
        where: { id: unidadeId },
        select: { id: true },
      });
      if (!unidade) throw Erros.naoEncontrado('Unidade não encontrada.');
      // A mesma conta do Instagram em outra unidade (desta conta): a RLS esconde a de outra conta,
      // e o índice único do banco recusa as duas.
      const outra = await tx.instagramConexao.findFirst({
        where: { igUsuarioId: conta.id, unidadeId: { not: unidadeId } },
        select: { id: true },
      });
      if (outra) throw Erros.conflito('Esse Instagram já está conectado em outra unidade.');
      const antes = await tx.instagramConexao.findUnique({
        where: { unidadeId },
        select: { usuario: true },
      });
      const dados = {
        igUsuarioId: conta.id,
        usuario: conta.usuario,
        tokenCifrado,
        tokenExpiraEm: null,
        status: 'conectado',
      };
      try {
        await tx.instagramConexao.upsert({
          where: { unidadeId },
          create: { unidadeId, ...dados },
          update: dados,
        });
      } catch (e) {
        if ((e as { code?: string }).code === 'P2002')
          throw Erros.conflito('Esse Instagram já está conectado em outro negócio.');
        throw e;
      }
      await auditar(tx, {
        entidade: 'instagram_conexao',
        entidadeId: unidadeId,
        acao: 'instagram_conectado',
        antes: antes ? { usuario: antes.usuario } : null,
        depois: { usuario: conta.usuario },
      });
    });
    // Liga o webhook do aplicativo a esta conta. Se a Meta recusar (aplicativo ainda sem a
    // permissão), conectar vale do mesmo jeito: a tela mostra quando o primeiro aviso chegar.
    await this.provedor
      .assinarWebhook(conta.id, token)
      .catch((e: unknown) =>
        this.logger.warn(`Webhook não assinado para @${conta.usuario}: ${(e as Error).message}`),
      );
    return this.estado();
  }

  async desconectar(unidadeId: string): Promise<EstadoInstagram> {
    await this.banco.daConta(async (tx) => {
      const c = await tx.instagramConexao.findUnique({
        where: { unidadeId },
        select: { id: true, usuario: true },
      });
      if (!c) throw Erros.naoEncontrado('Essa unidade não tem Instagram conectado.');
      await tx.instagramConexao.delete({ where: { id: c.id } });
      await auditar(tx, {
        entidade: 'instagram_conexao',
        entidadeId: unidadeId,
        acao: 'instagram_desconectado',
        antes: { usuario: c.usuario },
        depois: null,
      });
    });
    return this.estado();
  }
}
