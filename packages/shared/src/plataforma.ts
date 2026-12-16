// Administração do sistema (Etapa 15.1): quem opera o Pente Fino, fora das contas.
import { PASSOS_INICIAIS } from './ajuda.js';
import { telefoneCanonico } from './whatsapp.js';
import { documentoValido } from './assinatura.js';
import { z } from 'zod';
import type { EtapaFunil } from './funil.js';
import type { SaudeConta } from './saude-conta.js';
import { PLANOS, type Ciclo, type PlanoConta } from './planos.js';
import {
  LICENCAS,
  licencaDoProduto,
  NOME_LICENCA,
  PLANOS_DA_LICENCA,
  PRODUTOS,
  segmentoNaLicenca,
  type Licenca,
} from './licencas.js';
import { SEGMENTOS, type Segmento } from './vocabulario.js';

export const PAPEIS_PLATAFORMA = ['admin', 'vendedor', 'suporte', 'financeiro'] as const;
export type PapelPlataforma = (typeof PAPEIS_PLATAFORMA)[number];
export const NOME_PAPEL_PLATAFORMA: Readonly<Record<PapelPlataforma, string>> = {
  admin: 'Administrador',
  vendedor: 'Vendedor',
  suporte: 'Suporte',
  financeiro: 'Financeiro',
};

/** Admin U6: o que cada papel faz, como aparece na Equipe. */
export const DESCRICAO_PAPEL_PLATAFORMA: Readonly<Record<PapelPlataforma, string>> = {
  admin: 'Tudo na administração.',
  vendedor: 'Cria contas, registra pagamentos e vê só as contas dele.',
  suporte: 'Lê as contas e a saúde do sistema. Sem cobrança, configurações nem equipe.',
  financeiro:
    'Cobranças, pagamentos e nota fiscal de todas as contas. Sem equipe nem configurações.',
};

/**
 * Abas da administração por papel (admin U6). A API confere cada rota com os mesmos papéis:
 * suporte e financeiro só entram onde são listados (o padrão das rotas é admin e vendedor).
 */
export const ABAS_DO_PAPEL: Readonly<Record<PapelPlataforma, readonly string[]>> = {
  admin: [
    'inicio',
    'chat',
    'contas',
    'cobranca',
    'vendas',
    'equipe',
    'auditoria',
    'configuracoes',
    'saude',
  ],
  vendedor: ['inicio', 'chat', 'contas', 'cobranca'],
  suporte: ['inicio', 'chat', 'contas', 'saude'],
  financeiro: ['inicio', 'contas', 'cobranca'],
};

/** Papéis que veem todas as contas (o vendedor vê só as dele). */
export function veTodasAsContas(papel: PapelPlataforma): boolean {
  return papel !== 'vendedor';
}

export const entrarAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'E-mail inválido.' })),
  senha: z.string().min(1, { error: 'Informe a senha.' }).max(200),
  /** Código de 6 dígitos do aplicativo autenticador (obrigatório depois de configurar). */
  codigo: z
    .string()
    .transform((c) => c.replace(/\s/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, { error: 'O código tem 6 dígitos.' }))
    .optional(),
});
export type EntrarAdminEntrada = z.infer<typeof entrarAdminSchema>;

export interface UsuarioPlataformaSessao {
  id: string;
  nome: string;
  email: string;
  papel: PapelPlataforma;
}

/** Login em etapas: senha certa sem autenticador → configurar; com autenticador → código. */
export type RespostaEntrarAdmin =
  | { etapa: 'codigo' }
  | { etapa: 'configurar'; otpauth: string; segredo: string }
  | { etapa: 'pronto'; token: string; expiraEm: string; usuario: UsuarioPlataformaSessao };

/** Conta vista pela administração: assinatura e uso; nunca dado de cliente. */
export interface ContaNaPlataforma {
  id: string;
  nome: string;
  plano: PlanoConta;
  licenca: Licenca;
  segmento: Segmento;
  /**
   * Negócios do mesmo dono ("Abrir outro negócio", mesmo e-mail; pedido do dono em 04/12/2026):
   * o id do mais antigo. Igual ao id = conta principal ou sozinha.
   */
  grupoId: string;
  ciclo: Ciclo;
  status: 'teste' | 'ativa' | 'suspensa' | 'cancelada';
  criadaEm: string;
  testeAte: string | null;
  configuradaEm: string | null;
  cobrancaAutomatica: boolean;
  canceladaEm: string | null;
  motivoCancelamento: string | null;
  /** Quem da plataforma vendeu (venda presencial); null = cadastro pelo site. */
  vendedorId: string | null;
  /** O dono já criou a senha. */
  donoAtivou: boolean;
  unidades: number;
  profissionais: number;
  whatsappConectado: boolean;
  /** Contas do Instagram cadastradas (ADR 0026). */
  instagramContas: number;
  fechadas7Dias: number;
  ultimaFechadaEm: string | null;
  ultimoAcessoEm: string | null;
  /** Conta da própria equipe: fora das métricas, do "Precisa de atenção" e da cobrança. */
  interna: boolean;
  /** Cortesia (sem cobrança) até este dia, AAAA-MM-DD. */
  cortesiaAte: string | null;
  /** A cobrança manual começa neste dia, AAAA-MM-DD. */
  cobrarAPartirDe: string | null;
  /** De onde veio o cadastro ("Google Ads · lancamento"); null = direto ou sem dado. */
  origem: string | null;
  /** Quantos dos primeiros passos do tutorial a barbearia já fez (de TOTAL_PASSOS_ATIVACAO). */
  ativacao: number;
  /** Admin F1c: a primeira etapa do funil que falta; null = todas feitas. */
  etapaFunil: EtapaFunil | null;
  /** Admin F4: nota de saúde (0 a 100) e o que tirou pontos; null = cancelada ou sem dado. */
  saude: SaudeConta | null;
}

/** Os passos do tutorial "Primeiros passos" que contam na ativação (admin U2). */
export const TOTAL_PASSOS_ATIVACAO = PASSOS_INICIAIS.length;

/** Uma nota interna da equipe sobre uma conta (admin U3). A barbearia não vê. */
export interface NotaInterna {
  id: string;
  texto: string;
  autor: string | null;
  criadoEm: string;
}

export const notaInternaSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(3, { error: 'Escreva a nota (pelo menos 3 letras).' })
    .max(2000, { error: 'No máximo 2.000 letras.' }),
});
export type NotaInternaEntrada = z.infer<typeof notaInternaSchema>;

// ─── Ações numa conta (sempre com motivo, na auditoria da plataforma) ─────

const motivo = z
  .string()
  .trim()
  .min(5, { error: 'Explique o motivo (pelo menos 5 letras).' })
  .max(300);
const diaISO = z.iso.date({ error: 'Data inválida.' });

export const mudarPlanoContaSchema = z.object({
  plano: z.enum(PLANOS),
  ciclo: z.enum(['mensal', 'anual']),
  motivo,
});
export type MudarPlanoContaEntrada = z.infer<typeof mudarPlanoContaSchema>;

/**
 * Produto e plano de uma vez (pedido do dono em 28/11/2026: um campo "Produto" no lugar de
 * licença + tipo de negócio). O plano precisa existir no produto.
 */
export const mudarProdutoContaSchema = z
  .object({
    produto: z.enum(PRODUTOS, { error: 'Escolha o produto.' }),
    plano: z.enum(PLANOS),
    ciclo: z.enum(['mensal', 'anual']),
    motivo,
  })
  .refine((d) => PLANOS_DA_LICENCA[licencaDoProduto(d.produto).licenca].includes(d.plano), {
    error: 'Esse produto não tem esse plano.',
    path: ['plano'],
  });
export type MudarProdutoContaEntrada = z.infer<typeof mudarProdutoContaSchema>;

/**
 * Adicionais da conta que só a administração muda à mão (pedido do dono em 16/12/2026: na
 * Licença Atendimento não dava para ver nem mudar a Agenda). Agenda: só na Licença Atendimento
 * (cortesia = liberada sem cobrar). Bot que marca sozinho: só onde é vendido à parte.
 */
export const SITUACOES_AGENDA_ADICIONAL = ['nao', 'contratada', 'cortesia'] as const;
export type SituacaoAgendaAdicional = (typeof SITUACOES_AGENDA_ADICIONAL)[number];
export const NOME_SITUACAO_AGENDA: Record<SituacaoAgendaAdicional, string> = {
  nao: 'Sem a Agenda',
  contratada: 'Com a Agenda, cobrada',
  cortesia: 'Com a Agenda, de cortesia (sem cobrar)',
};
export const mudarAdicionaisContaSchema = z
  .object({
    agenda: z.enum(SITUACOES_AGENDA_ADICIONAL).optional(),
    automacoes: z.boolean().optional(),
    motivo,
  })
  .refine((d) => d.agenda !== undefined || d.automacoes !== undefined, {
    error: 'Escolha o que mudar.',
  });
export type MudarAdicionaisContaEntrada = z.infer<typeof mudarAdicionaisContaSchema>;

/** Situação da Agenda adicional pelos dois campos da conta. */
export const situacaoAgendaAdicional = (c: {
  agendaContratada: boolean;
  agendaCortesia: boolean;
}): SituacaoAgendaAdicional =>
  !c.agendaContratada ? 'nao' : c.agendaCortesia ? 'cortesia' : 'contratada';

/** Trocar a licença (e o segmento junto) de uma conta: só a administração (ADR 0015). */
export const mudarLicencaContaSchema = z
  .object({ licenca: z.enum(LICENCAS), segmento: z.enum(SEGMENTOS), motivo })
  .refine((d) => segmentoNaLicenca(d.licenca, d.segmento), {
    error: (i) =>
      `Esse tipo de negócio não combina com a Licença ${NOME_LICENCA[(i.input as { licenca: Licenca }).licenca] ?? ''}.`,
    path: ['segmento'],
  });
export type MudarLicencaContaEntrada = z.infer<typeof mudarLicencaContaSchema>;

/** Estender o teste: o último dia do teste (no máximo LIMITE_TESTE_DIAS a partir de hoje). */
export const mudarTesteContaSchema = z.object({ ate: diaISO, motivo });
export type MudarTesteContaEntrada = z.infer<typeof mudarTesteContaSchema>;

// Bloquear, desbloquear, cancelar, reativar, cortesia e início da cobrança: situacao-conta.ts.

/** Marcar a conta como interna (ou desmarcar), com motivo na auditoria (admin R5). */
export const contaInternaSchema = z.object({
  interna: z.boolean(),
  motivo,
  /** Vale também para os outros negócios do mesmo dono (mesmo e-mail), de uma vez. */
  mesmoDono: z.boolean().default(false),
});
export type ContaInternaEntrada = z.infer<typeof contaInternaSchema>;

/** Trocar o WhatsApp do dono pela administração (pedido do dono em 20/11/2026). */
export const whatsappDonoSchema = z.object({
  email: z.email({ error: 'Escolha o dono.' }),
  telefone: z
    .string()
    .transform((t) => telefoneCanonico(t))
    .pipe(z.string().regex(/^\d{12,13}$/, { error: 'Informe o WhatsApp com DDD.' })),
  motivo,
});
export type WhatsappDonoEntrada = z.infer<typeof whatsappDonoSchema>;

export const FORMAS_PAGAMENTO_MANUAL = [
  'pix',
  'dinheiro',
  'cartao',
  'boleto',
  'transferencia',
] as const;
export const NOME_FORMA_MANUAL: Readonly<Record<(typeof FORMAS_PAGAMENTO_MANUAL)[number], string>> =
  {
    pix: 'Pix',
    dinheiro: 'Dinheiro',
    cartao: 'Cartão na maquininha',
    boleto: 'Boleto',
    transferencia: 'Transferência',
  };

export const registrarPagamentoSchema = z.object({
  /** Centavos. */
  valor: z.number().int().positive({ error: 'Informe o valor.' }),
  forma: z.enum(FORMAS_PAGAMENTO_MANUAL),
  pagoEm: diaISO,
  /** Primeiro dia que o pagamento cobre; o fim sai do ciclo da conta (mês ou ano). */
  periodoInicio: diaISO,
  comprovante: z.string().trim().max(300).nullable().default(null),
});
export type RegistrarPagamentoEntrada = z.infer<typeof registrarPagamentoSchema>;

/** Último dia coberto: um mês (ou um ano) depois do início, menos um dia. */
export function fimDoPeriodo(inicio: string, ciclo: 'mensal' | 'anual'): string {
  const [a, m, d] = inicio.split('-').map(Number) as [number, number, number];
  const meses = ciclo === 'anual' ? 12 : 1;
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDoMes = new Date(
    Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0),
  ).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDoMes));
  alvo.setUTCDate(alvo.getUTCDate() - 1);
  return alvo.toISOString().slice(0, 10);
}

export interface FaturaNaPlataforma {
  plano: PlanoConta;
  ciclo: Ciclo;
  valor: number;
  status: 'aberta' | 'paga' | 'recusada' | 'cancelada';
  origem: 'asaas' | 'manual';
  forma: string | null;
  vencimento: string;
  periodoInicio: string;
  periodoFim: string;
  pagaEm: string | null;
  comprovante: string | null;
}

export interface EventoDaConta {
  acao: string;
  quem: string | null;
  motivo: string | null;
  antes: unknown;
  depois: unknown;
  criadoEm: string;
}

/** Ficha da conta na administração: quem paga, a estrutura e a cobrança (sem cliente). */
export interface FichaContaPlataforma {
  id: string;
  nome: string;
  plano: PlanoConta;
  licenca: Licenca;
  segmento: Segmento;
  ciclo: Ciclo;
  status: ContaNaPlataforma['status'];
  criadaEm: string;
  testeAte: string | null;
  configuradaEm: string | null;
  cobrancaAutomatica: boolean;
  documento: string | null;
  canceladaEm: string | null;
  motivoCancelamento: string | null;
  /** O dono cancelou (ADR 0037): último dia de uso; null = sem cancelamento marcado. */
  cancelaEm: string | null;
  /** Bloqueada: o que era antes (desbloquear volta a isso). */
  statusAnterior: ContaNaPlataforma['status'] | null;
  /** Cortesia (sem cobrança) até este dia. */
  cortesiaAte: string | null;
  /** A cobrança manual começa neste dia. */
  cobrarAPartirDe: string | null;
  /** Conta da própria equipe (testes, demonstração, implantação). */
  interna: boolean;
  /** De onde veio o cadastro ("Google Ads · lancamento", "instagram.com"); null = sem dado. */
  origem: string | null;
  /** Data da tabela de preços contratada (null = a do lançamento). */
  precosDesde: string | null;
  cupom: string | null;
  descontoBp: number;
  donos: { nome: string; email: string; telefone: string | null }[];
  unidades: { nome: string; ativa: boolean }[];
  profissionais: number;
  faturas: FaturaNaPlataforma[];
  historico: EventoDaConta[];
  /** Quantos dos primeiros passos do tutorial a barbearia fez (de TOTAL_PASSOS_ATIVACAO). */
  ativacao: number;
  /** Admin F1: a primeira etapa do funil de ativação que falta; null = todas feitas. */
  etapaFunil: EtapaFunil | null;
  /** Admin F5: até quando o dono liberou o acesso de suporte; null = não liberou. */
  suporteLiberadoAte: string | null;
  /** Assinaturas do clube online que ainda cobram no Asaas (param se a conta for cancelada). */
  clubeOnlineAtivas: number;
  /** Adicionais: a Agenda (só na Licença Atendimento) e o Bot que marca sozinho à parte. */
  adicionais: { agenda: SituacaoAgendaAdicional; automacoes: boolean };
  /** Notas da equipe sobre a conta (a barbearia não vê), das mais novas. */
  notas: NotaInterna[];
}

// ─── Venda presencial ─────────────────────────────────────────────────────

export const venderContaSchema = z.object({
  barbearia: z.string().trim().min(2, { error: 'Informe o nome da barbearia.' }).max(80),
  dono: z.object({
    nome: z.string().trim().min(2, { error: 'Informe o nome do dono.' }).max(80),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'E-mail inválido.' })),
    /** Só dígitos com DDD; vira 55 + número para o link do WhatsApp. */
    telefone: z
      .string()
      .transform((t) => t.replace(/\D/g, ''))
      .transform((d) => (d.length === 10 || d.length === 11 ? `55${d}` : d))
      .pipe(z.string().regex(/^\d{12,13}$/, { error: 'Informe o WhatsApp com DDD.' }))
      .nullable()
      .default(null),
  }),
  plano: z.enum(PLANOS),
  ciclo: z.enum(['mensal', 'anual']),
  /** Licença vendida (ADR 0015) e o tipo de negócio dentro dela. */
  licenca: z.enum(LICENCAS).default('barbearia'),
  segmento: z.enum(SEGMENTOS).nullish(),
  /** Dias de uso antes de pagar (0 = paga hoje; o vendedor registra o pagamento em seguida). */
  diasTeste: z.number().int().min(0).max(60).default(14),
  /** Cupom de desconto (opcional). */
  cupom: z.string().trim().max(30).optional(),
  /** CPF ou CNPJ de quem paga (opcional na venda; o Asaas pede antes da cobrança automática). */
  documento: z
    .string()
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || documentoValido(v), { error: 'CPF ou CNPJ inválido.' })
    .transform((v) => v || null)
    .nullable()
    .optional(),
});
export type VenderContaEntrada = z.infer<typeof venderContaSchema>;

export interface VendaCriada {
  contaId: string;
  linkConvite: string;
  /** Mensagem pronta para o vendedor mandar do próprio WhatsApp (quando há telefone). */
  linkWhatsapp: string | null;
  expiraEm: string;
}

export interface VendasDoVendedor {
  vendedorId: string;
  nome: string;
  criadas: number;
  /** O dono criou a senha. */
  ativadas: number;
  /** Com ao menos uma fatura paga. */
  pagas: number;
}

/** Contas vendidas por vendedor: criadas, ativadas pelo dono e pagas (ordem: mais pagas). */
export function vendasPorVendedor(d: {
  vendedores: readonly { id: string; nome: string }[];
  contas: readonly { id: string; vendedorId: string | null; donoAtivou: boolean }[];
  contasPagas: ReadonlySet<string>;
}): VendasDoVendedor[] {
  return d.vendedores
    .map((v) => {
      const dele = d.contas.filter((c) => c.vendedorId === v.id);
      return {
        vendedorId: v.id,
        nome: v.nome,
        criadas: dele.length,
        ativadas: dele.filter((c) => c.donoAtivou).length,
        pagas: dele.filter((c) => d.contasPagas.has(c.id)).length,
      };
    })
    .sort((a, b) => b.pagas - a.pagas || b.criadas - a.criadas || a.nome.localeCompare(b.nome));
}
