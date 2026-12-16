import { describe, expect, it } from 'vitest';
import {
  conflitosPalavrasChave,
  fimDaEsperaNoHorario,
  dentroDoHorario,
  descreverHorario,
  ehSaudacao,
  MENSAGENS_BOT_PADRAO,
  TEXTO_CHAMANDO_EQUIPE,
  MENU_BOT_PADRAO,
  NOTA_NAO_ENTENDIDA,
  normalizar,
  preencher,
  responder,
  textoDoMenu,
  validarMenu,
  type ContextoConversa,
  type MenuBot,
  type SessaoBot,
  TEXTO_AUDIO,
  TEXTO_ILEGIVEL,
  TEXTO_POR_NADA,
  TEXTO_AGENDA_INDISPONIVEL,
  menuBotPadrao,
  menuSemAgenda,
} from './bot.js';
import { vocabulario } from './vocabulario.js';

const agora = new Date('2026-11-04T14:00:00-03:00'); // quarta, 14h
const ctx = (p: Partial<ContextoConversa> = {}): ContextoConversa => ({
  agora,
  cliente: 'João Pedro',
  barbearia: 'Barbearia Navalha',
  unidade: 'Centro',
  endereco: 'Rua A, 10',
  horario: 'de segunda a sábado, das 9h às 19h',
  dentroDoHorario: true,
  link: 'https://app/agendar?u=centro',
  precos: [
    { nome: 'Corte', valor: 4500 },
    { nome: 'Barba', valor: 3500 },
  ],
  ...p,
});
const fala = (sessao: SessaoBot | null, entrada: string, c = ctx(), m: MenuBot = MENU_BOT_PADRAO) =>
  responder(m, MENSAGENS_BOT_PADRAO, sessao, entrada, c);

describe('texto', () => {
  it('normaliza acento, caixa e pontuação', () => {
    expect(normalizar('  Preço!!  da BARBA? ')).toBe('preco da barba');
  });

  it('preenche variáveis e arruma a pontuação quando falta valor', () => {
    expect(
      preencher('Olá, {cliente}! Aqui é a {unidade}.', { cliente: 'Ana', unidade: 'Centro' }),
    ).toBe('Olá, Ana! Aqui é a Centro.');
    expect(preencher('Olá, {cliente}! Aqui é a {unidade}.', { unidade: 'Centro' })).toBe(
      'Olá! Aqui é a Centro.',
    );
    expect(preencher('{desconhecida}', {})).toBe('{desconhecida}');
    expect(preencher('Estamos aqui.\n{mapa}\nAté já.', {})).toBe('Estamos aqui.\nAté já.');
    // Reteste de 06/12/2026: sem endereço, a frase que dependia dele sai inteira.
    expect(
      preencher('Estamos em {endereco}.\n{mapa}\nFuncionamos {horario}.', {
        horario: 'com horário a combinar',
      }),
    ).toBe('Funcionamos com horário a combinar.');
    expect(preencher('Estamos em {endereco}.', { endereco: 'Rua A, 10' })).toBe(
      'Estamos em Rua A, 10.',
    );
  });

  it('monta o menu numerado, com 0 só nos submenus', () => {
    expect(textoDoMenu(MENU_BOT_PADRAO.menu, {}, false)).toBe(
      'Como posso ajudar?\n\n1. Agendar horário\n2. Ver preços\n3. Endereço e horário\n4. Meus horários (remarcar ou cancelar)\n5. Falar com um atendente',
    );
    expect(
      textoDoMenu({ texto: 'Qual?', opcoes: MENU_BOT_PADRAO.menu.opcoes.slice(0, 1) }, {}, true),
    ).toMatch(/1\. Agendar horário\n\nDigite 0 para voltar$/);
  });
});

describe('conversa', () => {
  it('primeira mensagem: boas-vindas com o nome e o menu', () => {
    const r = fala(null, 'oi');
    expect(r.respostas).toEqual([
      'Olá, João! Aqui é a Barbearia Navalha.',
      textoDoMenu(MENU_BOT_PADRAO.menu, {}, false),
    ]);
    expect(r.sessao).toMatchObject({ caminho: [], comAtendente: false });
  });

  it('fora do horário avisa antes e o menu continua funcionando', () => {
    const r = fala(null, 'boa noite', ctx({ dentroDoHorario: false }));
    // Relatório de 16/12/2026: o aviso entra no lugar das boas-vindas (eram duas saudações).
    expect(r.respostas[0]).toBe(
      'Olá, João! Aqui é a Barbearia Navalha. Agora estamos fechados. Funcionamos de segunda a sábado, das 9h às 19h. Você pode agendar pelo menu a qualquer hora.',
    );
    expect(r.respostas).toHaveLength(2);
    // Aviso desligado: ficam as boas-vindas.
    const semAviso = responder(
      MENU_BOT_PADRAO,
      { ...MENSAGENS_BOT_PADRAO, fora_horario: '' },
      null,
      'boa noite',
      ctx({ dentroDoHorario: false }),
    );
    expect(semAviso.respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
  });

  it('passar para atendente fora do horário: texto próprio com a volta da equipe', () => {
    const s = fala(null, 'oi', ctx({ dentroDoHorario: false })).sessao;
    const r = fala(
      s,
      'atendente',
      ctx({ dentroDoHorario: false, proximaAbertura: 'amanhã às 9h' }),
    );
    expect(r.acao).toBe('falar_com_atendente');
    expect(r.respostas[0]).toBe(
      'Certo! Nossa equipe está fora do horário agora e volta amanhã às 9h. Deixe aqui o que precisa que respondemos assim que abrir.',
    );
    // Sem saber quando abre, sai o texto comum.
    const semAbertura = fala(s, 'atendente', ctx({ dentroDoHorario: false }));
    expect(semAbertura.respostas[0]).toBe(MENSAGENS_BOT_PADRAO.transferencia);
    // No horário, o de sempre.
    expect(fala(fala(null, 'oi').sessao, 'atendente').respostas[0]).toBe(
      MENSAGENS_BOT_PADRAO.transferencia,
    );
  });

  it('{negocio} é o mesmo que {barbearia}', () => {
    expect(preencher('Aqui é a {negocio}.', { barbearia: 'Clínica Sol' })).toBe(
      'Aqui é a Clínica Sol.',
    );
    expect(preencher('Aqui é a {barbearia}.', { negocio: 'Clínica Sol' })).toBe(
      'Aqui é a Clínica Sol.',
    );
  });

  it('número do menu: preços com a tabela da unidade', () => {
    const s = fala(null, 'oi').sessao;
    const r = fala(s, '2');
    expect(r.acao).toBe('ver_precos');
    expect(r.respostas[0]).toBe('Nossos preços:\n• Corte: R$ 45,00\n• Barba: R$ 35,00');
  });

  it('agendar manda o link; sem link, diz que não marca por aqui (sem "pediu atendente")', () => {
    const s = fala(null, 'oi').sessao;
    expect(fala(s, '1').respostas[0]).toMatch(/por aqui:\nhttps:\/\/app\/agendar\?u=centro$/);
    // Relatório de produção (30/11/2026): AGENDAR caía na fila do atendente como pedido do cliente.
    const semLink = fala(s, '1', ctx({ link: null }));
    expect(semLink.acao).toBeNull();
    expect(semLink.respostas[0]).toBe(TEXTO_AGENDA_INDISPONIVEL);
    expect(semLink.sessao.comAtendente).toBeFalsy();
  });

  it('bot sem a Agenda (ADR 0021): o menu e as palavras-chave não oferecem marcar horário', () => {
    const sem = menuSemAgenda(MENU_BOT_PADRAO);
    const acoes = (n: MenuBot['menu']): (string | null)[] =>
      n.opcoes.flatMap((o) => [o.acao, ...(o.submenu ? acoes(o.submenu) : [])]);
    expect(acoes(sem.menu)).not.toContain('agendar');
    expect(acoes(sem.menu)).not.toContain('meus_horarios');
    expect(sem.palavrasChave.map((k) => k.acao)).not.toContain('agendar');
    expect(sem.menu.opcoes.map((o) => o.rotulo)).toContain('Ver preços');
    // Menu de fábrica para qualquer negócio: produtos, pedido ou orçamento, endereço, atendente.
    const geral = menuBotPadrao(vocabulario('outro'), false);
    expect(geral.menu.opcoes.map((o) => o.rotulo)).toEqual([
      'Produtos e preços',
      'Fazer um pedido ou orçamento',
      'Endereço e horário',
      'Falar com um atendente',
    ]);
    expect(acoes(geral.menu)).not.toContain('agendar');
    expect(geral.palavrasChave.find((k) => k.id === 'kw-pedido')?.acao).toBe('falar_com_atendente');
  });

  it('palavra-chave vale em qualquer ponto, sem acento e no meio da frase', () => {
    const s = fala(null, 'oi').sessao;
    expect(fala(s, 'Quanto custa a BARBA?').acao).toBe('ver_precos');
    expect(fala(s, 'onde fica?').respostas[0]).toBe(
      'Estamos em Rua A, 10.\nhttps://www.google.com/maps/search/?api=1&query=Rua%20A%2C%2010\nFuncionamos de segunda a sábado, das 9h às 19h.',
    );
    // Na primeira mensagem, cumprimenta e já responde.
    const primeira = fala(null, 'qual o preço do corte?');
    expect(primeira.respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
    expect(primeira.acao).toBe('ver_precos');
  });

  // Painel A5: "qual o horário de funcionamento?" começava o agendamento ("horário" em Agendar).
  it.each([
    ['qual o horário de funcionamento?', 'endereco'],
    ['que horas abre no sábado?', 'endereco'],
    ['abre domingo?', 'endereco'],
    ['onde fica?', 'endereco'],
    ['quero mudar meu horário', 'meus_horarios'],
    ['preciso remarcar', 'meus_horarios'],
    ['tem horário amanhã?', 'agendar'],
    ['quero marcar um corte', 'agendar'],
    ['quanto custa a barba?', 'ver_precos'],
  ] as const)('palavra-chave de fábrica: "%s" → %s', (frase, acao) => {
    const s = fala(null, 'oi').sessao;
    expect(fala(s, frase).acao).toBe(acao);
  });

  it('a frase mais específica vence a palavra solta; no empate, a ordem dos grupos', () => {
    const m: MenuBot = {
      ...MENU_BOT_PADRAO,
      palavrasChave: [
        { id: 'a', palavras: ['horário'], resposta: '', acao: 'agendar' },
        { id: 'b', palavras: ['horário de funcionamento'], resposta: 'x', acao: 'endereco' },
        { id: 'c', palavras: ['corte'], resposta: 'c', acao: null },
        { id: 'd', palavras: ['barba'], resposta: 'd', acao: null },
      ],
    };
    const s = fala(null, 'oi', ctx(), m).sessao;
    expect(fala(s, 'qual o horario de funcionamento', ctx(), m).acao).toBe('endereco');
    expect(fala(s, 'tem horario?', ctx(), m).acao).toBe('agendar');
    // Mesmo tamanho ("corte" e "barba"): vale o grupo que vem antes.
    expect(fala(s, 'barba e corte', ctx(), m).respostas).toContain('c');
  });

  it('não entendeu: uma mensagem só, com as opções uma por linha (legível no celular)', () => {
    const s = fala(null, 'oi').sessao;
    const r = fala(s, '7');
    expect(r.respostas).toEqual([
      'Não entendi. Responda com o número de uma das opções:\n\n' +
        '1. Agendar horário\n2. Ver preços\n3. Endereço e horário\n4. Meus horários (remarcar ou cancelar)\n5. Falar com um atendente',
    ]);
    expect(r.sessao.erros).toBe(1);
  });

  it('erros seguidos: o 2º oferece o menu e o atendente; no 3º, chama a equipe', () => {
    let s = fala(null, 'oi').sessao;
    s = fala(s, 'kkkk').sessao;
    const segundo = fala(s, 'xpto');
    expect(segundo.respostas).toEqual([MENSAGENS_BOT_PADRAO.nao_entendi_de_novo]);
    const terceiro = fala(segundo.sessao, 'hein');
    expect(terceiro.acao).toBe('falar_com_atendente');
    expect(terceiro.respostas[0]).toBe(TEXTO_CHAMANDO_EQUIPE);
    expect(terceiro.sessao.comAtendente).toBe(true);
  });

  it('acertar antes do 3º erro zera a conta', () => {
    let s = fala(null, 'oi').sessao;
    s = fala(s, 'kkkk').sessao;
    const acertou = fala(s, '3');
    expect(acertou.respostas.join('\n')).toContain('Rua A, 10');
    expect(acertou.sessao.erros).toBe(0);
  });

  it('depois de chamar a equipe pelos erros, o bot espera a recepção (não responde sozinho)', () => {
    let s = fala(null, 'oi').sessao;
    for (const t of ['a', 'b', 'c']) s = fala(s, t).sessao;
    expect(s.comAtendente).toBe(true);
    expect(fala(s, 'qualquer coisa').respostas).toEqual([]);
  });

  it('entende o número escrito de outros jeitos e o nome da opção', () => {
    const s = fala(null, 'oi').sessao;
    for (const t of ['2', '2.', 'opção 2', 'Opcao 2', 'a dois', 'dois', '2 por favor']) {
      expect(fala(s, t).acao, t).toBe('ver_precos');
    }
    const m: MenuBot = { ...MENU_BOT_PADRAO, palavrasChave: [] };
    expect(fala(s, 'ver precos', ctx(), m).acao).toBe('ver_precos');
    expect(fala(s, 'quero o endereco e horario', ctx(), m).acao).toBe('endereco');
    // "horario" está em "Agendar horário" e em "Endereço e horário": não escolhe no chute.
    expect(fala(s, 'horario', ctx(), m).acao).toBeNull();
    expect(fala(s, 'endereco', ctx(), m).acao).toBe('endereco');
    // Curto demais para escolher pelo nome.
    expect(fala(s, 'a', ctx(), m).acao).toBeNull();
  });

  it('nome que combina com mais de uma opção não escolhe no chute', () => {
    const m: MenuBot = {
      palavrasChave: [],
      menu: {
        texto: 'Escolha',
        opcoes: [
          { id: 'a', rotulo: 'Corte social', resposta: 'A', acao: null, submenu: null },
          { id: 'b', rotulo: 'Corte degradê', resposta: 'B', acao: null, submenu: null },
        ],
      },
    };
    const s = fala(null, 'oi', ctx(), m).sessao;
    expect(fala(s, 'corte', ctx(), m).respostas[0]).toMatch(/^Não entendi/);
    expect(fala(s, 'corte degrade', ctx(), m).respostas[0]).toBe('B');
  });

  it('{barbearia} é o nome da conta e {unidade} o da unidade', () => {
    expect(fala(null, 'oi').respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
    expect(preencher('{barbearia} · {unidade}', { barbearia: 'Navalha', unidade: 'Centro' })).toBe(
      'Navalha · Centro',
    );
  });

  it('atendente: o bot fica quieto até a recepção devolver', () => {
    const s = fala(null, 'oi').sessao;
    const r = fala(s, '5');
    expect(r.sessao.comAtendente).toBe(true);
    expect(fala(r.sessao, 'alô?').respostas).toEqual([]);
  });

  it('SAIR e RECEBER mudam o consentimento, mesmo com atendente', () => {
    const comAtendente: SessaoBot = {
      caminho: [],
      ultimaEm: agora.toISOString(),
      comAtendente: true,
    };
    expect(fala(comAtendente, 'SAIR')).toMatchObject({ consentimento: false });
    expect(fala(null, 'Receber').respostas[0]).toBe(
      'Combinado! Você vai receber os lembretes dos seus horários da Barbearia Navalha por aqui. Para parar, responda SAIR.',
    );
    // O botão "Ativar lembretes" do site manda este texto pronto.
    expect(fala(null, 'RECEBER LEMBRETES')).toMatchObject({ consentimento: true });
  });

  it('com atendente, o bot espera 2 horas antes de voltar sozinho', () => {
    const ha = (min: number): SessaoBot => ({
      caminho: [],
      ultimaEm: new Date(agora.getTime() - min * 60_000).toISOString(),
      comAtendente: true,
    });
    expect(fala(ha(90), 'oi').respostas).toEqual([]);
    const voltou = fala(ha(121), 'oi');
    expect(voltou.respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
    expect(voltou.sessao.comAtendente).toBe(false);
  });

  it('depois de 30 minutos parado, a conversa recomeça', () => {
    const antiga: SessaoBot = {
      caminho: ['x'],
      ultimaEm: new Date(agora.getTime() - 31 * 60_000).toISOString(),
      comAtendente: false,
    };
    const r = fala(antiga, '2');
    expect(r.respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
    expect(r.sessao).toMatchObject({ caminho: [], comAtendente: false });
  });

  it('submenu: entra, responde e volta com 0', () => {
    const m: MenuBot = {
      palavrasChave: [],
      menu: {
        texto: 'Escolha:',
        opcoes: [
          {
            id: 'servicos',
            rotulo: 'Serviços',
            resposta: '',
            acao: null,
            submenu: {
              texto: 'Qual serviço?',
              opcoes: [
                {
                  id: 'pig',
                  rotulo: 'Pigmentação',
                  resposta: 'Leva 1 hora.',
                  acao: null,
                  submenu: null,
                },
              ],
            },
          },
        ],
      },
    };
    const s0 = fala(null, 'oi', ctx(), m).sessao;
    const s1 = fala(s0, '1', ctx(), m);
    expect(s1.respostas).toEqual(['Qual serviço?\n\n1. Pigmentação\n\nDigite 0 para voltar']);
    expect(fala(s1.sessao, '1', ctx(), m).respostas[0]).toBe('Leva 1 hora.');
    const volta = fala(s1.sessao, '0', ctx(), m);
    expect(volta.sessao.caminho).toEqual([]);
    expect(volta.respostas[0]).toBe('Escolha:\n\n1. Serviços');
  });
  describe('convite para receber avisos', () => {
    const convite = MENSAGENS_BOT_PADRAO.convite_avisos;

    it('número que ainda não escolheu recebe o convite no fim da primeira resposta', () => {
      const r = fala(null, 'oi', ctx({ pedirConsentimento: true }));
      expect(r.respostas.at(-1)).toBe(convite);
      expect(r.respostas.length).toBeGreaterThan(1);
    });

    it('também quando a conversa começa por palavra-chave', () => {
      const r = fala(null, 'qual o preço?', ctx({ pedirConsentimento: true }));
      expect(r.respostas.at(-1)).toBe(convite);
    });

    it('só na abertura: no meio da conversa não repete', () => {
      const r0 = fala(null, 'oi', ctx({ pedirConsentimento: true }));
      const r1 = fala(r0.sessao, '2', ctx({ pedirConsentimento: true }));
      expect(r1.respostas).not.toContain(convite);
    });

    it('quem já escolheu não recebe', () => {
      expect(fala(null, 'oi').respostas).not.toContain(convite);
    });

    it('SAIR e RECEBER respondem só a confirmação', () => {
      const sair = fala(null, 'SAIR', ctx({ pedirConsentimento: true }));
      expect(sair.respostas).toEqual([MENSAGENS_BOT_PADRAO.saida_avisos]);
      expect(sair.consentimento).toBe(false);
    });

    it('pedido de atendente na abertura não leva convite', () => {
      const r = fala(null, 'atendente', ctx({ pedirConsentimento: true }));
      expect(r.sessao.comAtendente).toBe(true);
      expect(r.respostas).not.toContain(convite);
    });
  });
});

describe('validarMenu', () => {
  it('o menu padrão pode ser publicado', () => {
    expect(validarMenu(MENU_BOT_PADRAO)).toEqual([]);
  });

  it('aponta cada problema com o lugar exato', () => {
    const r = validarMenu({
      menu: {
        texto: 'Oi {apelido}',
        opcoes: [
          { id: 'a', rotulo: '', resposta: '', acao: null, submenu: null },
          {
            id: 'b',
            rotulo: 'Sub',
            resposta: '',
            acao: null,
            submenu: { texto: 'Vazio', opcoes: [] },
          },
        ],
      },
      palavrasChave: [
        { id: 'k1', palavras: ['preço'], resposta: 'x', acao: null },
        { id: 'k2', palavras: ['PRECO', 'sair'], resposta: '', acao: null },
      ],
    });
    expect(r).toEqual(
      expect.arrayContaining([
        {
          onde: 'Menu principal',
          mensagem: 'A variável {apelido} não existe.',
          caminho: [],
          alvo: 'menu',
        },
        {
          onde: 'Opção 1 do menu principal',
          mensagem: 'Dê um nome para a opção.',
          caminho: [0],
          alvo: 'opcao',
        },
        {
          onde: 'Opção 1 do menu principal',
          mensagem: 'Escreva a resposta ou escolha o que a opção faz.',
          caminho: [0],
          alvo: 'opcao',
        },
        // O submenu da opção 2 tem o caminho dela (ADR 0025: o problema aparece no bloco).
        {
          onde: '"Sub"',
          mensagem: 'O menu precisa de pelo menos uma opção.',
          caminho: [1],
          alvo: 'menu',
        },
        { onde: 'Palavras-chave, grupo 2', mensagem: '"preco" já está no grupo 1.' },
        {
          onde: 'Palavras-chave, grupo 2',
          mensagem: '"sair" é uma palavra do sistema e não pode ser usada.',
        },
        {
          onde: 'Palavras-chave, grupo 2',
          mensagem: 'Escreva a resposta ou escolha o que o grupo faz.',
        },
      ]),
    );
  });

  it('avisa palavra de um grupo dentro da frase de outro (não impede publicar)', () => {
    const m: MenuBot = {
      ...MENU_BOT_PADRAO,
      palavrasChave: [
        { id: 'a', palavras: ['horário', 'marcar'], resposta: '', acao: 'agendar' },
        { id: 'b', palavras: ['Horário de funcionamento'], resposta: 'x', acao: 'endereco' },
        { id: 'c', palavras: ['desmarcar'], resposta: 'x', acao: null },
      ],
    };
    const c = conflitosPalavrasChave(m);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ palavra: 'horário', grupos: [0, 1] });
    expect(c[0]!.mensagem).toMatch(/^Conflito: "horário" \(Agendar horário\) aparece em/);
    expect(validarMenu(m)).toEqual([]);
  });

  it('o menu de fábrica não tem conflito de palavras', () => {
    expect(conflitosPalavrasChave(MENU_BOT_PADRAO)).toEqual([]);
    expect(validarMenu(MENU_BOT_PADRAO)).toEqual([]);
  });

  it('limite de opções por menu', () => {
    const opcoes = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      rotulo: `O${i}`,
      resposta: 'x',
      acao: null,
      submenu: null,
    }));
    expect(validarMenu({ menu: { texto: 'x', opcoes }, palavrasChave: [] })).toEqual([
      {
        onde: 'Menu principal',
        mensagem: 'No máximo 9 opções por menu.',
        caminho: [],
        alvo: 'menu',
      },
    ]);
  });
});

describe('horário', () => {
  const semana = [1, 2, 3, 4, 5, 6].map((d) => ({ diaSemana: d, inicioMin: 540, fimMin: 1140 }));

  it('descreve juntando os dias seguidos', () => {
    expect(descreverHorario(semana)).toBe('de segunda a sábado, das 9h às 19h');
    expect(
      descreverHorario([
        ...semana.slice(0, 5),
        { diaSemana: 6, inicioMin: 480, fimMin: 780 },
        { diaSemana: 0, inicioMin: 540, fimMin: 720 },
      ]),
    ).toBe(
      'de segunda a sexta, das 9h às 19h; aos sábados, das 8h às 13h; aos domingos, das 9h às 12h',
    );
    expect(descreverHorario([{ diaSemana: 3, inicioMin: 570, fimMin: 1110 }])).toBe(
      'às quartas, das 9h30 às 18h30',
    );
    expect(descreverHorario([])).toBe('com horário a combinar');
  });

  it('dentro do horário pela hora de São Paulo', () => {
    expect(dentroDoHorario(semana, agora)).toBe(true);
    expect(dentroDoHorario(semana, new Date('2026-11-04T19:00:00-03:00'))).toBe(false);
    expect(dentroDoHorario(semana, new Date('2026-11-08T10:00:00-03:00'))).toBe(false); // domingo
  });
});

describe('pesquisa depois do atendimento', () => {
  const comPesquisa = (min = 5): SessaoBot => ({
    caminho: [],
    // Horas depois da última conversa: a pesquisa vale mesmo com a sessão vencida.
    ultimaEm: new Date(agora.getTime() - min * 60_000).toISOString(),
    comAtendente: false,
    pesquisa: { avaliacaoId: 'av1', passo: 'atendimento' },
  });

  it('nota do atendimento → da barbearia → comentário → obrigado', () => {
    const r1 = fala(comPesquisa(180), '5');
    expect(r1.respostas).toEqual([MENSAGENS_BOT_PADRAO.pesquisa_barbearia]);
    expect(r1.avaliacao).toEqual({ avaliacaoId: 'av1', notaAtendimento: 5, concluida: false });
    const r2 = fala(r1.sessao, 'nota 4');
    expect(r2.avaliacao).toMatchObject({ notaBarbearia: 4 });
    expect(r2.respostas).toEqual([MENSAGENS_BOT_PADRAO.pesquisa_comentario]);
    const r3 = fala(r2.sessao, 'Corte top, só demorou um pouco.');
    expect(r3.avaliacao).toEqual({
      avaliacaoId: 'av1',
      comentario: 'Corte top, só demorou um pouco.',
      concluida: true,
    });
    expect(r3.respostas).toEqual([MENSAGENS_BOT_PADRAO.pesquisa_obrigado]);
    expect(r3.sessao.pesquisa).toBeUndefined();
  });

  it('0 pula o comentário', () => {
    const s: SessaoBot = {
      ...comPesquisa(),
      pesquisa: { avaliacaoId: 'av1', passo: 'comentario' },
    };
    expect(fala(s, '0').avaliacao).toMatchObject({ comentario: null, concluida: true });
  });

  it('resposta que não é nota: pede uma vez; na segunda, larga a pesquisa e segue o menu', () => {
    const r1 = fala(comPesquisa(), 'ótimo');
    expect(r1.respostas).toEqual([NOTA_NAO_ENTENDIDA]);
    expect(r1.avaliacao).toBeNull();
    const r2 = fala(r1.sessao, 'preço');
    expect(r2.sessao.pesquisa).toBeUndefined();
    expect(r2.acao).toBe('ver_precos');
  });

  it('SAIR no meio encerra a pesquisa e desliga os avisos', () => {
    const r = fala(comPesquisa(), 'sair');
    expect(r).toMatchObject({ consentimento: false, avaliacao: null });
    expect(r.sessao.pesquisa).toBeUndefined();
  });
});

describe('saudação no meio da conversa', () => {
  it.each(['Oii', 'oiiiii', 'olá', 'Bom dia!', 'boa tarde, tudo bem?', 'e aí', 'opa', 'oie'])(
    '"%s" recomeça com boas-vindas e o menu, sem "não entendi"',
    (entrada) => {
      const s = fala(fala(null, 'oi').sessao, '7').sessao; // já errou uma vez
      const r = fala(s, entrada);
      expect(r.respostas[0]).toBe('Olá, João! Aqui é a Barbearia Navalha.');
      expect(r.respostas[1]).toMatch(/^Como posso ajudar\?/);
      expect(r.sessao.erros).toBe(0);
    },
  );

  it('não confunde com outra coisa', () => {
    for (const t of ['oi quero agendar amanha cedo', 'boa sorte', 'oito']) {
      expect(ehSaudacao(normalizar(t))).toBe(false);
    }
  });
});

describe('opção Clube', () => {
  const menuComClube: MenuBot = {
    ...MENU_BOT_PADRAO,
    menu: {
      ...MENU_BOT_PADRAO.menu,
      opcoes: [
        {
          id: 'clube',
          rotulo: 'Clube',
          resposta: 'Nosso clube:',
          acao: 'ver_clube',
          submenu: null,
        },
      ],
    },
  };
  it('assinante vê o que resta; quem não é vê os planos', () => {
    const assinante = fala(
      { caminho: [], ultimaEm: agora.toISOString(), comAtendente: false },
      '1',
      ctx({
        clube: {
          planos: [],
          assinatura: {
            plano: 'Clube Corte',
            vencimento: '2026-12-10',
            emDia: true,
            restantes: [{ servico: 'Corte', restam: 3 }],
          },
        },
      }),
      menuComClube,
    );
    expect(assinante.respostas[0]).toContain('Seu plano: Clube Corte\nRenova em 10/12.');
    expect(assinante.respostas[0]).toContain('• Corte: 3');
    const outro = fala(
      { caminho: [], ultimaEm: agora.toISOString(), comAtendente: false },
      '1',
      ctx({
        clube: { planos: [{ nome: 'Clube', valor: 9990, inclusos: '4 corte' }], assinatura: null },
      }),
      menuComClube,
    );
    expect(outro.respostas[0]).toContain('• Clube: R$ 99,90 por mês (4 corte)');
  });
});

// Cenários de 19/11/2026: respostas que o bot dava e não devia.
describe('cenários do dia a dia (sem resposta constrangedora)', () => {
  const depois = (min: number) => ctx({ agora: new Date(agora.getTime() + min * 60_000) });
  const conversa = () => fala(null, 'oi').sessao;

  it('figurinha ou foto sem texto no meio da conversa: silêncio, nada de "não entendi"', () => {
    const r = fala(conversa(), '', { ...depois(3), conteudo: 'midia' });
    expect(r.respostas).toEqual([]);
  });

  it('áudio: avisa uma vez que só lê texto; no segundo áudio, silêncio', () => {
    const r1 = fala(conversa(), '', { ...depois(3), conteudo: 'audio' });
    expect(r1.respostas).toEqual([TEXTO_AUDIO]);
    expect(fala(r1.sessao, '', { ...depois(4), conteudo: 'audio' }).respostas).toEqual([]);
  });

  it('mensagem ilegível: pede de novo uma vez, sem perder o passo; volta a pedir depois de uma legível', () => {
    const noMenu = fala(conversa(), '1', depois(2)).sessao;
    const r1 = fala(noMenu, '', { ...depois(3), conteudo: 'ilegivel' });
    expect(r1.respostas).toEqual([TEXTO_ILEGIVEL]);
    expect(r1.sessao.caminho).toEqual(noMenu.caminho);
    expect(fala(r1.sessao, '', { ...depois(4), conteudo: 'ilegivel' }).respostas).toEqual([]);
    const legivel = fala(r1.sessao, '0', depois(5)).sessao;
    expect(fala(legivel, '', { ...depois(6), conteudo: 'ilegivel' }).respostas).toEqual([
      TEXTO_ILEGIVEL,
    ]);
    // Primeira mensagem da conversa também ganha o pedido; com a equipe, silêncio.
    expect(fala(null, '', ctx({ conteudo: 'ilegivel' })).respostas).toEqual([TEXTO_ILEGIVEL]);
    const comEquipe = { ...conversa(), comAtendente: true };
    expect(fala(comEquipe, '', { ...depois(3), conteudo: 'ilegivel' }).respostas).toEqual([]);
  });

  it('a primeira mensagem sem texto (figurinha) ainda abre a conversa com o menu', () => {
    expect(fala(null, '', ctx({ conteudo: 'midia' })).respostas.join('\n')).toContain(
      MENU_BOT_PADRAO.menu.texto,
    );
  });

  it('"obrigado": "por nada" uma vez; "valeu" depois, silêncio; "ok" e "tchau", silêncio', () => {
    const r1 = fala(conversa(), 'Muito obrigado!', depois(3));
    expect(r1.respostas).toEqual([TEXTO_POR_NADA]);
    expect(fala(r1.sessao, 'valeu', depois(4)).respostas).toEqual([]);
    for (const t of ['ok', 'Beleza', 'tá bom', 'tchau', 'combinado'])
      expect(fala(conversa(), t, depois(3)).respostas).toEqual([]);
  });

  it('"oi" duas vezes seguidas: o menu vai uma vez só', () => {
    expect(fala(conversa(), 'oi', depois(1)).respostas).toEqual([]);
    // Bem depois (mais de 2 min), cumprimentar de novo mostra o menu.
    expect(fala(conversa(), 'oi', depois(10)).respostas.length).toBeGreaterThan(0);
  });

  it('pergunta de verdade continua com resposta', () => {
    expect(fala(conversa(), 'quero ver os preços', depois(3)).respostas.join('\n')).toContain('R$');
  });
});

describe('fora do horário (relatório de produção, 30/11/2026)', () => {
  it('sem link nem agendamento pela conversa, não promete agendar a qualquer hora', () => {
    const fechado = ctx({ dentroDoHorario: false });
    expect(fala(null, 'oi', fechado).respostas.join(' ')).toContain('a qualquer hora');
    const semAgenda = ctx({ dentroDoHorario: false, link: null, agendarPelaConversa: false });
    const r = fala(null, 'oi', semAgenda).respostas.join(' ');
    expect(r).toContain('Agora estamos fechados.');
    expect(r).not.toContain('a qualquer hora');
  });
});

describe('foto do item (07/12/2026)', () => {
  const comFoto = (p: Partial<ContextoConversa> = {}) =>
    ctx({
      precos: [
        { nome: 'Corte', valor: 4500, duracaoMin: 30, fotoId: 'f-corte' },
        { nome: 'Barba', valor: 3500 },
      ],
      ...p,
    });

  it('manda a foto quando o cliente pede a foto do item', () => {
    const r = fala(null, 'tem foto do corte?', comFoto());
    expect(r.fotos).toEqual([{ fotoId: 'f-corte', legenda: expect.stringContaining('Corte') }]);
    expect(r.respostas.join('\n')).toContain('Corte custa');
  });

  it('manda a foto junto com o preço do item', () => {
    const r = fala(null, 'quanto custa o corte?', comFoto());
    expect(r.fotos?.[0]?.fotoId).toBe('f-corte');
  });

  it('item sem foto (ou fotos desligadas, fotoId nulo): só o texto', () => {
    const r = fala(null, 'tem foto da barba?', comFoto());
    expect(r.fotos ?? []).toEqual([]);
    expect(r.respostas.join('\n')).toContain('Barba custa');
  });

  it('sem agenda, o preço não oferece MARCAR nem a duração', () => {
    const r = fala(null, 'quanto custa o corte?', comFoto({ link: null }));
    const texto = r.respostas.join('\n');
    expect(texto).toContain('Corte custa');
    expect(texto).not.toContain('MARCAR');
    expect(texto).not.toContain('min');
  });
});

describe('tempo da conta para devolver ao bot (08/12/2026)', () => {
  it('com a equipe, o cliente que escreve depois do tempo escolhido volta ao bot', () => {
    const s: SessaoBot = {
      caminho: [],
      comAtendente: true,
      ultimaEm: new Date(agora.getTime() - 45 * 60_000).toISOString(),
    };
    expect(fala(s, 'oi', ctx({ devolverMin: 30 })).sessao.comAtendente).toBe(false);
    expect(fala(s, 'oi', ctx({ devolverMin: 60 })).sessao.comAtendente).toBe(true);
    // Sem o tempo da conta, valem as 2 horas de sempre.
    expect(fala(s, 'oi').sessao.comAtendente).toBe(true);
  });
});

describe('espera da equipe só no horário (16/12/2026)', () => {
  // Segunda a sexta, das 9h às 18h.
  const turnos = [1, 2, 3, 4, 5].map((diaSemana) => ({ diaSemana, inicioMin: 540, fimMin: 1080 }));

  it('no horário, conta corrido', () => {
    const desde = new Date('2026-12-16T10:00:00-03:00'); // quarta
    expect(fimDaEsperaNoHorario(turnos, desde, 120).toISOString()).toBe(
      new Date('2026-12-16T12:00:00-03:00').toISOString(),
    );
  });

  it('pedido à noite: o tempo só começa quando abre', () => {
    const desde = new Date('2026-12-16T21:00:00-03:00');
    expect(fimDaEsperaNoHorario(turnos, desde, 120).toISOString()).toBe(
      new Date('2026-12-17T11:00:00-03:00').toISOString(),
    );
  });

  it('perto de fechar: o que sobra passa para o dia seguinte; sexta vai para segunda', () => {
    const desde = new Date('2026-12-18T17:30:00-03:00'); // sexta
    expect(fimDaEsperaNoHorario(turnos, desde, 120).toISOString()).toBe(
      new Date('2026-12-21T10:30:00-03:00').toISOString(),
    );
  });

  it('sem horário conhecido, conta corrido', () => {
    const desde = new Date('2026-12-16T21:00:00-03:00');
    expect(fimDaEsperaNoHorario([], desde, 60).getTime()).toBe(desde.getTime() + 3_600_000);
  });
});
