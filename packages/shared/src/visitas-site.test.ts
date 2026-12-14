import { describe, expect, it } from 'vitest';
import {
  alvoDoClique,
  loteVisitaSchema,
  origemCurta,
  rotuloDaChegada,
  resumirVisitas,
  visitasPorDia,
  type VisitaResumida,
} from './visitas-site.js';

const v = (p: Partial<VisitaResumida>): VisitaResumida => ({
  inicio: '2026-11-14T12:00:00Z',
  novo: null,
  origem: null,
  rolou: 0,
  ficou: 0,
  cliques: [],
  ...p,
});

describe('resumirVisitas', () => {
  it('conta visitas, novas, rolagem, cliques (um por visita) e o funil', () => {
    const r = resumirVisitas([
      v({
        novo: true,
        rolou: 100,
        ficou: 60,
        cliques: ['planos', 'planos', 'cadastro'],
        origem: 'google ads',
      }),
      v({ novo: false, rolou: 50, ficou: 10, cliques: ['whatsapp'], origem: 'instagram.com' }),
      v({ novo: true, rolou: 25, origem: 'google ads' }),
      v({ rolou: 0 }),
    ]);
    expect(r.visitas).toBe(4);
    expect(r.novas).toBe(2);
    expect(r.rolagem).toEqual({ 25: 3, 50: 2, 75: 1, 100: 1 });
    expect(r.cliques).toEqual({ planos: 1, cadastro: 1, whatsapp: 1, video: 0, chat: 0 });
    expect(r.tempo).toEqual({ 10: 2, 30: 1, 60: 1 });
    expect(r.funil.map((e) => e.visitas)).toEqual([4, 2, 2, 1, 1, 0, 0, 0]);
    expect(r.origens).toEqual([
      { origem: 'google ads', visitas: 2 },
      { origem: 'Direto', visitas: 1 },
      { origem: 'instagram.com', visitas: 1 },
    ]);
  });

  it('cadastro (07/12/2026): quem chega direto também foi ao cadastro; etapas até criar a conta', () => {
    const r = resumirVisitas([
      v({ cliques: ['cadastro'], cadastro: ['abriu', 'comecou', 'tentou', 'concluiu'] }),
      v({ cadastro: ['abriu', 'comecou', 'tentou'] }), // link de anúncio direto ao cadastro
      v({ cadastro: ['abriu'] }),
      v({}),
    ]);
    expect(r.cadastro).toEqual({ abriu: 3, comecou: 2, tentou: 2, concluiu: 1 });
    expect(r.funil.slice(3).map((e) => [e.etapa, e.visitas])).toEqual([
      ['Viu os planos', 0], // ir ao cadastro não é ver os planos (14/12/2026)
      ['Foi ao cadastro', 3],
      ['Começou a preencher', 2],
      ['Tentou criar a conta', 2],
      ['Criou a conta', 1],
    ]);
  });

  it('viu os planos: só quem teve os preços na tela ou abriu a página de planos', () => {
    const r = resumirVisitas([
      v({ viuPlanos: true }),
      v({ viuPlanos: true, cliques: ['planos'] }),
      v({ cliques: ['planos'] }),
      v({ cliques: ['cadastro'], cadastro: ['abriu'] }),
    ]);
    expect(r.funil.find((e) => e.etapa === 'Viu os planos')!.visitas).toBe(3);
  });

  it('chegadas ao cadastro por botão, da maior para a menor', () => {
    const r = resumirVisitas([
      v({ cadastro: ['abriu'], chegada: 'topo /' }),
      v({ cadastro: ['abriu'], chegada: 'direto' }),
      v({ cadastro: ['abriu'], chegada: 'direto' }),
      v({ chegada: null }),
    ]);
    expect(r.chegadas).toEqual([
      { de: 'direto', visitas: 2 },
      { de: 'topo /', visitas: 1 },
    ]);
    expect(rotuloDaChegada('direto')).toBe('Direto, sem passar pelo site');
    expect(rotuloDaChegada('topo /')).toBe('Topo do site, na página inicial');
    expect(rotuloDaChegada('faixa-oferta /planos')).toBe('Faixa da oferta, em /planos');
  });

  it('sem visitas, tudo zero', () => {
    const r = resumirVisitas([]);
    expect(r.visitas).toBe(0);
    expect(r.funil.every((e) => e.visitas === 0)).toBe(true);
    expect(r.origens).toEqual([]);
  });
});

describe('origemCurta', () => {
  it('prefere a campanha, depois o anúncio do Google, depois o site de origem', () => {
    expect(origemCurta('https://seupentefino.com.br/?utm_source=Instagram', '')).toBe('instagram');
    expect(origemCurta('https://seupentefino.com.br/?gclid=abc', 'https://www.google.com/')).toBe(
      'google ads',
    );
    expect(origemCurta('https://seupentefino.com.br/', 'https://www.google.com/search')).toBe(
      'google.com',
    );
  });

  it('o próprio site e a entrada direta não têm origem', () => {
    expect(origemCurta('https://seupentefino.com.br/planos', 'https://seupentefino.com.br/')).toBe(
      null,
    );
    expect(origemCurta('https://seupentefino.com.br/', '')).toBe(null);
    expect(origemCurta('lixo', 'lixo')).toBe(null);
  });
});

describe('loteVisitaSchema', () => {
  const base = { visitaId: '0190f5c2-7b1a-7cde-8f00-123456789abc', novo: null, origem: null };
  it('aceita os eventos conhecidos', () => {
    expect(
      loteVisitaSchema.safeParse({
        ...base,
        eventos: [
          { tipo: 'entrada', pagina: '/' },
          { tipo: 'rolagem', pagina: '/', valor: 50 },
          { tipo: 'clique', pagina: '/planos', valor: 'cadastro' },
          { tipo: 'cadastro', pagina: '/cadastro', valor: 'tentou' },
        ],
      }).success,
    ).toBe(true);
  });

  it('recusa marca de rolagem, alvo ou página fora da lista', () => {
    for (const e of [
      { tipo: 'rolagem', pagina: '/', valor: 33 },
      { tipo: 'clique', pagina: '/', valor: 'qualquer' },
      { tipo: 'cadastro', pagina: '/cadastro', valor: 'pagou' },
      { tipo: 'entrada', pagina: 'https://outro.site/' },
    ])
      expect(loteVisitaSchema.safeParse({ ...base, eventos: [e] }).success).toBe(false);
    expect(loteVisitaSchema.safeParse({ ...base, eventos: [] }).success).toBe(false);
  });
});

describe('visitasPorDia', () => {
  it('conta no dia de São Paulo e ignora o que está fora dos dias pedidos', () => {
    const r = visitasPorDia(
      [
        v({ inicio: '2026-11-14T02:00:00Z', novo: true }), // 13/11, 23h em São Paulo
        v({ inicio: '2026-11-14T12:00:00Z' }),
        v({ inicio: '2026-11-14T13:00:00Z', novo: true }),
        v({ inicio: '2026-11-01T12:00:00Z' }),
      ],
      ['2026-11-13', '2026-11-14'],
    );
    expect(r).toEqual([
      { dia: '2026-11-13', visitas: 1, novas: 1 },
      { dia: '2026-11-14', visitas: 2, novas: 1 },
    ]);
  });
});

describe('alvoDoClique', () => {
  it('a marca data-medir vale primeiro; marca desconhecida cai no endereço', () => {
    expect(alvoDoClique(null, 'chat')).toBe('chat');
    expect(alvoDoClique('/cadastro', 'qualquer')).toBe('cadastro');
  });

  it('classifica pelo endereço do link', () => {
    expect(alvoDoClique('/cadastro?plano=pro')).toBe('cadastro');
    expect(alvoDoClique('/planos')).toBe('planos');
    expect(alvoDoClique('#planos')).toBe('planos');
    expect(alvoDoClique('https://wa.me/5511999999999?text=oi')).toBe('whatsapp');
    expect(alvoDoClique('#video')).toBe('video');
  });

  it('o resto não entra no funil', () => {
    expect(alvoDoClique('/blog')).toBe(null);
    expect(alvoDoClique('/cadastrox')).toBe(null);
    expect(alvoDoClique(null)).toBe(null);
  });
});
