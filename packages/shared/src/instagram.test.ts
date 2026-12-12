import { describe, expect, it } from 'vitest';
import {
  conectarInstagramSchema,
  contatoInstagram,
  igsidDoContato,
  deveRenovarTokenInstagram,
  instagramCobrado,
  instagramIncluso,
  valorDoInstagram,
  botRespondeNoInstagram,
  lerModoBotInstagram,
  NOME_ARQUIVO_PDF_MENU,
  textosDoDirect,
  canalDoMenuNoDirect,
  lerFluxoInstagram,
} from './instagram.js';

describe('Instagram adicional (ADR 0026)', () => {
  it('incluído no Pro e no Premium; pagam Agenda, Básico e a Licença Atendimento', () => {
    expect(instagramIncluso('pro', 'barbearia')).toBe(true);
    expect(instagramIncluso('premium', 'estetica')).toBe(true);
    expect(instagramIncluso('basico', 'barbearia')).toBe(false);
    expect(instagramIncluso('agenda', 'beleza')).toBe(false);
    expect(instagramIncluso('agenda', 'atendimento')).toBe(false);
  });

  it('R$ 10,00 por conta conectada (anual R$ 8,25), zero quando incluso ou sem conta', () => {
    expect(valorDoInstagram('basico', 'barbearia', 1)).toBe(1000);
    expect(valorDoInstagram('agenda', 'atendimento', 2)).toBe(2000);
    expect(valorDoInstagram('agenda', 'atendimento', 2, 'anualPorMes')).toBe(1650);
    expect(valorDoInstagram('premium', 'barbearia', 3)).toBe(0);
    expect(valorDoInstagram('basico', 'barbearia', 0)).toBe(0);
  });

  it('token: inteiro, sem espaços', () => {
    expect(
      conectarInstagramSchema.safeParse({ token: '  IGAAx'.padEnd(40, 'a') + '  ' }).success,
    ).toBe(true);
    expect(conectarInstagramSchema.safeParse({ token: 'curto' }).success).toBe(false);
    expect(conectarInstagramSchema.safeParse({ token: 'abc def'.padEnd(40, 'x') }).success).toBe(
      false,
    );
  });
});

describe('instagramCobrado', () => {
  it('cobra só com conta conectada e fora do Pro e do Premium', () => {
    expect(instagramCobrado('basico', 'barbearia', 1)).toBe(true);
    expect(instagramCobrado('basico', 'barbearia', 0)).toBe(false);
    expect(instagramCobrado('pro', 'barbearia', 2)).toBe(false);
  });
});

describe('deveRenovarTokenInstagram', () => {
  const agora = new Date('2026-12-11T12:00:00Z');
  const dias = (n: number) => new Date(agora.getTime() + n * 86_400_000);
  it('espera 24 horas desde que o token foi colado', () => {
    expect(deveRenovarTokenInstagram({ tokenDesde: dias(-0.5), tokenExpiraEm: null, agora })).toBe(
      false,
    );
    expect(deveRenovarTokenInstagram({ tokenDesde: dias(-1), tokenExpiraEm: null, agora })).toBe(
      true,
    );
  });
  it('renova com 15 dias ou menos para vencer', () => {
    expect(
      deveRenovarTokenInstagram({ tokenDesde: dias(-40), tokenExpiraEm: dias(20), agora }),
    ).toBe(false);
    expect(
      deveRenovarTokenInstagram({ tokenDesde: dias(-45), tokenExpiraEm: dias(15), agora }),
    ).toBe(true);
  });
});

describe('contato do Instagram', () => {
  it('guarda o IGSID com o prefixo e não confunde com telefone', () => {
    expect(contatoInstagram('178414')).toBe('ig:178414');
    expect(igsidDoContato('ig:178414')).toBe('178414');
    expect(igsidDoContato('5511999990000')).toBeNull();
  });
});

describe('Bot no Instagram (ADR 0026, I3)', () => {
  it('desligado por padrão; sempre; ou só fora do horário', () => {
    expect(lerModoBotInstagram(null)).toBe('desligado');
    expect(lerModoBotInstagram('qualquer')).toBe('desligado');
    expect(botRespondeNoInstagram('desligado', false)).toBe(false);
    expect(botRespondeNoInstagram('sempre', true)).toBe(true);
    expect(botRespondeNoInstagram('fora_do_horario', true)).toBe(false);
    expect(botRespondeNoInstagram('fora_do_horario', false)).toBe(true);
  });

  it('foto e PDF viram link no Direct, na ordem do WhatsApp', () => {
    const id = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
    const pdf = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';
    expect(
      textosDoDirect(
        {
          respostas: ['Nossos preços:'],
          fotos: [{ fotoId: id, legenda: 'Corte' }],
          anexos: [{ id: pdf, tipo: 'pdf', nome: 'Tabela.pdf' }],
          respostasDepois: ['Digite 0 para voltar.'],
        },
        'https://app.exemplo.com/',
      ),
    ).toEqual([
      'Nossos preços:',
      `Corte\nhttps://app.exemplo.com/f/${id}-1600.webp`,
      `📄 Tabela.pdf: https://app.exemplo.com/f/${pdf}.pdf`,
      'Digite 0 para voltar.',
    ]);
    expect(NOME_ARQUIVO_PDF_MENU.test(`${pdf}.pdf`)).toBe(true);
    expect(NOME_ARQUIVO_PDF_MENU.test(`../${pdf}.pdf`)).toBe(false);
  });
});

describe('fluxo do bot no Instagram', () => {
  it('usa o do WhatsApp até o fluxo próprio ser escolhido e publicado', () => {
    expect(lerFluxoInstagram(null)).toBe('whatsapp');
    expect(lerFluxoInstagram('qualquer')).toBe('whatsapp');
    expect(lerFluxoInstagram('proprio')).toBe('proprio');
    expect(canalDoMenuNoDirect('whatsapp', true)).toBe('whatsapp');
    // Escolheu "criar um diferente" e ainda não publicou: o bot não fica mudo.
    expect(canalDoMenuNoDirect('proprio', false)).toBe('whatsapp');
    expect(canalDoMenuNoDirect('proprio', true)).toBe('instagram');
  });
});
