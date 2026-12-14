import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import type { PrismaClient } from '@pente-fino/db';
import { FILA_ETIQUETAS_WHATSAPP } from '@pente-fino/shared';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { Banco } from './banco.js';
import { Batimento } from './batimento.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';
import { leitorDaEvolution, lerEtiquetasDoWhatsapp } from './etiquetas-whatsapp.js';
import { conectarEvolution } from './evolution-copia.js';

/** Etiquetas do WhatsApp Business (ADR 0032): de minuto em minuto. */
@Injectable()
export class EtiquetasWhatsappProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('EtiquetasWhatsapp');
  private fila?: Queue;
  private worker?: Worker;
  private evolution?: PrismaClient | null;
  private redis?: Redis | null;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
    @Inject(Batimento) private readonly batimento: Batimento,
  ) {}

  onModuleInit(): void {
    const c = this.config;
    const connection = { url: c.REDIS_URL };
    this.fila = new Queue(FILA_ETIQUETAS_WHATSAPP, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 200 }, removeOnFail: { count: 1_000 } },
    });
    void this.fila
      .upsertJobScheduler(
        'etiquetas-whatsapp-minuto',
        { every: 60_000 },
        { name: 'todas', data: {} },
      )
      .catch((e: Error) => this.logger.error(`Agendar a leitura: ${e.message}`));
    this.evolution = conectarEvolution(c.EVOLUTION_DATABASE_URL);
    this.redis = c.EVOLUTION_REDIS_URL
      ? new Redis(c.EVOLUTION_REDIS_URL, { maxRetriesPerRequest: 2 })
      : null;
    this.redis?.on('error', (e: Error) => this.logger.warn(`Redis da Evolution: ${e.message}`));
    const ler = this.evolution && leitorDaEvolution(this.evolution, this.redis);
    this.worker = new Worker(
      FILA_ETIQUETAS_WHATSAPP,
      async () => {
        const r = ler
          ? await lerEtiquetasDoWhatsapp(this.banco.prisma, ler, (t) => this.logger.warn(t))
          : 'sem o banco da Evolution';
        void this.batimento.registrarRotina('etiquetas_whatsapp', r);
        return r;
      },
      { connection, concurrency: 1 },
    );
    this.worker.on('failed', (_job, e) => this.logger.error(`Etiquetas: ${e.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.fila?.close();
    await this.evolution?.$disconnect();
    this.redis?.disconnect();
  }
}
