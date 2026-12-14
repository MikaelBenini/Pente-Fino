import {
  ErroGoogle,
  type AcessoConcedido,
  type EventoGoogle,
  type EventoNoGoogle,
  type ProvedorAgendaGoogle,
} from './provedor.js';

/**
 * Google de mentira para testes e desenvolvimento. O código "google" concede tudo, "sem-ocupado" e
 * "sem-agenda" deixam a permissão de fora; qualquer outro é recusado.
 */
export class ProvedorAgendaGoogleFalso implements ProvedorAgendaGoogle {
  readonly calendarios = new Map<string, Map<string, EventoGoogle>>();
  /** Ids já usados e apagados: criar de novo com o mesmo id é recusado, como no Google. */
  private readonly usados = new Set<string>();
  ocupado: { inicio: Date; fim: Date }[] = [];
  /** Erro que a próxima chamada devolve (para os testes). */
  falhar: ErroGoogle | null = null;
  chamadas = 0;
  private seq = 0;

  urlDoLogin(d: { retorno: string; estado: string }): string {
    return `${d.retorno}?${new URLSearchParams({ code: 'google', state: d.estado })}`;
  }

  async trocarCodigo(d: { codigo: string }): Promise<AcessoConcedido> {
    if (!['google', 'sem-ocupado', 'sem-agenda'].includes(d.codigo))
      throw new ErroGoogle('O Google recusou o acesso (invalid_grant).', 'acessoRecusado');
    return {
      token: `renovacao-${d.codigo}`,
      criarAgenda: d.codigo !== 'sem-agenda',
      verOcupado: d.codigo === 'google',
    };
  }

  async acesso(token: string): Promise<string> {
    this.conferir();
    return `acesso-${token}`;
  }

  async criarCalendario(_acesso: string, _nome: string): Promise<string> {
    this.conferir();
    const id = `cal-${++this.seq}`;
    this.calendarios.set(id, new Map());
    return id;
  }

  async apagarCalendario(_acesso: string, id: string): Promise<void> {
    this.calendario(id);
    this.calendarios.delete(id);
  }

  async criarEvento(_acesso: string, id: string, e: EventoGoogle): Promise<void> {
    const c = this.calendario(id);
    if (this.usados.has(`${id}/${e.id}`)) throw new ErroGoogle('Google 409', 'jaExiste');
    this.usados.add(`${id}/${e.id}`);
    c.set(e.id, e);
  }

  async mudarEvento(_acesso: string, id: string, e: EventoGoogle): Promise<void> {
    const c = this.calendario(id);
    if (!this.usados.has(`${id}/${e.id}`)) throw new ErroGoogle('Google 404', 'naoEncontrado');
    c.set(e.id, e);
  }

  async apagarEvento(_acesso: string, id: string, eventoId: string): Promise<void> {
    if (!this.calendario(id).delete(eventoId)) throw new ErroGoogle('Google 410', 'naoEncontrado');
  }

  async listarEventos(
    _acesso: string,
    id: string,
    de: Date,
    ate: Date,
  ): Promise<EventoNoGoogle[]> {
    return [...this.calendario(id).values()]
      .filter((e) => e.fim > de && e.inicio < ate)
      .map((e) => ({ ...e, apagado: false }));
  }

  async buscarEvento(
    _acesso: string,
    id: string,
    eventoId: string,
  ): Promise<EventoNoGoogle | null> {
    const e = this.calendario(id).get(eventoId);
    if (e) return { ...e, apagado: false };
    return this.usados.has(`${id}/${eventoId}`)
      ? { id: eventoId, apagado: true, inicio: null, fim: null }
      : null;
  }

  async ocupados(): Promise<{ inicio: Date; fim: Date }[]> {
    this.conferir();
    return this.ocupado;
  }

  private conferir(): void {
    this.chamadas++;
    const e = this.falhar;
    this.falhar = null;
    if (e) throw e;
  }

  private calendario(id: string): Map<string, EventoGoogle> {
    this.conferir();
    const c = this.calendarios.get(id);
    if (!c) throw new ErroGoogle('Google 404', 'naoEncontrado');
    return c;
  }
}
