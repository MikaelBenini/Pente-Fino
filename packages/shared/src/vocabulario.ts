// Vocabulário por segmento (Fase 1a do plano multissegmento, 27/11/2026). O sistema atende
// barbearia, salão, estética, unhas, tatuagem, academia e personal: o que a tela, o bot, os
// e-mails e os PDFs mostram vem daqui, nunca de "barbeiro" fixo no texto. Organizado por idioma
// (pt-BR agora; a estrutura aceita outros depois). A conta tem um segmento só (ADR 0014).

export const SEGMENTOS = [
  'barbearia',
  'salao',
  'estetica',
  'unhas',
  'tatuagem',
  'academia',
  'personal',
  // Nichos do Bot de WhatsApp (pedido do dono em 18/12/2026), só na Licença Atendimento.
  'consultorio',
  'vendas',
  'outro',
] as const;
export type Segmento = (typeof SEGMENTOS)[number];

export const IDIOMAS = ['pt-BR'] as const;
export type Idioma = (typeof IDIOMAS)[number];

/** Uma palavra com singular, plural e gênero (para "o barbeiro" / "a esteticista"). */
export interface Termo {
  um: string;
  muitos: string;
  feminino: boolean;
}

export interface Vocabulario {
  segmento: Segmento;
  /** Nome do segmento na escolha ("Barbearia", "Clínica de estética"...). */
  nomeSegmento: string;
  /** O negócio: barbearia, salão, clínica, estúdio, academia. */
  estabelecimento: Termo;
  /** Quem atende (o papel `profissional`). */
  profissional: Termo;
  /** Quem é atendido. */
  cliente: Termo;
  /** Cada vez que o cliente é atendido. */
  atendimento: Termo;
}

const t = (um: string, muitos: string, feminino = false): Termo => ({ um, muitos, feminino });

const PT_BR: Record<Segmento, Omit<Vocabulario, 'segmento'>> = {
  barbearia: {
    nomeSegmento: 'Barbearia',
    estabelecimento: t('barbearia', 'barbearias', true),
    profissional: t('barbeiro', 'barbeiros'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('atendimento', 'atendimentos'),
  },
  salao: {
    nomeSegmento: 'Salão de beleza',
    estabelecimento: t('salão', 'salões'),
    profissional: t('profissional', 'profissionais'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('atendimento', 'atendimentos'),
  },
  estetica: {
    nomeSegmento: 'Clínica de estética',
    estabelecimento: t('clínica', 'clínicas', true),
    profissional: t('esteticista', 'esteticistas', true),
    cliente: t('cliente', 'clientes'),
    atendimento: t('sessão', 'sessões', true),
  },
  unhas: {
    nomeSegmento: 'Unhas e sobrancelhas',
    estabelecimento: t('estúdio', 'estúdios'),
    profissional: t('profissional', 'profissionais'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('atendimento', 'atendimentos'),
  },
  tatuagem: {
    nomeSegmento: 'Tatuagem e piercing',
    estabelecimento: t('estúdio', 'estúdios'),
    profissional: t('tatuador', 'tatuadores'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('sessão', 'sessões', true),
  },
  academia: {
    nomeSegmento: 'Academia e estúdio (pilates, funcional)',
    estabelecimento: t('academia', 'academias', true),
    profissional: t('instrutor', 'instrutores'),
    cliente: t('aluno', 'alunos'),
    atendimento: t('aula', 'aulas', true),
  },
  personal: {
    nomeSegmento: 'Personal trainer',
    estabelecimento: t('estúdio', 'estúdios'),
    profissional: t('personal', 'personais'),
    cliente: t('aluno', 'alunos'),
    atendimento: t('aula', 'aulas', true),
  },
  consultorio: {
    nomeSegmento: 'Clínica, consultório ou escritório (com recepção)',
    estabelecimento: t('consultório', 'consultórios'),
    profissional: t('profissional', 'profissionais'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('consulta', 'consultas', true),
  },
  vendas: {
    nomeSegmento: 'Loja e vendas (loja, concessionária, imobiliária)',
    estabelecimento: t('loja', 'lojas', true),
    profissional: t('vendedor', 'vendedores'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('atendimento', 'atendimentos'),
  },
  outro: {
    nomeSegmento: 'Outro negócio com agenda',
    estabelecimento: t('negócio', 'negócios'),
    profissional: t('profissional', 'profissionais'),
    cliente: t('cliente', 'clientes'),
    atendimento: t('atendimento', 'atendimentos'),
  },
};

const POR_IDIOMA: Record<Idioma, typeof PT_BR> = { 'pt-BR': PT_BR };

/** O vocabulário do segmento. Segmento desconhecido (ou ausente) cai em barbearia. */
export function vocabulario(
  segmento: string | null | undefined,
  idioma: Idioma = 'pt-BR',
): Vocabulario {
  const s: Segmento = (SEGMENTOS as readonly string[]).includes(segmento ?? '')
    ? (segmento as Segmento)
    : 'barbearia';
  return { segmento: s, ...POR_IDIOMA[idioma][s] };
}

/** Primeira letra maiúscula: "barbeiro" → "Barbeiro". */
export const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Artigo definido: "o barbeiro", "a esteticista" (plural: "os", "as"). */
export function comArtigo(termo: Termo, plural = false): string {
  const artigo = termo.feminino ? (plural ? 'as' : 'a') : plural ? 'os' : 'o';
  return `${artigo} ${plural ? termo.muitos : termo.um}`;
}

// ─── Funções por conta ─────────────────────────────────────────────────────────

/**
 * Funções que cada conta liga ou desliga (S5). O padrão vem do segmento; o dono muda. Negócio
 * misto (barbearia que vende pacotes) liga a função sem trocar de segmento (ADR 0014). As
 * funções em si chegam nas fases seguintes; a API passa a conferir quando cada uma existir.
 */
export const FUNCOES = {
  pacotes: 'Pacotes de sessões com saldo',
  anamnese: 'Ficha e anamnese do cliente',
  fotos: 'Fotos de antes e depois',
  termo: 'Termo de consentimento',
  checkin: 'Check-in na entrada',
  turmas: 'Turmas com vagas',
  catalogo: 'Serviços e preços (o bot mostra a tabela)',
  equipe: 'Equipe (mais pessoas usando o sistema)',
} as const;
export type Funcao = keyof typeof FUNCOES;

export const FUNCOES_DO_SEGMENTO: Readonly<Record<Segmento, readonly Funcao[]>> = {
  barbearia: [],
  salao: [],
  estetica: ['pacotes', 'anamnese', 'fotos', 'termo'],
  unhas: ['pacotes'],
  // O termo é assinado na ficha: sem 'anamnese', o link da ficha não sai.
  tatuagem: ['anamnese', 'fotos', 'termo'],
  academia: ['checkin', 'turmas'],
  personal: ['checkin'],
  // Recepção: a Agenda já vem (Serviços e Equipe junto). Vendas: a tabela no bot e os vendedores.
  consultorio: [],
  vendas: ['catalogo', 'equipe'],
  outro: [],
};

/**
 * Funções que só fazem sentido no bot sem a Agenda (Licença Atendimento, ADR 0021): nas outras
 * licenças, Serviços e Equipe estão sempre no menu.
 */
export const FUNCOES_SO_DO_BOT: readonly Funcao[] = ['catalogo', 'equipe'];

/** As funções ligadas: a lista escolhida pelo dono ou, sem ela (null), o padrão do segmento. */
export function funcoesDaConta(
  segmento: string | null | undefined,
  escolhidas: readonly string[] | null,
): Funcao[] {
  const validas = (lista: readonly string[]) =>
    lista.filter((f): f is Funcao => Object.hasOwn(FUNCOES, f));
  if (escolhidas) return validas(escolhidas);
  return [...FUNCOES_DO_SEGMENTO[vocabulario(segmento).segmento]];
}

// ─── Texto com o vocabulário ──────────────────────────────────────────────────

const CAMPOS = ['profissional', 'estabelecimento', 'cliente', 'atendimento'] as const;
type Campo = (typeof CAMPOS)[number];

/** Artigos e contrações antes do termo: [[o profissional]], [[da estabelecimento]]... */
const ARTIGOS: Record<string, [masc: string, fem: string, mascPl: string, femPl: string]> = {
  o: ['o', 'a', 'os', 'as'],
  a: ['o', 'a', 'os', 'as'],
  do: ['do', 'da', 'dos', 'das'],
  da: ['do', 'da', 'dos', 'das'],
  no: ['no', 'na', 'nos', 'nas'],
  na: ['no', 'na', 'nos', 'nas'],
  ao: ['ao', 'à', 'aos', 'às'],
  um: ['um', 'uma', 'uns', 'umas'],
  uma: ['um', 'uma', 'uns', 'umas'],
  pelo: ['pelo', 'pela', 'pelos', 'pelas'],
  pela: ['pelo', 'pela', 'pelos', 'pelas'],
  à: ['ao', 'à', 'aos', 'às'],
};
for (const [sing, plural] of [
  ['o', 'os'],
  ['a', 'as'],
  ['do', 'dos'],
  ['da', 'das'],
  ['no', 'nos'],
  ['na', 'nas'],
  ['ao', 'aos'],
  ['um', 'uns'],
  ['uma', 'umas'],
  ['pelo', 'pelos'],
  ['pela', 'pelas'],
  ['à', 'às'],
] as const)
  ARTIGOS[plural] = ARTIGOS[sing]!;

/**
 * Troca os marcadores pelo vocabulário: `[[profissional]]` → "barbeiro",
 * `[[Profissionais]]` → "Barbeiros", `[[o profissional]]` → "o barbeiro" ou "a esteticista",
 * `[[na estabelecimento]]` → "na barbearia" ou "no salão". Maiúscula no marcador vira maiúscula no
 * texto. Para barbearia, o resultado é o texto de sempre. Marcador desconhecido fica como está.
 */
export function comVocabulario(texto: string, v: Vocabulario): string {
  return texto.replace(
    /\[\[(?:(\p{L}+) )?(\p{L}+)\]\]/gu,
    (inteiro, artigoBruto: string | undefined, palavraBruta: string) => {
      const palavra = palavraBruta.toLowerCase();
      const plural = CAMPOS.every((c) => c !== palavra);
      const campo = (
        plural
          ? CAMPOS.find(
              (c) => `${c}s` === palavra || (c === 'profissional' && palavra === 'profissionais'),
            )
          : palavra
      ) as Campo | undefined;
      if (!campo) return inteiro;
      const termo = v[campo];
      let saida = plural ? termo.muitos : termo.um;
      if (artigoBruto) {
        const formas = ARTIGOS[artigoBruto.toLowerCase()];
        if (!formas) return inteiro;
        const artigo = formas[(termo.feminino ? 1 : 0) + (plural ? 2 : 0)]!;
        saida = `${artigo} ${saida}`;
        return artigoBruto[0] === artigoBruto[0]!.toUpperCase() ? maiuscula(saida) : saida;
      }
      return palavraBruta[0] === palavraBruta[0]!.toUpperCase() ? maiuscula(saida) : saida;
    },
  );
}

/**
 * comVocabulario em todos os textos de um objeto (menu do bot, mensagens prontas): devolve uma
 * cópia com os marcadores resolvidos. Chaves e o que não é texto ficam como estão.
 */
export function comVocabularioEmTudo<T>(valor: T, v: Vocabulario): T {
  if (typeof valor === 'string') return comVocabulario(valor, v) as T;
  if (Array.isArray(valor)) return valor.map((x) => comVocabularioEmTudo(x, v)) as T;
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, x]) => [k, comVocabularioEmTudo(x, v)]),
    ) as T;
  }
  return valor;
}

/**
 * Exemplos dos formulários conforme o segmento (reteste de 05/12/2026: o cadastro de serviço de
 * um estúdio de unhas sugeria "Cabelo, Barba, Química" e o combo "corte + barba").
 */
export interface ExemplosDoSegmento {
  /** Categorias de serviço ("Ex.: ..."). */
  categorias: string;
  /** Combo de dois serviços, para explicar o peso do atendimento. */
  combo: string;
  /** Pacote de sessões ("Ex.: ..."), na tela de Pacotes (reteste de 06/12/2026: unhas via "drenagem"). */
  pacote: string;
  /** Nome curto de um pacote, no formulário ("Ex.: ..."). */
  nomePacote: string;
}

const EXEMPLOS: Record<Segmento, ExemplosDoSegmento> = {
  barbearia: {
    categorias: 'Cabelo, Barba, Química',
    combo: 'corte + barba',
    pacote: '4 cortes por R$ 160, válidos por 2 meses',
    nomePacote: '4 cortes',
  },
  salao: {
    categorias: 'Cabelo, Coloração, Tratamentos',
    combo: 'corte + escova',
    pacote: '4 escovas por R$ 200, válidas por 2 meses',
    nomePacote: '4 escovas',
  },
  estetica: {
    categorias: 'Facial, Corporal, Depilação',
    combo: 'limpeza de pele + peeling',
    pacote: '10 sessões de drenagem por R$ 1.000, válidas por 6 meses',
    nomePacote: '10 drenagens',
  },
  unhas: {
    categorias: 'Mãos, Pés, Sobrancelhas',
    combo: 'mão + pé',
    pacote: '4 manutenções de unha por R$ 240, válidas por 2 meses',
    nomePacote: '4 manutenções',
  },
  tatuagem: {
    categorias: 'Tatuagem, Piercing, Retoque',
    combo: 'tatuagem + piercing',
    pacote: '3 sessões de fechamento por R$ 1.500, válidas por 6 meses',
    nomePacote: '3 sessões de fechamento',
  },
  academia: {
    categorias: 'Musculação, Aulas, Avaliação',
    combo: 'avaliação + treino',
    pacote: '10 aulas avulsas por R$ 250, válidas por 3 meses',
    nomePacote: '10 aulas',
  },
  personal: {
    categorias: 'Treino, Avaliação, Consultoria',
    combo: 'avaliação + treino',
    pacote: '8 treinos por R$ 640, válidos por 1 mês',
    nomePacote: '8 treinos',
  },
  consultorio: {
    categorias: 'Consulta, Retorno, Avaliação',
    combo: 'consulta + retorno',
    pacote: '5 sessões por R$ 500, válidas por 3 meses',
    nomePacote: '5 sessões',
  },
  vendas: {
    categorias: 'Produtos, Serviços, Entrega',
    combo: 'produto + instalação',
    pacote: '5 visitas por R$ 500, válidas por 3 meses',
    nomePacote: '5 visitas',
  },
  outro: {
    categorias: 'Atendimento, Consulta, Pacote',
    combo: 'consulta + retorno',
    pacote: '5 sessões por R$ 500, válidas por 3 meses',
    nomePacote: '5 sessões',
  },
};

export function exemplosDoSegmento(
  segmento: Segmento | string | null | undefined,
): ExemplosDoSegmento {
  return (SEGMENTOS as readonly string[]).includes(segmento ?? '')
    ? EXEMPLOS[segmento as Segmento]
    : EXEMPLOS.outro;
}
