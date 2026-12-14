// Rotina diária de limpeza de dados (Etapa 15.4), às 3h30 (depois do backup das 3h): avisa e
// apaga contas paradas ou sem confirmação, limpa o que passou de 90 dias em todas as contas e
// grava o total de cada tipo em execucao_limpeza (Saúde do sistema, na administração).
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  apagarContaNaLimpeza,
  apagarConversasVencidas,
  prazosDaCopia,
  type PrazoDaCopia,
  avisosDeExclusao,
  configuracaoDoSistema,
  contasParaAvisos,
  contasParaLimpeza,
  limparDadosDaConta,
  limparSessoesDaAdministracao,
  limparVisitasDoSite,
  repetirDespesasDoMes,
  situacaoDaContaNaLimpeza,
  type PrismaClient,
} from '@pente-fino/db';
import {
  dataLocal,
  DIAS_GUARDA,
  FILA_AGENDA_GOOGLE,
  FILA_EMAILS,
  FILA_ETIQUETAS_WHATSAPP,
  FILA_EVENTOS,
  FILA_INSTAGRAM_ENTRADA,
  FILA_INSTAGRAM_SAIDA,
  FILA_INSTAGRAM_POSTAGENS,
  FILA_LIMPEZA,
  FILA_NOTIFICACOES,
  FILA_WHATSAPP_ENTRADA,
  FILA_WHATSAPP_SAIDA,
  lerConfiguracaoPublica,
  type ExecucaoLimpezaNaTela,
  type TipoLimpeza,
  type TrabalhoEmail,
  type TrabalhoNotificacao,
} from '@pente-fino/shared';
import { ProvedorInstagramFalso, ProvedorInstagramMeta } from '@pente-fino/instagram';
import { Queue, Worker } from 'bullmq';
import { Banco } from './banco.js';
import { concluirExclusoes } from './instagram.processor.js';
import { Batimento } from './batimento.js';
import { renovarTokensDoInstagram } from './instagram-tokens.js';
import { apagarCopiaAntiga, apagarCopiaNoPrazo, conectarEvolution } from './evolution-copia.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';

type Apagados = Partial<Record<TipoLimpeza, number>>;

export interface DependenciasLimpeza {
  appUrl: string;
  enviarEmail: (e: TrabalhoEmail) => Promise<unknown>;
  /** Trabalhos concluídos ou com falha há mais de 90 dias nas filas; devolve quantos saíram. */
  limparFilas: (antesDeMs: number) => Promise<number>;
  /**
   * Apaga a cópia da Evolution (ADR 0029): a de mais de 90 dias em todos os números e a destes no
   * prazo deles. Sem o banco dela, não vem.
   */
  apagarCopias?: (prazos: PrazoDaCopia[]) => Promise<void>;
  agora?: Date;
  lote?: number;
}

const somar = (total: Apagados, parte: Apagados) => {
  for (const [k, v] of Object.entries(parte) as [TipoLimpeza, number][])
    total[k] = (total[k] ?? 0) + v;
};

const somarDiasIso = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** A rotina inteira; separada do Worker para ser testável sem Redis. */
export async function executarLimpeza(
  prisma: PrismaClient,
  d: DependenciasLimpeza,
  log: Pick<Logger, 'error'> = new Logger('Limpeza'),
): Promise<ExecucaoLimpezaNaTela> {
  const agora = d.agora ?? new Date();
  const execucao = await prisma.execucaoLimpeza.create({ data: { iniciadaEm: agora } });
  const apagados: Apagados = {};
  const retidas: ExecucaoLimpezaNaTela['retidas'] = [];
  // Admin U9: as que saem nos próximos 7 dias, para a Saúde do sistema mostrar antes.
  const proximas: ExecucaoLimpezaNaTela['proximas'] = [];
  const hoje = dataLocal(agora);
  const daquiASete = somarDiasIso(hoje, 7);
  const falhas: string[] = [];
  const prazos: PrazoDaCopia[] = [];
  const { modelosEmail } = lerConfiguracaoPublica(await configuracaoDoSistema(prisma));

  for (const conta of await contasParaLimpeza(prisma)) {
    try {
      const s = await situacaoDaContaNaLimpeza(prisma, conta.id, agora);
      if (!s) continue;
      if (s.prevista && s.prevista.apagaEm > hoje && s.prevista.apagaEm <= daquiASete)
        proximas.push({
          contaId: conta.id,
          conta: conta.nome,
          motivo: s.prevista.motivo,
          apagaEm: s.prevista.apagaEm,
          retencao: s.retencao,
        });
      if (s.decisao.tipo === 'avisar')
        for (const e of avisosDeExclusao(conta.nome, s, {
          appUrl: d.appUrl,
          modelos: modelosEmail,
        }))
          await d.enviarEmail(e);
      if (s.decisao.tipo === 'apagar') {
        if (s.retencao) {
          retidas.push({ contaId: conta.id, conta: conta.nome, motivo: s.retencao });
        } else {
          await apagarContaNaLimpeza(prisma, conta.id, conta.nome, s.decisao.motivo);
          const tipo =
            s.decisao.motivo === 'sem_confirmar' ? 'contasSemConfirmar' : 'contasParadas';
          apagados[tipo] = (apagados[tipo] ?? 0) + 1;
          continue;
        }
      }
      somar(apagados, await limparDadosDaConta(prisma, conta.id, { agora, lote: d.lote }));
      // O prazo menor que a unidade escolheu (ADR 0029), também na conta parada.
      const menores = await apagarConversasVencidas(prisma, conta.id, { agora, lote: d.lote });
      somar(apagados, { mensagens: menores.mensagens, sessoesBot: menores.conversas });
      if (d.apagarCopias) prazos.push(...(await prazosDaCopia(prisma, conta.id)));
    } catch (e) {
      // Uma conta com problema não para a rotina das outras.
      const msg = `Conta ${conta.id}: ${(e as Error).message}`;
      log.error(msg);
      falhas.push(msg);
    }
  }
  try {
    await d.apagarCopias?.(prazos);
  } catch (e) {
    const msg = `Cópia da Evolution: ${(e as Error).message}`;
    log.error(msg);
    falhas.push(msg);
  }
  try {
    apagados.sessoesAdmin = await limparSessoesDaAdministracao(prisma, d.lote);
    apagados.visitasSite = await limparVisitasDoSite(prisma, d.lote);
    apagados.filas = await d.limparFilas(DIAS_GUARDA * 86_400_000);
  } catch (e) {
    falhas.push((e as Error).message);
  }

  const terminadaEm = new Date();
  const erro = falhas.length ? falhas.slice(0, 5).join(' · ').slice(0, 1000) : null;
  await prisma.execucaoLimpeza.update({
    where: { id: execucao.id },
    // A coluna é JSON: a lista vai como está (retencao pode ser null).
    data: { terminadaEm, apagados, retidas, proximas: proximas as unknown as object[], erro },
  });
  return {
    iniciadaEm: agora.toISOString(),
    terminadaEm: terminadaEm.toISOString(),
    apagados,
    retidas,
    proximas,
    erro,
  };
}

const FILAS_LIMPAS = [
  FILA_EMAILS,
  FILA_EVENTOS,
  FILA_NOTIFICACOES,
  FILA_WHATSAPP_ENTRADA,
  FILA_WHATSAPP_SAIDA,
  FILA_INSTAGRAM_ENTRADA,
  FILA_INSTAGRAM_SAIDA,
  FILA_INSTAGRAM_POSTAGENS,
  FILA_AGENDA_GOOGLE,
  FILA_ETIQUETAS_WHATSAPP,
  FILA_LIMPEZA,
];

@Injectable()
export class LimpezaProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Limpeza');
  private fila?: Queue;
  private emails?: Queue<TrabalhoEmail>;
  private notificacoes?: Queue<TrabalhoNotificacao>;
  private worker?: Worker;
  private evolution?: PrismaClient | null;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
    @Inject(Batimento) private readonly batimento: Batimento,
  ) {}

  onModuleInit(): void {
    const connection = { url: this.config.REDIS_URL };
    this.fila = new Queue(FILA_LIMPEZA, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 30 }, removeOnFail: { count: 30 } },
    });
    this.emails = new Queue<TrabalhoEmail>(FILA_EMAILS, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    void this.fila
      .upsertJobScheduler(
        'limpeza-diaria',
        { pattern: '30 3 * * *', tz: 'America/Sao_Paulo' },
        { name: 'limpeza', data: {} },
      )
      .catch((e: Error) => this.logger.error(`Agendar a limpeza: ${e.message}`));
    // Despesas marcadas "Repetir todo mês": a cópia no mês novo, todo dia às 6 h (idempotente).
    void this.fila
      .upsertJobScheduler(
        'despesas-fixas-diaria',
        { pattern: '0 6 * * *', tz: 'America/Sao_Paulo' },
        { name: 'despesas_fixas', data: {} },
      )
      .catch((e: Error) => this.logger.error(`Agendar as despesas fixas: ${e.message}`));
    // Instagram (ADR 0026): renova o token perto de vencer e avisa o dono do que a Meta recusou.
    void this.fila
      .upsertJobScheduler(
        'instagram-tokens-diaria',
        { pattern: '15 5 * * *', tz: 'America/Sao_Paulo' },
        { name: 'instagram_tokens', data: {} },
      )
      .catch((e: Error) => this.logger.error(`Agendar os tokens do Instagram: ${e.message}`));
    this.notificacoes = new Queue<TrabalhoNotificacao>(FILA_NOTIFICACOES, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 1_000 }, removeOnFail: { count: 1_000 } },
    });
    const notificacoes = this.notificacoes;

    const emails = this.emails;
    const evolution = conectarEvolution(this.config.EVOLUTION_DATABASE_URL);
    this.evolution = evolution;
    this.worker = new Worker(
      FILA_LIMPEZA,
      async (job) => {
        if (job.name === 'despesas_fixas') {
          const hoje = dataLocal(new Date());
          let total = 0;
          for (const contaId of await contasParaAvisos(this.banco.prisma)) {
            try {
              total += await repetirDespesasDoMes(this.banco.prisma, contaId, hoje);
            } catch (e) {
              this.logger.error(`Despesas fixas da conta ${contaId}: ${(e as Error).message}`);
            }
          }
          return `despesas_fixas: ${total} lançada(s)`;
        }
        if (job.name === 'instagram_tokens') {
          if (!this.config.PLATAFORMA_CHAVE) return 'instagram_tokens: sem PLATAFORMA_CHAVE';
          const chavePlataforma = Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64');
          const avisar = (n: TrabalhoNotificacao[]) =>
            notificacoes.addBulk(n.map((data) => ({ name: 'push', data })));
          // Pedido de exclusão que o webhook não conseguiu pôr na fila não fica para trás.
          await concluirExclusoes({ prisma: this.banco.prisma, chavePlataforma, avisar });
          const r = await renovarTokensDoInstagram(this.banco.prisma, {
            provedor:
              this.config.INSTAGRAM_PROVEDOR === 'falso'
                ? new ProvedorInstagramFalso()
                : new ProvedorInstagramMeta(),
            chavePlataforma,
            agora: new Date(),
            avisar,
            log: (t) => this.logger.warn(`Instagram ${t}`),
          });
          return `instagram_tokens: ${r.renovados} renovado(s), ${r.recusados} recusado(s)${r.limite ? ', parou no limite da Meta' : ''}`;
        }
        const r = await executarLimpeza(
          this.banco.prisma,
          {
            appUrl: this.config.APP_URL,
            enviarEmail: (e) => emails.add('limpeza', e),
            ...(evolution
              ? {
                  apagarCopias: async (p: PrazoDaCopia[]) => {
                    const n =
                      (await apagarCopiaAntiga(evolution)) +
                      (await apagarCopiaNoPrazo(evolution, p));
                    this.logger.log(`Cópia da Evolution: ${n} mensagens apagadas.`);
                  },
                }
              : {}),
            limparFilas: async (antesDeMs) => {
              let total = 0;
              for (const nome of FILAS_LIMPAS) {
                const q = new Queue(nome, { connection });
                try {
                  for (const tipo of ['completed', 'failed'] as const)
                    total += (await q.clean(antesDeMs, 10_000, tipo)).length;
                } finally {
                  await q.close();
                }
              }
              return total;
            },
          },
          this.logger,
        );
        const soma = Object.values(r.apagados).reduce((a, b) => a + (b ?? 0), 0);
        return `limpeza: ${soma} itens, ${r.retidas.length} conta(s) retida(s)`;
      },
      { connection, concurrency: 1 },
    );
    this.worker.on('failed', (_job, erro) => this.logger.error(`Limpeza falhou: ${erro.message}`));
    this.worker.on(
      'completed',
      (job, r) =>
        void this.batimento.registrarRotina(
          job.name === 'despesas_fixas' || job.name === 'instagram_tokens' ? job.name : 'limpeza',
          r,
        ),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.evolution?.$disconnect();
    await this.fila?.close();
    await this.emails?.close();
    await this.notificacoes?.close();
  }
}
