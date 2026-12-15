// Agendar numa tela dentro do WhatsApp (WhatsApp Flows, ADR 0039): só na API oficial e só na unidade
// que ligar. As telas são fixas e ficam na Meta; os dados de cada uma vêm da nossa API. Aqui ficam
// as telas, o que cabe nelas e a leitura do que o cliente tocou. Quem marca é o passo a passo do bot.
import { formatarMoeda } from './formatacao.js';
import type { PerguntaAgendamento, RespostasDadas } from './perguntas-agendamento.js';
import { OPCOES_PERGUNTA_MAXIMO, RESPOSTA_AGENDA_MAXIMO } from './perguntas-agendamento.js';
import { TEXTO_AGENDAR_POR_AQUI, type ServicoParaAgendar } from './agendar-bot.js';

/** Mudou alguma tela: suba a versão. Ela entra no nome na Meta, e ligar de novo publica a nova. */
export const VERSAO_TELA_AGENDAMENTO = 1;
/** A conversa do cliente com a tela vale até aqui; depois, ele pede uma nova. */
export const VALIDADE_TELA_HORAS = 24;

/** Limites da Meta (documentação conferida em 14/12/2026). */
const POR_GRUPO = 20;
const TITULO_MAX = 30;
const DESCRICAO_MAX = 300;
const GRUPOS_DE_SERVICO = 3;
/** 4 componentes por pergunta, 50 por tela. */
const PERGUNTAS_NA_TELA = 10;
export const DIAS_NA_TELA = 10;
const HORARIOS_NA_TELA = 200;

export const BOTAO_TELA_AGENDAMENTO = 'Escolher horário';
export const TEXTO_TELA_AGENDAMENTO = [
  'Toque no botão para escolher o serviço, o dia e o horário numa tela só.',
  '',
  `Se a tela não abrir, responda ${TEXTO_AGENDAR_POR_AQUI}.`,
].join('\n');
/** O que aparece em Conversas quando o cliente confirma na tela. */
export const TEXTO_CONFIRMOU_NA_TELA = 'Escolheu o horário pela tela';

export const TELAS_AGENDAMENTO = [
  'SERVICOS',
  'PROFISSIONAL',
  'DIA',
  'HORARIO',
  'PERGUNTAS',
  'CONFIRMAR',
] as const;
export type TelaAgendamento = (typeof TELAS_AGENDAMENTO)[number];
export const ehTelaAgendamento = (v: unknown): v is TelaAgendamento =>
  (TELAS_AGENDAMENTO as readonly unknown[]).includes(v);

/** Catálogo, equipe ou perguntas maiores que os limites da Meta: marca pela conversa. */
export const cabeNaTela = (d: { servicos: number; profissionais: number; perguntas: number }) =>
  d.servicos > 0 &&
  d.servicos <= POR_GRUPO * GRUPOS_DE_SERVICO &&
  d.profissionais > 0 &&
  d.profissionais < POR_GRUPO &&
  d.perguntas <= PERGUNTAS_NA_TELA;

// ─── O que a Meta guarda (Flow JSON) ──────────────────────────────────────

type Json = Record<string, unknown>;
const texto = (exemplo: string): Json => ({ type: 'string', __example__: exemplo });
const simNao = (exemplo: boolean): Json => ({ type: 'boolean', __example__: exemplo });
const itens = (comDescricao = false): Json => ({
  type: 'array',
  items: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      ...(comDescricao ? { description: { type: 'string' } } : {}),
    },
  },
  __example__: [{ id: '1', title: 'Opção', ...(comDescricao ? { description: 'Detalhe' } : {}) }],
});
const rodape = (label: string, payload: Json): Json => ({
  type: 'Footer',
  label,
  'on-click-action': { name: 'data_exchange', payload },
});
const tela = (
  id: TelaAgendamento,
  title: string,
  data: Json,
  children: Json[],
  extra: Json = {},
): Json => ({ id, title, data, ...extra, layout: { type: 'SingleColumnLayout', children } });

const grupos = Array.from({ length: GRUPOS_DE_SERVICO }, (_, i) => i);
const vagasDePergunta = Array.from({ length: PERGUNTAS_NA_TELA }, (_, i) => i);

/** Nada é "obrigatório" aqui: quem confere é a nossa API, que explica o que falta. */
export function telasDoAgendamento(): Json {
  return {
    version: '7.3',
    data_api_version: '3.0',
    routing_model: {
      SERVICOS: ['PROFISSIONAL', 'DIA'],
      PROFISSIONAL: ['DIA'],
      DIA: ['HORARIO'],
      HORARIO: ['PERGUNTAS', 'CONFIRMAR'],
      PERGUNTAS: ['CONFIRMAR'],
      CONFIRMAR: [],
    } satisfies Record<TelaAgendamento, TelaAgendamento[]>,
    screens: [
      tela(
        'SERVICOS',
        'Serviços',
        Object.fromEntries(
          grupos.flatMap((i) => [
            [`servicos_${i}`, itens(true)],
            [`tem_${i}`, simNao(i === 0)],
          ]),
        ),
        [
          { type: 'TextBody', text: 'O que você quer fazer? Pode escolher mais de um.' },
          ...grupos.map((i) => ({
            type: 'CheckboxGroup',
            name: `servicos_${i}`,
            label: i === 0 ? 'Serviços' : 'Mais serviços',
            required: false,
            visible: `\${data.tem_${i}}`,
            'data-source': `\${data.servicos_${i}}`,
          })),
          rodape(
            'Continuar',
            Object.fromEntries(grupos.map((i) => [`servicos_${i}`, `\${form.servicos_${i}}`])),
          ),
        ],
      ),
      tela('PROFISSIONAL', 'Com quem', { profissionais: itens() }, [
        {
          type: 'RadioButtonsGroup',
          name: 'profissional',
          label: 'Com quem você quer marcar?',
          required: true,
          'data-source': '${data.profissionais}',
        },
        rodape('Continuar', { profissional: '${form.profissional}' }),
      ]),
      tela('DIA', 'Dia', { dias: itens() }, [
        {
          type: 'RadioButtonsGroup',
          name: 'dia',
          label: 'Qual dia fica melhor?',
          required: true,
          'data-source': '${data.dias}',
        },
        rodape('Ver horários', { dia: '${form.dia}' }),
      ]),
      tela('HORARIO', 'Horário', { dia: texto('Sábado, 14/12'), horarios: itens() }, [
        { type: 'TextBody', text: '${data.dia}' },
        {
          type: 'Dropdown',
          name: 'horario',
          label: 'Horário',
          required: true,
          'data-source': '${data.horarios}',
        },
        rodape('Continuar', { horario: '${form.horario}' }),
      ]),
      tela(
        'PERGUNTAS',
        'Antes de marcar',
        {
          abertura: texto('Antes de marcar, me responda umas perguntas rápidas.'),
          ...Object.fromEntries(
            vagasDePergunta.flatMap((i) => [
              [`p${i}`, texto('Pergunta')],
              [`tem_${i}`, simNao(i === 0)],
              [`escrita_${i}`, simNao(i === 0)],
              [`uma_${i}`, simNao(false)],
              [`varias_${i}`, simNao(false)],
              [`opcoes_${i}`, itens(true)],
            ]),
          ),
        },
        [
          { type: 'TextBody', text: '${data.abertura}' },
          ...vagasDePergunta.flatMap((i) => [
            { type: 'TextBody', text: `\${data.p${i}}`, visible: `\${data.tem_${i}}` },
            {
              type: 'TextArea',
              name: `escrita_${i}`,
              label: 'Resposta',
              required: false,
              visible: `\${data.escrita_${i}}`,
            },
            {
              type: 'RadioButtonsGroup',
              name: `uma_${i}`,
              label: 'Escolha uma',
              required: false,
              visible: `\${data.uma_${i}}`,
              'data-source': `\${data.opcoes_${i}}`,
            },
            {
              type: 'CheckboxGroup',
              name: `varias_${i}`,
              label: 'Escolha uma ou mais',
              required: false,
              visible: `\${data.varias_${i}}`,
              'data-source': `\${data.opcoes_${i}}`,
            },
          ]),
          rodape(
            'Continuar',
            Object.fromEntries(
              vagasDePergunta.flatMap((i) =>
                ['escrita', 'uma', 'varias'].map((c) => [`${c}_${i}`, `\${form.${c}_${i}}`]),
              ),
            ),
          ),
        ],
      ),
      tela(
        'CONFIRMAR',
        'Confirmar',
        {
          servicos: texto('Corte + Barba'),
          quando: texto('Sábado, 14/12, às 15:00'),
          profissional: texto('Com Rafael'),
          total: texto('R$ 80,00'),
        },
        [
          { type: 'TextHeading', text: '${data.quando}' },
          { type: 'TextBody', text: '${data.servicos}' },
          { type: 'TextBody', text: '${data.profissional}' },
          { type: 'TextBody', text: '${data.total}' },
          { type: 'TextCaption', text: 'A confirmação chega na conversa assim que você tocar.' },
          rodape('Confirmar horário', { confirmar: 'sim' }),
        ],
        { terminal: true, success: true },
      ),
    ],
  };
}

// ─── Os dados de cada tela ────────────────────────────────────────────────

export interface ItemDaTela {
  id: string;
  title: string;
  description?: string;
}
const cortar = (t: string, max: number) => {
  const letras = [...t.trim()];
  return letras.length <= max ? letras.join('') : `${letras.slice(0, max - 1).join('')}…`;
};
/** Nome que não cabe no título aparece inteiro embaixo. */
const item = (id: string, nome: string, detalhe = ''): ItemDaTela => {
  const title = cortar(nome, TITULO_MAX);
  const description = cortar(
    [title === nome.trim() ? '' : nome.trim(), detalhe].filter(Boolean).join(' · '),
    DESCRICAO_MAX,
  );
  return { id, title, ...(description ? { description } : {}) };
};
/** A Meta não aceita lista vazia, nem na que está escondida. */
const VAZIO: ItemDaTela[] = [{ id: '-', title: '-' }];

export function dadosDosServicos(servicos: readonly ServicoParaAgendar[]): Json {
  const todos = servicos.map((s) =>
    item(s.id, s.nome, `${formatarMoeda(s.preco)} · ${s.duracaoMin} min`),
  );
  return Object.fromEntries(
    grupos.flatMap((i) => {
      const parte = todos.slice(i * POR_GRUPO, (i + 1) * POR_GRUPO);
      return [
        [`servicos_${i}`, parte.length ? parte : VAZIO],
        [`tem_${i}`, parte.length > 0],
      ];
    }),
  );
}

export const SEM_PREFERENCIA = 'qualquer';
export const dadosDosProfissionais = (ps: readonly { id: string; nome: string }[]): Json => ({
  profissionais: [
    { id: SEM_PREFERENCIA, title: 'Sem preferência' },
    ...ps.map((p) => ({ id: p.id, title: cortar(p.nome, TITULO_MAX) })),
  ],
});
export const dadosDosDias = (dias: readonly { dia: string; rotulo: string }[]): Json => ({
  dias: dias.map((d) => ({ id: d.dia, title: d.rotulo })),
});
export const dadosDosHorarios = (
  rotulo: string,
  horarios: readonly { id: string; hora: string }[],
): Json => ({
  dia: rotulo,
  horarios: horarios.slice(0, HORARIOS_NA_TELA).map((h) => ({ id: h.id, title: h.hora })),
});

const opcoesDa = (p: PerguntaAgendamento) => (p.tipo === 'sim_nao' ? ['Sim', 'Não'] : p.opcoes);

export function dadosDasPerguntas(
  abertura: string,
  perguntas: readonly PerguntaAgendamento[],
): Json {
  return {
    abertura: abertura || 'Responda para a gente se preparar:',
    ...Object.fromEntries(
      vagasDePergunta.flatMap((i) => {
        const p = perguntas[i];
        const opcoes = p ? opcoesDa(p).slice(0, OPCOES_PERGUNTA_MAXIMO) : [];
        return [
          [`p${i}`, p ? `${p.texto}${p.obrigatoria ? '' : ' (opcional)'}` : '-'],
          [`tem_${i}`, !!p],
          [`escrita_${i}`, p?.tipo === 'texto'],
          [`uma_${i}`, p?.tipo === 'sim_nao' || p?.tipo === 'opcoes'],
          [`varias_${i}`, p?.tipo === 'varias'],
          [`opcoes_${i}`, opcoes.length ? opcoes.map((o, n) => item(String(n), o)) : VAZIO],
        ];
      }),
    ),
  };
}

// ─── O que o cliente tocou ────────────────────────────────────────────────

const lista = (v: unknown): string[] =>
  (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && x !== '');
export const umDe = (v: unknown): string | null => lista(v)[0] ?? null;

/** Só o que está à venda agora; a ordem é a da tela. */
export function servicosEscolhidos(dados: Json, validos: readonly { id: string }[]): string[] {
  const ditos = new Set(grupos.flatMap((i) => lista(dados[`servicos_${i}`])));
  return validos.filter((s) => ditos.has(s.id)).map((s) => s.id);
}

export function respostasDaTela(
  dados: Json,
  perguntas: readonly PerguntaAgendamento[],
): { respostas: RespostasDadas } | { erro: string } {
  const respostas: RespostasDadas = {};
  for (const [i, p] of perguntas.entries()) {
    if (p.tipo === 'texto') {
      const t = (umDe(dados[`escrita_${i}`]) ?? '').trim();
      if (t.length > RESPOSTA_AGENDA_MAXIMO)
        return { erro: `Resuma em até ${RESPOSTA_AGENDA_MAXIMO} letras: ${p.texto}` };
      respostas[p.id] = t;
      continue;
    }
    const opcoes = opcoesDa(p);
    const ditas = lista(dados[`${p.tipo === 'varias' ? 'varias' : 'uma'}_${i}`])
      .map((n) => (/^\d{1,2}$/.test(n) ? opcoes[Number(n)] : undefined))
      .filter((x): x is string => !!x);
    respostas[p.id] = p.tipo === 'varias' && ditas.length ? ditas : (ditas[0] ?? '');
  }
  return { respostas };
}
