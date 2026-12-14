import { describe, expect, it } from 'vitest';
import { PERMISSAO_CALENDARIO, PERMISSAO_OCUPADO, ProvedorAgendaGoogleReal } from './google.js';

const app = { id: 'id-do-app', segredo: 'segredo' };
type Pedido = { url: string; metodo: string; corpo: string };
function com(status: number, resposta: unknown) {
  const pedidos: Pedido[] = [];
  const p = new ProvedorAgendaGoogleReal(app, async (url, o) => {
    pedidos.push({ url: String(url), metodo: o?.method ?? 'GET', corpo: String(o?.body ?? '') });
    return new Response(status === 204 ? null : JSON.stringify(resposta), { status });
  });
  return { p, pedidos };
}
const evento = {
  id: '0123abcdef',
  titulo: 'Corte',
  descricao: '',
  inicio: new Date('2026-12-15T13:00:00Z'),
  fim: new Date('2026-12-15T13:30:00Z'),
};

describe('Agenda Google', () => {
  it('sem as chaves do aplicativo não há login', () => {
    const p = new ProvedorAgendaGoogleReal(undefined);
    expect(p.urlDoLogin({ retorno: 'http://x/volta', estado: 'e' })).toBeNull();
  });

  it('o login pede só as duas permissões e o acesso permanente', () => {
    const u = new URL(com(200, {}).p.urlDoLogin({ retorno: 'http://x/volta', estado: 'e' })!);
    expect(u.searchParams.get('scope')).toBe(`${PERMISSAO_CALENDARIO} ${PERMISSAO_OCUPADO}`);
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('state')).toBe('e');
    expect(u.href).not.toContain('segredo');
  });

  it('lê quais permissões a pessoa marcou', async () => {
    const { p } = com(200, { access_token: 'a', refresh_token: 'r', scope: PERMISSAO_CALENDARIO });
    expect(await p.trocarCodigo({ codigo: 'c', retorno: 'http://x' })).toEqual({
      token: 'r',
      criarAgenda: true,
      verOcupado: false,
    });
  });

  it('só invalid_grant é a pessoa que tirou o acesso; chave errada do aplicativo não é', async () => {
    const motivo = (error: string) =>
      com(400, { error })
        .p.acesso('r')
        .catch((e: { motivo: string }) => e.motivo);
    expect(await motivo('invalid_grant')).toBe('acessoRecusado');
    expect(await motivo('invalid_client')).toBe('outro');
  });

  it.each([
    [403, 'usageLimits', 'limite'],
    [403, 'forbidden', 'outro'],
    [429, '', 'limite'],
    [404, 'notFound', 'naoEncontrado'],
    [410, 'deleted', 'naoEncontrado'],
    [409, 'duplicate', 'jaExiste'],
  ])('erro %i %s vira %s', async (status, reason, motivo) => {
    const { p } = com(status, { error: { message: '', errors: [{ reason }] } });
    await expect(p.criarEvento('a', 'c', evento)).rejects.toMatchObject({ motivo });
  });

  it('apagar devolve 204, sem corpo; mudar traz o evento de volta', async () => {
    const apagar = com(204, null);
    await apagar.p.apagarEvento('a', 'c@group', evento.id);
    expect(apagar.pedidos[0]!.url).toContain('/calendars/c%40group/events/0123abcdef');
    const mudar = com(200, {});
    await mudar.p.mudarEvento('a', 'c', evento);
    expect(JSON.parse(mudar.pedidos[0]!.corpo)).toMatchObject({ status: 'confirmed' });
  });

  it('lista o calendário do sistema em páginas; dia inteiro vem sem horário', async () => {
    const paginas = [
      {
        items: [{ id: 'a', start: { dateTime: '2026-12-15T10:00:00-03:00' } }],
        nextPageToken: 'p2',
      },
      { items: [{ id: 'b', start: { date: '2026-12-15' }, end: { date: '2026-12-16' } }] },
    ];
    const urls: string[] = [];
    const p = new ProvedorAgendaGoogleReal(app, async (url) => {
      urls.push(String(url));
      return new Response(JSON.stringify(paginas[urls.length - 1]), { status: 200 });
    });
    expect(await p.listarEventos('acesso', 'cal', evento.inicio, evento.fim)).toEqual([
      { id: 'a', apagado: false, inicio: evento.inicio, fim: null },
      { id: 'b', apagado: false, inicio: null, fim: null },
    ]);
    expect(urls[1]).toContain('pageToken=p2');
  });

  it('busca um evento: apagado vem como apagado; desconhecido é nulo', async () => {
    const apagado = com(200, { id: 'a', status: 'cancelled' }).p;
    expect(await apagado.buscarEvento('acesso', 'cal', 'a')).toMatchObject({ apagado: true });
    expect(await com(404, {}).p.buscarEvento('acesso', 'cal', 'a')).toBeNull();
    await expect(com(500, {}).p.buscarEvento('acesso', 'cal', 'a')).rejects.toThrow('Google 500');
  });

  it('ocupados: só início e fim; erro do calendário não vira "livre"', async () => {
    const ok = com(200, {
      calendars: {
        primary: { busy: [{ start: '2026-12-15T10:00:00Z', end: '2026-12-15T11:00:00Z' }] },
      },
    });
    expect(await ok.p.ocupados('a', evento.inicio, evento.fim)).toEqual([
      { inicio: new Date('2026-12-15T10:00:00Z'), fim: new Date('2026-12-15T11:00:00Z') },
    ]);
    const ruim = com(200, { calendars: { primary: { errors: [{ reason: 'internalError' }] } } });
    await expect(ruim.p.ocupados('a', evento.inicio, evento.fim)).rejects.toThrow();
  });
});
