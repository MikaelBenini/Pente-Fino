// Vários números de WhatsApp na mesma unidade (ADR 0042). O principal continua na tela Bot →
// Conexão como sempre (BotService); aqui ficam os números a mais: criar com nome, conectar pelo
// QR Code, renomear e remover. Cada número a mais soma na assinatura (como o Instagram).
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  registrarEstadoConexao,
  TEXTO_NUMERO_EM_USO,
  unidadeDoBot,
  type Transacao,
} from '@pente-fino/db';
import {
  bloqueioNovoNumero,
  lerSaudeDoNumero,
  type ConectarOficialEntrada,
  instanciaAdicional,
  MAXIMO_NUMEROS_POR_UNIDADE,
  precoDoNumeroAdicional,
  type EstadoNumeroWhatsapp,
  type NumeroWhatsapp,
  type NumerosDaUnidade,
} from '@pente-fino/shared';
import type { EstadoConexao, ProvedorWhatsApp } from '@pente-fino/whatsapp';
import { auditar } from '../auditoria/auditoria.js';
import { CobrancaService } from '../cobranca/cobranca.service.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { exigirUnidade, GESTAO } from '../comum/escopo.js';
import { PrecosService } from '../comum/precos.service.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { AlertaConexaoService } from '../whatsapp/alerta-conexao.service.js';
import { OficialService } from '../whatsapp/oficial.service.js';
import { PROVEDOR_WHATSAPP } from '../whatsapp/provedor.js';

type Conexao = {
  id: string;
  nome: string;
  unidadeId: string;
  unidadePrincipalId: string | null;
  status: NumeroWhatsapp['status'];
  numero: string | null;
  caiuEm: Date | null;
  numeroEmUsoEm: Date | null;
  provedor: string;
  instancia: string;
};

const naLista = (c: Conexao): NumeroWhatsapp => ({
  id: c.id,
  nome: c.nome,
  principal: c.unidadePrincipalId !== null,
  status: c.status,
  numero: c.numero,
  caiuEm: c.caiuEm?.toISOString() ?? null,
  tipo: c.provedor === 'oficial' ? 'oficial' : 'qr',
});

@Injectable()
export class NumerosWhatsappService {
  private readonly logger = new Logger('Números');

  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(PROVEDOR_WHATSAPP) private readonly provedor: ProvedorWhatsApp,
    @Inject(AlertaConexaoService) private readonly alerta: AlertaConexaoService,
    @Inject(CobrancaService) private readonly cobranca: CobrancaService,
    @Inject(PrecosService) private readonly precos: PrecosService,
    @Inject(OficialService) private readonly oficial: OficialService,
  ) {}

  private async daUnidade(tx: Transacao, unidadeId: string) {
    if (!(await unidadeDoBot(tx, unidadeId))) throw Erros.naoEncontrado('Unidade não encontrada.');
  }

  /** Um número a mais da unidade (o principal tem a tela dele). */
  private async adicional(tx: Transacao, unidadeId: string, id: string): Promise<Conexao> {
    await this.daUnidade(tx, unidadeId);
    const c = await tx.botConexao.findFirst({ where: { id, unidadeId } });
    if (!c) throw Erros.naoEncontrado('Número não encontrado.');
    if (c.unidadePrincipalId)
      throw Erros.conflito('Este é o número principal: ele fica em Bot → Conexão.');
    return c;
  }

  async listar(unidadeId: string): Promise<NumerosDaUnidade> {
    exigirUnidade(unidadeId, GESTAO);
    const { conexoes, conta, oficiais } = await this.banco.daConta(async (tx) => {
      await this.daUnidade(tx, unidadeId);
      return {
        oficiais: await tx.whatsappOficial.findMany({ select: { saude: true } }),
        conexoes: await tx.botConexao.findMany({
          where: { unidadeId },
          orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
        }),
        conta: await tx.conta.findFirstOrThrow({
          select: { licenca: true, ciclo: true, precosDesde: true, cancelaEm: true },
        }),
      };
    });
    const tabela = await this.precos.vigente(conta.precosDesde);
    // O principal primeiro; os outros na ordem em que entraram.
    const numeros = [
      ...conexoes.filter((c) => c.unidadePrincipalId),
      ...conexoes.filter((c) => !c.unidadePrincipalId),
    ].map(naLista);
    return {
      unidadeId,
      numeros,
      maximo: MAXIMO_NUMEROS_POR_UNIDADE,
      precoCada: precoDoNumeroAdicional(conta.licenca, tabela)[
        conta.ciclo === 'anual' ? 'anualPorMes' : 'mensal'
      ],
      ciclo: conta.ciclo,
      bloqueio: bloqueioNovoNumero({
        temPrincipal: numeros.some((n) => n.principal),
        quantos: numeros.length,
        cancelamentoMarcado: conta.cancelaEm !== null,
      }),
      metaSemVerificacao: oficiais.some(
        (o) => lerSaudeDoNumero(o.saude).empresaVerificada === false,
      ),
    };
  }

  /**
   * Põe um número a mais (só o dono: soma na assinatura). Se a cobrança não aceitar o valor novo,
   * o número sai: nada de número sem a cobrança combinada (como o Instagram).
   */
  async criar(unidadeId: string, nome: string): Promise<NumerosDaUnidade> {
    exigirUnidade(unidadeId, GESTAO);
    const criado = await this.banco.daConta(async (tx) => {
      await this.daUnidade(tx, unidadeId);
      // Uma criação por vez na unidade: duas abas não passam do máximo.
      await tx.$queryRaw`SELECT id FROM unidade WHERE id = ${unidadeId}::uuid FOR UPDATE`;
      const [quantos, temPrincipal, conta] = await Promise.all([
        tx.botConexao.count({ where: { unidadeId } }),
        tx.botConexao.count({ where: { unidadePrincipalId: unidadeId } }),
        tx.conta.findFirstOrThrow({ select: { cancelaEm: true } }),
      ]);
      const bloqueio = bloqueioNovoNumero({
        temPrincipal: temPrincipal > 0,
        quantos,
        cancelamentoMarcado: conta.cancelaEm !== null,
      });
      if (bloqueio) throw Erros.conflito(bloqueio);
      const c = await tx.botConexao.create({
        data: {
          unidadeId,
          nome,
          instancia: `pf-n-novo-${Date.now()}`,
          provedor: this.provedor.nome,
        },
      });
      const r = await tx.botConexao.update({
        where: { id: c.id },
        data: { instancia: instanciaAdicional(c.id) },
      });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: r.id,
        acao: 'numero_adicionado',
        antes: null,
        depois: { unidadeId, nome },
      });
      return r;
    });
    await this.cobranca.atualizarAdicionais().catch(async (e: unknown) => {
      await this.banco.daConta((tx) => tx.botConexao.delete({ where: { id: criado.id } }));
      throw e;
    });
    return this.listar(unidadeId);
  }

  /** Estado do número (pergunta ao provedor) e o QR enquanto aguarda a leitura. */
  async estado(unidadeId: string, id: string): Promise<EstadoNumeroWhatsapp> {
    exigirUnidade(unidadeId, GESTAO);
    const c = await this.banco.daConta((tx) => this.adicional(tx, unidadeId, id));
    // API oficial: o estado é o que a Meta avisou pelo webhook; não há QR Code.
    if (c.provedor === 'oficial') return this.resposta(c, {});
    try {
      return await this.gravar(c, await this.provedor.estado(c.instancia));
    } catch (e) {
      return this.falha(c, e);
    }
  }

  /** Cria a instância do número no provedor, aponta o webhook e devolve o QR. */
  async conectar(unidadeId: string, id: string): Promise<EstadoNumeroWhatsapp> {
    exigirUnidade(unidadeId, GESTAO);
    const c = await this.banco.daConta((tx) => this.adicional(tx, unidadeId, id));
    if (c.provedor === 'oficial')
      throw Erros.conflito(
        'Este número usa a API oficial do WhatsApp. Volte para o QR Code antes de ler um.',
      );
    try {
      let e = await this.provedor.conectar(c.instancia, this.config.whatsapp.webhookUrl);
      // A sessão velha seguia "conectada" no provedor com o painel desconectado: começa outra.
      if (c.status === 'desconectado' && e.status === 'conectado') {
        await this.provedor.desconectar(c.instancia).catch(() => undefined);
        e = await this.provedor.conectar(c.instancia, this.config.whatsapp.webhookUrl);
      }
      return await this.gravar(c, e);
    } catch (e) {
      return this.falha(c, e);
    }
  }

  /**
   * Liga o número a mais pela API oficial da Meta (ADR 0038 e 0042). Se ele estava no QR Code, a
   * sessão de lá termina.
   */
  async conectarOficial(
    unidadeId: string,
    id: string,
    d: ConectarOficialEntrada,
  ): Promise<EstadoNumeroWhatsapp> {
    exigirUnidade(unidadeId, GESTAO);
    const antes = await this.banco.daConta((tx) => this.adicional(tx, unidadeId, id));
    await this.oficial.conectar({ unidadeId, numeroId: id }, d);
    if (antes.provedor !== 'oficial')
      await this.provedor
        .desconectar(antes.instancia)
        .catch((e: Error) => this.logger.warn(`Número ${antes.instancia}: ${e.message}`));
    return this.estado(unidadeId, id);
  }

  /** Volta o número a mais da API oficial para o QR Code (desconectado). */
  async desconectarOficial(unidadeId: string, id: string): Promise<EstadoNumeroWhatsapp> {
    exigirUnidade(unidadeId, GESTAO);
    const c = await this.banco.daConta((tx) => this.adicional(tx, unidadeId, id));
    if (c.provedor !== 'oficial')
      throw Erros.conflito('Este número não usa a API oficial do WhatsApp.');
    await this.oficial.desconectar({ unidadeId, numeroId: id });
    return this.estado(unidadeId, id);
  }

  async renomear(unidadeId: string, id: string, nome: string): Promise<NumerosDaUnidade> {
    exigirUnidade(unidadeId, GESTAO);
    await this.banco.daConta(async (tx) => {
      await this.daUnidade(tx, unidadeId);
      // O principal também tem nome (aparece em Conversas quando há mais de um número).
      const c = await tx.botConexao.findFirst({ where: { id, unidadeId } });
      if (!c) throw Erros.naoEncontrado('Número não encontrado.');
      await tx.botConexao.update({ where: { id }, data: { nome } });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: id,
        acao: 'numero_renomeado',
        antes: { nome: c.nome },
        depois: { nome },
      });
    });
    return this.listar(unidadeId);
  }

  /**
   * Tira o número a mais (só o dono): desliga no provedor, apaga a conexão e a assinatura volta ao
   * valor de antes. As conversas dele ficam no histórico, sem ter por onde responder.
   */
  async remover(unidadeId: string, id: string): Promise<NumerosDaUnidade> {
    exigirUnidade(unidadeId, GESTAO);
    const antes = await this.banco.daConta((tx) => this.adicional(tx, unidadeId, id));
    // Na API oficial, sai antes da Meta: sem outro número na conta de lá, os avisos param.
    if (antes.provedor === 'oficial') await this.oficial.desconectar({ unidadeId, numeroId: id });
    const c = await this.banco.daConta(async (tx) => {
      const c = await this.adicional(tx, unidadeId, id);
      await tx.botConexao.delete({ where: { id } });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: id,
        acao: 'numero_removido',
        antes: { nome: c.nome, numero: c.numero, status: c.status },
        depois: null,
      });
      return c;
    });
    await this.provedor
      .desconectar(c.instancia)
      .catch((e: Error) => this.logger.warn(`Número ${c.instancia}: ${e.message}`));
    await this.cobranca.atualizarAdicionais();
    return this.listar(unidadeId);
  }

  private async gravar(c: Conexao, e: EstadoConexao): Promise<EstadoNumeroWhatsapp> {
    const agora = new Date();
    const linha = await this.banco.daConta((tx) =>
      registrarEstadoConexao(tx, { instancia: c.instancia }, e, agora),
    );
    if (!linha) throw Erros.naoEncontrado('Número não encontrado.');
    if (linha.numeroEmUso) {
      await this.provedor.desconectar(c.instancia).catch(() => undefined);
      return this.resposta(linha, { erro: TEXTO_NUMERO_EM_USO });
    }
    if (this.alerta.caiuAgora(linha, agora))
      await this.alerta.avisar(Contexto.usuario().contaId, c.unidadeId, agora, linha.nome);
    return this.resposta(linha, { qr: e.qr ?? null });
  }

  private falha(c: Conexao, e: unknown): Promise<EstadoNumeroWhatsapp> {
    this.logger.warn(`Número ${c.instancia}: ${(e as Error).message}`);
    return this.resposta(c, {
      erro: 'O serviço do WhatsApp não respondeu. Tente de novo em instantes.',
    });
  }

  private async resposta(
    c: Conexao,
    extra: { qr?: string | null; erro?: string | null },
  ): Promise<EstadoNumeroWhatsapp> {
    return {
      ...naLista(c),
      qr: c.status === 'aguardando_qr' ? (extra.qr ?? null) : null,
      erro:
        extra.erro ?? (c.numeroEmUsoEm && c.status !== 'conectado' ? TEXTO_NUMERO_EM_USO : null),
      teste: this.provedor.nome === 'falso',
      oficial:
        c.provedor === 'oficial'
          ? await this.oficial.detalhe({ unidadeId: c.unidadeId, numeroId: c.id })
          : null,
    };
  }
}
