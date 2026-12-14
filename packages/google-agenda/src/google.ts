import { z } from 'zod';
import {
  ErroGoogle,
  type AcessoConcedido,
  type EventoGoogle,
  type ProvedorAgendaGoogle,
} from './provedor.js';

const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN = 'https://oauth2.googleapis.com/token';
const LOGIN = 'https://accounts.google.com/o/oauth2/v2/auth';
/** Só o calendário que o próprio sistema cria: os outros da pessoa ficam fora do alcance. */
export const PERMISSAO_CALENDARIO = 'https://www.googleapis.com/auth/calendar.app.created';
/** Só os períodos ocupados, sem título, local nem convidados. */
export const PERMISSAO_OCUPADO = 'https://www.googleapis.com/auth/calendar.events.freebusy';
const FUSO = 'America/Sao_Paulo';

const concedido = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().default(''),
});
const comId = z.object({ id: z.string().min(1) });
const livreOcupado = z.object({
  calendars: z.record(
    z.string(),
    z.object({
      errors: z.array(z.object({ reason: z.string() })).optional(),
      busy: z.array(z.object({ start: z.string(), end: z.string() })).default([]),
    }),
  ),
});
const erroDaApi = z.object({
  error: z.object({
    message: z.string().default(''),
    errors: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});
const LIMITES = ['usageLimits', 'rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded'];

export class ProvedorAgendaGoogleReal implements ProvedorAgendaGoogle {
  constructor(
    private readonly app: { id: string; segredo: string } | undefined,
    private readonly buscar: typeof fetch = fetch,
  ) {}

  urlDoLogin(d: { retorno: string; estado: string }): string | null {
    if (!this.app) return null;
    return `${LOGIN}?${new URLSearchParams({
      client_id: this.app.id,
      redirect_uri: d.retorno,
      response_type: 'code',
      scope: `${PERMISSAO_CALENDARIO} ${PERMISSAO_OCUPADO}`,
      // Token de renovação, para sincronizar sem a pessoa na tela; consent garante que ele venha.
      access_type: 'offline',
      prompt: 'consent',
      state: d.estado,
    })}`;
  }

  async trocarCodigo(d: { codigo: string; retorno: string }): Promise<AcessoConcedido> {
    const r = concedido.parse(
      await this.token({
        grant_type: 'authorization_code',
        code: d.codigo,
        redirect_uri: d.retorno,
      }),
    );
    if (!r.refresh_token) throw new ErroGoogle('O Google não devolveu o acesso permanente.');
    const permissoes = r.scope.split(' ');
    return {
      token: r.refresh_token,
      criarAgenda: permissoes.includes(PERMISSAO_CALENDARIO),
      verOcupado: permissoes.includes(PERMISSAO_OCUPADO),
    };
  }

  async acesso(token: string): Promise<string> {
    return concedido.parse(await this.token({ grant_type: 'refresh_token', refresh_token: token }))
      .access_token;
  }

  async criarCalendario(acesso: string, nome: string): Promise<string> {
    return comId.parse(
      await this.chamar(acesso, 'POST', '/calendars', { summary: nome, timeZone: FUSO }),
    ).id;
  }

  async apagarCalendario(acesso: string, calendarioId: string): Promise<void> {
    await this.chamar(acesso, 'DELETE', `/calendars/${encodeURIComponent(calendarioId)}`);
  }

  async criarEvento(acesso: string, calendarioId: string, e: EventoGoogle): Promise<void> {
    await this.chamar(acesso, 'POST', this.eventos(calendarioId), { id: e.id, ...corpo(e) });
  }

  async mudarEvento(acesso: string, calendarioId: string, e: EventoGoogle): Promise<void> {
    await this.chamar(acesso, 'PUT', `${this.eventos(calendarioId)}/${e.id}`, corpo(e));
  }

  async apagarEvento(acesso: string, calendarioId: string, eventoId: string): Promise<void> {
    await this.chamar(acesso, 'DELETE', `${this.eventos(calendarioId)}/${eventoId}`);
  }

  async ocupados(acesso: string, de: Date, ate: Date): Promise<{ inicio: Date; fim: Date }[]> {
    const r = livreOcupado.parse(
      await this.chamar(acesso, 'POST', '/freeBusy', {
        timeMin: de.toISOString(),
        timeMax: ate.toISOString(),
        items: [{ id: 'primary' }],
      }),
    );
    const c = Object.values(r.calendars)[0];
    // Sem resposta do calendário não é "livre": quem chama mantém o que já tinha.
    if (!c || c.errors?.length)
      throw new ErroGoogle(
        `O Google não informou os períodos ocupados (${c?.errors?.[0]?.reason ?? 'vazio'}).`,
      );
    return c.busy.map((b) => ({ inicio: new Date(b.start), fim: new Date(b.end) }));
  }

  private eventos(calendarioId: string): string {
    return `/calendars/${encodeURIComponent(calendarioId)}/events`;
  }

  private async pedir(url: string, opcoes: RequestInit): Promise<Response> {
    try {
      return await this.buscar(url, { ...opcoes, signal: AbortSignal.timeout(10_000) });
    } catch {
      throw new ErroGoogle('O Google não respondeu.');
    }
  }

  private async token(campos: Record<string, string>): Promise<unknown> {
    if (!this.app) throw new ErroGoogle('Faltam as chaves do aplicativo do Google.');
    const r = await this.pedir(TOKEN, {
      method: 'POST',
      body: new URLSearchParams({
        ...campos,
        client_id: this.app.id,
        client_secret: this.app.segredo,
      }),
    });
    const dados: unknown = await r.json().catch(() => null);
    if (r.ok) return dados;
    const codigo = String((dados as { error?: unknown } | null)?.error ?? r.status);
    // Só invalid_grant é da pessoa; chave errada do aplicativo (invalid_client) é nossa, e não
    // pode desconectar todo mundo.
    throw new ErroGoogle(
      `O Google recusou o acesso (${codigo}).`,
      codigo === 'invalid_grant' ? 'acessoRecusado' : r.status === 429 ? 'limite' : 'outro',
    );
  }

  private async chamar(
    acesso: string,
    metodo: string,
    caminho: string,
    dados?: object,
  ): Promise<unknown> {
    const r = await this.pedir(`${API}${caminho}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${acesso}`,
        ...(dados ? { 'content-type': 'application/json' } : {}),
      },
      ...(dados ? { body: JSON.stringify(dados) } : {}),
    });
    if (r.status === 204) return null;
    const lido: unknown = await r.json().catch(() => null);
    if (r.ok) return lido;
    const e = erroDaApi.safeParse(lido).data?.error;
    const razoes = e?.errors?.map((x) => x.reason ?? '') ?? [];
    const limite =
      r.status === 429 || (r.status === 403 && razoes.some((x) => LIMITES.includes(x)));
    throw new ErroGoogle(
      `Google ${r.status}${razoes[0] ? ` (${razoes[0]})` : ''}`,
      limite
        ? 'limite'
        : r.status === 404 || r.status === 410
          ? 'naoEncontrado'
          : r.status === 409
            ? 'jaExiste'
            : 'outro',
    );
  }
}

const corpo = (e: EventoGoogle) => ({
  summary: e.titulo,
  description: e.descricao,
  start: { dateTime: e.inicio.toISOString(), timeZone: FUSO },
  end: { dateTime: e.fim.toISOString(), timeZone: FUSO },
  // Traz de volta o evento que tinha sido apagado.
  status: 'confirmed',
});
