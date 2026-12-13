// Instagram adicional (ADR 0026), I2 e I3: o Direct que chega pelo webhook (fila instagram-entrada),
// a resposta do bot quando o dono ligou "Responder também no Instagram", e as respostas do bot e da
// equipe que saem (fila instagram-saida). Toda saída passa por prepararEnvioDirect, que confere a
// regra da Meta na hora do envio (podeEnviarNoInstagram).
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  chaveDaConta,
  cifrar,
  concluirPedidosDeExclusao,
  decifrar,
  gravarDirectRecebido,
  guardarNomeDoContato,
  prepararEnvioDirect,
  registrarEnvioDirect,
  tokenDoInstagram,
  type PrismaClient,
} from '@pente-fino/db';
import {
  ErroInstagram,
  ProvedorInstagramFalso,
  ProvedorInstagramMeta,
  type ProvedorInstagram,
} from '@pente-fino/instagram';
import {
  FILA_INSTAGRAM_ENTRADA,
  FILA_INSTAGRAM_POSTAGENS,
  FILA_INSTAGRAM_SAIDA,
  FILA_NOTIFICACOES,
  FILA_WHATSAPP_IA,
  TENTATIVAS_SAIDA_INSTAGRAM,
  TRABALHO_EXCLUSAO_INSTAGRAM,
  type TrabalhoIa,
  type TrabalhoInstagramEntrada,
  type TrabalhoInstagramPostagem,
  type TrabalhoInstagramSaida,
  type TrabalhoNotificacao,
} from '@pente-fino/shared';
import { Queue, Worker, type Job } from 'bullmq';
import { Banco } from './banco.js';
import { Batimento } from './batimento.js';
import {
  publicarAgendadas,
  publicarPostagem,
  type DependenciasPostagens,
} from './instagram-postagens.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';

export interface DependenciasInstagram {
  prisma: PrismaClient;
  provedor: ProvedorInstagram;
  chavePlataforma: Buffer;
  /** Endereço do sistema: o link de agendamento e o link da foto ou do PDF no Direct. */
  appUrl: string;
  /** Respostas do bot para a fila instagram-saida, na ordem. */
  enviar: (contaId: string, mensagemIds: string[]) => Promise<void>;
  /** A IA responde a mensagem (fila da IA, como no WhatsApp). */
  paraIa: (t: TrabalhoIa) => Promise<void>;
  log: (texto: string) => void;
}

/**
 * Grava o Direct (e a resposta do bot, se ligado), põe as respostas na fila de saída e, na
 * primeira mensagem de cada contato, busca o @usuario na Meta.
 */
export async function processarEntradaInstagram(
  d: DependenciasInstagram,
  job: TrabalhoInstagramEntrada,
): Promise<string> {
  const r = await gravarDirectRecebido(d.prisma, job, { appUrl: d.appUrl });
  if (r.repetidas) d.log(`instagram: ${r.repetidas} mensagem(ns) repetida(s) descartada(s)`);
  if (r.saidas.length) await d.enviar(job.contaId, r.saidas);
  for (const ia of r.paraIa)
    await d.paraIa({
      contaId: job.contaId,
      unidadeId: job.unidadeId,
      instancia: '',
      telefone: ia.telefone,
      mensagemId: ia.mensagemId,
    });
  if (r.semNome.length && d.chavePlataforma.length) {
    const cifrado = await tokenDoInstagram(d.prisma, job.contaId, job.unidadeId);
    if (cifrado) {
      const token = decifrar(cifrado, chaveDaConta(d.chavePlataforma, job.contaId, 'instagram'));
      for (const s of r.semNome) {
        const nome = await d.provedor.usuarioDoContato(s.contato, token);
        if (nome) await guardarNomeDoContato(d.prisma, job.contaId, s.sessaoId, nome);
      }
    }
  }
  return `instagram: ${r.novas} mensagem(ns) nova(s), ${r.saidas.length} resposta(s) do bot`;
}

/**
 * Manda a resposta no Direct. Limite da Meta ou falha passageira: lança para a fila tentar de
 * novo mais tarde (1, 2, 4 minutos); token recusado ou última tentativa: marca "falhou".
 */
export async function processarSaidaInstagram(
  d: DependenciasInstagram,
  job: TrabalhoInstagramSaida,
  ultimaTentativa: boolean,
): Promise<string> {
  const p = await prepararEnvioDirect(d.prisma, job.contaId, job.mensagemId);
  if (p.tipo === 'ignorar') return 'instagram: nada a mandar';
  if (p.tipo === 'sem_envio') return `instagram: sem envio (${p.motivo})`;
  const token = decifrar(p.tokenCifrado, chaveDaConta(d.chavePlataforma, job.contaId, 'instagram'));
  let ultimoId = '';
  try {
    for (const texto of p.partes) {
      const r = await d.provedor.enviarTexto(
        { contaIg: p.contaIg, contato: p.contato, texto, token },
        p.autorizacao,
      );
      ultimoId = r.idExterno;
    }
  } catch (e) {
    if (!(e instanceof ErroInstagram)) throw e;
    if (!e.tokenRecusado && !ultimaTentativa) throw e;
    await registrarEnvioDirect(d.prisma, job.contaId, job.mensagemId, {
      erro: e.tokenRecusado
        ? 'A Meta encerrou o acesso. Conecte de novo na aba Instagram, em Conta e bot.'
        : 'A Meta não aceitou a mensagem. Tente de novo em instantes.',
    });
    return `instagram: falhou (${e.message})`;
  }
  await registrarEnvioDirect(d.prisma, job.contaId, job.mensagemId, { idExterno: ultimoId });
  return `instagram: enviada em ${p.partes.length} parte(s)`;
}

/** Conclui os pedidos de exclusão abertos (no webhook e, por garantia, na rotina diária). */
export const concluirExclusoes = (
  d: Pick<DependenciasPostagens, 'prisma' | 'chavePlataforma' | 'avisar'>,
) =>
  concluirPedidosDeExclusao(d.prisma, {
    tokenVazio: (contaId) =>
      cifrar('apagado', chaveDaConta(d.chavePlataforma, contaId, 'instagram')),
    avisar: d.avisar,
  });

@Injectable()
export class InstagramProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Instagram');
  private entrada?: Worker<TrabalhoInstagramEntrada>;
  private saida?: Worker<TrabalhoInstagramSaida>;
  private filaSaida?: Queue<TrabalhoInstagramSaida>;
  private filaIa?: Queue<TrabalhoIa>;
  private postagens?: Worker<TrabalhoInstagramPostagem>;
  private filaPostagens?: Queue<TrabalhoInstagramPostagem>;
  private notificacoes?: Queue<TrabalhoNotificacao>;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
    @Inject(Batimento) private readonly batimento: Batimento,
  ) {}

  onModuleInit(): void {
    const connection = { url: this.config.REDIS_URL };
    const filaSaida = new Queue<TrabalhoInstagramSaida>(FILA_INSTAGRAM_SAIDA, {
      connection,
      defaultJobOptions: {
        ...TENTATIVAS_SAIDA_INSTAGRAM,
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    const filaIa = new Queue<TrabalhoIa>(FILA_WHATSAPP_IA, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 1_000 }, removeOnFail: { count: 5_000 } },
    });
    this.filaSaida = filaSaida;
    this.filaIa = filaIa;
    const d: DependenciasInstagram = {
      prisma: this.banco.prisma,
      provedor:
        this.config.INSTAGRAM_PROVEDOR === 'falso'
          ? new ProvedorInstagramFalso()
          : new ProvedorInstagramMeta(),
      chavePlataforma: Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64'),
      appUrl: this.config.APP_URL,
      enviar: async (contaId, ids) => {
        for (const mensagemId of ids)
          await filaSaida.add('responder', { contaId, mensagemId }, { jobId: `ig_${mensagemId}` });
      },
      // 1,5 s de espera junta mensagens seguidas, como no WhatsApp.
      paraIa: async (t) => {
        await filaIa.add('ia', t, { delay: 1_500, jobId: `ia_${t.mensagemId}` });
      },
      log: (t) => this.logger.warn(t),
    };
    this.entrada = new Worker<TrabalhoInstagramEntrada>(
      FILA_INSTAGRAM_ENTRADA,
      async (job) => {
        const r = await processarEntradaInstagram(d, job.data);
        // Concluído, o trabalho fica um tempo na fila sem o texto da conversa.
        await job
          .updateData({
            ...job.data,
            mensagens: job.data.mensagens.map((m) => ({ ...m, texto: '' })),
          })
          .catch(() => undefined);
        return r;
      },
      { connection, concurrency: 4 },
    );
    this.saida = new Worker<TrabalhoInstagramSaida>(
      FILA_INSTAGRAM_SAIDA,
      (job: Job<TrabalhoInstagramSaida>) =>
        processarSaidaInstagram(d, job.data, job.attemptsMade + 1 >= (job.opts.attempts ?? 1)),
      // Uma de cada vez: o Direct da mesma conta sai em ordem e sem rajada.
      { connection, concurrency: 1 },
    );
    this.prepararPostagens(d, connection);
    for (const w of [this.entrada, this.saida])
      w.on('failed', (_job, erro) => this.logger.error(`Instagram: ${erro.message}`));
  }

  /** Postagens (I4): "publicar agora" na hora e as agendadas de minuto em minuto, uma por vez. */
  private prepararPostagens(d: DependenciasInstagram, connection: { url: string }): void {
    if (!this.config.PLATAFORMA_CHAVE) return;
    const notificacoes = new Queue<TrabalhoNotificacao>(FILA_NOTIFICACOES, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 1_000 }, removeOnFail: { count: 1_000 } },
    });
    this.notificacoes = notificacoes;
    this.filaPostagens = new Queue<TrabalhoInstagramPostagem>(FILA_INSTAGRAM_POSTAGENS, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 200 }, removeOnFail: { count: 1_000 } },
    });
    void this.filaPostagens
      .upsertJobScheduler('instagram-postagens-minuto', { every: 60_000 }, { name: 'agendadas' })
      .catch((e: Error) => this.logger.error(`Agendar as postagens: ${e.message}`));
    const p: DependenciasPostagens = {
      prisma: d.prisma,
      provedor: d.provedor,
      chavePlataforma: d.chavePlataforma,
      appUrl: d.appUrl,
      avisar: (n) => notificacoes.addBulk(n.map((data) => ({ name: 'push', data }))),
      log: d.log,
    };
    this.postagens = new Worker<TrabalhoInstagramPostagem>(
      FILA_INSTAGRAM_POSTAGENS,
      async (job) => {
        // Pedido de exclusão de dados da Meta (I5): chegou agora pelo webhook.
        if (job.name === TRABALHO_EXCLUSAO_INSTAGRAM)
          return `instagram: ${await concluirExclusoes(p)} pedido(s) de exclusão`;
        const { contaId, postagemId } = job.data ?? {};
        if (contaId && postagemId)
          return `instagram: postagem ${await publicarPostagem(p, contaId, postagemId)}`;
        const r = await publicarAgendadas(p);
        void this.batimento.registrarRotina('instagram_postagens', r);
        return r;
      },
      { connection, concurrency: 1 },
    );
    this.postagens.on('failed', (_job, erro) =>
      this.logger.error(`Postagem do Instagram: ${erro.message}`),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.entrada?.close();
    await this.saida?.close();
    await this.postagens?.close();
    await this.filaPostagens?.close();
    await this.notificacoes?.close();
    await this.filaSaida?.close();
    await this.filaIa?.close();
  }
}
