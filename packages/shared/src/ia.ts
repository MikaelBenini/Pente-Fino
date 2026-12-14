// IA opcional do bot (Fase 4, ADR 0020; decisões do dono em 01/12/2026): desligada por padrão, o
// menu continua sendo o caminho principal. Liga em dois momentos: quando o bot não entende (no
// lugar de chamar a equipe) e quando o cliente pede para conversar com o assistente. Quem paga:
// a chave própria da barbearia (paga direto ao provedor) ou os créditos comprados de nós. Regras
// puras; o banco mede e o worker chama o provedor.
import { z } from 'zod';

export const MODOS_IA = ['desligada', 'chave_propria', 'creditos'] as const;
export type ModoIa = (typeof MODOS_IA)[number];

export const NOME_MODO_IA: Readonly<Record<ModoIa, string>> = {
  desligada: 'Desligada',
  chave_propria: 'Chave própria (você paga direto à Anthropic)',
  creditos: 'Créditos do Pente Fino',
};

/** O modelo do bot: barato e rápido para respostas curtas (escolha do dono em 01/12/2026). */
export const MODELO_IA_BOT = 'claude-haiku-5-5';

/**
 * Preço por milhão de tokens, em dólar, da tabela do provedor quando foi implementado
 * (01/12/2026). O custo de cada conversa sai daqui; revisar quando o provedor mudar o preço.
 */
export const PRECO_IA_USD_POR_MTOK: Readonly<
  Record<string, { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number }>
> = {
  'claude-haiku-5-5': { entrada: 0.1, saida: 0.5, cacheLeitura: 0.01, cacheEscrita: 0.125 },
};

/** Cotação usada para converter o custo em reais quando a administração não definiu outra. */
export const COTACAO_DOLAR_PADRAO = 5.5;

/**
 * Quando o assistente responde (painel simples, pedido do dono em 01/12/2026): só no "não entendi"
 * (mais barato), também quando o cliente pede (ASSISTENTE) ou sempre (no lugar do menu; gasta mais).
 */
export const QUANDO_IA = ['nao_entender', 'nao_entender_ou_pedido', 'sempre'] as const;
export type QuandoIa = (typeof QUANDO_IA)[number];

/** Em que horário: a qualquer hora, só com o negócio fechado ou só aberto (funcionamento da unidade). */
export const HORARIO_IA = ['qualquer', 'fechado', 'aberto'] as const;
export type HorarioIa = (typeof HORARIO_IA)[number];

/** Tamanho máximo do recado do dono para o assistente. */
export const RECADO_IA_MAXIMO = 600;

/** Até quantas perguntas frequentes a ficha do negócio guarda. */
export const PERGUNTAS_FICHA_IA_MAXIMO = 10;
/** Mínimo do "o que o negócio faz" para o assistente poder ser ligado. */
export const SOBRE_FICHA_IA_MINIMO = 20;

const textoFicha = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `No máximo ${max} letras.` })
    .default('');

/**
 * Ficha do negócio (pedido do dono em 06/12/2026): o que o assistente precisa saber para não
 * frustrar o cliente. Preenchida antes de ligar; vai no prompt, abaixo das regras fixas.
 */
/** Jeitos de falar do assistente (07/12/2026: além de descontraído e formal, objetivo e acolhedor). */
export const TONS_IA = ['descontraido', 'formal', 'objetivo', 'acolhedor'] as const;
export type TomIa = (typeof TONS_IA)[number];
export const NOME_ASSISTENTE_MAXIMO = 30;

export const fichaIaSchema = z.object({
  /** Nome com que o assistente se apresenta ("Bia"); vazio = "o assistente automático". */
  nome: textoFicha(NOME_ASSISTENTE_MAXIMO),
  /** O que o negócio faz, em uma ou duas frases. */
  sobre: textoFicha(400),
  tom: z.enum(TONS_IA).default('descontraido'),
  perguntas: z
    .array(
      z.object({
        pergunta: z.string().trim().min(3, { error: 'Escreva a pergunta.' }).max(150),
        resposta: z.string().trim().min(2, { error: 'Escreva a resposta.' }).max(400),
      }),
    )
    .max(PERGUNTAS_FICHA_IA_MAXIMO, { error: `No máximo ${PERGUNTAS_FICHA_IA_MAXIMO} perguntas.` })
    .default([]),
  /** Atraso, cancelamento, pagamento, sinal. */
  regras: textoFicha(600),
  /** O que o assistente nunca deve prometer ou fazer. */
  naoFazer: textoFicha(400),
});
export type FichaIa = z.infer<typeof fichaIaSchema>;

/** A ficha tem o mínimo para ligar o assistente? Devolve o que falta, ou null. */
export function faltaNaFichaIa(f: FichaIa): string | null {
  if (f.sobre.trim().length < SOBRE_FICHA_IA_MINIMO)
    return 'Conte em uma ou duas frases o que o negócio faz antes de ligar o assistente.';
  return null;
}

export const configIaSchema = z.object({
  modo: z.enum(MODOS_IA).default('desligada'),
  quando: z.enum(QUANDO_IA).default('nao_entender_ou_pedido'),
  horario: z.enum(HORARIO_IA).default('qualquer'),
  /**
   * Recado do dono para o assistente seguir ("sempre ofereça o combo", "não atendemos criança"). Vale
   * abaixo das regras fixas: nunca libera dados de outros clientes nem mudar horário sem confirmar.
   */
  recado: z
    .string()
    .trim()
    .max(RECADO_IA_MAXIMO, { error: `No máximo ${RECADO_IA_MAXIMO} letras.` })
    .default(''),
  ficha: fichaIaSchema.default(fichaIaSchema.parse({})),
  /** Teto de gasto no mês, em centavos (chave própria e créditos); ao chegar, volta ao menu. */
  limiteMensalCentavos: z
    .number()
    .int()
    .min(500, { error: 'O limite mínimo é R$ 5,00.' })
    .max(500_000)
    .default(5_000),
  /**
   * Assistente do painel (IA5): dono e gestor perguntam sobre os próprios números. Desligado por
   * padrão; usa a mesma chave ou os mesmos créditos e entra no mesmo limite do mês.
   */
  painel: z.boolean().default(false),
  /**
   * O dono declara que ele mesmo avisa os clientes, na conversa, que o atendimento usa IA (pedido
   * de 14/12/2026): o assistente não manda o próprio aviso. Perguntado, sempre diz que é uma IA.
   */
  avisoPorConta: z.boolean().default(false),
});
export type ConfigIa = z.infer<typeof configIaSchema>;

export const CONFIG_IA_PADRAO: ConfigIa = configIaSchema.parse({});

/** Lê a configuração gravada na conta (JSON); inválida ou ausente, a padrão (desligada). */
export function lerConfigIa(valor: unknown): ConfigIa {
  const bruto = (valor ?? {}) as Record<string, unknown>;
  // Gravado antes do painel simples (duas caixinhas): vira a opção de "quando" equivalente.
  const antigo =
    bruto.quando === undefined && typeof bruto.quandoNaoEntender === 'boolean'
      ? {
          quando:
            bruto.quandoNaoEntender && bruto.quandoClientePedir === false
              ? 'nao_entender'
              : 'nao_entender_ou_pedido',
        }
      : {};
  const r = configIaSchema.safeParse({ ...bruto, ...antigo });
  return r.success ? r.data : CONFIG_IA_PADRAO;
}

/** Em que momentos a IA entra agora, pela configuração e pelo funcionamento da unidade. */
export function iaNoMomento(
  c: ConfigIa,
  dentroDoHorario: boolean,
): { naoEntender: boolean; pedido: boolean; sempre: boolean } | null {
  if (c.modo === 'desligada') return null;
  if (c.horario === 'fechado' && dentroDoHorario) return null;
  if (c.horario === 'aberto' && !dentroDoHorario) return null;
  return {
    naoEntender: true,
    pedido: c.quando !== 'nao_entender',
    sempre: c.quando === 'sempre',
  };
}

/** Parte das mensagens que chega à IA em cada escolha (estimativa conservadora, IA3). */
export const FRACAO_PARA_IA: Readonly<Record<QuandoIa, number>> = {
  nao_entender: 0.1,
  nao_entender_ou_pedido: 0.25,
  sempre: 0.9,
};

/** A configuração em uma frase, para o topo do painel. */
export function resumoDaConfigIa(c: ConfigIa, limiteTexto: string): string {
  if (c.modo === 'desligada') return 'O assistente está desligado: o bot responde só com o menu.';
  const quando = {
    nao_entender: 'quando o bot não entender a mensagem',
    nao_entender_ou_pedido: 'quando o bot não entender ou o cliente pedir',
    sempre: 'todas as conversas, no lugar do menu',
  }[c.quando];
  const horario = {
    qualquer: 'a qualquer hora',
    fechado: 'só fora do horário de funcionamento',
    aberto: 'só no horário de funcionamento',
  }[c.horario];
  return `O assistente vai responder ${quando}, ${horario}, gastando no máximo ${limiteTexto} por mês.`;
}

/** Entrada da tela: a configuração e, só quando muda, a chave (nunca devolvida depois). */
export const chaveAnthropicSchema = z
  .string()
  .trim()
  .regex(/^sk-ant-[A-Za-z0-9_-]{20,}$/, {
    error: 'Cole a chave da Anthropic (começa com sk-ant-).',
  });

export const salvarConfigIaSchema = configIaSchema
  .extend({ chave: chaveAnthropicSchema.optional() })
  // Ligar exige a ficha do negócio: sem ela, a IA não sabe o que atende e frustra o cliente.
  .superRefine((c, ctx) => {
    const falta = c.modo === 'desligada' ? null : faltaNaFichaIa(c.ficha);
    if (falta) ctx.addIssue({ code: 'custom', path: ['ficha', 'sobre'], message: falta });
  });

// ─── Chave dos créditos (administração) ───────────────────────────────────

/** A chave da plataforma para os créditos, guardada cifrada na administração (com PLATAFORMA_CHAVE). */
export const iaCreditosGuardadaSchema = z.object({
  chaveCifrada: z.string().min(1),
  /** Os 4 últimos caracteres, para reconhecer na tela. */
  final: z.string(),
});
export type IaCreditosGuardada = z.infer<typeof iaCreditosGuardadaSchema>;

/** O que a administração vê: de onde vem a chave dos créditos (nunca a chave). */
export interface IaCreditosNaTela {
  origem: 'administracao' | 'servidor' | 'nenhuma';
  final: string | null;
}

/** Testar uma chave colada (antes de salvar) ou, sem chave, a que está valendo. */
export const testarChaveIaSchema = z.object({ chave: chaveAnthropicSchema.optional() });
export const salvarChaveIaSchema = z.object({ chave: chaveAnthropicSchema });

export interface ResultadoTesteIa {
  ok: boolean;
  mensagem: string;
  /** O que o modelo respondeu ao teste (quando respondeu). */
  resposta: string | null;
  ms: number;
}

export const finalDaChave = (chave: string) => chave.slice(-4);
export type SalvarConfigIa = z.infer<typeof salvarConfigIaSchema>;

export interface UsoTokens {
  entrada: number;
  saida: number;
  cacheLeitura: number;
  cacheEscrita: number;
}

/**
 * Custo de uma chamada em milésimos de centavo (inteiro: dinheiro nunca em float no banco). Um
 * milésimo de centavo é R$ 0,00001.
 */
export function custoEmMilesimos(
  uso: UsoTokens,
  modelo: string = MODELO_IA_BOT,
  cotacao = COTACAO_DOLAR_PADRAO,
): number {
  const p = PRECO_IA_USD_POR_MTOK[modelo] ?? PRECO_IA_USD_POR_MTOK[MODELO_IA_BOT]!;
  const usd =
    (uso.entrada * p.entrada +
      uso.saida * p.saida +
      uso.cacheLeitura * p.cacheLeitura +
      uso.cacheEscrita * p.cacheEscrita) /
    1_000_000;
  // usd × cotação = reais; × 100 = centavos; × 1000 = milésimos de centavo.
  // Arredonda o ruído do float (55000,000000001) antes de subir para o milésimo inteiro.
  return Math.ceil(Math.round(usd * cotacao * 100_000 * 1e6) / 1e6);
}

/** Milésimos de centavo → centavos (arredonda para cima: o cliente nunca vê gasto a menos). */
export const milesimosParaCentavos = (m: number) => Math.ceil(m / 1000);

/** Faixa de alerta do gasto no mês: 50, 80 ou 100% do limite (null abaixo de 50%). */
export function faixaDeAlertaIa(
  gastoCentavos: number,
  limiteCentavos: number,
): 50 | 80 | 100 | null {
  if (limiteCentavos <= 0) return null;
  const p = (gastoCentavos / limiteCentavos) * 100;
  return p >= 100 ? 100 : p >= 80 ? 80 : p >= 50 ? 50 : null;
}

/** Tokens médios de uma resposta do bot com IA (prompt com o catálogo + histórico curto). */
export const TOKENS_MEDIOS_POR_RESPOSTA_IA: UsoTokens = {
  entrada: 1_500,
  saida: 150,
  cacheLeitura: 2_500,
  cacheEscrita: 0,
};

/**
 * Estimativa de gasto no mês antes de ligar (IA3): as mensagens que o bot recebeu nos últimos 30
 * dias × a parte que chegaria à IA × o custo médio de uma resposta. Em centavos.
 */
export function estimativaMensalIa(d: {
  mensagensMes: number;
  /** Parte das mensagens que vai para a IA (0 a 1): só o "não entendi" é pouco; conversa, mais. */
  fracaoParaIa: number;
  cotacao?: number;
}): number {
  const respostas = Math.round(d.mensagensMes * Math.min(1, Math.max(0, d.fracaoParaIa)));
  return milesimosParaCentavos(
    respostas * custoEmMilesimos(TOKENS_MEDIOS_POR_RESPOSTA_IA, MODELO_IA_BOT, d.cotacao),
  );
}

/**
 * Quantas respostas médias um pacote de créditos rende (com a margem e sem o saldo mínimo, que
 * fica parado), arredondado para baixo na dezena. Só para a tela: o gasto real varia.
 */
export function respostasNoPacoteIa(valorCentavos: number, cotacao?: number): number {
  const porResposta = cobradoEmMilesimos(
    custoEmMilesimos(TOKENS_MEDIOS_POR_RESPOSTA_IA, MODELO_IA_BOT, cotacao),
    'creditos',
  );
  const uteis = Math.max(0, valorCentavos * 1000 - SALDO_MINIMO_IA_MILESIMOS);
  return Math.floor(uteis / porResposta / 10) * 10;
}

/** O cliente pediu para conversar com o assistente (palavras exatas, já normalizadas). */
export const PALAVRAS_ASSISTENTE_IA = [
  'assistente',
  'falar com o assistente',
  'falar com assistente',
  'conversar',
  'ia',
] as const;

/**
 * Linha que o menu ganha quando a IA responde ao que o menu não entende. Pedido do dono em
 * 07/12/2026: o cliente não precisa digitar ASSISTENTE; basta escrever (a palavra continua valendo).
 */
export const TEXTO_OFERTA_ASSISTENTE =
  'Se preferir, escreva sua dúvida do seu jeito, que o nosso assistente automático responde.';

/** Aviso na primeira resposta da IA (LGPD: o cliente sabe que é uma IA). */
export const MODELO_AVISO_IA =
  '🤖 Aqui é {assistente}. Para voltar ao menu, mande MENU; para falar com a equipe, ATENDENTE.';

/** {assistente}: o nome que o dono deu, sempre dizendo que é uma IA. */
export function apresentacaoDaIa(nome?: string | null): string {
  const n = nome?.trim();
  return n ? `${n}, o atendimento automático (IA)` : 'o assistente automático (IA)';
}

/** O aviso da primeira resposta: o texto do dono (Bot → Mensagens prontas) ou o de fábrica. */
export function textoAvisoIa(nome?: string | null, modelo: string = MODELO_AVISO_IA): string {
  return (modelo.trim() || MODELO_AVISO_IA).replaceAll('{assistente}', apresentacaoDaIa(nome));
}

export const TEXTO_AVISO_IA = textoAvisoIa();

/** A IA não pôde responder (limite do mês, sem saldo, chave apagada): o menu de sempre. */
export const TEXTO_IA_INDISPONIVEL =
  'O assistente não está disponível agora. Mande MENU para ver as opções ou ATENDENTE para falar com a equipe.';

/**
 * O provedor falhou no meio da conversa (07/12/2026): o aviso de indisponível, repetido, era
 * barrado pela proteção do número e o cliente ficava sem resposta. Agora a equipe é chamada.
 */
export const TEXTO_IA_FALHOU =
  'Não consegui responder agora. Já chamei a equipe, que responde por aqui.';

/** Quantas idas e voltas de ferramenta uma resposta pode ter (ver horários, marcar...). */
export const PASSOS_MAXIMOS_IA = 6;
/** Mensagens do histórico que vão para a IA (as mais recentes, das últimas 24 h). */
export const HISTORICO_IA = 16;

/** O que a tela Configurações → Assistente com IA mostra. */
export interface SituacaoIa {
  config: ConfigIa;
  temChave: boolean;
  gastoMesCentavos: number;
  saldoCentavos: number;
  /** Mensagens que o bot recebeu nos últimos 30 dias (base da estimativa). */
  mensagensMes: number;
  /** Estimativa do gasto no mês (centavos) para cada escolha de "quando". */
  estimativa: Record<QuandoIa, number>;
}

// ─── Créditos (Fase 4, modo "creditos") ─────────────────────────────────────

/**
 * Margem sobre o custo do provedor nos créditos (padrão a confirmar com o dono): uma resposta que nos
 * custa R$ 0,01 desconta R$ 0,015 dos créditos. Na chave própria não há margem (a barbearia paga
 * direto ao provedor).
 */
export const MARGEM_CREDITOS_IA = 0.5;

/**
 * Saldo mínimo para o assistente responder nos créditos (pedido do dono em 06/12/2026): o saldo é
 * conferido antes e descontado depois, e uma resposta (ou duas ao mesmo tempo) podia passar do que
 * sobrou, gastando a chave da plataforma sem cobrar. Com R$ 0,50, uma resposta grande cabe. Em
 * milésimos de centavo.
 */
export const SALDO_MINIMO_IA_MILESIMOS = 50 * 1000;

/**
 * Pacotes de créditos à venda, em centavos. O de R$ 5 (pedido do dono em 06/12/2026) é para
 * experimentar o assistente; é também o valor mínimo de uma cobrança no Asaas.
 */
export const PACOTES_CREDITOS_IA = [500, 2_000, 5_000, 10_000] as const;

export const comprarCreditosIaSchema = z.object({
  valorCentavos: z
    .number()
    .int()
    .refine((v) => (PACOTES_CREDITOS_IA as readonly number[]).includes(v), {
      error: 'Escolha um dos pacotes de créditos.',
    }),
});

/** O que a resposta conta para o cliente: o custo, ou o custo com a margem nos créditos. */
export function cobradoEmMilesimos(custoMilesimos: number, modo: 'chave_propria' | 'creditos') {
  return modo === 'creditos'
    ? Math.ceil(custoMilesimos * (1 + MARGEM_CREDITOS_IA))
    : custoMilesimos;
}

/** Referência da cobrança de créditos no Asaas (o webhook reconhece pelo começo). */
export const PREFIXO_COBRANCA_CREDITOS_IA = 'credito_ia:';
