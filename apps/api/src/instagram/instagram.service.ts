import { Inject, Injectable, Logger } from '@nestjs/common';
import { chaveDaConta, cifrar, decifrar, menuPublicado } from '@pente-fino/db';
import { ErroInstagram, type ContaInstagram, type ProvedorInstagram } from '@pente-fino/instagram';
import {
  instagramIncluso,
  type FluxoInstagram,
  lerFluxoInstagram,
  lerLugarDirect,
  lerModoBotInstagram,
  type EstadoInstagram,
  type ResultadoLoginInstagram,
  type RetornoInstagramEntrada,
  VALIDADE_LOGIN_INSTAGRAM_MIN,
  type LugarDirect,
} from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { CobrancaService } from '../cobranca/cobranca.service.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { PrecosService } from '../comum/precos.service.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import type { Redis } from 'ioredis';
import { REDIS } from '../filas/filas.module.js';
import { PROVEDOR_INSTAGRAM } from './provedor.js';

/** Conta do Instagram de cada unidade (ADR 0026): conectar pelo token, ver e desconectar. */
@Injectable()
export class InstagramService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(PROVEDOR_INSTAGRAM) private readonly provedor: ProvedorInstagram,
    @Inject(CobrancaService) private readonly cobranca: CobrancaService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PrecosService) private readonly precos: PrecosService,
  ) {}

  private readonly logger = new Logger('Instagram');

  async estado(): Promise<EstadoInstagram> {
    const { appSecret, webhookToken, webhookUrl } = this.config.instagram;
    const { unidades, conta, fluxoPublicado } = await this.banco.daConta(async (tx) => ({
      unidades: await tx.unidade.findMany({
        orderBy: { criadoEm: 'asc' },
        select: { id: true, nome: true, instagramConexao: true },
      }),
      conta: await tx.conta.findFirstOrThrow({
        select: {
          plano: true,
          licenca: true,
          ciclo: true,
          precosDesde: true,
          instagramDirectEm: true,
          instagramFluxo: true,
        },
      }),
      fluxoPublicado:
        (await tx.botMenu.count({ where: { canal: 'instagram', status: 'publicado' } })) > 0,
    }));
    const tabela = await this.precos.vigente(conta.precosDesde);
    const incluso = instagramIncluso(conta.plano, conta.licenca);
    return {
      webhook: { url: webhookUrl, pronto: !!appSecret && !!webhookToken },
      loginPronto: this.urlDoLogin('') !== null,
      preco: {
        incluso,
        porConta: incluso
          ? 0
          : tabela.instagram[conta.ciclo === 'anual' ? 'anualPorMes' : 'mensal'],
      },
      directEm: lerLugarDirect(conta.instagramDirectEm),
      fluxo: lerFluxoInstagram(conta.instagramFluxo),
      fluxoPublicado,
      unidades: unidades.map((u) => {
        const c = u.instagramConexao;
        return {
          unidadeId: u.id,
          unidade: u.nome,
          conectada: c
            ? {
                usuario: c.usuario,
                status: c.status === 'desconectado' ? 'desconectado' : 'conectado',
                botModo: lerModoBotInstagram(c.botModo),
                tokenExpiraEm: c.tokenExpiraEm?.toISOString() ?? null,
                ultimoWebhookEm: c.ultimoWebhookEm?.toISOString() ?? null,
                conectadaEm: c.atualizadoEm.toISOString(),
              }
            : null,
        };
      }),
    };
  }

  /** Onde as conversas do Direct aparecem: em Conversas também ou só na aba Instagram. */
  async salvarDirectEm(lugar: LugarDirect): Promise<EstadoInstagram> {
    await this.banco.daConta(async (tx) => {
      const c = await tx.conta.findFirstOrThrow({ select: { id: true, instagramDirectEm: true } });
      await tx.conta.update({ where: { id: c.id }, data: { instagramDirectEm: lugar } });
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: c.id,
        acao: 'instagram_direct_em',
        antes: { instagramDirectEm: c.instagramDirectEm },
        depois: { instagramDirectEm: lugar },
      });
    });
    return this.estado();
  }

  /**
   * Fluxo do bot no Direct. "Criar um diferente" começa com uma cópia publicada do menu do
   * WhatsApp (o bot segue respondendo igual até o dono mudar); voltar a "usar o do WhatsApp"
   * guarda o fluxo do Instagram para quando quiser de novo.
   */
  async salvarFluxo(fluxo: FluxoInstagram): Promise<EstadoInstagram> {
    await this.banco.daConta(async (tx) => {
      const c = await tx.conta.findFirstOrThrow({ select: { id: true, instagramFluxo: true } });
      await tx.conta.update({ where: { id: c.id }, data: { instagramFluxo: fluxo } });
      if (
        fluxo === 'proprio' &&
        (await tx.botMenu.count({ where: { canal: 'instagram', status: 'publicado' } })) === 0
      ) {
        const base = await menuPublicado(tx);
        await tx.botMenu.create({
          data: {
            canal: 'instagram',
            status: 'publicado',
            menu: base.menu as object,
            publicadoEm: new Date(),
            publicadoPorId: Contexto.usuario().id,
          },
        });
      }
      await auditar(tx, {
        entidade: 'conta',
        entidadeId: c.id,
        acao: 'instagram_fluxo',
        antes: { instagramFluxo: c.instagramFluxo },
        depois: { instagramFluxo: fluxo },
      });
    });
    return this.estado();
  }

  private urlDoLogin(estado: string): string | null {
    return this.provedor.urlDoLogin({ retorno: this.retorno(), estado });
  }

  private retorno(): string {
    return `${this.config.appUrl.replace(/\/+$/, '')}/instagram/retorno`;
  }

  private chaveDoLogin(): Buffer {
    return chaveDaConta(
      this.config.plataforma.chave,
      Contexto.usuario().contaId,
      'instagram-login',
    );
  }

  /**
   * Botão "Conectar com o Instagram" (I5). O estado vai cifrado com a chave da conta e diz quem
   * começou, para qual unidade e até quando: a volta só vale para a mesma pessoa, na mesma conta.
   */
  async comecarLogin(unidadeId: string): Promise<{ url: string }> {
    await this.banco.daConta(async (tx) => {
      if (!(await tx.unidade.findFirst({ where: { id: unidadeId }, select: { id: true } })))
        throw Erros.naoEncontrado('Unidade não encontrada.');
    });
    const estado = cifrar(
      JSON.stringify({
        unidadeId,
        usuarioId: Contexto.usuario().id,
        ate: Date.now() + VALIDADE_LOGIN_INSTAGRAM_MIN * 60_000,
      }),
      this.chaveDoLogin(),
    );
    const url = this.urlDoLogin(estado);
    if (!url)
      throw Erros.requisicaoInvalida(
        'login_instagram',
        'O login da Meta ainda não está liberado. Conecte pelo token.',
      );
    return { url };
  }

  async terminarLogin(d: RetornoInstagramEntrada): Promise<ResultadoLoginInstagram> {
    const { unidadeId } = this.lerEstado(d.estado);
    const { token, expiraEm, contas } = await this.comErroDaMeta(async () => {
      const t = await this.provedor.trocarCodigo({ codigo: d.codigo, retorno: this.retorno() });
      return { ...t, contas: await this.provedor.contas(t.token) };
    }, 'A Meta não confirmou o acesso. Comece de novo em Conta e bot.');
    if (contas.length === 1) {
      await this.conectarCom(unidadeId, token, contas[0]!, expiraEm);
      return { tipo: 'conectado', usuario: contas[0]!.usuario };
    }
    // Mais de uma conta liberada: o token espera a escolha aqui no servidor, cifrado.
    await this.redisPronto();
    await this.redis.set(
      this.chaveDaEscolha(),
      cifrar(
        JSON.stringify({ unidadeId, token, expiraEm: expiraEm?.toISOString() ?? null, contas }),
        this.chaveDoLogin(),
      ),
      'EX',
      VALIDADE_LOGIN_INSTAGRAM_MIN * 60,
    );
    return { tipo: 'escolher', contas };
  }

  async escolherConta(contaIg: string): Promise<ResultadoLoginInstagram> {
    await this.redisPronto();
    const guardado = await this.redis.get(this.chaveDaEscolha());
    if (!guardado) throw this.loginVencido();
    const e = JSON.parse(decifrar(guardado, this.chaveDoLogin())) as {
      unidadeId: string;
      token: string;
      expiraEm: string | null;
      contas: ContaInstagram[];
    };
    const conta = e.contas.find((c) => c.id === contaIg);
    if (!conta) throw Erros.requisicaoInvalida('conta_instagram', 'Escolha uma das contas.');
    await this.conectarCom(e.unidadeId, e.token, conta, e.expiraEm ? new Date(e.expiraEm) : null);
    await this.redis.del(this.chaveDaEscolha());
    return { tipo: 'conectado', usuario: conta.usuario };
  }

  private chaveDaEscolha(): string {
    const u = Contexto.usuario();
    return `instagram:escolha:${u.contaId}:${u.id}`;
  }

  private async redisPronto(): Promise<void> {
    if (this.redis.status === 'wait') await this.redis.connect();
  }

  private loginVencido() {
    return Erros.requisicaoInvalida(
      'login_instagram',
      'Esse login venceu ou começou em outro acesso. Comece de novo em Conta e bot.',
    );
  }

  private lerEstado(estado: string): { unidadeId: string } {
    let e: { unidadeId: string; usuarioId: string; ate: number };
    try {
      e = JSON.parse(decifrar(estado, this.chaveDoLogin())) as typeof e;
    } catch {
      throw this.loginVencido();
    }
    if (e.usuarioId !== Contexto.usuario().id || e.ate < Date.now()) throw this.loginVencido();
    return e;
  }

  private async comErroDaMeta<T>(fn: () => Promise<T>, recusado: string): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ErroInstagram)
        throw Erros.requisicaoInvalida('token_instagram', e.tokenRecusado ? recusado : e.message);
      throw e;
    }
  }

  async conectar(unidadeId: string, token: string): Promise<EstadoInstagram> {
    const conta = await this.comErroDaMeta(
      () => this.provedor.conta(token),
      'A Meta não aceitou esse token. Gere outro no painel do aplicativo e cole de novo.',
    );
    await this.conectarCom(unidadeId, token, conta, null);
    return this.estado();
  }

  private async conectarCom(
    unidadeId: string,
    token: string,
    conta: ContaInstagram,
    tokenExpiraEm: Date | null,
  ): Promise<void> {
    const { contaId } = Contexto.usuario();
    const tokenCifrado = cifrar(
      token,
      chaveDaConta(this.config.plataforma.chave, contaId, 'instagram'),
    );
    const antes = await this.banco.daConta(async (tx) => {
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
        tokenExpiraEm,
        tokenDesde: new Date(),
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
      return antes;
    });
    // Conta nova soma R$ 10,00 na assinatura (fora do Pro e do Premium). Se o Asaas falhar, a
    // conexão é desfeita: nada de Instagram sem a cobrança combinada.
    if (!antes)
      await this.cobranca.atualizarAdicionais().catch(async (e: unknown) => {
        await this.banco.daConta((tx) => tx.instagramConexao.deleteMany({ where: { unidadeId } }));
        throw e;
      });
    // Liga o webhook do aplicativo a esta conta. Se a Meta recusar (aplicativo ainda sem a
    // permissão), conectar vale do mesmo jeito: a tela mostra quando o primeiro aviso chegar.
    await this.provedor
      .assinarWebhook(conta.id, token)
      .catch((e: unknown) =>
        this.logger.warn(`Webhook não assinado para @${conta.usuario}: ${(e as Error).message}`),
      );
  }

  async desconectar(unidadeId: string): Promise<EstadoInstagram> {
    await this.banco.daConta(async (tx) => {
      const c = await tx.instagramConexao.findUnique({
        where: { unidadeId },
        select: { id: true, usuario: true },
      });
      if (!c) throw Erros.naoEncontrado('Essa unidade não tem Instagram conectado.');
      await tx.instagramConexao.delete({ where: { id: c.id } });
      // Sem a conta, as agendadas viram rascunho: nada sai sozinho se conectar outra depois.
      await tx.instagramPostagem.updateMany({
        where: { unidadeId, status: 'agendada' },
        data: {
          status: 'rascunho',
          agendadaPara: null,
          proximaEm: null,
          erro: 'O Instagram foi desconectado. Conecte e agende de novo.',
        },
      });
      await auditar(tx, {
        entidade: 'instagram_conexao',
        entidadeId: unidadeId,
        acao: 'instagram_desconectado',
        antes: { usuario: c.usuario },
        depois: null,
      });
    });
    // Sai da assinatura na hora; se o Asaas falhar agora, a próxima mudança acerta o valor.
    await this.cobranca
      .atualizarAdicionais()
      .catch((e: unknown) =>
        this.logger.error(`Assinatura não atualizada ao desconectar: ${(e as Error).message}`),
      );
    return this.estado();
  }
}
