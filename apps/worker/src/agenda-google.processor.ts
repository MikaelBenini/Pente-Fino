import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ProvedorAgendaGoogleFalso, ProvedorAgendaGoogleReal } from '@pente-fino/google-agenda';
import {
  FILA_AGENDA_GOOGLE,
  FILA_NOTIFICACOES,
  FILA_WHATSAPP_ENTRADA,
  TENTATIVAS_REPETIVEIS,
  type TrabalhoAgendaGoogle,
  type TrabalhoNotificacao,
  type TrabalhoWhatsappEntrada,
} from '@pente-fino/shared';
import { Queue, Worker } from 'bullmq';
import {
  sincronizarAgenda,
  sincronizarAgendas,
  type DependenciasAgendaGoogle,
} from './agenda-google.js';
import { Banco } from './banco.js';
import { Batimento } from './batimento.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';

/** Agenda Google (ADR 0030): de minuto em minuto e na hora em que a pessoa conecta. */
@Injectable()
export class AgendaGoogleProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('AgendaGoogle');
  private fila?: Queue<TrabalhoAgendaGoogle>;
  private notificacoes?: Queue<TrabalhoNotificacao>;
  private whatsapp?: Queue<TrabalhoWhatsappEntrada>;
  private worker?: Worker<TrabalhoAgendaGoogle>;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
    @Inject(Batimento) private readonly batimento: Batimento,
  ) {}

  onModuleInit(): void {
    const c = this.config;
    if (!c.PLATAFORMA_CHAVE) return;
    const connection = { url: c.REDIS_URL };
    const padrao = { removeOnComplete: { count: 200 }, removeOnFail: { count: 1_000 } };
    const notificacoes = new Queue<TrabalhoNotificacao>(FILA_NOTIFICACOES, {
      connection,
      defaultJobOptions: padrao,
    });
    this.notificacoes = notificacoes;
    const whatsapp = new Queue<TrabalhoWhatsappEntrada>(FILA_WHATSAPP_ENTRADA, {
      connection,
      defaultJobOptions: padrao,
    });
    this.whatsapp = whatsapp;
    this.fila = new Queue<TrabalhoAgendaGoogle>(FILA_AGENDA_GOOGLE, {
      connection,
      defaultJobOptions: padrao,
    });
    void this.fila
      .upsertJobScheduler('agenda-google-minuto', { every: 60_000 }, { name: 'todas', data: {} })
      .catch((e: Error) => this.logger.error(`Agendar a sincronização: ${e.message}`));
    const pronto = !!c.GOOGLE_AGENDA_CLIENT_ID && !!c.GOOGLE_AGENDA_CLIENT_SECRET;
    const d: DependenciasAgendaGoogle = {
      prisma: this.banco.prisma,
      provedor:
        c.GOOGLE_AGENDA_PROVEDOR === 'falso'
          ? new ProvedorAgendaGoogleFalso()
          : new ProvedorAgendaGoogleReal({
              id: c.GOOGLE_AGENDA_CLIENT_ID,
              segredo: c.GOOGLE_AGENDA_CLIENT_SECRET,
            }),
      chavePlataforma: Buffer.from(c.PLATAFORMA_CHAVE, 'base64'),
      avisar: (n) => notificacoes.addBulk(n.map((data) => ({ name: 'push', data }))),
      whatsapp: (ts) =>
        whatsapp.addBulk(
          ts.map((t) => ({
            name: t.dados.tipo,
            data: t.dados,
            opts: {
              delay: t.atrasoMs,
              jobId: t.jobId,
              ...(t.dados.tipo === 'lembrete' ? TENTATIVAS_REPETIVEIS : {}),
            },
          })),
        ),
      log: (t) => this.logger.warn(t),
    };
    this.worker = new Worker<TrabalhoAgendaGoogle>(
      FILA_AGENDA_GOOGLE,
      async (job) => {
        const ligado = pronto || c.GOOGLE_AGENDA_PROVEDOR === 'falso';
        const { contaId, conexaoId } = job.data;
        if (contaId && conexaoId)
          return ligado ? String(await sincronizarAgenda(d, contaId, conexaoId)) : 'sem chaves';
        const r = ligado ? await sincronizarAgendas(d) : 'sem as chaves do Google';
        void this.batimento.registrarRotina('agenda_google', r);
        return r;
      },
      // Uma de cada vez: duas passadas na mesma agenda criariam dois calendários.
      { connection, concurrency: 1 },
    );
    this.worker.on('failed', (_job, e) => this.logger.error(`Agenda Google: ${e.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.fila?.close();
    await this.notificacoes?.close();
    await this.whatsapp?.close();
  }
}
