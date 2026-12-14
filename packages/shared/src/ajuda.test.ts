import { describe, expect, it } from 'vitest';
import {
  ARTIGOS_AJUDA,
  artigosPara,
  buscarAjuda,
  artigosAjuda,
  DEFINICAO_PASSOS,
  definicaoPassos,
  implantacaoDaConta,
  passosDaConta,
  PASSOS_INICIAIS,
  PERGUNTAS_AJUDA,
  progressoPrimeirosPassos,
  rotaDoArtigo,
} from './ajuda.js';
import { ITENS_MENU } from './menu.js';
import { vocabulario } from './vocabulario.js';

describe('central de ajuda', () => {
  it('ids únicos; perguntas e passos apontam para artigos que existem', () => {
    const ids = ARTIGOS_AJUDA.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PERGUNTAS_AJUDA) if (p.artigo) expect(ids).toContain(p.artigo);
    for (const p of PASSOS_INICIAIS) expect(ids).toContain(DEFINICAO_PASSOS[p].artigo);
  });

  it('as telas citadas existem no menu (ou são telas conhecidas fora dele)', () => {
    const rotas = new Set([...ITENS_MENU.map((i) => i.rota), '/avisos']);
    const usadas = [
      ...ARTIGOS_AJUDA.map((a) => a.rota).filter((r) => r !== null),
      ...PASSOS_INICIAIS.map((p) => DEFINICAO_PASSOS[p].rota),
    ];
    for (const r of usadas) expect(rotas).toContain(r!.split('?')[0]);
  });

  it('o barbeiro não vê como montar o bot nem a assinatura', () => {
    const doBarbeiro = artigosPara(['profissional']).map((a) => a.id);
    expect(doBarbeiro).toContain('comanda');
    expect(doBarbeiro).not.toContain('menu-do-bot');
    expect(doBarbeiro).not.toContain('assinatura-e-fundador');
  });

  it('busca sem acento e com várias palavras; título vem primeiro', () => {
    expect(buscarAjuda('whatsapp', ['dono'])[0]!.id).toBe('conectar-whatsapp');
    expect(buscarAjuda('COMISSAO', ['dono']).map((a) => a.id)).toContain('comissoes');
    expect(buscarAjuda('caixa gaveta', ['dono']).map((a) => a.id)).toEqual(['caixa-do-dia']);
    expect(buscarAjuda('xyzinexistente', ['dono'])).toEqual([]);
    expect(buscarAjuda('', ['profissional'])).toEqual(artigosPara(['profissional']));
  });

  it('Agenda Google: para quem tem Agenda ou Hoje; some sem nenhuma das duas', () => {
    const ve = (papel: 'dono' | 'profissional', rotas: string[]) =>
      artigosPara([papel], undefined, rotas).some((a) => a.id === 'agenda-google');
    expect(ve('dono', ['/agenda'])).toBe(true);
    expect(ve('profissional', ['/hoje'])).toBe(true);
    expect(ve('dono', ['/bot', '/conversas'])).toBe(false);
  });

  it('só os artigos das telas que a conta tem no menu (reteste de 07/12/2026)', () => {
    const atendimento = ['/inicio', '/agenda', '/bot', '/conversas', '/clientes', '/configuracoes'];
    const ids = artigosPara(['dono'], undefined, atendimento).map((a) => a.id);
    expect(ids).not.toContain('comanda');
    expect(ids).not.toContain('caixa-do-dia');
    expect(ids).not.toContain('pacotes');
    expect(ids).toContain('assistente-ia');
    expect(ids).toContain('notificacoes');
    expect(buscarAjuda('comanda', ['dono'], undefined, atendimento).map((a) => a.id)).not.toContain(
      'comanda',
    );
    // Com a função ligada, a busca por pacote acha o artigo.
    expect(buscarAjuda('pacote', ['dono'], undefined, ['/pacotes'])[0]!.id).toBe('pacotes');
  });

  it('"Ir para a tela" de cada papel e exemplo do segmento', () => {
    const comissoes = ARTIGOS_AJUDA.find((a) => a.id === 'comissoes')!;
    expect(rotaDoArtigo(comissoes, ['profissional'])).toBe('/comissoes');
    expect(rotaDoArtigo(comissoes, ['dono'])).toBe('/financeiro');
    const unhas = artigosAjuda(vocabulario('unhas'));
    const texto = JSON.stringify(unhas);
    expect(texto).not.toMatch(/pomada|sobrancelha|navalha|barba|\bcortes?\b/i);
    expect(unhas.find((a) => a.id === 'pacotes')!.resumo).not.toContain('{');
  });

  it('a Ajuda não diz que o bot nunca usa IA (ADR 0020)', () => {
    const p = PERGUNTAS_AJUDA.find((x) => /inteligência artificial/.test(x.pergunta))!;
    expect(p.resposta).toMatch(/^Só se você ligar/);
    expect(JSON.stringify(ARTIGOS_AJUDA)).not.toMatch(/não usa inteligência artificial/);
  });

  it('progresso dos primeiros passos', () => {
    const nada = Object.fromEntries(PASSOS_INICIAIS.map((p) => [p, false])) as Record<
      (typeof PASSOS_INICIAIS)[number],
      boolean
    >;
    expect(progressoPrimeirosPassos(nada)).toEqual({ feitos: 0, total: 8, proximo: 'servicos' });
    expect(
      progressoPrimeirosPassos({ ...nada, servicos: true, equipe: true, whatsapp: true }),
    ).toEqual({ feitos: 3, total: 8, proximo: 'convite' });
    const tudo = Object.fromEntries(PASSOS_INICIAIS.map((p) => [p, true])) as typeof nada;
    expect(progressoPrimeirosPassos(tudo).proximo).toBeNull();
  });
});

describe('primeiros passos por conta (Fase 2, I9)', () => {
  it('Atendimento não tem comanda nem meta; as funções ligadas trazem o passo delas', async () => {
    const { passosDaConta, PASSOS_INICIAIS, progressoPrimeirosPassos, definicaoPassos } =
      await import('./ajuda.js');
    const { vocabulario } = await import('./vocabulario.js');
    expect(passosDaConta('barbearia', [])).toEqual([...PASSOS_INICIAIS]);
    expect(passosDaConta('atendimento', ['anamnese'])).not.toContain('comanda');
    expect(passosDaConta('atendimento', ['anamnese'])).not.toContain('ficha');
    const estetica = passosDaConta('estetica', ['pacotes', 'anamnese']);
    expect(estetica.slice(-2)).toEqual(['ficha', 'pacote']);
    const p = progressoPrimeirosPassos({ servicos: true, ficha: true }, estetica);
    expect(p).toMatchObject({ feitos: 2, total: 10, proximo: 'equipe' });
    expect(definicaoPassos(vocabulario('estetica')).ficha.titulo).toBe('Montar a ficha do cliente');
  });
});

describe('modo implantação (01/12/2026)', () => {
  const todos = passosDaConta('barbearia', []);
  it('etapa 1 primeiro, um passo de cada vez; depois a etapa 2; no fim, nada', () => {
    expect(implantacaoDaConta({}, todos)).toEqual({
      etapa: 1,
      passo: 'servicos',
      numero: 1,
      total: 4,
      feitosEtapa: 0,
    });
    expect(implantacaoDaConta({ servicos: true, equipe: true }, todos)).toMatchObject({
      etapa: 1,
      passo: 'whatsapp',
      numero: 3,
    });
    const etapa1 = { servicos: true, equipe: true, whatsapp: true, agendamento: true };
    expect(implantacaoDaConta(etapa1, todos)).toMatchObject({ etapa: 2, passo: 'convite' });
    const tudo = Object.fromEntries(todos.map((p) => [p, true]));
    expect(implantacaoDaConta(tudo, todos).etapa).toBeNull();
  });

  it('cada passo diz o que fazer e quando fica pronto, no vocabulário do negócio', () => {
    const d = definicaoPassos(vocabulario('salao'));
    for (const p of todos) {
      expect(d[p].faca.length).toBeGreaterThan(10);
      expect(d[p].pronto).toMatch(/^Pronto quando/);
      expect(d[p].faca + d[p].pronto).not.toMatch(/\[\[/);
    }
    expect(definicaoPassos(vocabulario('barbearia')).equipe.faca).toContain('Adicionar barbeiro');
  });
});
