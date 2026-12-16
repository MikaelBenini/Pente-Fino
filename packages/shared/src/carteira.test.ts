import { describe, expect, it } from 'vitest';
import {
  CARTEIRA_PADRAO,
  lerCarteira,
  lerEscolhaResponsavel,
  podeVerConversa,
  proximoDoRodizio,
  textoEscolhaResponsavel,
} from './carteira.js';

const ana = { id: 'a', nome: 'Ana Souza' };
const bruno = { id: 'b', nome: 'Bruno Lima' };
const ligada = { ligada: true, novos: 'distribuir' as const };

describe('carteira de clientes (ADR 0040)', () => {
  it('lê a configuração com o padrão (desligada)', () => {
    expect(lerCarteira(null)).toEqual(CARTEIRA_PADRAO);
    expect(lerCarteira({ ligada: true })).toEqual({ ligada: true, novos: 'distribuir' });
    expect(lerCarteira({ ligada: 'sim' })).toEqual(CARTEIRA_PADRAO);
  });

  it('desligada, todos veem; ligada, dono e gestor veem tudo e o resto só as suas', () => {
    const ver = (
      papeis: ('dono' | 'gestor' | 'recepcao' | 'profissional')[],
      resp: string | null,
    ) => podeVerConversa({ carteira: ligada, papeis, usuarioId: 'a', responsavelId: resp });
    expect(
      podeVerConversa({
        carteira: CARTEIRA_PADRAO,
        papeis: ['recepcao'],
        usuarioId: 'a',
        responsavelId: 'b',
      }),
    ).toBe(true);
    expect(ver(['dono'], 'b')).toBe(true);
    expect(ver(['gestor'], null)).toBe(true);
    expect(ver(['recepcao'], 'a')).toBe(true);
    expect(ver(['recepcao'], 'b')).toBe(false);
    expect(ver(['profissional'], null)).toBe(false);
  });

  it('pergunta com quem falar e entende o número ou o nome', () => {
    expect(textoEscolhaResponsavel([ana, bruno])).toBe(
      'Com quem você quer falar? Responda com o número:\n\n1. Ana\n2. Bruno',
    );
    expect(lerEscolhaResponsavel('2', [ana, bruno])).toBe(bruno);
    expect(lerEscolhaResponsavel('quero a Ana', [ana, bruno])).toBe(ana);
    expect(lerEscolhaResponsavel('3', [ana, bruno])).toBeNull();
    expect(lerEscolhaResponsavel('tanto faz', [ana, bruno])).toBeNull();
  });

  it('rodízio: quem nunca recebeu vem primeiro; depois, quem recebeu há mais tempo', () => {
    expect(proximoDoRodizio([], new Map())).toBeNull();
    expect(proximoDoRodizio([ana, bruno], new Map([['a', new Date('2026-12-16T10:00:00Z')]]))).toBe(
      bruno,
    );
    expect(
      proximoDoRodizio(
        [ana, bruno],
        new Map([
          ['a', new Date('2026-12-16T10:00:00Z')],
          ['b', new Date('2026-12-16T11:00:00Z')],
        ]),
      ),
    ).toBe(ana);
  });
});
