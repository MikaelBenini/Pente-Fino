import { z } from 'zod';
import { dataLocal } from './datas.js';
import {
  automacoesIncluidasNaLicenca,
  NOME_LICENCA,
  PLANOS_DA_LICENCA,
  PRECO_AGENDA_ATENDIMENTO,
  PRECO_NUMERO_EXTRA_ATENDIMENTO,
  PRECOS_LICENCA,
  PROFISSIONAIS_POR_NUMERO_ATENDIMENTO,
  type Licenca,
} from './licencas.js';
import { PRECO_INSTAGRAM } from './instagram.js';
import { PRECO_NUMERO_ADICIONAL } from './numeros-whatsapp.js';

// Limites dos planos (CLAUDE.md e docs/, seção 7). A API aplica; a tela explica.

// Agenda (pedido do dono em 13/11): o plano de entrada, só a agenda, o link, o site e os avisos
// pelo WhatsApp; comanda, caixa, financeiro, comissões, resultados e clube ficam nos de cima.
export const PLANOS = ['agenda', 'basico', 'pro', 'premium'] as const;
export type PlanoConta = (typeof PLANOS)[number];

export interface LimitesPlano {
  unidades: number;
  profissionais: number;
}

export const LIMITES_PLANO: Readonly<Record<PlanoConta, LimitesPlano>> = {
  agenda: { unidades: 1, profissionais: 2 },
  basico: { unidades: 1, profissionais: 3 },
  pro: { unidades: 1, profissionais: 10 },
  premium: { unidades: Number.POSITIVE_INFINITY, profissionais: Number.POSITIVE_INFINITY },
};

export const NOME_PLANO: Readonly<Record<PlanoConta, string>> = {
  agenda: 'Agenda',
  basico: 'Básico',
  pro: 'Pro',
  premium: 'Premium',
};
/**
 * Nome do plano para quem usa (pedido do dono em 06/12/2026: a Assinatura da licença Bot de
 * WhatsApp mostrava "Agenda", o nome interno do plano único dessa licença).
 */
export function nomeDoPlano(plano: PlanoConta, licenca: Licenca): string {
  return licenca === 'atendimento' ? 'Bot de WhatsApp' : NOME_PLANO[plano];
}

/**
 * O que o plano comporta, numa linha, pela licença (pedido do dono em 07/12/2026: o cadastro do
 * Bot de WhatsApp mostrava "Agenda · 1 unidade, até 2 profissionais", os limites do plano Agenda
 * das outras licenças).
 */
export function textoLimitesDoPlano(
  plano: PlanoConta,
  licenca: Licenca = 'barbearia',
  tabela: TabelaPrecosPlanos = TABELA_ATUAL,
): string {
  if (licenca === 'atendimento')
    return `1 número de WhatsApp, até ${PROFISSIONAIS_POR_NUMERO_ATENDIMENTO} profissionais (outro número por mais R$ ${(tabela.bot.numeroExtra.mensal / 100).toFixed(2).replace('.', ',')}/mês)`;
  if (plano === 'premium') return 'Várias unidades · profissionais ilimitados';
  const l = LIMITES_PLANO[plano];
  return `${l.unidades} unidade, até ${l.profissionais} profissionais`;
}

/**
 * Limites da conta pela licença e pelo plano. Na Licença Atendimento cada número de WhatsApp
 * (unidade) é pago à parte e traz até 3 profissionais na agenda.
 */
export function limitesDaConta(
  plano: PlanoConta,
  licenca: Licenca = 'barbearia',
  unidades = 1,
): LimitesPlano {
  if (licenca === 'atendimento')
    return {
      unidades: Number.POSITIVE_INFINITY,
      profissionais: PROFISSIONAIS_POR_NUMERO_ATENDIMENTO * Math.max(1, unidades),
    };
  return LIMITES_PLANO[plano];
}

/** Mensagem quando o limite foi alcançado, ou null se ainda cabe. */
export function verificarLimite(
  plano: PlanoConta,
  recurso: keyof LimitesPlano,
  emUso: number,
  licenca: Licenca = 'barbearia',
  unidades = 1,
): string | null {
  const limite = limitesDaConta(plano, licenca, unidades)[recurso];
  if (emUso < limite) return null;
  if (licenca === 'atendimento')
    return `O Bot de WhatsApp traz ${PROFISSIONAIS_POR_NUMERO_ATENDIMENTO} profissionais por número de WhatsApp. Para mais, fale com o suporte para adicionar um número ou passar para o sistema completo do seu negócio.`;
  const nome =
    recurso === 'unidades' ? (limite === 1 ? 'unidade' : 'unidades') : 'profissionais ativos';
  return `O plano ${nomeDoPlano(plano, licenca)} permite ${limite} ${nome}. ${conviteDoLimite(plano, recurso)}`;
}

/**
 * Revenda conforme a necessidade (Plano Agenda): o convite aponta o plano que resolve, com o que
 * ele traz a mais, em vez de um "mude para um plano maior" genérico.
 */
export function conviteDoLimite(plano: PlanoConta, recurso: keyof LimitesPlano): string {
  if (recurso === 'unidades')
    return 'Para a segunda unidade, o plano é o Premium, com o painel da rede e o preço por unidade.';
  const proximo = PLANOS.find(
    (p) => LIMITES_PLANO[p].profissionais > LIMITES_PLANO[plano].profissionais,
  );
  if (!proximo) return 'Para adicionar mais, fale com o suporte.';
  const cabem = Number.isFinite(LIMITES_PLANO[proximo].profissionais)
    ? `cabem até ${LIMITES_PLANO[proximo].profissionais} profissionais`
    : 'os profissionais são ilimitados';
  const extra =
    proximo === 'basico'
      ? ', e você passa a ver quanto sobra: comanda, caixa e comissões'
      : proximo === 'pro'
        ? ', com metas, clube e o ranking da equipe'
        : ', com várias unidades e o lucro de cada uma';
  return `No ${NOME_PLANO[proximo]} ${cabem}${extra}.`;
}

// ─── Venda dos planos (docs/documentacao-do-produto.md, seção 7) ──────────

export const CICLOS = ['mensal', 'anual'] as const;
export type Ciclo = (typeof CICLOS)[number];

/** Data da versão dos termos e da política (mudou o texto, muda a data; o cadastro grava). */
export const VERSAO_TERMOS = '2026-12-14';

/** Dias de teste grátis, sem cartão. */
export const DIAS_TESTE = 14;
/**
 * Dias de calendário (São Paulo) entre hoje e o fim do teste: 0 = termina hoje,
 * negativo = já terminou.
 */
export function diasRestantesTeste(testeAte: Date, agora: Date): number {
  const dia = (d: Date) => Date.parse(`${dataLocal(d)}T00:00:00Z`);
  return Math.round((dia(testeAte) - dia(agora)) / 86_400_000);
}

/**
 * Oferta de lançamento: 30% em toda mensalidade, enquanto a assinatura estiver ativa, para quem
 * assinar até a data. Sem limite de vagas (decisão do dono em 2026-11-11, admin R1: o site e os
 * anúncios prometem só a data). Se um dia o cupom ganhar vagas na administração, o contador só
 * aparece quando sobra pouco (um contador cheio passa a ideia de que ninguém assinou).
 */
export const OFERTA_LANCAMENTO = {
  codigo: 'LANCAMENTO',
  descontoBp: 3000,
  ate: '2027-01-31',
  vagas: null,
  mostrarVagasAte: 5,
} as const;

/** A oferta de lançamento vale neste dia (AAAA-MM-DD em São Paulo)? Até o fim do último dia. */
export const ofertaVigente = (hoje: string) => hoje <= OFERTA_LANCAMENTO.ate;

/** "Últimas 3 vagas" quando sobra pouco; null quando ainda há bastante (ou sem limite). */
export function textoVagasOferta(restantes: number | null): string | null {
  if (restantes === null || restantes <= 0 || restantes > OFERTA_LANCAMENTO.mostrarVagasAte)
    return null;
  return restantes === 1 ? 'Última vaga' : `Últimas ${restantes} vagas`;
}

export interface PrecoPlano {
  /** Centavos por mês no plano mensal. */
  mensal: number;
  /** Centavos por mês no plano anual (cobrado de uma vez). */
  anualPorMes: number;
}

export const PRECOS_PLANO: Readonly<Record<PlanoConta, PrecoPlano>> = {
  // Anual: R$ 99 por ano (R$ 8,25 por mês).
  agenda: { mensal: 1000, anualPorMes: 825 },
  basico: { mensal: 7990, anualPorMes: 6690 },
  pro: { mensal: 14990, anualPorMes: 12490 },
  premium: { mensal: 24990, anualPorMes: 20790 },
};

/** Unidade além da primeira, só no Premium. */
export const PRECO_UNIDADE_EXTRA: PrecoPlano = { mensal: 9990, anualPorMes: 8290 };

/** O nome que o cliente vê para as Automações contratadas à parte (decisão do dono em 14/12/2026). */
export const NOME_ADICIONAL_BOT = 'Bot que marca sozinho';

/**
 * Automações (decisão do dono em 14/11): no Agenda e no Básico são contratadas à parte. Este é o
 * preço do lançamento; o de hoje está na tabela vigente (R$ 30 desde 15/12/2026, ADR 0036); do Pro em diante já vêm incluídas. Trazem o bot que responde e marca pela
 * conversa, a lista de espera, a pesquisa depois do atendimento, o retorno de quem sumiu e o
 * aniversário. Assim ninguém perde nada ao subir de plano.
 */
export const PRECO_AUTOMACOES: PrecoPlano = { mensal: 1000, anualPorMes: 825 };
export const PLANOS_COM_AUTOMACOES_A_PARTE: readonly PlanoConta[] = ['agenda', 'basico'];
export const automacoesAParte = (plano: PlanoConta) =>
  PLANOS_COM_AUTOMACOES_A_PARTE.includes(plano);

/**
 * Contratar as Automações agora (ADR 0015, aprovado em 27/11/2026): no Agenda deixaram de ser
 * vendidas (quem quer só o bot assina a Licença Atendimento); quem já tem continua com elas. No
 * Básico seguem à parte; do Pro em diante já vêm no plano.
 */
export const podeContratarAutomacoes = (plano: PlanoConta, jaTem = false) =>
  plano === 'agenda' ? jaTem : automacoesAParte(plano);

/**
 * Cupom no Agenda (decisão do dono em 13/11): só vale com as Automações juntas. No Agenda
 * sozinho (R$ 10), 10% a 30% de desconto deixaria o plano barato demais.
 */
export function descontoQueVale(plano: PlanoConta, automacoes: boolean, descontoBp = 0): number {
  return plano === 'agenda' && !automacoes ? 0 : descontoBp;
}

// ─── Tabelas de preço com vigência (Etapa 15.1) ───────────────────────────

/** Licenças com tabela própria; Barbearia e Beleza usam `planos`. */
export const LICENCAS_COM_TABELA = ['estetica', 'tatuagem'] as const;

/**
 * Uma tabela de preços que vale a partir de uma data (a administração cadastra novas). Tudo o que
 * se vende está aqui (pedido do dono em 14/12/2026: o bot, a estética e a tatuagem ficavam fixos no
 * código, e mudar o preço mexeria também em quem já assinou).
 */
export interface TabelaPrecosPlanos {
  desde: string;
  /** Bot de WhatsApp (Licença Atendimento): o número, cada número a mais e a Agenda adicional. */
  bot: { numero: PrecoPlano; numeroExtra: PrecoPlano; agenda: PrecoPlano };
  estetica: Record<PlanoConta, PrecoPlano>;
  tatuagem: Record<PlanoConta, PrecoPlano>;
  /** Por conta do Instagram conectada (incluído no Pro e no Premium). */
  instagram: PrecoPlano;
  /** Por número de WhatsApp a mais na mesma unidade (ADR 0042; no Bot, vale `bot.numeroExtra`). */
  numeroAdicional: PrecoPlano;
  planos: Record<PlanoConta, PrecoPlano>;
  unidadeExtra: PrecoPlano;
  automacoes: PrecoPlano;
}

/** A tabela do lançamento: vale para quem assinou antes de qualquer outra. */
export const TABELA_PADRAO: TabelaPrecosPlanos = {
  desde: '2026-01-01',
  planos: { ...PRECOS_PLANO },
  unidadeExtra: { ...PRECO_UNIDADE_EXTRA },
  automacoes: { ...PRECO_AUTOMACOES },
  bot: {
    numero: PRECOS_LICENCA.atendimento.agenda!,
    numeroExtra: PRECO_NUMERO_EXTRA_ATENDIMENTO,
    agenda: PRECO_AGENDA_ATENDIMENTO,
  },
  estetica: PRECOS_LICENCA.estetica as Record<PlanoConta, PrecoPlano>,
  tatuagem: PRECOS_LICENCA.tatuagem as Record<PlanoConta, PrecoPlano>,
  instagram: PRECO_INSTAGRAM,
  numeroAdicional: PRECO_NUMERO_ADICIONAL,
};

/**
 * Bot de WhatsApp a R$ 79,99 e o bot à parte no Básico a R$ 30,00 (decisões do dono em 14/12/2026,
 * ADR 0035 e 0036). Quem já assinou continua com o preço que contratou. O anual guarda a proporção
 * dos outros planos (R$ 66,90 e R$ 24,90 por mês).
 */
export const TABELA_ATUAL: TabelaPrecosPlanos = {
  ...TABELA_PADRAO,
  desde: '2026-12-15',
  bot: { ...TABELA_PADRAO.bot, numero: { mensal: 7999, anualPorMes: 6690 } },
  automacoes: { mensal: 3000, anualPorMes: 2490 },
};

const precoPlanoSchema = z
  .object({
    mensal: z.number().int().min(100, { error: 'O preço mínimo é R$ 1,00.' }),
    anualPorMes: z.number().int().min(100, { error: 'O preço mínimo é R$ 1,00.' }),
  })
  // O anual é por mês e nunca sai mais caro que o mensal (reteste do admin de 07/12/2026).
  .refine((p) => p.anualPorMes <= p.mensal, {
    error: 'O anual por mês não pode passar do mensal.',
    path: ['anualPorMes'],
  });
const tabelaDaLicencaSchema = z.object({
  agenda: precoPlanoSchema,
  basico: precoPlanoSchema,
  pro: precoPlanoSchema,
  premium: precoPlanoSchema,
});
export const tabelaPrecosPlanosSchema = z.object({
  desde: z.iso.date({ error: 'Data inválida.' }),
  planos: z.object({
    // Tabelas gravadas antes do Agenda não têm o plano: vale o preço de lançamento dele.
    agenda: precoPlanoSchema.default(PRECOS_PLANO.agenda),
    basico: precoPlanoSchema,
    pro: precoPlanoSchema,
    premium: precoPlanoSchema,
  }),
  unidadeExtra: precoPlanoSchema,
  automacoes: precoPlanoSchema.default(PRECO_AUTOMACOES),
  // Tabelas gravadas antes de 14/12/2026 não têm o resto: valem os preços de fábrica.
  bot: z
    .object({ numero: precoPlanoSchema, numeroExtra: precoPlanoSchema, agenda: precoPlanoSchema })
    .default(() => TABELA_ATUAL.bot),
  estetica: tabelaDaLicencaSchema.default(() => TABELA_ATUAL.estetica),
  tatuagem: tabelaDaLicencaSchema.default(() => TABELA_ATUAL.tatuagem),
  instagram: precoPlanoSchema.default(() => TABELA_ATUAL.instagram),
  numeroAdicional: precoPlanoSchema.default(() => TABELA_ATUAL.numeroAdicional),
});

/** As tabelas que a administração cadastrou (sem as que vêm com o sistema). */
export function tabelasCadastradas(json: unknown): TabelaPrecosPlanos[] {
  const lista = Array.isArray(json) ? json : [];
  const validas = lista
    .map((t) => tabelaPrecosPlanosSchema.safeParse(t))
    .filter((r) => r.success)
    .map((r) => r.data)
    .filter((t) => t.desde > TABELA_PADRAO.desde);
  const porData = new Map(validas.map((t) => [t.desde, t]));
  return [...porData.values()].sort((x, y) => x.desde.localeCompare(y.desde));
}

/**
 * Todas as tabelas, em ordem de vigência: a do lançamento, a dos preços novos do bot e as cadastradas.
 * A do bot só muda o bot e o adicional dele no Básico: se a administração mudou outro preço antes dela, o preço continua. Uma
 * cadastrada na mesma data vale no lugar dela.
 */
export function lerTabelasPreco(json: unknown): TabelaPrecosPlanos[] {
  const cadastradas = tabelasCadastradas(json);
  const antes = cadastradas.filter((t) => t.desde < TABELA_ATUAL.desde);
  const depois = cadastradas.filter((t) => t.desde >= TABELA_ATUAL.desde);
  const doBot =
    depois[0]?.desde === TABELA_ATUAL.desde
      ? []
      : [
          {
            ...(antes.at(-1) ?? TABELA_PADRAO),
            desde: TABELA_ATUAL.desde,
            bot: TABELA_ATUAL.bot,
            automacoes: TABELA_ATUAL.automacoes,
          },
        ];
  return [TABELA_PADRAO, ...antes, ...doBot, ...depois];
}

/** A tabela que vale numa data (a mais recente que começou até ela). */
export function tabelaVigente(
  tabelas: readonly TabelaPrecosPlanos[],
  data: string | null,
): TabelaPrecosPlanos {
  const dia = data ?? TABELA_PADRAO.desde;
  return [...tabelas].reverse().find((t) => t.desde <= dia) ?? TABELA_PADRAO;
}

/**
 * Quanto a rede paga por mês no ciclo escolhido (Premium cobra a partir da 2ª unidade; Agenda e
 * Básico somam as Automações quando contratadas).
 */
export function precoPorMes(
  plano: PlanoConta,
  ciclo: Ciclo,
  unidades = 1,
  tabela: TabelaPrecosPlanos = TABELA_PADRAO,
  automacoes = false,
  /** Licença da conta (ADR 0015): cada uma com os preços dela na tabela. */
  licenca: Licenca = 'barbearia',
  /** Agenda adicional cobrada (só na Licença Atendimento, ADR 0021). */
  agenda = false,
): number {
  const chave = ciclo === 'mensal' ? 'mensal' : 'anualPorMes';
  if (licenca !== 'barbearia' && licenca !== 'beleza') {
    const base =
      licenca === 'atendimento'
        ? tabela.bot.numero
        : licenca === 'fitness'
          ? (PRECOS_LICENCA.fitness[plano] ?? tabela.planos[plano])
          : tabela[licenca][plano];
    const extrasLicenca =
      licenca === 'atendimento'
        ? Math.max(0, unidades - 1) * tabela.bot.numeroExtra[chave]
        : plano === 'premium'
          ? Math.max(0, unidades - 1) * tabela.unidadeExtra[chave]
          : 0;
    const aParte =
      automacoes && automacoesAParte(plano) && !automacoesIncluidasNaLicenca(licenca)
        ? tabela.automacoes[chave]
        : 0;
    const comAgenda = licenca === 'atendimento' && agenda ? tabela.bot.agenda[chave] : 0;
    return base[chave] + extrasLicenca + aParte + comAgenda;
  }
  const extras = plano === 'premium' ? Math.max(0, unidades - 1) : 0;
  const adicional = automacoes && automacoesAParte(plano) ? tabela.automacoes[chave] : 0;
  return tabela.planos[plano][chave] + extras * tabela.unidadeExtra[chave] + adicional;
}

/** Total cobrado no anual e quanto se economiza contra 12 mensalidades. */
export function resumoAnual(
  plano: PlanoConta,
  unidades = 1,
  tabela: TabelaPrecosPlanos = TABELA_PADRAO,
  licenca: Licenca = 'barbearia',
): { total: number; economia: number } {
  const total = precoPorMes(plano, 'anual', unidades, tabela, false, licenca) * 12;
  return {
    total,
    economia: precoPorMes(plano, 'mensal', unidades, tabela, false, licenca) * 12 - total,
  };
}

/**
 * Selo do anual, calculado (nunca digitado): "economize até R$ 504/ano" com o maior desconto
 * entre os planos. "2 meses grátis" não batia com a conta (R$ 156 contra R$ 159,80 no Básico).
 */
export function textoEconomiaAnual(
  tabela: TabelaPrecosPlanos = TABELA_PADRAO,
  /** Só os planos da licença (07/12/2026: o Bot de WhatsApp dizia "até R$ 504", o do Premium). */
  licenca: Licenca = 'barbearia',
): string {
  const planos = PLANOS_DA_LICENCA[licenca];
  const maior = Math.max(...planos.map((p) => resumoAnual(p, 1, tabela, licenca).economia));
  if (planos.length === 1) return `economize ${reaisCurtos(maior)}/ano`;
  return `economize até ${reaisCurtos(maior)}/ano`;
}

/** "R$ 504" ou "R$ 95,60": sem centavos quando é inteiro. */
function reaisCurtos(centavos: number): string {
  const reais = centavos / 100;
  return Number.isInteger(reais)
    ? `R$ ${reais.toLocaleString('pt-BR')}`
    : `R$ ${reais.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ─── Recursos por plano (aplicados na API e na tela) ──────────────────────

/**
 * Recursos que a API confere pelo plano da conta. O que não está no plano aparece na tela com
 * convite para mudar; o que já foi lançado continua visível (só gravar de novo é bloqueado).
 */
/**
 * [DECISÃO DO DONO] Lucro e margem por serviço também no Pro (briefing do site, P2). false = só
 * no Premium (o site avisa isso na promessa da home). Muda junto o que a API libera, a tabela
 * de /planos e os selos do site: uma fonte só, para o site nunca prometer o que o plano não tem.
 */
export const LUCRO_POR_SERVICO_NO_PRO = false;

export const RECURSOS = {
  operacao: {
    nome: 'Comanda, caixa do dia, despesas e resultados do mês',
    desde: 'basico',
  },
  comissoes: {
    nome: 'Comissão automática por item, com extrato de cada profissional',
    desde: 'basico',
  },
  metas: { nome: 'Metas por unidade e serviço, com ritmo e projeção', desde: 'pro' },
  clube: { nome: 'Clube de assinatura: planos, combos e convênios', desde: 'pro' },
  bot: { nome: 'Bot de WhatsApp sem custo por mensagem', desde: 'pro' },
  listaEspera: { nome: 'Lista de espera: o horário que vaga vai para quem pediu', desde: 'pro' },
  fichaProfissional: { nome: 'Ficha e ranking de cada profissional', desde: 'pro' },
  avaliacoes: { nome: 'Pesquisa depois do atendimento, com as notas', desde: 'pro' },
  canais: { nome: 'Agendamentos por canal: balcão, WhatsApp e site', desde: 'pro' },
  rede: { nome: 'Várias unidades e painel da rede', desde: 'premium' },
  lucroReal: {
    nome: 'Lucro real e margem por serviço e produto',
    desde: LUCRO_POR_SERVICO_NO_PRO ? 'pro' : 'premium',
  },
  automacoes: {
    nome: 'Automações do bot: retorno, aniversário e aviso do clube',
    desde: 'pro',
  },
} as const satisfies Record<string, { nome: string; desde: PlanoConta }>;
export type Recurso = keyof typeof RECURSOS;

const ORDEM: Record<PlanoConta, number> = { agenda: 0, basico: 1, pro: 2, premium: 3 };

/** O que as Automações contratadas à parte destravam no Agenda e no Básico. */
export const RECURSOS_DAS_AUTOMACOES: readonly Recurso[] = [
  'bot',
  'listaEspera',
  'avaliacoes',
  'automacoes',
];

/** O plano (com as Automações à parte, se contratadas) traz o recurso? */
export const temRecurso = (plano: PlanoConta, r: Recurso, automacoes = false) =>
  ORDEM[plano] >= ORDEM[RECURSOS[r].desde] ||
  (automacoes && automacoesAParte(plano) && RECURSOS_DAS_AUTOMACOES.includes(r));

/** Frase do bloqueio (API) e do convite (tela). */
export function textoRecursoBloqueado(
  r: Recurso,
  plano: PlanoConta,
  licenca: Licenca = 'barbearia',
): string {
  const { nome, desde } = RECURSOS[r];
  const seu = nomeDoPlano(plano, licenca);
  if (automacoesAParte(plano) && RECURSOS_DAS_AUTOMACOES.includes(r))
    return plano === 'agenda'
      ? `${nome}: vem no plano Pro, ou no Básico com o ${NOME_ADICIONAL_BOT}. Seu plano é o ${seu}.`
      : `${nome}: vem com o ${NOME_ADICIONAL_BOT}, contratado à parte, ou a partir do plano Pro. Seu plano é o ${seu}.`;
  return `${nome}: faz parte do plano ${NOME_PLANO[desde]}. Seu plano é o ${seu}; mude de plano para usar.`;
}

/**
 * O que o plano atual já faz, para a oferta de outro plano (reteste de 06/12/2026: a oferta da
 * comanda no plano Agenda não dizia o que o cliente já consegue fazer). `profissionais` vem do
 * vocabulário do segmento ("profissionais", "tatuadores"...).
 */
export function oQueOPlanoJaTem(plano: PlanoConta, profissionais = 'profissionais'): string[] {
  const { profissionais: limite } = LIMITES_PLANO[plano];
  const equipe = Number.isFinite(limite)
    ? `Até ${limite} ${profissionais}`
    : `${profissionais[0]!.toUpperCase()}${profissionais.slice(1)} e unidades sem limite`;
  const porPlano: Record<PlanoConta, string[]> = {
    agenda: [
      'Agenda com horários e bloqueios',
      'Link para o cliente marcar sozinho e o site do negócio',
      'Lembretes e avisos do horário no WhatsApp',
    ],
    basico: [
      'Agenda, link de agendamento e site',
      'Comanda, caixa, despesas e comissões',
      'Resultados do mês: quanto entrou e quanto sobra',
    ],
    pro: [
      'Tudo do Básico',
      'Bot que marca sozinho no WhatsApp (com retorno, aniversário e lista de espera)',
      'Clube de assinatura',
    ],
    premium: ['Tudo do Pro', 'Mais de uma unidade, com a visão da rede'],
  };
  return [...porPlano[plano], equipe];
}

export interface RecursoPlano {
  nome: string;
  /** Plano a partir do qual o recurso vem. */
  desde: PlanoConta;
  /** false = ainda em construção; a página de vendas mostra "em breve". */
  disponivel: boolean;
  /** Recurso que a API confere (os demais vêm em todos os planos). */
  recurso?: Recurso;
  /**
   * Abaixo de `desde`, vem pagando à parte nestes planos (Automações no Básico, Instagram no
   * Agenda e no Básico). A tabela mostra "Adicional" no lugar do traço.
   */
  adicionalEm?: readonly PlanoConta[];
}

const doRecurso = (recurso: Recurso, nome?: string): RecursoPlano => ({
  nome: nome ?? RECURSOS[recurso].nome,
  desde: RECURSOS[recurso].desde,
  disponivel: true,
  recurso,
  // Com as Automações contratadas à parte (só o Básico ainda contrata, `podeContratarAutomacoes`).
  ...(RECURSOS_DAS_AUTOMACOES.includes(recurso) ? { adicionalEm: ['basico'] as const } : {}),
});

/**
 * O Instagram já funciona para qualquer conta? Até a revisão da Meta (etapa I5), só as contas
 * testadoras conectam: as páginas de venda mostram "Em breve". Aprovou, troque para true.
 */
export const INSTAGRAM_LIBERADO: boolean = false;

/** O que cada plano destrava, na ordem da página de vendas. */
export const RECURSOS_PLANO: readonly RecursoPlano[] = [
  {
    nome: 'Agenda por profissional e link de agendamento online',
    desde: 'agenda',
    disponivel: true,
  },
  {
    nome: 'Site próprio com o seu endereço, sem pagar hospedagem',
    desde: 'agenda',
    disponivel: true,
  },
  {
    nome: 'Avisos no WhatsApp: confirmação, lembrete e remarcar',
    desde: 'agenda',
    disponivel: true,
  },
  { nome: 'Cadastro de clientes com histórico', desde: 'agenda', disponivel: true },
  doRecurso('operacao', 'Comanda automática: agendou, a comanda já existe'),
  { nome: 'Caixa do dia com divergência', desde: 'basico', disponivel: true },
  { nome: 'Despesas por grupo e % sobre o faturamento', desde: 'basico', disponivel: true },
  { nome: 'Indicadores: faturamento, clientes, ticket, extras', desde: 'basico', disponivel: true },
  { nome: 'App da equipe no celular, funciona sem internet', desde: 'agenda', disponivel: true },
  { nome: 'Comanda impressa em PDF com QR code', desde: 'basico', disponivel: true },
  { nome: 'Importação da sua planilha', desde: 'basico', disponivel: true },
  doRecurso('comissoes'),
  doRecurso('metas'),
  doRecurso('clube'),
  {
    nome: 'Clube com cobrança automática pelo link (Pix e cartão)',
    desde: 'pro',
    disponivel: true,
  },
  doRecurso('bot'),
  doRecurso('listaEspera'),
  doRecurso('fichaProfissional'),
  doRecurso('avaliacoes'),
  doRecurso('canais'),
  doRecurso('rede'),
  { nome: 'Preço por unidade', desde: 'premium', disponivel: true },
  doRecurso('lucroReal'),
  doRecurso('automacoes'),
  {
    nome: 'Assistente com IA no bot, opcional (créditos à parte)',
    desde: 'pro',
    disponivel: true,
    adicionalEm: ['basico'],
  },
  {
    nome: 'Instagram: o Direct no painel e postagens agendadas',
    desde: 'pro',
    disponivel: INSTAGRAM_LIBERADO,
    adicionalEm: ['agenda', 'basico'],
  },
  { nome: 'Sinal adiantado no agendamento', desde: 'basico', disponivel: true },
  { nome: 'Preço próprio de cada profissional', desde: 'agenda', disponivel: true },
  { nome: 'Pacotes de sessões com saldo', desde: 'basico', disponivel: true },
  {
    nome: 'Ficha e anamnese, termo assinado pelo link, fotos de antes e depois',
    desde: 'agenda',
    disponivel: true,
  },
  { nome: 'Campeonato da equipe', desde: 'premium', disponivel: false },
];

export const incluiRecurso = (plano: PlanoConta, r: RecursoPlano) => ORDEM[plano] >= ORDEM[r.desde];

/** O recurso vem no plano só pagando à parte (Automações, Instagram)? */
export const recursoAdicional = (plano: PlanoConta, r: RecursoPlano) =>
  !incluiRecurso(plano, r) && (r.adicionalEm?.includes(plano) ?? false);

// ─── Troca de plano pelo dono ─────────────────────────────────────────────

/** O que a conta usa hoje e que pesa na troca de plano. */
export interface UsoDaConta {
  unidades: number;
  profissionais: number;
  /** Alguma unidade com o WhatsApp conectado (o bot responde sozinho). */
  whatsappConectado: boolean;
  adesoesAtivas: number;
  esperaAguardando: number;
}

export interface PreviaTrocaPlano {
  de: PlanoConta;
  para: PlanoConta;
  sobe: boolean;
  /** Por mês, no ciclo da conta: o de hoje e o novo. */
  valorAtual: number;
  valorNovo: number;
  /** Impede a troca: resolver antes (limites do plano novo). */
  bloqueios: string[];
  /** Deixa de usar (o que já foi lançado continua guardado). */
  perdas: string[];
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * Prévia da troca: subir vale na hora; descer só se a conta cabe no plano novo (unidades e
 * profissionais ativos) e mostra o que deixa de usar.
 */
export function conferirTrocaDePlano(d: {
  de: PlanoConta;
  para: PlanoConta;
  ciclo: Ciclo;
  uso: UsoDaConta;
  /** Tabela que a conta contratou (valor de hoje) e a do dia (valor novo: troca é contrato novo). */
  tabelaAtual?: TabelaPrecosPlanos;
  tabelaNova?: TabelaPrecosPlanos;
  /** Desconto do cupom da conta (vale também no plano novo, com a regra do Agenda). */
  descontoBp?: number;
  /** Automações à parte: as de hoje e as do plano novo (do Pro em diante já vêm incluídas). */
  automacoes?: boolean;
  automacoesNovo?: boolean;
  /** Licença da conta (ADR 0015): o preço e os planos que ela vende. */
  licenca?: Licenca;
}): PreviaTrocaPlano {
  const { de, para, uso } = d;
  const licenca = d.licenca ?? 'barbearia';
  const incluidas = automacoesIncluidasNaLicenca(licenca);
  const autoDe = incluidas || (d.automacoes ?? false);
  const autoPara = incluidas || ((d.automacoesNovo ?? autoDe) && automacoesAParte(para));
  const limite = limitesDaConta(para, licenca, uso.unidades);
  const bloqueios: string[] = [];
  if (!PLANOS_DA_LICENCA[licenca].includes(para))
    bloqueios.push(
      `${licenca === 'atendimento' ? 'O Bot de WhatsApp' : `A Licença ${NOME_LICENCA[licenca]}`} não tem o plano ${NOME_PLANO[para]}. Para mudar de produto, fale com o suporte.`,
    );
  if (uso.unidades > limite.unidades)
    bloqueios.push(
      `O plano ${nomeDoPlano(para, licenca)} vai até ${plural(limite.unidades, 'unidade', 'unidades')}; a conta tem ${uso.unidades} ativas. Desative as que sobram em Configurações → Unidades.`,
    );
  if (uso.profissionais > limite.profissionais)
    bloqueios.push(
      `O plano ${nomeDoPlano(para, licenca)} vai até ${limite.profissionais} profissionais ativos; a conta tem ${uso.profissionais}. Registre a saída de quem não atende mais em Equipe.`,
    );
  // O WhatsApp conectado continua em todo plano (avisos do agendamento); sem o bot, ele só
  // deixa de responder sozinho.
  const perdas = (Object.keys(RECURSOS) as Recurso[])
    .filter((r) => temRecurso(de, r, autoDe) && !temRecurso(para, r, autoPara))
    .map((r) => {
      const nome = RECURSOS[r].nome;
      if (r === 'clube' && uso.adesoesAtivas > 0)
        return `${nome} (${plural(uso.adesoesAtivas, 'assinante continua', 'assinantes continuam')} cadastrados, sem novas adesões nem baixas)`;
      if (r === 'listaEspera' && uso.esperaAguardando > 0)
        return `${nome} (${plural(uso.esperaAguardando, 'pessoa espera', 'pessoas esperam')} hoje; deixam de receber ofertas)`;
      return nome;
    });
  return {
    de,
    para,
    sobe: ORDEM[para] > ORDEM[de] || (para === de && autoPara && !autoDe),
    valorAtual: aplicarDesconto(
      precoPorMes(de, d.ciclo, uso.unidades, d.tabelaAtual, autoDe, licenca),
      descontoQueVale(de, autoDe, d.descontoBp),
    ),
    valorNovo: aplicarDesconto(
      precoPorMes(para, d.ciclo, uso.unidades, d.tabelaNova, autoPara, licenca),
      descontoQueVale(para, autoPara, d.descontoBp),
    ),
    bloqueios,
    perdas,
  };
}

export const trocarPlanoSchema = z.object({
  plano: z.enum(PLANOS, { error: 'Escolha o plano.' }),
  /** Automações à parte (Agenda e Básico); ignorado do Pro em diante. */
  automacoes: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .optional(),
});
export type TrocarPlanoEntrada = z.infer<typeof trocarPlanoSchema>;

// ─── Cupons (Etapa 15.1) ──────────────────────────────────────────────────

export const cupomSchema = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9][A-Z0-9_-]{2,29}$/, { error: 'Código de 3 a 30 letras ou números.' }),
    ),
  descricao: z.string().trim().max(120).default(''),
  /** Desconto em pontos-base (3000 = 30%), enquanto a assinatura existir. */
  descontoBp: z
    .number()
    .int()
    .min(1, { error: 'Informe o desconto.' })
    .max(10000, { error: 'O desconto vai até 100%.' }),
  /** Último dia em que o cupom aceita cadastro (null = sem prazo). */
  validoAte: z.iso.date().nullable().default(null),
  /** Quantas contas podem usar (null = sem limite). */
  vagas: z
    .number()
    .int()
    .min(1, { error: 'Pelo menos 1 vaga, ou deixe vazio.' })
    .nullable()
    .default(null),
  ativo: z.boolean().default(true),
});
export type Cupom = z.infer<typeof cupomSchema>;

export function lerCupons(json: unknown): Cupom[] {
  const lista = Array.isArray(json) ? json : [];
  const porCodigo = new Map<string, Cupom>();
  for (const c of lista) {
    const r = cupomSchema.safeParse(c);
    if (r.success) porCodigo.set(r.data.codigo, r.data);
  }
  return [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
}

export type ResultadoCupom =
  { ok: true; descontoBp: number; codigo: string } | { ok: false; motivo: string };

/** O cupom aceita uma conta nova hoje? (ativo, no prazo, com vaga) */
export function avaliarCupom(
  cupom: Cupom | null | undefined,
  d: { hoje: string; usados: number },
): ResultadoCupom {
  if (!cupom || !cupom.ativo) return { ok: false, motivo: 'Cupom não encontrado.' };
  if (cupom.validoAte && d.hoje > cupom.validoAte)
    return { ok: false, motivo: 'Este cupom já expirou.' };
  if (cupom.vagas !== null && d.usados >= cupom.vagas)
    return { ok: false, motivo: 'Este cupom esgotou: as vagas acabaram.' };
  return { ok: true, descontoBp: cupom.descontoBp, codigo: cupom.codigo };
}

/** Valor com o desconto do cupom (arredondado para o centavo). */
export const aplicarDesconto = (valor: number, descontoBp = 0) =>
  Math.round((valor * (10000 - Math.min(10000, Math.max(0, descontoBp)))) / 10000);

/** Confere um código de cupom com o que o banco devolve (cupom cru e quantas contas usaram). */
export function conferirCupom(r: { cupom: unknown; usados: number }, hoje: string): ResultadoCupom {
  return avaliarCupom(lerCupons(r.cupom ? [r.cupom] : [])[0], { hoje, usados: r.usados });
}

export interface CupomNaTela extends Cupom {
  usados: number;
}
