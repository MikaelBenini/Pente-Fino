// Relatório do mês e raio-X da semana chegando sozinhos para o dono (Etapa 23.1). O worker dispara
// (fila `relatorios`, uma vez por conta) e aqui o cálculo é o mesmo da tela: a API entra no
// contexto do próprio dono, monta o PDF e entrega pelo assistente do WhatsApp ou por e-mail.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import {
  canalDoAssistente,
  configuracaoDoSistema,
  contaParada,
  vocabularioDaConta,
} from '@pente-fino/db';
import {
  calcularIndicadores,
  emailPronto,
  FILA_RELATORIOS,
  frasesDoEnvio,
  lerConfiguracaoPublica,
  lerPreferenciasAvisos,
  lucratividadePorServico,
  maiuscula,
  mesDoEnvio,
  nomeDoArquivoMensal,
  nomeDoMesPorExtenso,
  PASTA_RELATORIOS,
  raioXDaSemana,
  semanaDoEnvio,
  temRecurso,
  textoRelatorioMensal,
  type NumerosDaSemana,
  type TrabalhoRelatorio,
} from '@pente-fino/shared';
import { Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BancoService } from '../comum/banco.service.js';
import { Contexto, type UsuarioAutenticado } from '../comum/contexto.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { DesempenhoService } from '../desempenho/desempenho.service.js';
import { Filas } from '../filas/filas.module.js';
import { RelatorioService } from './relatorio.controller.js';
import { ResultadosService } from './resultados.service.js';

/** O PDF só precisa existir até o worker mandar; depois disto, sai do disco. */
const GUARDAR_PDF_MS = 7 * 86_400_000;

type Dono = { usuario: UsuarioAutenticado; nome: string; email: string; preferencias: unknown };

@Injectable()
export class EnvioRelatoriosService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Relatorios');
  private worker?: Worker<TrabalhoRelatorio>;

  constructor(
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(Filas) private readonly filas: Filas,
    @Inject(RelatorioService) private readonly relatorio: RelatorioService,
    @Inject(ResultadosService) private readonly resultados: ResultadosService,
    @Inject(DesempenhoService) private readonly desempenho: DesempenhoService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<TrabalhoRelatorio>(FILA_RELATORIOS, (job) => this.executar(job.data), {
      connection: { url: this.config.redisUrl },
      // Um de cada vez: o relatório lê 12 meses, e as telas vêm primeiro.
      concurrency: 1,
    });
    this.worker.on('error', (e) => this.logger.error(`Fila dos relatórios: ${e.message}`));
    this.worker.on('failed', (job, e) =>
      this.logger.error(`Relatório ${job?.data.tipo} da conta ${job?.data.contaId}: ${e.message}`),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
  }

  /** Manda o relatório de uma conta a cada dono; devolve quantos envios saíram. */
  async executar(t: TrabalhoRelatorio): Promise<number> {
    const conta = await this.banco.naConta(t.contaId, async (tx) => {
      const c = await tx.conta.findUnique({ where: { id: t.contaId } });
      // Só para consulta, nada automático sai; no Agenda e no Bot não há resultados do mês.
      if (!c || c.licenca === 'atendimento' || (await contaParada(tx))) return null;
      return temRecurso(c.plano, 'operacao', c.automacoesContratadas) ? c : null;
    });
    if (!conta) return 0;
    const donos = await this.donos(t.contaId);
    let enviados = 0;
    for (const d of donos) {
      const saiu = await Contexto.executar(
        { requestId: randomUUID(), usuario: d.usuario, auditorias: 0 },
        () => (t.tipo === 'mensal' ? this.mensal(conta, d, t.dia) : this.semanal(conta, d, t.dia)),
      );
      if (saiu) enviados++;
    }
    return enviados;
  }

  private donos(contaId: string): Promise<Dono[]> {
    return this.banco.naConta(contaId, async (tx) =>
      (
        await tx.usuario.findMany({
          where: { ativo: true, papeis: { some: { papel: 'dono' } } },
          include: { papeis: true },
        })
      ).map((u) => ({
        usuario: {
          id: u.id,
          contaId,
          papeis: u.papeis.map((p) => ({ papel: p.papel, unidadeId: p.unidadeId })),
        } as UsuarioAutenticado,
        nome: u.nome,
        email: u.email,
        preferencias: u.preferenciasAvisos,
      })),
    );
  }

  private async mensal(
    conta: { id: string; nome: string; segmento: string; licenca: string },
    d: Dono,
    dia: string,
  ): Promise<boolean> {
    const como = lerPreferenciasAvisos(d.preferencias).relatorioMensal;
    const mes = mesDoEnvio(dia);
    if (!mes || como === 'nao') return false;
    const r = await this.relatorio.mes(undefined, mes);
    if (r.atual.clientes === 0 && r.atual.faturamento === 0) return false;
    const frases = frasesDoEnvio(r);
    const pdf = (await this.relatorio.arquivo(undefined, mes, 'pdf')).conteudo;
    const arquivoNome = nomeDoArquivoMensal(mes);

    const canal =
      como === 'whatsapp'
        ? await this.banco.daConta((tx) => canalDoAssistente(tx, d.usuario.id))
        : null;
    if (canal) {
      const fotoId = randomUUID();
      const pasta = join(this.config.fotosDir, PASTA_RELATORIOS);
      await this.limparPdfs(pasta);
      await mkdir(pasta, { recursive: true });
      await writeFile(join(pasta, `${fotoId}.pdf`), pdf);
      const texto = textoRelatorioMensal({
        nome: d.nome,
        conta: conta.nome,
        mes,
        faturamento: r.atual.faturamento,
        lucro: r.atual.lucro,
        frases,
      });
      return this.mandar(canal, [{ texto }, { texto: arquivoNome, fotoId, arquivoNome }]);
    }

    const { modelosEmail } = await configuracaoDoSistema(this.banco.prisma)
      .then(lerConfiguracaoPublica)
      .catch(() => ({ modelosEmail: {} }));
    const email = emailPronto(
      d.email,
      'relatorio_mensal',
      modelosEmail,
      {
        nome: d.nome.split(' ')[0] ?? d.nome,
        conta: conta.nome,
        mes: maiuscula(nomeDoMesPorExtenso(mes)),
        frases: frases.length
          ? frases.map((f) => `- ${f}`).join('\n')
          : '- Nada mudou de forma relevante',
      },
      `${this.config.appUrl}/resultados?mes=${mes}`,
      { site: this.config.appUrl, segmento: conta.segmento, licenca: conta.licenca },
    );
    await this.filas.emails.add(
      'relatorio_mensal',
      {
        ...email,
        anexos: [{ nome: arquivoNome, tipo: 'application/pdf', base64: pdf.toString('base64') }],
      },
      // Tentar de novo depois de uma falha no meio não manda duas vezes ao mesmo dono.
      { jobId: `relatorio_${d.usuario.id}_${mes}` },
    );
    return true;
  }

  private async semanal(
    conta: { plano: Parameters<typeof temRecurso>[0]; automacoesContratadas: boolean },
    d: Dono,
    dia: string,
  ): Promise<boolean> {
    const semana = semanaDoEnvio(dia);
    if (!semana || !lerPreferenciasAvisos(d.preferencias).raioXSemanal) return false;
    const canal = await this.banco.daConta((tx) => canalDoAssistente(tx, d.usuario.id));
    if (!canal) return false;
    const verLucro = temRecurso(conta.plano, 'lucroReal', conta.automacoesContratadas);
    const verEquipe = temRecurso(conta.plano, 'fichaProfissional', conta.automacoesContratadas);

    const dados = await this.banco.daConta(async (tx) => {
      const numeros = async (de: string, ate: string) => {
        const fechadas = await this.resultados.fechadas(tx, de, ate, {});
        const i = calcularIndicadores(fechadas, [], await this.resultados.clube(tx, de, ate, {}));
        const faltas = await tx.agendamento.count({
          where: {
            status: 'falta',
            inicio: {
              gte: new Date(`${de}T00:00:00-03:00`),
              lte: new Date(`${ate}T23:59:59.999-03:00`),
            },
          },
        });
        const n: NumerosDaSemana = {
          faturamento: i.faturamento,
          sobrou: verLucro ? i.faturamento - i.comissoes - i.custoProdutos : null,
          clientes: i.clientes,
          ticketMedio: i.ticketMedio,
          percentualExtras: i.percentualExtras,
          faltas,
          descontos: fechadas.flatMap((c) => c.itens).reduce((s, x) => s + x.desconto, 0),
        };
        return { n, fechadas };
      };
      const atual = await numeros(semana.de, semana.ate);
      const anterior = await numeros(semana.deAntes, semana.ateAntes);
      const topo = verLucro
        ? lucratividadePorServico(atual.fechadas).sort((a, b) => b.lucro - a.lucro)[0]
        : undefined;
      const servico = topo
        ? await tx.servico.findUnique({ where: { id: topo.servicoId }, select: { nome: true } })
        : null;
      return {
        atual: atual.n,
        anterior: anterior.n,
        melhorServico:
          topo && servico && topo.lucro > 0 ? { nome: servico.nome, lucro: topo.lucro } : null,
        vocabulario: await vocabularioDaConta(tx),
      };
    });
    // Destaque só faz sentido com mais de uma pessoa atendendo.
    const ranking = verEquipe
      ? (await this.desempenho.ranking(undefined, semana.de, semana.ate)).filter(
          (l) => l.faturamento > 0,
        )
      : [];
    const texto = raioXDaSemana({
      nome: d.nome,
      ...dados,
      de: semana.de,
      ate: semana.ate,
      destaque: ranking.length > 1 ? ranking[0]! : null,
      link: `${this.config.appUrl}/resultados`,
    });
    return texto ? this.mandar(canal, [{ texto }]) : false;
  }

  /** Grava as mensagens e põe na fila do número (o ritmo e as travas são os de sempre). */
  private async mandar(
    canal: { unidadeId: string; telefone: string; instancia: string },
    mensagens: readonly { texto: string; fotoId?: string; arquivoNome?: string }[],
  ): Promise<boolean> {
    const ids = await this.banco.daConta(async (tx) => {
      // Tentar de novo depois de uma falha no meio não repete o que já foi gravado hoje.
      const repetida = await tx.mensagem.findFirst({
        where: {
          unidadeId: canal.unidadeId,
          telefone: canal.telefone,
          direcao: 'saida',
          texto: mensagens[0]!.texto,
          criadoEm: { gte: new Date(Date.now() - 5 * 86_400_000) },
        },
        select: { id: true },
      });
      if (repetida) return [];
      const criadas: string[] = [];
      for (const m of mensagens)
        criadas.push(
          (
            await tx.mensagem.create({
              data: {
                unidadeId: canal.unidadeId,
                telefone: canal.telefone,
                direcao: 'saida',
                status: 'pendente',
                ...m,
              },
              select: { id: true },
            })
          ).id,
        );
      return criadas;
    });
    if (ids.length === 0) return false;
    await this.filas.whatsappEntrada.add('enviar', {
      tipo: 'enviar',
      contaId: Contexto.usuario().contaId,
      instancia: canal.instancia,
      mensagemIds: ids,
    });
    return true;
  }

  private async limparPdfs(pasta: string): Promise<void> {
    const arquivos = await readdir(pasta).catch(() => [] as string[]);
    for (const a of arquivos) {
      const caminho = join(pasta, a);
      const s = await stat(caminho).catch(() => null);
      if (s && Date.now() - s.mtimeMs > GUARDAR_PDF_MS) await rm(caminho, { force: true });
    }
  }
}
