import { Inject, Injectable, Logger } from '@nestjs/common';
import { chaveDaConta, cifrar, decifrar, type Transacao } from '@pente-fino/db';
import {
  ErroGoogle,
  ProvedorAgendaGoogleFalso,
  ProvedorAgendaGoogleReal,
  type ProvedorAgendaGoogle,
} from '@pente-fino/google-agenda';
import {
  temAgenda,
  VALIDADE_LOGIN_GOOGLE_MIN,
  type EstadoAgendaGoogle,
  type RetornoGoogleEntrada,
} from '@pente-fino/shared';
import { auditar } from '../auditoria/auditoria.js';
import { BancoService } from '../comum/banco.service.js';
import { Contexto } from '../comum/contexto.js';
import { Erros } from '../comum/erros.js';
import { CONFIGURACAO, type Configuracao } from '../config/configuracao.js';
import { Filas } from '../filas/filas.module.js';

export const PROVEDOR_AGENDA_GOOGLE = Symbol('PROVEDOR_AGENDA_GOOGLE');
export const provedorAgendaGoogle = {
  provide: PROVEDOR_AGENDA_GOOGLE,
  inject: [CONFIGURACAO],
  useFactory: ({ agendaGoogle: g }: Configuracao): ProvedorAgendaGoogle =>
    g.provedor === 'falso'
      ? new ProvedorAgendaGoogleFalso()
      : new ProvedorAgendaGoogleReal(
          g.clientId && g.clientSecret ? { id: g.clientId, segredo: g.clientSecret } : undefined,
        ),
};

/** Perfil → Agenda Google (ADR 0030): cada pessoa conecta a própria conta, e só ela mexe. */
@Injectable()
export class AgendaGoogleService {
  private readonly logger = new Logger('AgendaGoogle');

  constructor(
    @Inject(BancoService) private readonly banco: BancoService,
    @Inject(CONFIGURACAO) private readonly config: Configuracao,
    @Inject(PROVEDOR_AGENDA_GOOGLE) private readonly provedor: ProvedorAgendaGoogle,
    @Inject(Filas) private readonly filas: Filas,
  ) {}

  private get usuarioId(): string {
    return Contexto.usuario().id;
  }

  private chave(uso: 'google-agenda' | 'google-login'): Buffer {
    return chaveDaConta(this.config.plataforma.chave, Contexto.usuario().contaId, uso);
  }

  private retorno(): string {
    return `${this.config.appUrl.replace(/\/+$/, '')}/perfil/google`;
  }

  private async podeConectar(tx: Transacao): Promise<boolean> {
    if (!this.provedor.urlDoLogin({ retorno: this.retorno(), estado: '' })) return false;
    const conta = await tx.conta.findFirstOrThrow({
      select: { licenca: true, agendaContratada: true },
    });
    return (
      temAgenda(conta.licenca, conta.agendaContratada) &&
      (await tx.profissional.count({ where: { usuarioId: this.usuarioId, ativo: true } })) > 0
    );
  }

  async estado(): Promise<EstadoAgendaGoogle> {
    return this.banco.daConta(async (tx) => {
      const c = await tx.agendaGoogle.findUnique({ where: { usuarioId: this.usuarioId } });
      return {
        disponivel: await this.podeConectar(tx),
        conectada: c && {
          status: c.status === 'desconectado' ? ('desconectado' as const) : ('conectado' as const),
          ocupar: c.ocupar,
          podeOcupar: c.podeOcupar,
          sincronizadaEm: c.sincronizadaEm?.toISOString() ?? null,
          comErro: c.erro !== null,
        },
      };
    });
  }

  /** O estado vai cifrado: a volta só vale para a mesma pessoa, na mesma conta e no prazo. */
  async comecarLogin(): Promise<{ url: string }> {
    const pode = await this.banco.daConta((tx) => this.podeConectar(tx));
    const estado = cifrar(
      JSON.stringify({
        usuarioId: this.usuarioId,
        ate: Date.now() + VALIDADE_LOGIN_GOOGLE_MIN * 60_000,
      }),
      this.chave('google-login'),
    );
    const url = pode ? this.provedor.urlDoLogin({ retorno: this.retorno(), estado }) : null;
    if (!url)
      throw Erros.requisicaoInvalida(
        'agenda_google',
        'A conexão com o Google é para quem está na agenda de uma unidade.',
      );
    return { url };
  }

  private conferirEstado(estado: string): void {
    const valido = () => {
      try {
        const e = JSON.parse(decifrar(estado, this.chave('google-login'))) as {
          usuarioId: string;
          ate: number;
        };
        return e.usuarioId === this.usuarioId && e.ate >= Date.now();
      } catch {
        return false;
      }
    };
    if (!valido())
      throw Erros.requisicaoInvalida(
        'agenda_google',
        'Esse login venceu ou começou em outro acesso. Comece de novo no Perfil.',
      );
  }

  async terminarLogin(d: RetornoGoogleEntrada): Promise<EstadoAgendaGoogle> {
    this.conferirEstado(d.estado);
    const acesso = await this.provedor
      .trocarCodigo({ codigo: d.codigo, retorno: this.retorno() })
      .catch((e: unknown) => {
        if (!(e instanceof ErroGoogle)) throw e;
        this.logger.warn(`Login recusado: ${e.message}`);
        throw Erros.requisicaoInvalida(
          'agenda_google',
          'O Google não confirmou o acesso. Comece de novo no Perfil.',
        );
      });
    if (!acesso.criarAgenda)
      throw Erros.requisicaoInvalida(
        'agenda_google',
        'Faltou marcar a permissão de criar a agenda do Pente Fino. Comece de novo e deixe as caixas marcadas.',
      );
    const id = await this.banco.daConta(async (tx) => {
      const agora = new Date();
      const dados = {
        tokenCifrado: cifrar(acesso.token, this.chave('google-agenda')),
        status: 'conectado',
        podeOcupar: acesso.verOcupado,
        conectadaEm: agora,
        ocupadoLidoEm: null,
        conferidaEm: null,
        erro: null,
      };
      const antes = await tx.agendaGoogle.findUnique({ where: { usuarioId: this.usuarioId } });
      const c = await tx.agendaGoogle.upsert({
        where: { usuarioId: this.usuarioId },
        create: { usuarioId: this.usuarioId, ...dados },
        update: { ...dados, ocupar: !!antes?.ocupar && acesso.verOcupado },
      });
      // Reconectou (talvez com outra conta Google): confere tudo de novo.
      await tx.agendaGoogleEvento.deleteMany({ where: { agendaGoogleId: c.id } });
      if (antes?.ocupar && !acesso.verOcupado) await this.tirarBloqueios(tx);
      await auditar(tx, {
        entidade: 'agenda_google',
        entidadeId: c.id,
        acao: 'conectar',
        depois: { podeOcupar: acesso.verOcupado },
      });
      return c.id;
    });
    await this.sincronizarJa(id);
    return this.estado();
  }

  async mudar(ocupar: boolean): Promise<EstadoAgendaGoogle> {
    const id = await this.banco.daConta(async (tx) => {
      const c = await tx.agendaGoogle.findUnique({ where: { usuarioId: this.usuarioId } });
      if (!c) throw Erros.naoEncontrado('Conecte a Agenda Google primeiro.');
      if (ocupar && !c.podeOcupar)
        throw Erros.conflito(
          'Falta a permissão de ver os períodos ocupados. Desconecte, conecte de novo e deixe as caixas marcadas.',
        );
      await tx.agendaGoogle.update({
        where: { id: c.id },
        data: { ocupar, ocupadoLidoEm: null },
      });
      if (!ocupar) await this.tirarBloqueios(tx);
      await auditar(tx, {
        entidade: 'agenda_google',
        entidadeId: c.id,
        acao: 'ocupar',
        antes: { ocupar: c.ocupar },
        depois: { ocupar },
      });
      return c.id;
    });
    await this.sincronizarJa(id);
    return this.estado();
  }

  /** Tira o calendário do Pente Fino da conta Google (os outros não são tocados) e o acesso daqui. */
  async desconectar(): Promise<EstadoAgendaGoogle> {
    const c = await this.banco.daConta(async (tx) => {
      const c = await tx.agendaGoogle.findUnique({ where: { usuarioId: this.usuarioId } });
      if (!c) return null;
      await tx.agendaGoogle.delete({ where: { id: c.id } });
      await this.tirarBloqueios(tx);
      await auditar(tx, { entidade: 'agenda_google', entidadeId: c.id, acao: 'desconectar' });
      return c;
    });
    if (c?.calendarioId && c.status === 'conectado')
      try {
        const acesso = await this.provedor.acesso(
          decifrar(c.tokenCifrado, this.chave('google-agenda')),
        );
        await this.provedor.apagarCalendario(acesso, c.calendarioId);
      } catch (e) {
        // O Google fora do ar não prende a pessoa aqui: ela apaga o calendário por lá.
        this.logger.warn(`Calendário não apagado ao desconectar: ${(e as Error).message}`);
      }
    return this.estado();
  }

  private async tirarBloqueios(tx: Transacao): Promise<void> {
    await tx.bloqueioAgenda.deleteMany({
      where: {
        doGoogle: true,
        fim: { gt: new Date() },
        profissional: { usuarioId: this.usuarioId },
      },
    });
  }

  /** Sem esperar a rotina de minuto em minuto; se a fila falhar, ela resolve. */
  private async sincronizarJa(conexaoId: string): Promise<void> {
    await this.filas.agendaGoogle
      .add('agora', { contaId: Contexto.usuario().contaId, conexaoId })
      .catch((e: Error) => this.logger.warn(`Sincronizar agora: ${e.message}`));
  }
}
