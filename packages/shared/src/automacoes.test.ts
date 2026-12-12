import { describe, expect, it } from 'vitest';
import {
  horaDoCliente,
  horarioDoEnvio,
  deveConvidarRetorno,
  ehAniversario,
  intervaloDeRetorno,
  intervaloHabitual,
  lerAutomacoes,
  motivosParaRecuperar,
  unidadeMaisFrequentada,
} from './automacoes.js';

const d = (s: string) => new Date(`${s}T15:00:00Z`);

describe('intervalo habitual', () => {
  it('mediana das últimas visitas; poucas visitas usam o padrão; limites de 14 a 120', () => {
    expect(intervaloHabitual([d('2026-11-01')], 30)).toBe(30);
    expect(
      intervaloHabitual([d('2026-09-01'), d('2026-09-22'), d('2026-10-13'), d('2026-11-24')], 30),
    ).toBe(21);
    expect(intervaloHabitual([d('2026-11-01'), d('2026-11-05')], 30)).toBe(14);
    expect(intervaloHabitual([d('2025-01-01'), d('2026-01-01')], 30)).toBe(120);
  });
});

describe('intervalo de retorno por serviço', () => {
  it('serviço com retorno próprio vale (o menor deles); sem ele, o intervalo habitual', () => {
    const visitas = [d('2026-11-01')];
    expect(intervaloDeRetorno(visitas, 30, [21, null])).toBe(21);
    expect(intervaloDeRetorno(visitas, 30, [45, 21])).toBe(21);
    expect(intervaloDeRetorno(visitas, 30, [null])).toBe(30);
    expect(intervaloDeRetorno(visitas, 30, [])).toBe(30);
  });
});

describe('convite de retorno', () => {
  const base = {
    ultimaVisita: d('2026-10-01'),
    intervaloDias: 30,
    convidadoEm: null,
    temHorarioMarcado: false,
    agora: d('2026-11-01'),
  };
  it('passou do intervalo: convida uma vez por ciclo; com horário marcado, não', () => {
    expect(deveConvidarRetorno(base)).toBe(true);
    expect(deveConvidarRetorno({ ...base, agora: d('2026-10-20') })).toBe(false);
    expect(deveConvidarRetorno({ ...base, temHorarioMarcado: true })).toBe(false);
    expect(deveConvidarRetorno({ ...base, convidadoEm: d('2026-10-31') })).toBe(false);
    // Convidado no ciclo anterior (antes da última visita): pode de novo.
    expect(deveConvidarRetorno({ ...base, convidadoEm: d('2026-09-15') })).toBe(true);
  });
});

describe('aniversário', () => {
  it('mesmo dia e mês; 29/02 cai em 28/02 nos anos sem 29', () => {
    expect(ehAniversario('1990-11-06', '2026-11-06')).toBe(true);
    expect(ehAniversario('1990-11-07', '2026-11-06')).toBe(false);
    expect(ehAniversario('2000-02-29', '2027-02-28')).toBe(true);
    expect(ehAniversario('2000-02-29', '2028-02-28')).toBe(false);
  });
});

it('automações começam desligadas e o que está gravado vale', () => {
  expect(lerAutomacoes(null)).toEqual({
    retorno: false,
    retornoDiasPadrao: 30,
    aniversario: false,
    // O aviso do clube é o que o assinante espera: começa ligado.
    avisoClube: true,
  });
  expect(lerAutomacoes({ retorno: true })).toMatchObject({ retorno: true, aniversario: false });
});

describe('clientes para recuperar', () => {
  const agora = d('2026-12-01');
  const base = {
    visitas: [d('2026-11-20')],
    padraoDias: 30,
    temHorarioMarcado: false,
    notaBaixaAberta: false,
    ultimaFalta: null,
    agora,
  };
  it('nota baixa aberta, falta sem volta e quem sumiu; cliente em dia fica fora', () => {
    expect(motivosParaRecuperar(base)).toEqual([]);
    expect(motivosParaRecuperar({ ...base, notaBaixaAberta: true })).toEqual(['nota_baixa']);
    expect(motivosParaRecuperar({ ...base, ultimaFalta: d('2026-11-25') })).toEqual(['faltou']);
    // Voltou depois da falta: não conta.
    expect(motivosParaRecuperar({ ...base, ultimaFalta: d('2026-11-10') })).toEqual([]);
    expect(motivosParaRecuperar({ ...base, visitas: [d('2026-10-01')] })).toEqual(['sumiu']);
    // Com horário marcado, nem falta nem sumiço.
    expect(
      motivosParaRecuperar({
        ...base,
        visitas: [d('2026-10-01')],
        ultimaFalta: d('2026-11-25'),
        temHorarioMarcado: true,
      }),
    ).toEqual([]);
  });
});

describe('hora do cliente nas automáticas', () => {
  it('a hora mais comum das mensagens dele, entre 10 h e 20 h; sem histórico, 10 h', () => {
    expect(horaDoCliente([])).toBe(10);
    expect(horaDoCliente([19, 19])).toBe(10);
    expect(horaDoCliente([19, 19, 8, 19, 14])).toBe(19);
    expect(horaDoCliente([7, 7, 7])).toBe(10);
    expect(horaDoCliente([23, 23, 23])).toBe(20);
  });
  it('sai hoje na hora dele (com até 30 min ao acaso), ou agora se já passou', () => {
    const agora = new Date('2026-11-27T10:00:00-03:00');
    expect(horarioDoEnvio('2026-11-27', 19, agora, 0)).toEqual(
      new Date('2026-11-27T19:00:00-03:00'),
    );
    expect(horarioDoEnvio('2026-11-27', 19, agora, 1)).toEqual(
      new Date('2026-11-27T19:30:00-03:00'),
    );
    expect(horarioDoEnvio('2026-11-27', 10, agora, 0)).toBeNull();
  });
});

describe('hora do cliente: sem preferência, sai na rotina', () => {
  it('a hora da rotina (ou uma que já passou) sai agora, mesmo com minutos ao acaso', () => {
    const agora = new Date('2026-11-27T10:02:00-03:00');
    expect(horarioDoEnvio('2026-11-27', 10, agora, 1)).toBeNull();
    expect(horarioDoEnvio('2026-11-27', 11, agora, 0)).toEqual(
      new Date('2026-11-27T11:00:00-03:00'),
    );
  });
});

describe('unidade do convite de retorno', () => {
  it('a mais frequentada; no empate, a da última visita (a primeira do mapa)', () => {
    expect(
      unidadeMaisFrequentada(
        new Map([
          ['ultima', 1],
          ['casa', 4],
        ]),
      ),
    ).toBe('casa');
    expect(
      unidadeMaisFrequentada(
        new Map([
          ['ultima', 2],
          ['outra', 2],
        ]),
      ),
    ).toBe('ultima');
    expect(unidadeMaisFrequentada(new Map())).toBeNull();
  });
});
