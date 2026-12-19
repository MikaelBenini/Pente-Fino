import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import {
  chaveDaConta,
  cifrar,
  decifrar,
  gastoNaMeta,
  gravarModelos,
  instanciaDaUnidade,
  Prisma,
  registrarEstadoConexao,
  TEXTO_NUMERO_EM_USO,
  type Transacao,
} from '@pente-fino/db';
import {
  instanciaAdicional,
  LINHA_PRINCIPAL,
  lerModelosNaMeta,
  lerSaudeDoNumero,
  telaDisponivel,
  type SaudeDoNumero,
  modeloWhatsapp,
  textoDoModelo,
  TIPOS_MODELO,
  type ConectarOficialEntrada,
  type ConexaoOficial,
  type JanelaDaMeta,
} from '@pente-fino/shared';
import {
  chavePublicaDe,
  criarChavesDaTela,
  ErroWhatsappOficial,
  instanciaOficial,
  VERSAO_API_WHATSAPP,
  type NumeroOficial,
  type ProvedorWhatsApp,
  type WhatsappOficial,
} from '@pente-fino/whatsapp';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { PROVEDOR_WHATSAPP, WHATSAPP_OFICIAL } from './provedor.js';

/** Modelo em análise ou recusado: a tela pergunta de novo à Meta, no máximo neste intervalo. */
const RELER_MODELOS_MS = 60_000;
/** A Meta muda limite e qualidade em dias; ler de 6 em 6 horas basta. */
const RELER_SAUDE_MS = 6 * 3_600_000;

/**
 * O número na Meta (ADR 0042): o principal da unidade (sem `numeroId`) ou um número a mais, pelo id
 * da conexão dele.
 */
export interface NumeroNaMeta {
  unidadeId: string;
  numeroId?: string | null;
}

/** A conexão do número: a do principal pela unidade, a do adicional pelo id. */
const ondeConexao = (n: NumeroNaMeta): Prisma.BotConexaoWhereInput =>
  n.numeroId
    ? { id: n.numeroId, unidadeId: n.unidadeId, unidadePrincipalId: null }
    : { unidadePrincipalId: n.unidadeId };

const linhaDo = (n: NumeroNaMeta) => n.numeroId ?? LINHA_PRINCIPAL;

/** API oficial do WhatsApp (ADR 0038): a conta é do cliente, e a Meta cobra dele. */
@Injectable()
export class OficialService {
  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(WHATSAPP_OFICIAL) private readonly meta: WhatsappOficial,
    @Inject(PROVEDOR_WHATSAPP) private readonly qr: ProvedorWhatsApp,
  ) {}

  private readonly logger = new Logger('WhatsApp oficial');

  private chave(contaId: string) {
    return chaveDaConta(this.config.plataforma.chave, contaId, 'whatsapp-oficial');
  }

  /**
   * O PIN do registro, sempre o mesmo para o número: sem guardar nada, desconectar e conectar de
   * novo continua valendo. Ninguém precisa dele, e ele nunca é mostrado.
   */
  private pin(telefoneId: string): string {
    const n = createHmac('sha256', this.config.plataforma.chave)
      .update(`whatsapp-pin:${telefoneId}`)
      .digest()
      .readUInt32BE(0);
    return String(n % 1_000_000).padStart(6, '0');
  }

  /** O que a janela da Meta precisa; nulo enquanto a opção não está liberada para esta pessoa. */
  async janela(): Promise<JanelaDaMeta | null> {
    const { provedor, appId, appSecret, loginConfigId, liberado } = this.config.whatsappOficial;
    const teste = provedor === 'falso';
    if (!teste && (!appId || !appSecret || !loginConfigId)) return null;
    if (!liberado.includes('*')) {
      if (!liberado.length) return null;
      const eu = await this.banco.daConta((tx) =>
        tx.usuario.findUnique({ where: { id: Contexto.usuario().id }, select: { email: true } }),
      );
      if (!eu || !liberado.includes(eu.email.toLowerCase())) return null;
    }
    return { appId, configId: loginConfigId, versao: VERSAO_API_WHATSAPP, teste };
  }

  /** O acesso do número na Meta; nulo se ele não usa a API oficial. */
  private acesso(tx: Transacao, n: NumeroNaMeta) {
    return tx.whatsappOficial.findFirst({
      where: { unidadeId: n.unidadeId, conexao: ondeConexao(n) },
    });
  }

  async detalhe(n: NumeroNaMeta): Promise<ConexaoOficial | null> {
    const { contaId } = Contexto.usuario();
    const buscar = () => this.banco.daConta((tx) => this.acesso(tx, n));
    let linha = await buscar();
    if (!linha) return null;
    const atuais = lerModelosNaMeta(linha.modelos);
    const falta = TIPOS_MODELO.some((t) => atuais[t]?.situacao !== 'aprovado');
    if (falta && Date.now() - (linha.modelosEm?.getTime() ?? 0) > RELER_MODELOS_MS) {
      await this.atualizarModelos({ ...linha, contaId });
      linha = (await buscar()) ?? linha;
    }
    if (Date.now() - (linha.saudeEm?.getTime() ?? 0) > RELER_SAUDE_MS) {
      await this.atualizarSaude({ ...linha, contaId });
      linha = (await buscar()) ?? linha;
    }
    const saude = lerSaudeDoNumero(linha.saude);
    const modelos = lerModelosNaMeta(linha.modelos);
    return {
      modelos: TIPOS_MODELO.map((tipo) => {
        const m = modeloWhatsapp(tipo);
        return {
          tipo,
          nome: m.nome,
          texto: textoDoModelo({ tipo, valores: [...m.exemplos] }),
          marketing: (modelos[tipo]?.categoria ?? m.categoria) === 'MARKETING',
          situacao: modelos[tipo]?.situacao ?? 'nao_enviado',
        };
      }),
      problema: linha.problema,
      gasto: await this.banco.daConta((tx) => gastoNaMeta(tx, n.unidadeId, linhaDo(n))),
      ultimoWebhookEm: linha.ultimoWebhookEm?.toISOString() ?? null,
      saude,
      // A tela de agendamento é só do número principal (ADR 0042).
      tela: n.numeroId
        ? null
        : {
            ligada: linha.telaLigada,
            problema: linha.telaProblema,
            disponivel: telaDisponivel(saude),
          },
    };
  }

  /** Limite diário, qualidade e verificação. Melhor esforço: falhou, fica o que já estava. */
  private async atualizarSaude(d: {
    id: string;
    contaId: string;
    unidadeId: string;
    telefoneId: string;
    wabaId: string;
    tokenCifrado: string;
  }): Promise<void> {
    let saude: SaudeDoNumero | null = null;
    try {
      const token = decifrar(d.tokenCifrado, this.chave(d.contaId));
      saude = await this.meta.saude({ telefoneId: d.telefoneId, wabaId: d.wabaId, token });
    } catch (e) {
      this.logger.warn(`Saúde do número da unidade ${d.unidadeId}: ${(e as Error).message}`);
    }
    await this.banco.naConta(d.contaId, (tx) =>
      tx.whatsappOficial.updateMany({
        where: { id: d.id },
        data: {
          saudeEm: new Date(),
          ...(saude ? { saude: saude as unknown as Prisma.InputJsonObject } : {}),
        },
      }),
    );
  }

  /**
   * Envia os modelos que faltam e guarda a situação de todos. Os modelos são da conta da Meta
   * (WABA): valem para todos os números dela. Melhor esforço: a tela tenta de novo.
   */
  async atualizarModelos(d: {
    contaId: string;
    unidadeId: string;
    wabaId: string;
    tokenCifrado: string;
  }): Promise<void> {
    try {
      const token = decifrar(d.tokenCifrado, this.chave(d.contaId));
      const modelos = await this.meta.prepararModelos(d.wabaId, token);
      await gravarModelos(this.banco.prisma, d, modelos);
    } catch (e) {
      this.logger.warn(`Modelos da unidade ${d.unidadeId}: ${(e as Error).message}`);
      // Sem isto, cada abertura da tela repetiria a chamada que acabou de falhar.
      await this.banco.naConta(d.contaId, (tx) =>
        tx.whatsappOficial.updateMany({
          where: { wabaId: d.wabaId },
          data: { modelosEm: new Date() },
        }),
      );
    }
  }

  async conectar(n: NumeroNaMeta, d: ConectarOficialEntrada): Promise<void> {
    const { unidadeId } = n;
    if (!(await this.janela()))
      throw Erros.semPermissao('A API oficial do WhatsApp ainda não está liberada.');
    const { contaId } = Contexto.usuario();
    let token: string;
    let numero: NumeroOficial;
    try {
      token = await this.meta.trocarCodigo(d.codigo);
      // Com vários números na mesma conta da Meta (ADR 0042), os já ligados aqui ficam de fora.
      const usados = await this.banco.daConta((tx) =>
        tx.whatsappOficial.findMany({
          where: { wabaId: d.wabaId, NOT: { unidadeId, conexao: ondeConexao(n) } },
          select: { telefoneId: true },
        }),
      );
      numero = this.escolher(
        await this.meta.numeros(d.wabaId, token),
        d.telefoneId,
        new Set(usados.map((u) => u.telefoneId)),
      );
      // Confere antes de mexer na Meta; a gravação confere de novo.
      await this.exigirNumeroLivre(n, numero.telefoneId);
      // Número fora do celular (um chip novo ou o número digital da Meta) só manda e recebe depois
      // de registrado. O do celular já está, e registrar de novo o tiraria do aplicativo.
      if (!numero.noCelular && !numero.registrado)
        await this.meta.registrar(numero.telefoneId, token, this.pin(numero.telefoneId));
      await this.meta.assinarWebhook(d.wabaId, token);
    } catch (e) {
      if (!(e instanceof ErroWhatsappOficial)) throw e;
      this.logger.warn(`Conectar a unidade ${unidadeId}: ${e.message}`);
      if (e.codigo === 133005)
        throw Erros.conflito(
          'Este número já tem uma senha de confirmação em duas etapas. No Gerenciador do WhatsApp, abra Telefones → engrenagem do número → Verificação em duas etapas, desligue a senha e conecte de novo.',
        );
      throw Erros.conflito(
        e.motivo === 'acesso'
          ? 'A Meta não liberou o acesso a este número. Abra a janela de novo e aceite as permissões.'
          : 'A Meta não respondeu como esperado. Tente de novo em alguns minutos.',
      );
    }
    const agora = new Date();
    const instancia = instanciaOficial(numero.telefoneId);
    const tokenCifrado = cifrar(token, this.chave(contaId));
    try {
      await this.banco.daConta(async (tx) => {
        const antes = await this.acesso(tx, n);
        const mesmo = antes?.telefoneId === numero.telefoneId;
        const dados = {
          telefoneId: numero.telefoneId,
          wabaId: d.wabaId,
          tokenCifrado,
          problema: null,
          // Número novo: a conversa de antes não abre as 24 horas na Meta.
          ...(mesmo
            ? {}
            : {
                criadoEm: agora,
                modelos: {},
                modelosEm: null,
                telaLigada: false,
                telaFlowId: null,
                telaChaveCifrada: null,
                telaProblema: null,
              }),
        };
        const mudar = { provedor: 'oficial', instancia, pausadoAte: null, pausaMotivo: null };
        // O principal pode ainda não ter conexão; o número a mais já tem (foi criado antes).
        const conexao = n.numeroId
          ? await tx.botConexao.update({ where: { id: n.numeroId }, data: mudar })
          : await tx.botConexao.upsert({
              where: { unidadePrincipalId: unidadeId },
              create: { unidadeId, provedor: 'oficial', instancia },
              update: mudar,
            });
        await tx.whatsappOficial.upsert({
          where: { conexaoId: conexao.id },
          create: { unidadeId, conexaoId: conexao.id, ...dados },
          update: dados,
        });
        const linha = await registrarEstadoConexao(
          tx,
          { instancia },
          { status: 'conectado', numero: numero.numero },
          agora,
        );
        // Lança para desfazer tudo: aqui não há QR Code novo para ler.
        if (linha?.numeroEmUso) throw Erros.conflito(TEXTO_NUMERO_EM_USO);
        await auditar(tx, {
          entidade: 'bot_conexao',
          entidadeId: linha!.id,
          acao: 'conectar_oficial',
          antes: { tipo: antes ? 'oficial' : 'qr' },
          depois: { tipo: 'oficial', numero: numero.numero },
        });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw Erros.conflito(TEXTO_NUMERO_EM_USO);
      throw e;
    }
    await this.atualizarModelos({ contaId, unidadeId, wabaId: d.wabaId, tokenCifrado });
  }

  /** Agendar numa tela dentro do WhatsApp (ADR 0039). Desligar volta à conversa na hora. */
  async mudarTela(unidadeId: string, ligada: boolean): Promise<void> {
    const { contaId } = Contexto.usuario();
    const linha = await this.banco.daConta((tx) => this.acesso(tx, { unidadeId }));
    if (!linha)
      throw Erros.conflito('A tela de agendamento só existe no número ligado pela API oficial.');
    let telaFlowId = linha.telaFlowId;
    if (ligada) {
      const uso = chaveDaConta(this.config.plataforma.chave, contaId, 'whatsapp-tela');
      let privada = linha.telaChaveCifrada && decifrar(linha.telaChaveCifrada, uso);
      if (!privada) {
        privada = criarChavesDaTela().privada;
        // Antes de publicar: a Meta confere o nosso endereço, e ele já precisa abrir o que chega.
        await this.banco.daConta((tx) =>
          tx.whatsappOficial.update({
            where: { id: linha.id },
            data: { telaChaveCifrada: cifrar(privada as string, uso) },
          }),
        );
      }
      try {
        telaFlowId = await this.meta.prepararTela(
          {
            telefoneId: linha.telefoneId,
            wabaId: linha.wabaId,
            token: decifrar(linha.tokenCifrado, this.chave(contaId)),
          },
          {
            chavePublica: chavePublicaDe(privada),
            endereco: `${this.config.apiUrl}/webhooks/whatsapp-tela/${linha.telefoneId}`,
          },
        );
      } catch (e) {
        if (!(e instanceof ErroWhatsappOficial)) throw e;
        this.logger.warn(`Tela da unidade ${unidadeId}: ${e.message}`);
        throw Erros.conflito(
          e.motivo === 'acesso'
            ? 'A Meta recusou o acesso. Conecte o número de novo e tente outra vez.'
            : 'A Meta não aceitou criar a tela agora. Ela pede empresa verificada e número sem restrição. Confira no Gerenciador do WhatsApp e tente de novo.',
        );
      }
    }
    await this.banco.daConta(async (tx) => {
      await tx.whatsappOficial.update({
        where: { id: linha.id },
        data: { telaLigada: ligada, telaFlowId, ...(ligada ? { telaProblema: null } : {}) },
      });
      await auditar(tx, {
        entidade: 'whatsapp_oficial',
        entidadeId: linha.id,
        acao: ligada ? 'ligar_tela' : 'desligar_tela',
        antes: { ligada: linha.telaLigada },
        depois: { ligada },
      });
    });
  }

  /** A chave que abre o que o WhatsApp manda da tela; nula se o número não tem tela. */
  async chaveDaTela(contaId: string, conexaoId: string): Promise<string | null> {
    const linha = await this.banco.naConta(contaId, (tx) =>
      tx.whatsappOficial.findUnique({ where: { conexaoId }, select: { telaChaveCifrada: true } }),
    );
    return linha?.telaChaveCifrada
      ? decifrar(
          linha.telaChaveCifrada,
          chaveDaConta(this.config.plataforma.chave, contaId, 'whatsapp-tela'),
        )
      : null;
  }

  /** O cliente pode ter mais de um número na conta da Meta: vale o que ele usa no celular. */
  private escolher(
    todos: NumeroOficial[],
    pedido: string | undefined,
    usados: Set<string>,
  ): NumeroOficial {
    const numeros = pedido ? todos : todos.filter((n) => !usados.has(n.telefoneId));
    const doCelular = numeros.filter((n) => n.noCelular);
    const opcoes = pedido
      ? numeros.filter((n) => n.telefoneId === pedido)
      : doCelular.length
        ? doCelular
        : numeros;
    if (opcoes.length === 1) return opcoes[0]!;
    throw Erros.conflito(
      opcoes.length
        ? 'Esta conta da Meta tem mais de um número de WhatsApp livre. Abra a janela de novo e escolha o número na Meta.'
        : 'A Meta não mostrou nenhum número nesta conta. Abra a janela de novo e escolha o número do WhatsApp Business.',
    );
  }

  /** O número da Meta já ligado a outra conexão (outra unidade ou outro número desta). */
  private async exigirNumeroLivre(n: NumeroNaMeta, telefoneId: string) {
    const deOutra = await this.banco.daConta((tx) =>
      tx.whatsappOficial.findFirst({
        where: { telefoneId, NOT: { unidadeId: n.unidadeId, conexao: ondeConexao(n) } },
        select: { id: true },
      }),
    );
    if (deOutra) throw Erros.conflito(TEXTO_NUMERO_EM_USO);
  }

  /** Volta ao QR Code (desconectado). O número continua na Meta; quem cancela lá é o dono. */
  async desconectar(n: NumeroNaMeta): Promise<void> {
    const { contaId } = Contexto.usuario();
    const { unidadeId } = n;
    const r = await this.banco.daConta(async (tx) => {
      const oficial = await this.acesso(tx, n);
      const conexao = await tx.botConexao.update({
        where: n.numeroId ? { id: n.numeroId } : { unidadePrincipalId: unidadeId },
        data: {
          provedor: this.qr.nome,
          instancia: n.numeroId ? instanciaAdicional(n.numeroId) : instanciaDaUnidade(unidadeId),
          status: 'desconectado',
          caiuEm: null,
          numero: null,
        },
      });
      if (oficial) await tx.whatsappOficial.delete({ where: { id: oficial.id } });
      await auditar(tx, {
        entidade: 'bot_conexao',
        entidadeId: conexao.id,
        acao: 'desconectar',
        antes: { tipo: 'oficial' },
        depois: { status: 'desconectado' },
      });
      const outras = oficial
        ? await tx.whatsappOficial.count({ where: { wabaId: oficial.wabaId } })
        : 0;
      return { oficial, outras };
    });
    if (!r.oficial || r.outras > 0) return;
    try {
      await this.meta.cancelarWebhook(
        r.oficial.wabaId,
        decifrar(r.oficial.tokenCifrado, this.chave(contaId)),
      );
    } catch (e) {
      this.logger.warn(`Parar os avisos da unidade ${unidadeId}: ${(e as Error).message}`);
    }
  }
}
