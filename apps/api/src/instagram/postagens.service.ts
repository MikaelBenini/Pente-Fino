import { Inject, Injectable, Logger } from '@nestjs/common';
import { caminhoDaFotoInstagram, type Transacao } from '@pente-fino/db';
import {
  erroDoHorarioDaPostagem,
  MAXIMO_FOTOS_POSTAGEM,
  POSTAGEM_EDITAVEL,
  type FotoPostagem,
  type PostagemInstagramEntrada,
  type PostagensInstagram,
  type StatusPostagem,
} from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade, filtroUnidade, GESTAO } from '../comum/escopo.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { Filas } from '../filas/filas.module.js';
import {
  apagarFotosPostagem,
  gravarFotoPostagem,
  processarFotoPostagem,
} from './fotos-postagem.js';

/** Fotos enviadas e ainda não usadas por conta (folga para algumas postagens abertas ao mesmo tempo). */
const MAXIMO_FOTOS_SOLTAS = MAXIMO_FOTOS_POSTAGEM * 5;
const ULTIMAS_PUBLICADAS = 30;
const EDITAVEIS = [...POSTAGEM_EDITAVEL];

/** Postagens do Instagram (ADR 0026, I4). Quem publica é o worker; aqui se guarda e se agenda. */
@Injectable()
export class PostagensInstagramService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(Filas) private readonly filas: Filas,
  ) {}

  private readonly logger = new Logger('Instagram');

  private foto(f: { id: string; largura: number; altura: number }): FotoPostagem {
    return {
      id: f.id,
      url: caminhoDaFotoInstagram(this.config.plataforma.chave, f.id),
      largura: f.largura,
      altura: f.altura,
    };
  }

  async listar(): Promise<PostagensInstagram> {
    const daUnidade = filtroUnidade(GESTAO);
    const fotos = { orderBy: { ordem: 'asc' as const } };
    const { contas, pendentes, publicadas } = await this.banco.daConta(async (tx) => ({
      contas: await tx.instagramConexao.findMany({
        where: daUnidade,
        orderBy: { criadoEm: 'asc' },
        select: {
          unidadeId: true,
          usuario: true,
          status: true,
          unidade: { select: { nome: true } },
        },
      }),
      pendentes: await tx.instagramPostagem.findMany({
        where: { ...daUnidade, status: { not: 'publicada' } },
        orderBy: [{ agendadaPara: { sort: 'asc', nulls: 'last' } }, { criadoEm: 'desc' }],
        take: 200,
        include: { fotos },
      }),
      publicadas: await tx.instagramPostagem.findMany({
        where: { ...daUnidade, status: 'publicada' },
        orderBy: { publicadaEm: 'desc' },
        take: ULTIMAS_PUBLICADAS,
        include: { fotos },
      }),
    }));
    return {
      contas: contas.map((c) => ({
        unidadeId: c.unidadeId,
        unidade: c.unidade.nome,
        usuario: c.usuario,
        conectado: c.status === 'conectado',
      })),
      postagens: [...pendentes, ...publicadas].map((p) => ({
        id: p.id,
        unidadeId: p.unidadeId,
        legenda: p.legenda,
        status: p.status as StatusPostagem,
        agendadaPara: p.agendadaPara?.toISOString() ?? null,
        publicadaEm: p.publicadaEm?.toISOString() ?? null,
        link: p.link,
        erro: p.erro,
        fotos: p.fotos.map((f) => this.foto(f)),
      })),
    };
  }

  async enviarFoto(base64: string): Promise<FotoPostagem> {
    const pronta = await processarFotoPostagem(base64);
    const { linha, velhas } = await this.banco.daConta(async (tx) => {
      // Fotos enviadas e nunca usadas há mais de um dia saem aqui (o worker não apaga arquivos).
      const velhas = await tx.instagramFoto.findMany({
        where: { postagemId: null, criadoEm: { lt: new Date(Date.now() - 86_400_000) } },
        select: { id: true },
        take: 100,
      });
      await tx.instagramFoto.deleteMany({
        where: { id: { in: velhas.map((v) => v.id) }, postagemId: null },
      });
      if ((await tx.instagramFoto.count({ where: { postagemId: null } })) >= MAXIMO_FOTOS_SOLTAS)
        throw Erros.requisicaoInvalida(
          'limite_fotos',
          'Há muitas fotos enviadas sem postagem. Guarde as postagens abertas e tente de novo.',
        );
      const linha = await tx.instagramFoto.create({
        data: { largura: pronta.largura, altura: pronta.altura },
      });
      await gravarFotoPostagem(this.config.fotosDir, linha.id, pronta.dados);
      return { linha, velhas };
    });
    await apagarFotosPostagem(
      this.config.fotosDir,
      velhas.map((v) => v.id),
    );
    return this.foto(linha);
  }

  async salvar(id: string | null, d: PostagemInstagramEntrada): Promise<PostagensInstagram> {
    exigirUnidade(d.unidadeId, GESTAO);
    const agora = new Date();
    const quando =
      d.acao === 'agora' ? agora : d.acao === 'agendar' ? new Date(d.agendadaPara!) : null;
    if (d.acao === 'agendar') {
      const erro = erroDoHorarioDaPostagem(quando!, agora);
      if (erro) throw Erros.requisicaoInvalida('horario_postagem', erro);
    }
    const postagemId = await this.banco.daConta(async (tx) => {
      const unidade = await tx.unidade.findFirst({
        where: { id: d.unidadeId },
        select: { instagramConexao: { select: { status: true } } },
      });
      if (!unidade) throw Erros.naoEncontrado('Unidade não encontrada.');
      if (d.acao !== 'rascunho' && unidade.instagramConexao?.status !== 'conectado')
        throw Erros.requisicaoInvalida(
          'instagram_desconectado',
          'O Instagram desta unidade não está conectado. Guarde como rascunho ou conecte a conta.',
        );
      const dados = {
        unidadeId: d.unidadeId,
        legenda: d.legenda,
        status: d.acao === 'rascunho' ? 'rascunho' : 'agendada',
        agendadaPara: quando,
        proximaEm: quando,
        // Mudou a postagem: começa do zero na Meta.
        tentativas: 0,
        midiaId: null,
        midiaEm: null,
        erro: null,
      };
      const antes = id ? await this.editavel(tx, id) : null;
      let pid = id;
      if (pid) {
        // O worker pode ter pego a postagem agora há pouco: aí não muda mais.
        const { count } = await tx.instagramPostagem.updateMany({
          where: { id: pid, status: { in: EDITAVEIS } },
          data: dados,
        });
        if (count === 0) throw this.jaSaindo();
      } else {
        pid = (
          await tx.instagramPostagem.create({
            data: { ...dados, criadoPorId: Contexto.usuario().id },
            select: { id: true },
          })
        ).id;
      }
      await this.ligarFotos(tx, pid, d.fotos);
      await auditar(tx, {
        entidade: 'instagram_postagem',
        entidadeId: pid,
        acao: `instagram_postagem_${d.acao}`,
        antes: antes && {
          legenda: antes.legenda,
          status: antes.status,
          agendadaPara: antes.agendadaPara?.toISOString() ?? null,
        },
        depois: {
          legenda: d.legenda,
          status: dados.status,
          agendadaPara: quando?.toISOString() ?? null,
          fotos: d.fotos.length,
        },
      });
      return pid;
    });
    // Sem a fila, a passada de minuto em minuto publica do mesmo jeito.
    if (d.acao === 'agora')
      await this.filas.instagramPostagens
        .add('agora', { contaId: Contexto.usuario().contaId, postagemId })
        .catch((e: unknown) => this.logger.warn(`Postagem na fila: ${(e as Error).message}`));
    return this.listar();
  }

  async apagar(id: string): Promise<PostagensInstagram> {
    const fotos = await this.banco.daConta(async (tx) => {
      const p = await this.editavel(tx, id);
      const fotos = await tx.instagramFoto.findMany({
        where: { postagemId: id },
        select: { id: true },
      });
      const { count } = await tx.instagramPostagem.deleteMany({
        where: { id, status: { in: EDITAVEIS } },
      });
      if (count === 0) throw this.jaSaindo();
      const ids = fotos.map((f) => f.id);
      await tx.instagramFoto.deleteMany({ where: { id: { in: ids } } });
      await auditar(tx, {
        entidade: 'instagram_postagem',
        entidadeId: id,
        acao: 'instagram_postagem_apagada',
        antes: {
          legenda: p.legenda,
          status: p.status,
          agendadaPara: p.agendadaPara?.toISOString() ?? null,
        },
        depois: null,
      });
      return ids;
    });
    await apagarFotosPostagem(this.config.fotosDir, fotos);
    return this.listar();
  }

  private jaSaindo() {
    return Erros.conflito('Essa postagem já está saindo ou já foi publicada.');
  }

  private async editavel(tx: Transacao, id: string) {
    const p = await tx.instagramPostagem.findUnique({ where: { id } });
    if (!p) throw Erros.naoEncontrado('Postagem não encontrada.');
    exigirUnidade(p.unidadeId, GESTAO);
    if (!(EDITAVEIS as string[]).includes(p.status)) throw this.jaSaindo();
    return p;
  }

  /** Liga as fotos na ordem; as que saíram ficam soltas e são apagadas depois de um dia. */
  private async ligarFotos(tx: Transacao, postagemId: string, ids: string[]): Promise<void> {
    const minhas = await tx.instagramFoto.count({
      where: { id: { in: ids }, OR: [{ postagemId: null }, { postagemId }] },
    });
    if (minhas !== ids.length)
      throw Erros.requisicaoInvalida(
        'foto_invalida',
        'Uma das fotos não está mais guardada. Envie de novo.',
      );
    await tx.instagramFoto.updateMany({
      where: { postagemId, id: { notIn: ids } },
      data: { postagemId: null },
    });
    for (const [ordem, id] of ids.entries())
      await tx.instagramFoto.update({ where: { id }, data: { postagemId, ordem } });
  }
}
