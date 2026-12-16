// Esquemas de entrada dos cadastros (Etapa 6). Mesma validação na API e nos formulários.
import { z } from 'zod';
import { PAPEIS, papelSchema } from './papeis.js';
import { FUNCOES, type Funcao } from './vocabulario.js';
import { linkDeMapaValido, UFS } from './endereco-unidade.js';

const uuid = (rotulo: string) => z.uuid({ error: `${rotulo} inválido.` });
const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida (use AAAA-MM-DD).' });
const centavos = z
  .number({ error: 'Informe o valor.' })
  .int()
  .min(0, { error: 'O valor não pode ser negativo.' })
  .max(100_000_000);
const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const idSchema = z.object({ id: uuid('Identificador') });

// ─── Conta e unidades ─────────────────────────────────────────────────────

export const contaSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome do seu negócio.' }).max(120),
});
export type ContaEntrada = z.infer<typeof contaSchema>;

/**
 * Funções ligadas pelo dono (ADR 0014). `funcoes` null = o padrão do segmento; uma lista (mesmo
 * vazia) = a escolha do dono. O segmento e a licença só a administração troca (ADR 0015).
 */
export const funcoesContaSchema = z.object({
  funcoes: z
    .array(z.enum(Object.keys(FUNCOES) as [Funcao, ...Funcao[]]))
    .nullable()
    .default(null),
});
export type FuncoesContaEntrada = z.infer<typeof funcoesContaSchema>;

export const unidadeSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome da unidade.' }).max(80),
  endereco: textoOpcional(200),
  /** Cidade e UF: o link do mapa leva o endereço completo (testes de 19/11/2026). */
  cidade: textoOpcional(80),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .transform((t) => (t === '' ? null : t))
    .pipe(
      z
        .string()
        .regex(/^[A-Z]{2}$/, { error: 'UF com 2 letras (ex.: PR).' })
        .refine((u) => (UFS as readonly string[]).includes(u), { error: 'UF inexistente.' })
        .nullable(),
    )
    .optional(),
  /** Link de localização (Google Maps) escolhido pela barbearia; vale no lugar da busca. */
  linkMapa: z
    .string()
    .trim()
    .max(500)
    .transform((t) => (t === '' ? null : t))
    .pipe(
      z
        .string()
        .refine(linkDeMapaValido, {
          error:
            'Cole o link do Google Maps (https://maps.app.goo.gl/... ou https://www.google.com/maps/...).',
        })
        .nullable(),
    )
    .optional(),
  telefone: z
    .string()
    .transform((t) => t.replace(/\D/g, ''))
    .transform((d) => (d === '' ? null : d.length === 10 || d.length === 11 ? `55${d}` : d))
    .pipe(
      z
        .string()
        .regex(/^\d{12,13}$/, { error: 'Telefone inválido: informe DDD e número.' })
        .nullable(),
    )
    .optional(),
  diasTrabalho: z
    .array(z.number().int().min(0).max(6))
    .min(1, { error: 'Marque pelo menos um dia de trabalho.' })
    .transform((d) => [...new Set(d)].sort()),
  capacidade: z
    .number({ error: 'Informe quantos profissionais atendem ao mesmo tempo.' })
    .int()
    .min(1, { error: 'Pelo menos 1 profissional.' })
    .max(50),
});
export type UnidadeEntrada = z.infer<typeof unidadeSchema>;
export const unidadeParcialSchema = unidadeSchema.partial().extend({
  ativa: z.boolean().optional(),
  /** Endereço do link público: /agendar?u=<slug>. */
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
      error: 'Use letras minúsculas, números e hífen (ex.: unidade-centro).',
    })
    .min(3, { error: 'Pelo menos 3 caracteres.' })
    .max(60)
    .optional(),
  agendamentoPublico: z.boolean().optional(),
  /** Painel P4: a página da unidade aparece no Google (desligado = fica fora da busca). */
  aparecerNoGoogle: z.boolean().optional(),
});

/** Folga ou feriado de vários dias seguidos (relatório de 16/12/2026): no máximo 62 dias. */
export const MAXIMO_DIAS_PERIODO_CALENDARIO = 62;

export const diaCalendarioSchema = z.object({
  trabalha: z.boolean(),
  motivo: textoOpcional(80),
  /** Último dia do período (o primeiro vai no endereço); ausente = só aquele dia. */
  ate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Data inválida.' })
    .optional(),
});
export type DiaCalendarioEntrada = z.infer<typeof diaCalendarioSchema>;

/** Os dias de `de` até `ate` (inclusive); erro em texto quando o período não vale. */
export function diasDoPeriodo(de: string, ate: string | undefined): string[] | { erro: string } {
  if (!ate || ate === de) return [de];
  const n = Math.round(
    (Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000,
  );
  if (!Number.isFinite(n) || n < 0) return { erro: 'O último dia vem depois do primeiro.' };
  if (n + 1 > MAXIMO_DIAS_PERIODO_CALENDARIO)
    return { erro: `No máximo ${MAXIMO_DIAS_PERIODO_CALENDARIO} dias de uma vez.` };
  return Array.from({ length: n + 1 }, (_, i) =>
    new Date(Date.parse(`${de}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Dias seguidos com a mesma marca e o mesmo motivo viram uma linha só na lista. */
export function agruparDiasCalendario<
  T extends { data: string; trabalha: boolean; motivo: string | null },
>(dias: readonly T[]): (T & { ate: string })[] {
  const grupos: (T & { ate: string })[] = [];
  for (const d of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    const ultimo = grupos.at(-1);
    const seguinte =
      ultimo &&
      new Date(Date.parse(`${ultimo.ate}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) ===
        d.data;
    if (ultimo && seguinte && ultimo.trabalha === d.trabalha && ultimo.motivo === d.motivo)
      ultimo.ate = d.data;
    else grupos.push({ ...d, ate: d.data });
  }
  return grupos;
}

export interface UnidadeDetalhe {
  id: string;
  nome: string;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  linkMapa: string | null;
  telefone: string | null;
  diasTrabalho: number[];
  capacidade: number;
  fuso: string;
  ativa: boolean;
  slug: string | null;
  agendamentoPublico: boolean;
  aparecerNoGoogle: boolean;
}

export interface DiaCalendario {
  data: string;
  trabalha: boolean;
  motivo: string | null;
}

export const NOMES_DIAS = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const;
export const NOMES_DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

// ─── Usuários e papéis ────────────────────────────────────────────────────

export const papeisUsuarioSchema = z.object({
  papeis: z
    .array(z.object({ papel: papelSchema, unidadeId: uuid('Unidade').nullable() }))
    .min(1, { error: 'O usuário precisa de pelo menos um papel.' })
    .max(20),
});
export type PapeisUsuarioEntrada = z.infer<typeof papeisUsuarioSchema>;

export const situacaoUsuarioSchema = z.object({ ativo: z.boolean() });

export interface UsuarioEquipe {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  ativo: boolean;
  /** Convite ainda não aceito (sem senha). */
  pendente: boolean;
  papeis: { papel: (typeof PAPEIS)[number]; unidadeId: string | null }[];
}

// ─── Serviços e preços ────────────────────────────────────────────────────

export const servicoSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome do serviço.' }).max(80),
  categoria: textoOpcional(40),
  /** O que inclui, preparo, o que levar: o assistente com IA usa para responder. */
  descricao: textoOpcional(300),
  /** Convidar a voltar depois de quantos dias (nulo = o intervalo habitual do cliente). */
  retornoDias: z
    .number()
    .int()
    .min(7, { error: 'Pelo menos 7 dias.' })
    .max(365, { error: 'No máximo 365 dias.' })
    .nullable()
    .default(null),
  duracaoMin: z
    .number({ error: 'Informe a duração.' })
    .int()
    .min(5, { error: 'Mínimo de 5 minutos.' })
    .max(600),
  custoProduto: centavos,
  ehExtra: z.boolean(),
  pesoAtendimento: z.number().int().min(0).max(10),
  ativo: z.boolean().default(true),
  /** Química e afins: o valor é digitado na comanda (a tabela vira o valor sugerido). */
  precoLivre: z.boolean().default(false),
  /** Faixa do preço livre, em centavos (null = sem limite). */
  precoMinimo: centavos.nullable().default(null),
  precoMaximo: centavos.nullable().default(null),
  /** Unidades em que o serviço está. Sem a lista, a API usa todas as que existem agora. */
  unidadeIds: z
    .array(uuid('Unidade'))
    .min(1, { error: 'Escolha pelo menos uma unidade.' })
    .max(200)
    .optional(),
});
export type ServicoEntrada = z.infer<typeof servicoSchema>;

export interface ServicoDetalhe extends Omit<ServicoEntrada, 'unidadeIds'> {
  id: string;
  unidadeIds: string[];
  /** Foto do item (o bot manda quando o cliente pede); null sem foto. */
  fotoUrl?: string | null;
}

/** O item está disponível na unidade? ("todas" ou nenhuma unidade escolhida = sim.) */
export function disponivelNaUnidade(
  item: { unidadeIds: readonly string[] },
  unidade: string | null | undefined,
): boolean {
  return !unidade || unidade === 'todas' || item.unidadeIds.includes(unidade);
}

/** Novos preços da tabela, todos valendo a partir da mesma data. */
export const novosPrecosSchema = z.object({
  vigenciaInicio: dataIso,
  precos: z
    .array(z.object({ servicoId: uuid('Serviço'), unidadeId: uuid('Unidade'), valor: centavos }))
    .min(1, { error: 'Nenhum preço mudou.' })
    .max(2000),
});
export type NovosPrecosEntrada = z.infer<typeof novosPrecosSchema>;

export interface PrecoVigente {
  servicoId: string;
  unidadeId: string;
  valor: number;
  vigenciaInicio: string;
}

export interface TabelaPrecos {
  data: string;
  vigentes: PrecoVigente[];
  /** Mudanças futuras já programadas. */
  programados: PrecoVigente[];
}

// ─── Profissionais ────────────────────────────────────────────────────────

const regraSchema = z
  .object({
    percentualBp: z.number().int().min(0).max(10_000).nullable(),
    valorFixo: centavos.nullable(),
  })
  .refine((r) => (r.percentualBp === null) !== (r.valorFixo === null), {
    error: 'Escolha percentual ou valor fixo.',
  });

const horarioSchema = z
  .object({
    diaSemana: z.number().int().min(0).max(6),
    inicioMin: z.number().int().min(0).max(1440),
    fimMin: z.number().int().min(0).max(1440),
  })
  .refine((h) => h.inicioMin < h.fimMin, { error: 'O fim precisa ser depois do início.' });

export const horariosSchema = z.object({ horarios: z.array(horarioSchema).max(28) });
export type HorariosEntrada = z.infer<typeof horariosSchema>;

export const novoProfissionalSchema = z
  .object({
    unidadeId: uuid('Unidade'),
    /** Usuário já cadastrado, ou dados para convidar um novo. */
    usuarioId: uuid('Usuário').optional(),
    nome: z.string().trim().min(2).max(120).optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'E-mail inválido.' }))
      .optional(),
    telefone: z.string().optional(),
    dataEntrada: dataIso,
    comissaoServico: regraSchema,
    comissaoProduto: regraSchema,
  })
  .refine((d) => d.usuarioId || (d.nome && d.email), {
    error: 'Escolha alguém da equipe ou informe nome e e-mail para convidar.',
    path: ['email'],
  });
export type NovoProfissionalEntrada = z.infer<typeof novoProfissionalSchema>;

export const profissionalParcialSchema = z.object({
  dataEntrada: dataIso.optional(),
  dataSaida: dataIso.nullable().optional(),
  ativo: z.boolean().optional(),
  /** Valor fixo por mês além da comissão (salário, ajuda de custo), em centavos. */
  custoFixoMensal: z
    .number()
    .int()
    .min(0, { error: 'O valor fixo não pode ser negativo.' })
    .max(10_000_000)
    .optional(),
});

export const novaRegraComissaoSchema = z.object({
  tipoItem: z.enum(['servico', 'produto']),
  vigenciaInicio: dataIso,
  regra: regraSchema,
});
export type NovaRegraComissaoEntrada = z.infer<typeof novaRegraComissaoSchema>;

export const bloqueioSchema = z
  .object({
    inicio: z.iso.datetime({ offset: true }),
    fim: z.iso.datetime({ offset: true }),
    motivo: textoOpcional(80),
  })
  .refine((b) => new Date(b.inicio) < new Date(b.fim), {
    error: 'O fim precisa ser depois do início.',
    path: ['fim'],
  });
export type BloqueioEntrada = z.infer<typeof bloqueioSchema>;

export interface RegraComissaoDetalhe {
  id: string;
  tipoItem: 'servico' | 'produto';
  percentualBp: number | null;
  valorFixo: number | null;
  vigenciaInicio: string;
}

export interface ProfissionalDetalhe {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  pendente: boolean;
  unidadeId: string;
  dataEntrada: string;
  dataSaida: string | null;
  ativo: boolean;
  /** Valor fixo por mês (centavos); null para quem não é da gestão. */
  custoFixoMensal: number | null;
  horarios: { diaSemana: number; inicioMin: number; fimMin: number }[];
  regras: RegraComissaoDetalhe[];
  /** Serviços que faz (P5); vazio = todos. */
  servicoIds: string[];
}
