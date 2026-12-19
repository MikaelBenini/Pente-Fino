import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  atenderMensagem,
  registrarMensagemPropria,
  enviarLembrete,
  iniciarPesquisa,
  lembretesDoAgendamento,
  avisarNotaBaixa,
  avisoCentralNotaBaixa,
  oferecerVaga,
  remarcacaoPorAtraso,
  contasParaAvisos,
  apagarConversasVencidas,
  prazosDaCopia,
  type PrazoDaCopia,
  devolverConversasParadas,
  lembretesPerdidos,
  rotinaDosAvisos,
  contasParaAvisosDaAssinatura,
  rotinaAvisosDaAssinatura,
  configuracaoDoSistema,
  avisoHorarioCancelado,
  avisoHorarioMudou,
  contasComAutomacoes,
  rodarAutomacoes,
  encerrarEsperaDoAtendente,
  avisarProximoCliente,
  trabalhoNotaBaixa,
  primeirasRotinas,
  rodarRotinaEquipe,
  naConta,
  prepararEnvio,
  registrarEnvio,
  type PrismaClient,
  type ResultadoAtendimento,
} from '@pente-fino/db';
import {
  FILA_NOTIFICACOES,
  FILA_WHATSAPP_ENTRADA,
  FILA_WHATSAPP_IA,
  FILA_INSTAGRAM_SAIDA,
  TENTATIVAS_SAIDA_INSTAGRAM,
  type TrabalhoInstagramSaida,
  type TrabalhoIa,
  FILA_WHATSAPP_ROTINAS,
  FILA_WHATSAPP_SAIDA,
  ESPERA_ATENDENTE_MAX_MIN,
  HORA_DAS_AUTOMACOES,
  INTERVALO_PENDENTES_MIN,
  lerConfiguracaoPublica,
  FILA_EMAILS,
  FILA_RELATORIOS,
  PASTA_RELATORIOS,
  dataLocal,
  type TrabalhoRelatorio,
  type TrabalhoEmail,
  NOTA_BAIXA_ESPERA_MIN,
  TENTATIVAS_REPETIVEIS,
  proximoEnvio,
  INTERVALO_PROATIVA_MS,
  VARIACAO_PROATIVA_MS,
  type TrabalhoNotificacao,
  type TrabalhoWhatsappEntrada,
  type TrabalhoWhatsappSaida,
} from '@pente-fino/shared';
import {
  ErroWhatsappOficial,
  MOTIVOS_DO_DONO,
  ProvedorEvolution,
  ProvedorFalso,
  TEXTO_MOTIVO_OFICIAL,
  WhatsappOficialFalso,
  WhatsappOficialMeta,
  type ProvedorWhatsApp,
  type WhatsappOficial,
} from '@pente-fino/whatsapp';
import { DelayedError, type Job, Queue, UnrecoverableError, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { Banco } from './banco.js';
import { enviarPelaOficial } from './envio-oficial.js';
import { processadorDaIa } from './ia.processor.js';
import { dispararRelatorios, trabalhosDeRelatorio } from './relatorios.js';
import { Batimento, rotinaDoTrabalho } from './batimento.js';
import { apagarCopiaNoPrazo, conectarEvolution } from './evolution-copia.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';

/** Onde a próxima mensagem de cada número da barbearia pode sair (ms). */
export interface RelogioDeEnvio {
  ultimo(instancia: string): Promise<number | null>;
  marcar(instancia: string, quando: number): Promise<void>;
  /**
   * Reserva, de uma vez só (vários envios ao mesmo tempo), a próxima vaga das proativas do
   * número: agora, se a última foi há mais de `livreMs`; senão, a última + `intervaloMs`.
   */
  reservarProativa(
    instancia: string,
    agoraMs: number,
    intervaloMs: number,
    livreMs: number,
  ): Promise<number>;
}

export const TENTATIVAS_ENVIO = 3;

/**
 * Coloca as respostas na fila de saída, uma atrás da outra, com o intervalo mínimo e uma
 * variação aleatória por número (proteção contra bloqueio do WhatsApp).
 */
export async function agendarRespostas(
  r: Pick<
    Extract<ResultadoAtendimento, { tipo: 'respondida' }>,
    'contaId' | 'instancia' | 'saidas'
  >,
  deps: {
    relogio: RelogioDeEnvio;
    adicionar: (t: TrabalhoWhatsappSaida, atrasoMs: number) => Promise<unknown>;
    agora?: () => number;
    aleatorio?: () => number;
  },
): Promise<void> {
  const agora = deps.agora?.() ?? Date.now();
  let ultimo = await deps.relogio.ultimo(r.instancia);
  for (const mensagemId of r.saidas) {
    const quando = proximoEnvio(ultimo, agora, deps.aleatorio?.() ?? Math.random());
    await deps.adicionar({ contaId: r.contaId, mensagemId }, quando - agora);
    ultimo = quando;
  }
  if (ultimo !== null) await deps.relogio.marcar(r.instancia, ultimo);
}

/** Uma mensagem da fila de saída: confere se pode sair, envia e registra. */
export function processadorDeSaida(
  prisma: PrismaClient,
  provedor: ProvedorWhatsApp,
  deps: {
    relogio?: RelogioDeEnvio;
    agora?: () => number;
    aleatorio?: () => number;
    /** Lê o JPEG da foto do item (FOTOS_DIR/<id>-wa.jpg); null = arquivo não existe. */
    lerFoto?: (fotoId: string) => Promise<Buffer | null>;
    /** Lê o PDF do menu (FOTOS_DIR/<id>.pdf); null = arquivo não existe. */
    lerPdf?: (id: string) => Promise<Buffer | null>;
    /** API oficial (ADR 0038): a Meta e a chave que abre o acesso de cada unidade. */
    oficial?: { meta: WhatsappOficial; chavePlataforma: Buffer };
  } = {},
) {
  return async (job: Job<TrabalhoWhatsappSaida>, token?: string): Promise<'enviada' | 'pulada'> => {
    const { contaId } = job.data;
    let { mensagemId } = job.data;
    let preparo = await prepararEnvio(prisma, contaId, mensagemId);
    // API oficial depois das 24 horas: a mensagem espera, e este trabalho manda o aviso aprovado
    // que chama a pessoa. Guardado no trabalho para que adiar ou repetir siga com o aviso.
    if (preparo.tipo === 'chamar') {
      mensagemId = preparo.mensagemId;
      await job.updateData({ ...job.data, mensagemId });
      preparo = await prepararEnvio(prisma, contaId, mensagemId);
    }
    if (preparo.tipo === 'pular' || preparo.tipo === 'chamar') return 'pulada';
    // Automática de madrugada, pausa por risco ou limite do dia: volta para a fila e sai depois.
    if (preparo.tipo === 'adiar') {
      await job.moveToDelayed(Date.parse(preparo.ate), token);
      throw new DelayedError();
    }
    // Proteção do número (27/11/2026): proativas do mesmo número saem com 25 a 45 s entre elas.
    if (preparo.proativa && deps.relogio && !preparo.oficial) {
      const agora = deps.agora?.() ?? Date.now();
      const vaga = job.data.vagaProativaMs;
      if (!vaga || agora < vaga - 1_000) {
        const intervalo =
          INTERVALO_PROATIVA_MS +
          Math.round((deps.aleatorio?.() ?? Math.random()) * VARIACAO_PROATIVA_MS);
        const quando =
          vaga ??
          (await deps.relogio.reservarProativa(
            `proativa:${preparo.instancia}`,
            agora,
            intervalo,
            INTERVALO_PROATIVA_MS + VARIACAO_PROATIVA_MS,
          ));
        if (quando - agora > 1_000) {
          await job.updateData({ ...job.data, vagaProativaMs: quando });
          await job.moveToDelayed(quando, token);
          throw new DelayedError();
        }
      }
    }
    try {
      // Foto do item: sai como imagem com a legenda; sem o arquivo, a legenda sai como texto
      // (o cliente nunca fica sem resposta).
      // PDF do menu (ADR 0025, etapa 3): sai como documento; sem o arquivo, sai o nome em texto.
      const pdf =
        preparo.fotoId && preparo.arquivoNome ? await deps.lerPdf?.(preparo.fotoId) : null;
      const jpeg =
        preparo.fotoId && !preparo.arquivoNome ? await deps.lerFoto?.(preparo.fotoId) : null;
      // Foto do menu sem legenda e sem o arquivo: não há o que mandar.
      if (!pdf && !jpeg && !preparo.texto.trim()) {
        await registrarEnvio(prisma, contaId, mensagemId, {
          ok: false,
          erro: 'Arquivo do menu não encontrado.',
        });
        return 'pulada';
      }
      if (preparo.oficial && !deps.oficial) throw new Error('API oficial sem configuração.');
      const r = preparo.oficial
        ? await enviarPelaOficial(deps.oficial!.meta, deps.oficial!.chavePlataforma, {
            oficial: preparo.oficial,
            telefone: preparo.telefone,
            texto: preparo.texto,
            jpeg: jpeg ?? null,
            pdf: pdf ? { conteudo: pdf, nome: preparo.arquivoNome! } : null,
          })
        : pdf
          ? await provedor.enviarDocumento(
              preparo.instancia,
              preparo.telefone,
              pdf.toString('base64'),
              preparo.arquivoNome!,
              { digitandoMs: preparo.digitandoMs },
            )
          : jpeg
            ? await provedor.enviarImagem(
                preparo.instancia,
                preparo.telefone,
                jpeg.toString('base64'),
                preparo.texto,
                { digitandoMs: preparo.digitandoMs },
              )
            : await provedor.enviarTexto(preparo.instancia, preparo.telefone, preparo.texto, {
                digitandoMs: preparo.digitandoMs,
              });
      await registrarEnvio(prisma, contaId, mensagemId, {
        ok: true,
        idExterno: r.idExterno,
        proativa: preparo.proativa,
        tarifa: preparo.oficial?.tarifa ?? null,
      });
      return 'enviada';
    } catch (e) {
      const daMeta = e instanceof ErroWhatsappOficial ? e : null;
      // Recusa da Meta que não muda sozinha (fora da janela, sem cartão, contato): não insiste.
      const definitiva = !!daMeta && !daMeta.passageiro;
      if (definitiva || job.attemptsMade + 1 >= (job.opts.attempts ?? 1))
        await registrarEnvio(prisma, contaId, mensagemId, {
          ok: false,
          erro: (e as Error).message,
          ...(daMeta && MOTIVOS_DO_DONO.includes(daMeta.motivo)
            ? {
                problema: TEXTO_MOTIVO_OFICIAL[daMeta.motivo],
                semAcesso: daMeta.motivo === 'acesso',
              }
            : {}),
        });
      throw definitiva ? new UnrecoverableError(daMeta.message) : e;
    }
  };
}

/**
 * O PDF da opção do menu ou o relatório do mês (em `relatorios/`, pasta que nenhuma rota pública
 * lê), gravados pela API. Id fora do formato: nada.
 */
export async function lerPdfDoMenu(pasta: string, id: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  for (const onde of ['', PASTA_RELATORIOS]) {
    const pdf = await readFile(join(resolve(pasta), onde, `${id}.pdf`)).catch(() => null);
    if (pdf) return pdf;
  }
  return null;
}

/** O JPEG da foto do item (gravado pela API ao lado do WebP). Id fora do formato: nada. */
export async function lerFotoDoItem(pasta: string, fotoId: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/.test(fotoId)) return null;
  try {
    return await readFile(join(resolve(pasta), `${fotoId}-wa.jpg`));
  } catch {
    return null;
  }
}

export function criarWhatsappOficial(c: ConfiguracaoWorker): WhatsappOficial {
  return c.WHATSAPP_OFICIAL_PROVEDOR === 'falso'
    ? new WhatsappOficialFalso()
    : new WhatsappOficialMeta();
}

export function criarProvedor(c: ConfiguracaoWorker): ProvedorWhatsApp {
  if (c.WHATSAPP_PROVEDOR === 'falso') return new ProvedorFalso();
  return new ProvedorEvolution({ url: c.EVOLUTION_API_URL, chave: c.EVOLUTION_API_KEY });
}

/**
 * Bot do WhatsApp: a fila de entrada roda o menu para cada mensagem recebida (uma por vez,
 * para a sessão de cada número andar em ordem); a fila de saída envia as respostas.
 */
/**
 * Verificação final (C3): a conta que dá erro numa rotina não para as outras, mas antes o erro ia
 * só para o log. Agora o resultado da rotina, que a Saúde do sistema mostra, diz quantas contas
 * falharam e o primeiro motivo.
 */
export class FalhasPorConta {
  private readonly contas = new Set<string>();
  private primeira = '';

  anotar(contaId: string, erro: unknown): void {
    this.contas.add(contaId);
    this.primeira ||= `${contaId.slice(0, 8)}: ${(erro as Error)?.message ?? String(erro)}`.slice(
      0,
      160,
    );
  }

  resumo(): string {
    const n = this.contas.size;
    return n ? ` · ${n} ${n === 1 ? 'conta com erro' : 'contas com erro'} (${this.primeira})` : '';
  }
}

@Injectable()
export class WhatsappProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('WhatsApp');
  private entrada?: Worker<TrabalhoWhatsappEntrada>;
  private rotinas?: Worker<TrabalhoWhatsappEntrada>;
  private filaRotinas?: Queue<TrabalhoWhatsappEntrada>;
  private filaRelatorios?: Queue<TrabalhoRelatorio>;
  private saida?: Worker<TrabalhoWhatsappSaida>;
  private filaSaida?: Queue<TrabalhoWhatsappSaida>;
  private filaEntrada?: Queue<TrabalhoWhatsappEntrada>;
  private filaNotificacoes?: Queue<TrabalhoNotificacao>;
  private filaEmails?: Queue<TrabalhoEmail>;
  private ia?: Worker<TrabalhoIa>;
  private filaIa?: Queue<TrabalhoIa>;
  private filaInstagramSaida?: Queue<TrabalhoInstagramSaida>;
  private redis?: Redis;
  private evolution?: PrismaClient | null;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
    @Inject(Batimento) private readonly batimento: Batimento,
  ) {}

  onModuleInit(): void {
    const connection = { url: this.config.REDIS_URL };
    const provedor = criarProvedor(this.config);
    const evolution = conectarEvolution(this.config.EVOLUTION_DATABASE_URL);
    this.evolution = evolution;
    if (provedor.nome === 'falso')
      this.logger.warn('WHATSAPP_PROVEDOR=falso: as respostas não saem de verdade.');
    const filaSaida = new Queue<TrabalhoWhatsappSaida>(FILA_WHATSAPP_SAIDA, {
      connection,
      defaultJobOptions: {
        attempts: TENTATIVAS_ENVIO,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    this.filaSaida = filaSaida;
    // Lembretes do horário marcado pela conversa: trabalhos atrasados na própria fila de entrada.
    const filaEntrada = new Queue<TrabalhoWhatsappEntrada>(FILA_WHATSAPP_ENTRADA, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 1_000 }, removeOnFail: { count: 5_000 } },
    });
    this.filaEntrada = filaEntrada;
    const filaIa = new Queue<TrabalhoIa>(FILA_WHATSAPP_IA, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 1_000 }, removeOnFail: { count: 5_000 } },
    });
    this.filaIa = filaIa;
    // Respostas da IA no Direct do Instagram (ADR 0026, I3): saem pela fila instagram-saida.
    const filaInstagramSaida = new Queue<TrabalhoInstagramSaida>(FILA_INSTAGRAM_SAIDA, {
      connection,
      defaultJobOptions: {
        ...TENTATIVAS_SAIDA_INSTAGRAM,
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    this.filaInstagramSaida = filaInstagramSaida;
    const filaNotificacoes = new Queue<TrabalhoNotificacao>(FILA_NOTIFICACOES, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    this.filaNotificacoes = filaNotificacoes;
    // Resumo do dia por e-mail (quem escolheu no Perfil).
    const filaEmails = new Queue<TrabalhoEmail>(FILA_EMAILS, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
    this.filaEmails = filaEmails;
    // V1 (verificação final): as rotinas que passam por todas as contas ficam numa fila só delas;
    // os agendamentos antigos, na fila das mensagens, saem para não rodar em dobro.
    const filaRotinas = new Queue<TrabalhoWhatsappEntrada>(FILA_WHATSAPP_ROTINAS, {
      connection,
      defaultJobOptions: { removeOnComplete: { count: 200 }, removeOnFail: { count: 1_000 } },
    });
    this.filaRotinas = filaRotinas;
    for (const antigo of ['automacoes-diarias', 'avisos-da-equipe', 'cobranca-manual-diaria'])
      void filaEntrada
        .removeJobScheduler(antigo)
        .catch((e: Error) =>
          this.logger.error(`Tirar o agendamento antigo ${antigo}: ${e.message}`),
        );
    // Automações do pós-atendimento: todo dia às 10 h (São Paulo).
    void filaRotinas
      .upsertJobScheduler(
        'automacoes-diarias',
        { pattern: `0 ${HORA_DAS_AUTOMACOES} * * *`, tz: 'America/Sao_Paulo' },
        { name: 'automacoes', data: { tipo: 'automacoes' } },
      )
      .catch((e: Error) => this.logger.error(`Agendar as automações: ${e.message}`));
    // Central de avisos: comandas pendentes a cada 15 minutos (cada unidade só no expediente).
    void filaRotinas
      .upsertJobScheduler(
        'avisos-da-equipe',
        { pattern: `*/${INTERVALO_PENDENTES_MIN} * * * *`, tz: 'America/Sao_Paulo' },
        { name: 'avisos', data: { tipo: 'avisos' } },
      )
      .catch((e: Error) => this.logger.error(`Agendar os avisos: ${e.message}`));
    // Avisos da assinatura (fim do teste, vencimento da conta manual, cobrança vencida): 9 h.
    void filaRotinas
      .upsertJobScheduler(
        'cobranca-manual-diaria',
        { pattern: '0 9 * * *', tz: 'America/Sao_Paulo' },
        { name: 'cobranca_manual', data: { tipo: 'cobranca_manual' } },
      )
      .catch((e: Error) => this.logger.error(`Agendar a cobrança manual: ${e.message}`));
    // Relatório do mês (dia 1º) e raio-X da semana (segunda) para o dono: confere todo dia às 8h30.
    const filaRelatorios = new Queue<TrabalhoRelatorio>(FILA_RELATORIOS, { connection });
    this.filaRelatorios = filaRelatorios;
    void filaRotinas
      .upsertJobScheduler(
        'relatorios-diarios',
        { pattern: '30 8 * * *', tz: 'America/Sao_Paulo' },
        { name: 'relatorios', data: { tipo: 'relatorios' } },
      )
      .catch((e: Error) => this.logger.error(`Agendar os relatórios: ${e.message}`));
    const redis = new Redis(this.config.REDIS_URL, { maxRetriesPerRequest: 3 });
    this.redis = redis;
    const chave = (instancia: string) => `whatsapp:proximo-envio:${instancia}`;
    const relogio: RelogioDeEnvio = {
      ultimo: async (instancia) => {
        const v = await redis.get(chave(instancia));
        return v ? Number(v) : null;
      },
      marcar: async (instancia, quando) => {
        await redis.set(chave(instancia), String(quando), 'PX', 300_000);
      },
      // Lê e grava num passo só (script no Redis): dois envios nunca pegam a mesma vaga.
      reservarProativa: async (instancia, agoraMs, intervaloMs, livreMs) =>
        Number(
          await redis.eval(
            `local u = tonumber(redis.call('GET', KEYS[1]))
             local agora = tonumber(ARGV[1])
             local q = agora
             if u and (agora - u) < tonumber(ARGV[3]) then q = math.max(agora, u + tonumber(ARGV[2])) end
             redis.call('SET', KEYS[1], tostring(q), 'PX', 300000)
             return q`,
            1,
            chave(instancia),
            String(agoraMs),
            String(intervaloMs),
            String(livreMs),
          ),
        ),
    };

    const adicionar = (t: TrabalhoWhatsappSaida, atrasoMs: number) =>
      filaSaida.add('enviar', t, { delay: Math.max(0, atrasoMs), jobId: t.mensagemId });
    // O mesmo processamento serve às duas filas: mensagens (e o que é de um cliente só) e rotinas.
    const processar = async (job: Job<TrabalhoWhatsappEntrada>) => {
      // Escrita no painel (Conversas): só entra na fila de saída, no mesmo relógio do número.
      if (job.data.tipo === 'enviar') {
        const { contaId, instancia, mensagemIds } = job.data;
        await agendarRespostas({ contaId, instancia, saidas: mensagemIds }, { relogio, adicionar });
        return 'agendada';
      }
      // Pesquisa depois do atendimento: confere de novo e manda a primeira pergunta.
      if (job.data.tipo === 'pesquisa') {
        const p = await iniciarPesquisa(this.banco.prisma, job.data.contaId, job.data.avaliacaoId);
        if (p.tipo === 'pular') return `pesquisa: ${p.motivo}`;
        await agendarRespostas(
          { contaId: p.contaId, instancia: p.instancia, saidas: p.mensagemIds },
          { relogio, adicionar },
        );
        return 'pesquisa enviada';
      }
      // Hora de lembrar o horário: confere de novo e manda.
      if (job.data.tipo === 'lembrete') {
        const l = await enviarLembrete(this.banco.prisma, job.data);
        if (l.tipo === 'pular') return `lembrete: ${l.motivo}`;
        await agendarRespostas(
          { contaId: l.contaId, instancia: l.instancia, saidas: l.mensagemIds },
          { relogio, adicionar },
        );
        return 'lembrete enviado';
      }
      // Assistente da equipe: próximo cliente em 15 minutos.
      if (job.data.tipo === 'proximo_cliente') {
        const a = await avisarProximoCliente(this.banco.prisma, job.data);
        if (!a) return 'próximo cliente: pulado';
        await agendarRespostas(
          { contaId: a.contaId, instancia: a.instancia, saidas: a.mensagemIds },
          { relogio, adicionar },
        );
        return 'próximo cliente avisado';
      }
      // Assistente da equipe: agenda do dia ou resumo, e já agenda a próxima.
      if (job.data.tipo === 'rotina_equipe') {
        const { aviso, proxima } = await rodarRotinaEquipe(this.banco.prisma, job.data);
        if (proxima)
          await filaEntrada.add(proxima.dados.tipo, proxima.dados, {
            delay: proxima.atrasoMs,
            jobId: proxima.jobId,
          });
        if (!aviso) return `${job.data.rotina}: pulada`;
        await agendarRespostas(
          { contaId: aviso.contaId, instancia: aviso.instancia, saidas: aviso.mensagemIds },
          { relogio, adicionar },
        );
        return `${job.data.rotina} enviada`;
      }
      // Nota 1 ou 2: dono e gestor ficam sabendo (uma vez por avaliação).
      if (job.data.tipo === 'nota_baixa') {
        const avisos = await avisarNotaBaixa(this.banco.prisma, job.data);
        for (const a of avisos)
          await agendarRespostas(
            { contaId: a.contaId, instancia: a.instancia, saidas: a.mensagemIds },
            { relogio, adicionar },
          );
        // Também na central de avisos, com o celular (pedido do dono em 16/11/2026).
        for (const n of await avisoCentralNotaBaixa(
          this.banco.prisma,
          job.data.contaId,
          job.data.avaliacaoId,
        ))
          await filaNotificacoes.add('push', n);
        return `nota baixa: ${avisos.length} aviso(s)`;
      }
      // Pedido de atendente sem resposta em 2 h: o bot volta e avisa o cliente.
      if (job.data.tipo === 'atendente_expira') {
        const a = await encerrarEsperaDoAtendente(this.banco.prisma, job.data);
        if (!a) return 'atendente: já respondido';
        // Fora do horário o tempo não corre: volta a conferir quando completar com a unidade aberta.
        if ('reagendarEm' in a) {
          await filaEntrada.add('atendente_expira', job.data, {
            delay: Math.max(0, a.reagendarEm.getTime() - Date.now()),
            jobId: `atendente_${job.data.unidadeId}_${job.data.telefone}_${Date.parse(job.data.desde)}_${a.reagendarEm.getTime()}`,
          });
          return 'atendente: espera no horário';
        }
        await agendarRespostas(
          { contaId: a.contaId, instancia: a.instancia, saidas: a.mensagemIds },
          { relogio, adicionar },
        );
        return 'atendente: bot voltou';
      }
      // Rotina diária: retorno e aniversário em cada conta que ligou as automações.
      if (job.data.tipo === 'cobranca_manual') {
        let total = 0;
        const falhas = new FalhasPorConta();
        // Textos personalizados na administração (os demais usam o padrão).
        const { modelosEmail, tabelasPreco } = lerConfiguracaoPublica(
          await configuracaoDoSistema(this.banco.prisma),
        );
        for (const contaId of await contasParaAvisosDaAssinatura(this.banco.prisma)) {
          try {
            for (const e of await rotinaAvisosDaAssinatura(this.banco.prisma, contaId, {
              appUrl: this.config.APP_URL,
              modelos: modelosEmail,
              tabelas: tabelasPreco,
            })) {
              await filaEmails.add('cobranca_manual', e);
              total++;
            }
          } catch (e) {
            falhas.anotar(contaId, e);
            this.logger.error(`Avisos da assinatura da conta ${contaId}: ${(e as Error).message}`);
          }
        }
        return `cobranca_manual: ${total} avisos${falhas.resumo()}`;
      }
      if (job.data.tipo === 'relatorios') {
        const n = await dispararRelatorios(
          filaRelatorios,
          trabalhosDeRelatorio(dataLocal(new Date()), await contasParaAvisos(this.banco.prisma)),
        );
        return `relatorios: ${n} na fila`;
      }
      if (job.data.tipo === 'avisos') {
        const prazos: PrazoDaCopia[] = [];
        let total = 0;
        const falhas = new FalhasPorConta();
        for (const contaId of await contasParaAvisos(this.banco.prisma)) {
          // Conversa assumida e parada no tempo da conta volta ao bot, sem mensagem (08/12/2026).
          try {
            await devolverConversasParadas(this.banco.prisma, contaId);
          } catch (e) {
            this.logger.error(`Conversas paradas da conta ${contaId}: ${(e as Error).message}`);
          }
          // Conversas no prazo que a unidade escolheu (ADR 0029).
          try {
            await apagarConversasVencidas(this.banco.prisma, contaId);
            if (evolution) prazos.push(...(await prazosDaCopia(this.banco.prisma, contaId)));
          } catch (e) {
            falhas.anotar(contaId, e);
            this.logger.error(`Apagar conversas da conta ${contaId}: ${(e as Error).message}`);
          }
          try {
            const r = await rotinaDosAvisos(
              this.banco.prisma,
              contaId,
              new Date(),
              this.config.APP_URL,
            );
            for (const n of r.notificacoes) {
              await filaNotificacoes.add('push', n);
              total++;
            }
            for (const e of r.emails) await filaEmails.add('resumo_dia', e);
          } catch (e) {
            falhas.anotar(contaId, e);
            this.logger.error(`Avisos da conta ${contaId}: ${(e as Error).message}`);
          }
          // V4: lembrete que não entrou na fila (Redis fora na hora de marcar) entra agora. O
          // id fixo não duplica, e o worker confere na hora se o lembrete já saiu.
          try {
            for (const l of await lembretesPerdidos(this.banco.prisma, contaId, new Date())) {
              await filaEntrada.add(l.dados.tipo, l.dados, {
                delay: l.atrasoMs,
                jobId: l.jobId,
                ...TENTATIVAS_REPETIVEIS,
              });
            }
          } catch (e) {
            falhas.anotar(contaId, e);
            this.logger.error(`Lembretes da conta ${contaId}: ${(e as Error).message}`);
          }
        }
        if (evolution && prazos.length)
          await apagarCopiaNoPrazo(evolution, prazos).catch((e: Error) =>
            this.logger.error(`Apagar a cópia da Evolution: ${e.message}`),
          );
        return `avisos: ${total} notificações${falhas.resumo()}`;
      }
      if (job.data.tipo === 'automacoes') {
        let total = 0;
        const falhas = new FalhasPorConta();
        for (const contaId of await contasComAutomacoes(this.banco.prisma)) {
          try {
            const envios = await rodarAutomacoes(
              this.banco.prisma,
              contaId,
              new Date(),
              this.config.APP_URL,
            );
            for (const e of envios) {
              total += e.mensagemIds.length + e.maisTarde.length;
              await agendarRespostas(
                { contaId: e.contaId, instancia: e.instancia, saidas: e.mensagemIds },
                { relogio, adicionar },
              );
              // Hora do cliente: a fila segura até lá (o ritmo das proativas vale na hora).
              for (const t of e.maisTarde)
                await adicionar(
                  { contaId: e.contaId, mensagemId: t.mensagemId },
                  Date.parse(t.quando) - Date.now(),
                );
            }
          } catch (erro) {
            // Uma conta com problema não impede as outras.
            falhas.anotar(contaId, erro);
            this.logger.error(`Automações da conta ${contaId}: ${(erro as Error).message}`);
          }
        }
        return `automações: ${total} mensagem(ns)${falhas.resumo()}`;
      }
      // "Não veio" por atraso, passado o tempo de desfazer: manda a remarcação rápida.
      if (job.data.tipo === 'atraso') {
        const r = await remarcacaoPorAtraso(
          this.banco.prisma,
          job.data,
          new Date(),
          this.config.APP_URL,
        );
        if (!r) return 'atraso: desfeito ou sem aviso';
        await agendarRespostas(
          { contaId: r.contaId, instancia: r.instancia, saidas: r.mensagemIds },
          { relogio, adicionar },
        );
        return 'atraso: remarcação enviada';
      }
      // A barbearia moveu o horário (passado o tempo de desfazer): avisa o cliente.
      if (job.data.tipo === 'horario_mudou') {
        const r = await avisoHorarioMudou(
          this.banco.prisma,
          job.data,
          new Date(),
          this.config.APP_URL,
        );
        if (!r) return 'horario_mudou: desfeito ou sem aviso';
        await agendarRespostas(
          { contaId: r.contaId, instancia: r.instancia, saidas: r.mensagemIds },
          { relogio, adicionar },
        );
        return 'horario_mudou: aviso enviado';
      }
      // A barbearia cancelou o horário e marcou "Avisar o cliente".
      if (job.data.tipo === 'horario_cancelado') {
        const r = await avisoHorarioCancelado(this.banco.prisma, job.data, new Date());
        if (!r) return 'horario_cancelado: sem aviso';
        await agendarRespostas(
          { contaId: r.contaId, instancia: r.instancia, saidas: r.mensagemIds },
          { relogio, adicionar },
        );
        return 'horario_cancelado: aviso enviado';
      }
      // Vagou um horário: oferece para quem está na lista de espera e cabe nele.
      if (job.data.tipo === 'vaga') {
        const o = await oferecerVaga(this.banco.prisma, job.data);
        if (!o) return 'vaga: ninguém na lista cabe';
        await agendarRespostas(
          { contaId: o.contaId, instancia: o.instancia, saidas: o.mensagemIds },
          { relogio, adicionar },
        );
        return `vaga: oferecida a ${o.mensagemIds.length}`;
      }
      // Saiu do próprio número: eco do bot ou a equipe respondendo pelo celular (o bot sai).
      if (job.data.tipo === 'propria')
        return `propria: ${await registrarMensagemPropria(this.banco.prisma, job.data)}`;
      if (job.data.tipo !== 'mensagem') return;
      const r = await atenderMensagem(this.banco.prisma, job.data, {
        appUrl: this.config.APP_URL,
        // A confirmação do horário leva o link da ficha que o serviço pede (Fase 1d).
        chaveFicha: this.config.PLATAFORMA_CHAVE
          ? Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64')
          : undefined,
      });
      if (r.tipo !== 'respondida') return r.tipo;
      await agendarRespostas(r, { relogio, adicionar });
      // Fase 4: a IA responde fora desta fila (1,5 s de espera junta mensagens seguidas).
      if (r.paraIa)
        await filaIa.add(
          'ia',
          {
            contaId: r.contaId,
            unidadeId: r.unidadeId,
            instancia: r.instancia,
            linha: r.linha,
            telefone: job.data.telefone,
            mensagemId: r.paraIa.mensagemId,
          },
          { delay: 1_500, jobId: `ia_${r.paraIa.mensagemId}` },
        );
      if (r.agendamento) {
        const trabalhos = await naConta(this.banco.prisma, r.contaId, (tx) =>
          lembretesDoAgendamento(tx, r.contaId, r.agendamento!.id),
        );
        for (const l of trabalhos)
          await filaEntrada.add(l.dados.tipo, l.dados, {
            delay: l.atrasoMs,
            jobId: l.jobId,
            ...(l.dados.tipo === 'lembrete' ? TENTATIVAS_REPETIVEIS : {}),
          });
      }
      if (r.notificacao) await filaNotificacoes.add('push', r.notificacao);
      // Contato novo de anúncio: a central de avisos manda para o celular de quem recebe.
      for (const n of r.notificacoes ?? []) await filaNotificacoes.add('push', n);
      // Vagou um horário pela conversa: oferecer para a lista de espera.
      if (r.vaga)
        await filaEntrada.add('vaga', r.vaga, {
          jobId: `vaga_${r.vaga.profissionalId}_${Date.parse(r.vaga.inicio)}_${Date.now()}`,
        });
      if (r.notaBaixa) {
        const t = trabalhoNotaBaixa(
          r.contaId,
          r.notaBaixa.avaliacaoId,
          r.notaBaixa.concluida,
          NOTA_BAIXA_ESPERA_MIN * 60_000,
        );
        await filaEntrada.add(t.dados.tipo, t.dados, { delay: t.atrasoMs, jobId: t.jobId });
      }
      if (r.esperaAtendente) {
        const desde = r.esperaAtendente;
        await filaEntrada.add(
          'atendente_expira',
          {
            tipo: 'atendente_expira',
            contaId: r.contaId,
            unidadeId: r.unidadeId,
            linha: r.linha,
            telefone: job.data.telefone,
            desde,
          },
          {
            delay: Math.max(
              0,
              Date.parse(desde) + (r.devolverMin ?? ESPERA_ATENDENTE_MAX_MIN) * 60_000 - Date.now(),
            ),
            jobId: `atendente_${r.unidadeId}_${job.data.telefone}_${Date.parse(desde)}`,
          },
        );
      }
      if (r.assistenteAtivado) {
        const rotinas = await naConta(this.banco.prisma, r.contaId, (tx) =>
          primeirasRotinas(tx, r.contaId, r.assistenteAtivado!),
        );
        for (const t of rotinas)
          await filaEntrada.add(t.dados.tipo, t.dados, { delay: t.atrasoMs, jobId: t.jobId });
      }
      return r.tipo;
    };
    // Mensagens em ordem, uma por vez (a sessão de cada número depende da anterior).
    // O trabalho concluído fica um tempo na fila, para consulta, mas sem o texto da conversa.
    const processarEntrada = async (job: Job<TrabalhoWhatsappEntrada>) => {
      const r = await processar(job);
      const d = job.data;
      if (d.tipo === 'mensagem' || d.tipo === 'propria')
        await job.updateData({ ...d, texto: '' }).catch(() => undefined);
      return r;
    };
    this.entrada = new Worker<TrabalhoWhatsappEntrada>(FILA_WHATSAPP_ENTRADA, processarEntrada, {
      connection,
      concurrency: 1,
    });
    // Rotinas de todas as contas, uma por vez, sem segurar as mensagens.
    this.rotinas = new Worker<TrabalhoWhatsappEntrada>(FILA_WHATSAPP_ROTINAS, processar, {
      connection,
      concurrency: 1,
    });
    for (const w of [this.entrada, this.rotinas]) {
      w.on('completed', (job, resultado) => {
        const rotina = rotinaDoTrabalho(job.data.tipo);
        if (rotina) void this.batimento.registrarRotina(rotina, resultado);
      });
      w.on('failed', (job, erro) =>
        this.logger.error(`Trabalho ${job?.name} falhou (job ${job?.id}): ${erro.message}`),
      );
    }

    // Fase 4: as respostas da IA, algumas ao mesmo tempo (cada uma espera o provedor).
    this.ia = new Worker<TrabalhoIa>(
      FILA_WHATSAPP_IA,
      processadorDaIa({
        prisma: this.banco.prisma,
        appUrl: this.config.APP_URL,
        chavePlataforma: this.config.PLATAFORMA_CHAVE
          ? Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64')
          : undefined,
        chaveCreditos: this.config.ANTHROPIC_API_KEY_CREDITOS || undefined,
        agendar: (r) => agendarRespostas(r, { relogio, adicionar }),
        agendarDirect: async (contaId, saidas) => {
          for (const mensagemId of saidas)
            await filaInstagramSaida.add(
              'responder',
              { contaId, mensagemId },
              { jobId: `ig_${mensagemId}` },
            );
        },
        adicionarEntrada: (nome, dados, opcoes) => filaEntrada.add(nome, dados, opcoes),
        adicionarNotificacao: (n) => filaNotificacoes.add('push', n),
      }),
      { connection, concurrency: 4 },
    );
    // A IA não respondeu por causa do provedor: a causa fica no registro (teste de 06/12/2026).
    this.ia.on('completed', (job, resultado: string) => {
      if (resultado.startsWith('ia: provedor'))
        this.logger.warn(`Resposta da IA (mensagem ${job.data.mensagemId}): ${resultado}`);
    });
    this.ia.on('failed', (job, erro) =>
      this.logger.error(
        `Resposta da IA falhou (mensagem ${job?.data.mensagemId}): ${erro.message}`,
      ),
    );

    this.saida = new Worker<TrabalhoWhatsappSaida>(
      FILA_WHATSAPP_SAIDA,
      processadorDeSaida(this.banco.prisma, provedor, {
        oficial: {
          meta: criarWhatsappOficial(this.config),
          chavePlataforma: Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64'),
        },
        relogio,
        lerFoto: (id) => lerFotoDoItem(this.config.FOTOS_DIR, id),
        lerPdf: (id) => lerPdfDoMenu(this.config.FOTOS_DIR, id),
      }),
      { connection, concurrency: 3 },
    );
    this.saida.on('failed', (job, erro) =>
      this.logger.error(
        `Envio falhou (mensagem ${job?.data.mensagemId}, tentativa ${job?.attemptsMade}): ${erro.message}`,
      ),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      this.entrada?.close(),
      this.rotinas?.close(),
      this.saida?.close(),
      this.ia?.close(),
    ]);
    await this.filaIa?.close();
    await this.filaInstagramSaida?.close();
    await this.filaRotinas?.close();
    await this.filaRelatorios?.close();
    await this.filaSaida?.close();
    await this.filaEntrada?.close();
    await this.filaNotificacoes?.close();
    await this.filaEmails?.close();
    this.redis?.disconnect();
    await this.evolution?.$disconnect();
  }
}
