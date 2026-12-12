import { describe, expect, it } from 'vitest';
import {
  CHAVES_MODELO_EMAIL,
  EXEMPLO_VARIAVEIS,
  emailDeTeste,
  emailDoModelo,
  emailPronto,
  lerModelosEmail,
  MODELOS_EMAIL,
  modeloPersonalizadoSchema,
  variaveisDesconhecidas,
} from './modelos-email.js';

describe('modelos de e-mail', () => {
  it('todo modelo padrão usa só as próprias variáveis e preenche tudo no exemplo', () => {
    for (const chave of CHAVES_MODELO_EMAIL) {
      expect(variaveisDesconhecidas(chave, MODELOS_EMAIL[chave].padrao)).toEqual([]);
      const e = emailDoModelo(chave, undefined, EXEMPLO_VARIAVEIS);
      expect(`${e.assunto} ${e.paragrafos.join(' ')}`).not.toMatch(/\{\{/);
    }
  });

  it('personalizado substitui o padrão; parágrafos pela linha em branco', () => {
    const e = emailDoModelo(
      'pagamento_recebido',
      { assunto: 'Valeu, {{nome}}!', corpo: 'Pagou {{valor}}.\n\nAté mais.', botao: null },
      EXEMPLO_VARIAVEIS,
    );
    expect(e).toEqual({
      assunto: 'Valeu, Carlos!',
      paragrafos: ['Pagou R$ 149,90.', 'Até mais.'],
      botao: null,
    });
  });

  it('recusa variável que o e-mail não tem; guardado inválido vira padrão', () => {
    const r = modeloPersonalizadoSchema('redefinir_senha').safeParse({
      assunto: 'Senha de {{nome}}',
      corpo: 'Olá {{nome}}, seu plano {{plano}} venceu.',
      botao: 'Trocar',
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Variável que este e-mail não tem: {{plano}}.');
    expect(lerModelosEmail({ redefinir_senha: { assunto: 'x' }, outro: 1 })).toEqual({});
  });

  it('e-mail pronto: botão só com link; HTML escapa o texto', () => {
    const e = emailPronto(
      'carlos@x.dev',
      'fim_teste',
      { fim_teste: { assunto: 'Teste <3', corpo: 'Oi {{nome}} <b>', botao: 'Ver planos' } },
      EXEMPLO_VARIAVEIS,
      'https://app/configuracoes?aba=assinatura',
    );
    expect(e.assunto).toBe('Teste <3');
    expect(e.texto).toContain('Ver planos: https://app/configuracoes?aba=assinatura');
    expect(e.html).toContain('Oi Carlos &#60;b&#62;');
    expect(emailPronto('c@x.dev', 'fim_teste', {}, EXEMPLO_VARIAVEIS).texto).not.toContain(
      'Escolher um plano:',
    );
  });
});

describe('palavras de cada ramo', () => {
  const textoDe = (chave: (typeof CHAVES_MODELO_EMAIL)[number], ramo: object) => {
    const e = emailPronto('c@x.dev', chave, {}, EXEMPLO_VARIAVEIS, 'https://x.dev', ramo);
    return `${e.assunto}\n${e.texto}\n${e.html}`;
  };

  it('sem tipo de negócio (ou barbearia), sai com barbeiro e barbearia', () => {
    expect(textoDe('boas_vindas', {})).toContain('por serviço, por barbeiro e por unidade');
    expect(textoDe('senha_alterada', { segmento: 'barbearia' })).toContain('na barbearia');
  });

  it('nenhum padrão fala de barbearia para outro ramo, nem deixa marcador sem trocar', () => {
    for (const chave of CHAVES_MODELO_EMAIL)
      for (const ramo of [
        { segmento: 'salao', licenca: 'beleza' },
        { segmento: 'tatuagem', licenca: 'tatuagem' },
        { segmento: 'outro', licenca: 'atendimento' },
      ]) {
        const t = textoDe(chave, ramo).replaceAll('Barbearia do Carlos', '');
        expect(t).not.toMatch(/barbe(iro|aria)/i);
        expect(t).not.toMatch(/\[\[|\]\]/);
      }
    expect(textoDe('boas_vindas', { segmento: 'tatuagem' })).toContain('cada tatuador lança');
    expect(textoDe('whatsapp_caiu', { segmento: 'salao' })).toContain('celular do salão');
  });

  it('o Bot de WhatsApp não lê sobre comanda, comissão nem lucro', () => {
    for (const chave of ['boas_vindas', 'fim_teste', 'ativacao_conta', 'convite_equipe'] as const)
      expect(textoDe(chave, { segmento: 'outro', licenca: 'atendimento' })).not.toMatch(
        /comanda|comiss|lucro|agenda/i,
      );
  });

  it('o texto personalizado também usa as palavras; o nome do negócio nunca é trocado', () => {
    const e = emailDoModelo(
      'senha_alterada',
      { assunto: 'Aviso [[da estabelecimento]]', corpo: 'Olá, {{nome}}, tudo certo.', botao: null },
      { nome: '[[cliente]]' },
      { segmento: 'estetica' },
    );
    expect(e.assunto).toBe('Aviso da clínica');
    expect(e.paragrafos).toEqual(['Olá, [[cliente]], tudo certo.']);
  });
});

describe('visual do e-mail', () => {
  it('lista com "- ", logo e rodapé com o site, prévia escondida', () => {
    const e = emailPronto(
      'carlos@x.dev',
      'boas_vindas',
      {},
      EXEMPLO_VARIAVEIS,
      'https://seupentefino.com.br/app',
      { site: 'https://seupentefino.com.br/' },
    );
    expect(e.html).toContain(
      '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px">',
    );
    expect(e.html).not.toContain('- Cadastre');
    expect(e.html).toContain('https://seupentefino.com.br/icones/icone-192.png');
    expect(e.html).toContain('>seupentefino.com.br</a>');
    expect(e.html).toContain('display:none');
    expect(e.texto).toContain('- Cadastre seus serviços');
    expect(e.texto).toMatch(/Equipe Pente Fino\nhttps:\/\/seupentefino.com.br$/);
  });

  it('sem site, sai sem imagem', () => {
    expect(emailPronto('c@x.dev', 'pagamento_recebido', {}, EXEMPLO_VARIAVEIS).html).not.toContain(
      '<img',
    );
  });
});

describe('e-mail de teste do modelo (admin U8)', () => {
  it('usa o texto personalizado (ou o padrão) com os valores de exemplo e marca o assunto', () => {
    const padrao = emailDeTeste('ana@pentefino.dev', 'boas_vindas', {});
    expect(padrao.assunto).toBe(
      '[Teste] Bem-vindo ao Pente Fino, Carlos! Seu teste grátis começou',
    );
    expect(padrao.texto).toContain('A conta Barbearia do Carlos está criada');
    expect(padrao.texto).not.toMatch(/\{\{/);
    expect(padrao.html).toContain('Confirmar e-mail e começar');
    expect(padrao.modelo).toBe('boas_vindas');
    const proprio = emailDeTeste('ana@pentefino.dev', 'boas_vindas', {
      boas_vindas: { assunto: 'Oi, {{nome}}', corpo: 'Conta {{conta}}.', botao: null },
    });
    expect(proprio.assunto).toBe('[Teste] Oi, Carlos');
    expect(proprio.texto).toContain('Conta Barbearia do Carlos.');
  });
});
