// Instagram adicional (ADR 0026), I2: o Direct que chega pelo webhook (fila instagram-entrada) e
// as respostas da equipe que saem (fila instagram-saida). Toda saída passa por
// prepararEnvioDirect, que confere a regra da Meta na hora do envio (podeEnviarNoInstagram).
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  chaveDaConta,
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
  FILA_INSTAGRAM_SAIDA,
  type TrabalhoInstagramEntrada,
  type TrabalhoInstagramSaida,
} from '@pente-fino/shared';
import { Worker, type Job } from 'bullmq';
import { Banco } from './banco.js';
import { CONFIGURACAO_WORKER, type ConfiguracaoWorker } from './config.js';

export interface DependenciasInstagram {
  prisma: PrismaClient;
  provedor: ProvedorInstagram;
  chavePlataforma: Buffer;
  log: (texto: string) => void;
}

/** Grava o Direct e, na primeira mensagem de cada contato, busca o @usuario na Meta. */
export async function processarEntradaInstagram(
  d: DependenciasInstagram,
  job: TrabalhoInstagramEntrada,
): Promise<string> {
  const r = await gravarDirectRecebido(d.prisma, job);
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
  return `instagram: ${r.novas} mensagem(ns) nova(s)`;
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
        ? 'A Meta recusou o token. Conecte o Instagram de novo em Configurações.'
        : 'A Meta não aceitou a mensagem. Tente de novo em instantes.',
    });
    return `instagram: falhou (${e.message})`;
  }
  await registrarEnvioDirect(d.prisma, job.contaId, job.mensagemId, { idExterno: ultimoId });
  return `instagram: enviada em ${p.partes.length} parte(s)`;
}

@Injectable()
export class InstagramProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Instagram');
  private entrada?: Worker<TrabalhoInstagramEntrada>;
  private saida?: Worker<TrabalhoInstagramSaida>;

  constructor(
    @Inject(CONFIGURACAO_WORKER) private readonly config: ConfiguracaoWorker,
    @Inject(Banco) private readonly banco: Banco,
  ) {}

  onModuleInit(): void {
    const connection = { url: this.config.REDIS_URL };
    const d: DependenciasInstagram = {
      prisma: this.banco.prisma,
      provedor:
        this.config.INSTAGRAM_PROVEDOR === 'falso'
          ? new ProvedorInstagramFalso()
          : new ProvedorInstagramMeta(),
      chavePlataforma: Buffer.from(this.config.PLATAFORMA_CHAVE, 'base64'),
      log: (t) => this.logger.warn(t),
    };
    this.entrada = new Worker<TrabalhoInstagramEntrada>(
      FILA_INSTAGRAM_ENTRADA,
      (job) => processarEntradaInstagram(d, job.data),
      { connection, concurrency: 4 },
    );
    this.saida = new Worker<TrabalhoInstagramSaida>(
      FILA_INSTAGRAM_SAIDA,
      (job: Job<TrabalhoInstagramSaida>) =>
        processarSaidaInstagram(d, job.data, job.attemptsMade + 1 >= (job.opts.attempts ?? 1)),
      // Uma de cada vez: o Direct da mesma conta sai em ordem e sem rajada.
      { connection, concurrency: 1 },
    );
    for (const w of [this.entrada, this.saida])
      w.on('failed', (_job, erro) => this.logger.error(`Instagram: ${erro.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.entrada?.close();
    await this.saida?.close();
  }
}
