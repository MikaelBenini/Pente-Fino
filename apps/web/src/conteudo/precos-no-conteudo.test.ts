import { comPrecos, TABELA_ATUAL } from '@pente-fino/shared';
import { describe, expect, it } from 'vitest';
import { CONCORRENTES, vantagens } from './comparativos';
import { PAGINAS_BUSCA } from './paginas-busca';
import { PAGINAS_RAMO } from './paginas-ramo';

describe('preços nas páginas do site', () => {
  it('todo marcador das páginas existe (marcador errado lança erro)', () => {
    const tudo = JSON.stringify(comPrecos([PAGINAS_BUSCA, PAGINAS_RAMO], TABELA_ATUAL));
    expect(tudo).not.toContain('{{');
    for (const c of CONCORRENTES) {
      comPrecos([c.comoCobra], TABELA_ATUAL);
      expect(vantagens(c.ondePenteFinoEMelhor, TABELA_ATUAL).join()).not.toContain('{{');
    }
  });

  it('a vantagem de preço some quando o nosso preço passa do outro', () => {
    const app = CONCORRENTES.find((c) => c.slug === 'appbarber')!;
    const cara = {
      ...TABELA_ATUAL,
      planos: { ...TABELA_ATUAL.planos, basico: { mensal: 11990, anualPorMes: 9990 } },
    };
    expect(vantagens(app.ondePenteFinoEMelhor, TABELA_ATUAL)[0]).toContain('no AppBarber');
    expect(vantagens(app.ondePenteFinoEMelhor, cara).join()).not.toContain('no AppBarber');
  });
});
