import { describe, expect, it } from 'vitest';
import {
  mesDoEnvio,
  nomeDoArquivoMensal,
  raioXDaSemana,
  semanaDoEnvio,
  textoRelatorioMensal,
  type NumerosDaSemana,
} from './relatorio-envio.js';
import { vocabulario } from './vocabulario.js';

const semEspacoDuro = (t: string) => t.replace(/\u00a0/g, ' ');

describe('quando sai', () => {
  it('relatório do mês: do dia 1º ao 3, sempre o mês que acabou', () => {
    expect(mesDoEnvio('2026-12-01')).toBe('2026-11');
    expect(mesDoEnvio('2027-01-03')).toBe('2026-12');
    expect(mesDoEnvio('2026-12-04')).toBeNull();
  });

  it('raio-X: só na segunda, com a semana de segunda a domingo', () => {
    expect(semanaDoEnvio('2026-12-14')).toEqual({
      de: '2026-12-07',
      ate: '2026-12-13',
      deAntes: '2026-11-30',
      ateAntes: '2026-12-06',
    });
    expect(semanaDoEnvio('2026-12-13')).toBeNull();
  });
});

describe('relatório do mês', () => {
  it('diz quanto entrou, quanto sobrou e as frases', () => {
    const t = semEspacoDuro(
      textoRelatorioMensal({
        nome: 'Carlos Mendes',
        conta: 'Barbearia do Carlos',
        mes: '2026-11',
        faturamento: 1_250_000,
        lucro: 430_000,
        frases: ['Faturamento subiu 12%', 'Faltas subiram 3 p.p.'],
      }),
    );
    expect(t).toContain('Oi, Carlos! Fechou novembro de 2026 em Barbearia do Carlos.');
    expect(t).toContain('Entrou R$ 12.500,00 e sobrou R$ 4.300,00.');
    expect(t).toContain('• Faltas subiram 3 p.p.');
    expect(nomeDoArquivoMensal('2026-11')).toBe('Relatório de novembro de 2026.pdf');
  });

  it('sem lucro real no plano, não fala em sobra', () => {
    const t = textoRelatorioMensal({
      nome: 'Ana',
      conta: 'X',
      mes: '2026-11',
      faturamento: 100,
      lucro: null,
      frases: [],
    });
    expect(t).not.toMatch(/sobrou|faltou/);
  });
});

describe('raio-X da semana', () => {
  const n = (x: Partial<NumerosDaSemana> = {}): NumerosDaSemana => ({
    faturamento: 300_000,
    sobrou: 170_000,
    clientes: 60,
    ticketMedio: 5_000,
    percentualExtras: 0.2,
    faltas: 3,
    descontos: 4_000,
    ...x,
  });
  const base = {
    nome: 'Carlos',
    de: '2026-12-07',
    ate: '2026-12-13',
    atual: n(),
    anterior: n({ faturamento: 250_000, percentualExtras: 0.3 }),
    melhorServico: { nome: 'Corte', lucro: 90_000 },
    destaque: { nome: 'Rui', faturamento: 140_000 },
    link: 'https://pf.dev/resultados',
  };

  it('sobra, melhor serviço, onde vazou e destaque', () => {
    const t = semEspacoDuro(raioXDaSemana(base)!);
    expect(t).toContain('Raio-X da semana, de 07/12 a 13/12');
    expect(t).toContain('Entrou: R$ 3.000,00, 20% acima da semana anterior');
    expect(t).toContain('Sobrou: R$ 1.700,00');
    expect(t).toContain('Corte (R$ 900,00)');
    expect(t).toContain(
      'Onde vazou: 3 faltas (cerca de R$ 150,00 que não entraram); R$ 40,00 em descontos; extras caíram de 30% para 20% dos clientes',
    );
    expect(t).toContain('Barbeiro destaque: Rui');
  });

  it('usa a palavra do ramo, cala o que o plano não tem e não sai em semana vazia', () => {
    const t = raioXDaSemana({
      ...base,
      atual: n({ sobrou: null, faltas: 0, descontos: 0, percentualExtras: 0.3 }),
      melhorServico: null,
      vocabulario: vocabulario('tatuagem'),
    })!;
    expect(t).not.toContain('Sobrou');
    expect(t).not.toContain('mais deu lucro');
    expect(t).toContain('nada fora do normal');
    expect(t).toContain('Tatuador destaque');
    expect(raioXDaSemana({ ...base, atual: n({ clientes: 0, faturamento: 0 }) })).toBeNull();
  });
});
