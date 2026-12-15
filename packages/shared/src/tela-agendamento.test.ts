import { describe, expect, it } from 'vitest';
import { perguntaAgendamentoSchema, type PerguntaAgendamento } from './perguntas-agendamento.js';
import {
  BOTAO_TELA_AGENDAMENTO,
  cabeNaTela,
  dadosDasPerguntas,
  dadosDosHorarios,
  dadosDosProfissionais,
  dadosDosServicos,
  respostasDaTela,
  servicosEscolhidos,
  TELAS_AGENDAMENTO,
  telasDoAgendamento,
  TEXTO_TELA_AGENDAMENTO,
  type ItemDaTela,
} from './tela-agendamento.js';

interface Tela {
  id: string;
  title: string;
  terminal?: boolean;
  data: Record<string, { type: string; __example__: unknown }>;
  layout: { children: Record<string, unknown>[] };
}
const json = telasDoAgendamento() as unknown as {
  routing_model: Record<string, string[]>;
  screens: Tela[];
};
const servico = (n: number, nome = `Serviço ${n}`) => ({
  id: `s${n}`,
  nome,
  preco: 5000,
  duracaoMin: 30,
});
const pergunta = (d: Partial<PerguntaAgendamento>): PerguntaAgendamento =>
  perguntaAgendamentoSchema.parse({ id: 'abcd', texto: 'Pergunta?', tipo: 'texto', ...d });

describe('telas guardadas na Meta', () => {
  it('seguem os limites: componentes, letras e nome das telas', () => {
    expect(json.screens.map((s) => s.id)).toEqual([...TELAS_AGENDAMENTO]);
    for (const s of json.screens) {
      expect(s.id).toMatch(/^[A-Z_]+$/);
      expect(s.layout.children.length).toBeLessThanOrEqual(50);
      expect(s.layout.children.filter((c) => c.type === 'Footer')).toHaveLength(1);
      for (const c of s.layout.children) {
        const label = (c.label as string | undefined) ?? '';
        const max = c.type === 'TextArea' || c.type === 'Dropdown' ? 20 : 30;
        expect(label.length).toBeLessThanOrEqual(max);
      }
    }
    expect([...BOTAO_TELA_AGENDAMENTO].length).toBeLessThanOrEqual(30);
    expect(TEXTO_TELA_AGENDAMENTO.length).toBeLessThanOrEqual(1024);
  });

  it('todo dado usado foi declarado, com exemplo do tipo certo', () => {
    for (const s of json.screens) {
      const usados = [...JSON.stringify(s.layout).matchAll(/\$\{data\.(\w+)\}/g)].map((m) => m[1]!);
      for (const nome of usados) expect(Object.keys(s.data)).toContain(nome);
      for (const d of Object.values(s.data))
        expect(Array.isArray(d.__example__) ? 'array' : typeof d.__example__).toBe(d.type);
      const campos = [...JSON.stringify(s.layout).matchAll(/\$\{form\.(\w+)\}/g)].map((m) => m[1]);
      const nomes = s.layout.children.map((c) => c.name).filter(Boolean);
      expect(new Set(campos)).toEqual(new Set(nomes));
    }
  });

  it('o caminho só anda para a frente e termina em confirmar', () => {
    const ordem = (t: string) => TELAS_AGENDAMENTO.findIndex((x) => x === t);
    for (const [de, para] of Object.entries(json.routing_model))
      for (const p of para) expect(ordem(p)).toBeGreaterThan(ordem(de));
    expect(json.routing_model.CONFIRMAR).toEqual([]);
    expect(json.screens.filter((s) => s.terminal).map((s) => s.id)).toEqual(['CONFIRMAR']);
  });
});

describe('dados das telas', () => {
  it('serviços: em grupos de 20, com lista nunca vazia', () => {
    const d = dadosDosServicos(Array.from({ length: 25 }, (_, i) => servico(i)));
    expect(d.servicos_0).toHaveLength(20);
    expect(d.servicos_1).toHaveLength(5);
    expect([d.tem_0, d.tem_1, d.tem_2]).toEqual([true, true, false]);
    expect((d.servicos_2 as ItemDaTela[]).length).toBe(1);
    expect((d.servicos_0 as ItemDaTela[])[0]!.description).toMatch(/50,00 · 30 min/);
  });

  it('nome comprido: cortado no título e inteiro embaixo', () => {
    const nome = 'Coloração completa com matização e hidratação';
    const [i] = dadosDosServicos([servico(1, nome)]).servicos_0 as ItemDaTela[];
    expect([...i!.title].length).toBeLessThanOrEqual(30);
    expect(i!.description).toContain(nome);
  });

  it('cada tela recebe exatamente os dados que declarou', () => {
    const feitos: Record<string, object> = {
      SERVICOS: dadosDosServicos([servico(1)]),
      PROFISSIONAL: dadosDosProfissionais([{ id: 'p', nome: 'Ana' }]),
      HORARIO: dadosDosHorarios('Hoje', [{ id: 'h', hora: '15:00' }]),
      PERGUNTAS: dadosDasPerguntas('', [pergunta({})]),
    };
    for (const [id, dados] of Object.entries(feitos))
      expect(Object.keys(dados).sort()).toEqual(
        Object.keys(json.screens.find((s) => s.id === id)!.data).sort(),
      );
    expect(JSON.stringify(feitos)).not.toContain('""');
  });

  it('catálogo, equipe ou perguntas demais: fica na conversa', () => {
    expect(cabeNaTela({ servicos: 60, profissionais: 19, perguntas: 10 })).toBe(true);
    expect(cabeNaTela({ servicos: 61, profissionais: 1, perguntas: 0 })).toBe(false);
    expect(cabeNaTela({ servicos: 1, profissionais: 20, perguntas: 0 })).toBe(false);
    expect(cabeNaTela({ servicos: 1, profissionais: 1, perguntas: 11 })).toBe(false);
    expect(cabeNaTela({ servicos: 0, profissionais: 1, perguntas: 0 })).toBe(false);
  });
});

describe('o que o cliente tocou', () => {
  it('serviços: junta os grupos e ignora o que não está à venda', () => {
    const r = servicosEscolhidos(
      { servicos_0: ['s2', 'fora'], servicos_1: ['s1'], servicos_2: '' },
      [servico(1), servico(2)],
    );
    expect(r).toEqual(['s1', 's2']);
  });

  it('respostas: pelo tipo da pergunta, e vazio quando pulou', () => {
    const ps = [
      pergunta({ id: 'p_texto' }),
      pergunta({ id: 'p_simnao', tipo: 'sim_nao' }),
      pergunta({ id: 'p_varias', tipo: 'varias', opcoes: ['A', 'B', 'C'] }),
      pergunta({ id: 'p_opcoes', tipo: 'opcoes', opcoes: ['X', 'Y'], obrigatoria: false }),
    ];
    const r = respostasDaTela({ escrita_0: ' oi ', uma_1: '1', varias_2: ['0', '2'] }, ps);
    expect(r).toEqual({
      respostas: { p_texto: 'oi', p_simnao: 'Não', p_varias: ['A', 'C'], p_opcoes: '' },
    });
    expect(respostasDaTela({ escrita_0: 'x'.repeat(501) }, ps)).toHaveProperty('erro');
  });
});
