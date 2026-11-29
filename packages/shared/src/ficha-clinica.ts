// Ficha e anamnese (Fase 1d, E1 e E5; ADR 0017). O dono monta modelos de ficha (perguntas sim ou
// não, texto ou opções), ligados a serviços; a recepção preenche com o cliente. Dado de saúde é
// sensível (LGPD, art. 11): as respostas ficam cifradas no banco com uma chave por conta, só quem
// tem a permissão "ver ficha clínica" abre, e toda leitura fica registrada. Função "anamnese".
import { z } from 'zod';
import { envioFotoSchema } from './site-barbearia.js';

export const TIPOS_PERGUNTA = ['sim_nao', 'texto', 'opcoes'] as const;
export type TipoPergunta = (typeof TIPOS_PERGUNTA)[number];

export const NOME_TIPO_PERGUNTA: Readonly<Record<TipoPergunta, string>> = {
  sim_nao: 'Sim ou não',
  texto: 'Texto livre',
  opcoes: 'Escolher uma opção',
};

export const perguntaSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9_]{1,40}$/, { error: 'Identificador inválido.' }),
    texto: z.string().trim().min(3, { error: 'Escreva a pergunta.' }).max(200),
    tipo: z.enum(TIPOS_PERGUNTA),
    opcoes: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
    obrigatoria: z.boolean().default(false),
  })
  .refine((p) => p.tipo !== 'opcoes' || (p.opcoes?.length ?? 0) >= 2, {
    error: 'Pergunta de opções precisa de pelo menos 2 opções.',
    path: ['opcoes'],
  });
export type Pergunta = z.infer<typeof perguntaSchema>;

export const fichaModeloSchema = z
  .object({
    nome: z.string().trim().min(2, { error: 'Dê um nome à ficha.' }).max(80),
    perguntas: z.array(perguntaSchema).min(1, { error: 'Inclua pelo menos uma pergunta.' }).max(60),
    /** Serviços que pedem esta ficha (vazio = vale para qualquer serviço). */
    servicoIds: z.array(z.uuid()).max(100).default([]),
    ativo: z.boolean().default(true),
    /** Termo de consentimento (E4): quem responde precisa aceitar. Vazio = sem termo. */
    termo: z.string().trim().max(8000).nullish(),
  })
  .refine((m) => new Set(m.perguntas.map((p) => p.id)).size === m.perguntas.length, {
    error: 'Duas perguntas com o mesmo identificador.',
    path: ['perguntas'],
  });
export type FichaModeloEntrada = z.infer<typeof fichaModeloSchema>;

export type Resposta = boolean | string;
export type Respostas = Record<string, Resposta>;

export const preencherFichaSchema = z.object({
  modeloId: z.uuid(),
  aceitouTermo: z.boolean().optional(),
  respostas: z.record(z.string(), z.union([z.boolean(), z.string().max(2000)])),
});
export type PreencherFichaEntrada = z.infer<typeof preencherFichaSchema>;

/**
 * Confere as respostas contra as perguntas do modelo: devolve só as respostas das perguntas que
 * existem (texto aparado, vazio sai) e os erros por pergunta (obrigatória sem resposta, tipo ou
 * opção errados).
 */
export function conferirRespostas(
  perguntas: readonly Pergunta[],
  respostas: Respostas,
): { respostas: Respostas; erros: { campo: string; mensagem: string }[] } {
  const limpas: Respostas = {};
  const erros: { campo: string; mensagem: string }[] = [];
  for (const p of perguntas) {
    const r = respostas[p.id];
    const vazio = r === undefined || (typeof r === 'string' && r.trim() === '');
    if (vazio) {
      if (p.obrigatoria) erros.push({ campo: p.id, mensagem: `Responda: ${p.texto}` });
      continue;
    }
    if (p.tipo === 'sim_nao') {
      if (typeof r !== 'boolean') erros.push({ campo: p.id, mensagem: 'Responda sim ou não.' });
      else limpas[p.id] = r;
    } else if (typeof r !== 'string') {
      erros.push({ campo: p.id, mensagem: 'Resposta inválida.' });
    } else if (p.tipo === 'opcoes' && !p.opcoes?.includes(r.trim())) {
      erros.push({ campo: p.id, mensagem: 'Escolha uma das opções.' });
    } else {
      limpas[p.id] = r.trim();
    }
  }
  return { respostas: limpas, erros };
}

/** Perguntas respondidas com "sim" (alergia, gestante...): o alerta que a ficha mostra no topo. */
export function alertasDaFicha(perguntas: readonly Pergunta[], respostas: Respostas): string[] {
  return perguntas
    .filter((p) => p.tipo === 'sim_nao' && respostas[p.id] === true)
    .map((p) => p.texto);
}

const sn = (id: string, texto: string, obrigatoria = false): Pergunta => ({
  id,
  texto,
  tipo: 'sim_nao',
  obrigatoria,
});
const tx = (id: string, texto: string, obrigatoria = false): Pergunta => ({
  id,
  texto,
  tipo: 'texto',
  obrigatoria,
});
const op = (id: string, texto: string, opcoes: string[], obrigatoria = false): Pergunta => ({
  id,
  texto,
  tipo: 'opcoes',
  opcoes,
  obrigatoria,
});

/**
 * Fichas prontas por tipo de negócio (pedido do dono em 28/11/2026: "cadastrar as perguntas
 * padrão antes, para não passar o roteiro na mão"). O dono usa com um clique e ajusta. As de saúde
 * são RASCUNHO: precisam da revisão de um profissional e do texto jurídico antes de produção.
 */
export const MODELO_ANAMNESE_RASCUNHO: FichaModeloEntrada = {
  nome: 'Anamnese estética (rascunho)',
  servicoIds: [],
  ativo: true,
  termo:
    'Declaro que respondi a ficha com a verdade e que fui informado(a) sobre o procedimento, os cuidados antes e depois, os riscos e os resultados esperados, que podem variar de pessoa para pessoa. Autorizo a realização do procedimento e o uso das minhas respostas só para o meu atendimento. (RASCUNHO: texto em revisão jurídica.)',
  perguntas: [
    {
      id: 'alergia',
      texto: 'Tem alguma alergia (medicamento, cosmético, látex)?',
      tipo: 'sim_nao',
      obrigatoria: true,
    },
    { id: 'alergia_qual', texto: 'Se sim, qual?', tipo: 'texto', obrigatoria: false },
    {
      id: 'medicamentos',
      texto: 'Usa algum medicamento de uso contínuo?',
      tipo: 'sim_nao',
      obrigatoria: true,
    },
    { id: 'medicamentos_quais', texto: 'Se sim, quais?', tipo: 'texto', obrigatoria: false },
    { id: 'gestante', texto: 'Está grávida ou amamentando?', tipo: 'sim_nao', obrigatoria: true },
    {
      id: 'pele',
      texto: 'Tem alguma doença de pele (acne ativa, rosácea, psoríase)?',
      tipo: 'sim_nao',
      obrigatoria: false,
    },
    {
      id: 'cirurgia',
      texto: 'Fez cirurgia ou procedimento estético nos últimos 6 meses?',
      tipo: 'sim_nao',
      obrigatoria: false,
    },
    {
      id: 'marcapasso',
      texto: 'Usa marcapasso ou tem implante metálico?',
      tipo: 'sim_nao',
      obrigatoria: false,
    },
    {
      id: 'acidos',
      texto: 'Usa ácidos ou isotretinoína (Roacutan)?',
      tipo: 'sim_nao',
      obrigatoria: false,
    },
    {
      id: 'sol',
      texto: 'Quanto se expõe ao sol?',
      tipo: 'opcoes',
      opcoes: ['Pouco', 'Às vezes', 'Muito'],
      obrigatoria: false,
    },
    { id: 'observacoes', texto: 'Algo mais que devemos saber?', tipo: 'texto', obrigatoria: false },
  ],
};

export const FICHAS_PRONTAS: Readonly<Record<string, readonly FichaModeloEntrada[]>> = {
  estetica: [MODELO_ANAMNESE_RASCUNHO],
  tatuagem: [
    {
      nome: 'Ficha da tatuagem (rascunho)',
      servicoIds: [],
      ativo: true,
      termo:
        'Declaro que tenho 18 anos ou mais (ou autorização do responsável), que respondi a ficha com a verdade e que fui informado(a) sobre os cuidados, os riscos (alergia, infecção, cicatrização) e que a tatuagem é permanente. Autorizo a realização. (RASCUNHO: texto em revisão jurídica.)',
      perguntas: [
        tx('local', 'Em que parte do corpo?', true),
        op('tamanho', 'Tamanho aproximado', ['Até 5 cm', '5 a 15 cm', '15 a 30 cm', 'Maior'], true),
        tx('referencia', 'Descreva a ideia ou mande o link da referência'),
        sn('primeira', 'É a sua primeira tatuagem?'),
        sn('alergia', 'Tem alergia (tinta, látex, anestésico, curativo)?', true),
        sn('diabetes', 'Tem diabetes, hemofilia ou problema de cicatrização?', true),
        sn('anticoagulante', 'Usa anticoagulante ou outro remédio contínuo?', true),
        sn('gestante', 'Está grávida ou amamentando?', true),
        tx('observacoes', 'Algo mais que devemos saber?'),
      ],
    },
  ],
  unhas: [
    {
      nome: 'Ficha de unhas (rascunho)',
      servicoIds: [],
      ativo: true,
      perguntas: [
        sn('alergia', 'Tem alergia a esmalte, acetona ou gel?', true),
        sn('diabetes', 'Tem diabetes ou problema de circulação?', true),
        sn('micose', 'Tem micose, unha encravada ou ferida nas mãos ou pés?'),
        op('formato', 'Formato preferido', ['Quadrado', 'Redondo', 'Amendoado', 'Stiletto']),
        tx('observacoes', 'Algo mais que devemos saber?'),
      ],
    },
  ],
  salao: [
    {
      nome: 'Ficha de cabelo',
      servicoIds: [],
      ativo: true,
      perguntas: [
        sn('quimica', 'Fez química no cabelo nos últimos 3 meses (progressiva, coloração)?', true),
        tx('quimica_qual', 'Se sim, qual e quando?'),
        sn('alergia', 'Tem alergia a algum produto de cabelo?', true),
        sn('couro', 'Tem sensibilidade, ferida ou descamação no couro cabeludo?'),
        sn('gestante', 'Está grávida ou amamentando?'),
        tx('objetivo', 'O que você quer no atendimento de hoje?'),
      ],
    },
  ],
  barbearia: [
    {
      nome: 'Preferências do cliente',
      servicoIds: [],
      ativo: true,
      perguntas: [
        sn('sensibilidade', 'Tem pele sensível ou irritação com a lâmina?'),
        sn('alergia', 'Tem alergia a algum produto (pomada, loção, tintura)?'),
        op('maquina', 'Prefere máquina ou tesoura nas laterais?', [
          'Máquina',
          'Tesoura',
          'Tanto faz',
        ]),
        tx('observacoes', 'Algo mais que o profissional deve saber?'),
      ],
    },
  ],
};

/** As fichas prontas do tipo de negócio (o que não tem lista usa a da barbearia, mais geral). */
export const fichasProntas = (segmento: string | null | undefined): readonly FichaModeloEntrada[] =>
  FICHAS_PRONTAS[segmento ?? ''] ?? FICHAS_PRONTAS.barbearia!;

/** Um modelo de ficha como a tela lista. */
export interface FichaModeloDetalhe extends FichaModeloEntrada {
  id: string;
  /** Nomes dos serviços que pedem a ficha. */
  servicos: string[];
}

/** Uma ficha preenchida, sem as respostas (a lista não decifra nada). */
export interface FichaResumo {
  id: string;
  nome: string;
  preenchidaEm: string;
  preenchidaPor: string | null;
}

/** A ficha aberta: perguntas do momento do preenchimento, respostas decifradas e os alertas. */
export interface FichaAberta extends FichaResumo {
  perguntas: Pergunta[];
  respostas: Respostas;
  alertas: string[];
  /** Termo aceito com a ficha (texto da época, hash e quando), se o modelo tinha termo. */
  termo: { texto: string; hash: string; aceitoEm: string } | null;
}

/** A ficha que o cliente abre pelo link (sem login). */
export interface FichaDoLink {
  negocio: string;
  /** Primeiro nome do cliente, para a saudação. */
  cliente: string;
  nome: string;
  perguntas: Pergunta[];
  /** Termo de consentimento a aceitar junto, se a ficha tem. */
  termo: string | null;
  /** Aviso de privacidade (rascunho até o texto jurídico chegar). */
  privacidade: string;
}

/** Validade do link que o cliente recebe para responder a ficha. */
export const DIAS_LINK_FICHA = 7;
/** Ficha respondida há menos que isto não é pedida de novo ao marcar. */
export const DIAS_FICHA_VALIDA = 365;

/** O modelo pede termo? (texto não vazio) */
export const temTermo = (termo: string | null | undefined): termo is string => !!termo?.trim();

// ─── Fotos de antes e depois (E3) ─────────────────────────────────────────────

export const MOMENTOS_FOTO = ['antes', 'depois', 'outra'] as const;
export type MomentoFoto = (typeof MOMENTOS_FOTO)[number];
export const NOME_MOMENTO_FOTO: Readonly<Record<MomentoFoto, string>> = {
  antes: 'Antes',
  depois: 'Depois',
  outra: 'Outra',
};
/** Fotos por cliente (o resto pede apagar as antigas). */
export const LIMITE_FOTOS_CLIENTE = 60;

export const envioFotoClienteSchema = envioFotoSchema.extend({
  momento: z.enum(MOMENTOS_FOTO),
  legenda: z.string().trim().max(120).optional(),
});
export type EnvioFotoCliente = z.infer<typeof envioFotoClienteSchema>;

/** Uma foto do cliente na lista (o arquivo vem à parte, com login e permissão). */
export interface FotoClienteResumo {
  id: string;
  momento: MomentoFoto;
  legenda: string | null;
  enviadaEm: string;
  enviadaPor: string | null;
}
