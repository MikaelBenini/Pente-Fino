import { describe, expect, it } from 'vitest';
import { passosDaUnidade } from './prontidao-unidade.js';

describe('o que a unidade precisa para atender (relatório de produção, 30/11/2026)', () => {
  const base = {
    unidadeId: 'u',
    servicosComPreco: true,
    profissional: true,
    horario: true,
    link: true,
    whatsapp: true,
  };

  it('tudo feito: pronta', () => {
    expect(passosDaUnidade(base)).toMatchObject({ faltam: 0, pronta: true });
  });

  it('segunda unidade sem preço nem link: diz o que falta, na ordem, com o atalho', () => {
    const r = passosDaUnidade({ ...base, servicosComPreco: false, link: false });
    expect(r.pronta).toBe(false);
    expect(r.faltam).toBe(2);
    expect(r.passos.filter((p) => !p.feito).map((p) => [p.texto, p.rota])).toEqual([
      ['Serviços com preço', '/servicos'],
      ['Link de agendamento ligado', '/configuracoes?aba=agendamento'],
    ]);
  });
});
