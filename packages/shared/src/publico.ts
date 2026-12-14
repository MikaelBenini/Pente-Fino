// Esquemas das rotas sem login: cadastro de conta e agendamento pelo link público.
import { respostasDadasSchema, type PerguntaAgendamento } from './perguntas-agendamento.js';
import { z } from 'zod';
import { telefoneCanonico } from './whatsapp.js';
import { origemCadastroSchema } from './origem-cadastro.js';
import { emailSchema, senhaSchema } from './auth.js';
import { CICLOS, PLANOS } from './planos.js';
import type { PreviaDoLink, VisualAgendamentoPublico } from './site-barbearia.js';
import { SEGMENTOS, type Segmento } from './vocabulario.js';
import { LICENCAS } from './licencas.js';

export const cadastroContaSchema = z.object({
  barbearia: z.string().trim().min(2, { error: 'Informe o nome do seu negócio.' }).max(120),
  nome: z.string().trim().min(2, { error: 'Informe seu nome.' }).max(120),
  email: emailSchema,
  senha: senhaSchema,
  plano: z.enum(PLANOS).default('basico'),
  ciclo: z.enum(CICLOS).default('mensal'),
  /** Automações à parte (Agenda e Básico), escolhidas na página de planos. */
  automacoes: z.boolean().default(false),
  /** Bot de WhatsApp (Licença Atendimento): já leva a Agenda adicional (ADR 0021). */
  agenda: z.boolean().default(false),
  /** Licença escolhida na página de vendas (ADR 0015) e o tipo de negócio dentro dela. */
  licenca: z.enum(LICENCAS).default('barbearia'),
  segmento: z.enum(SEGMENTOS).nullish(),
  /** Indique e ganhe: o código do link de quem indicou (vale 30 dias de teste). */
  indicacao: z.string().trim().max(20).optional(),
  aceite: z.literal(true, { error: 'É preciso aceitar os termos de uso.' }),
  /** WhatsApp do dono (opcional): para o suporte ajudar na configuração. Vazio = null. */
  whatsapp: z
    .string()
    .nullish()
    .transform((t) => (t ?? '').replace(/\D/g, ''))
    .transform((d) => (d === '' ? null : telefoneCanonico(d)))
    .pipe(
      z
        .string()
        .regex(/^\d{12,13}$/, { error: 'WhatsApp inválido: informe DDD e número.' })
        .nullable(),
    )
    .optional(),
  /** Cupom de desconto (opcional). */
  cupom: z.string().trim().max(30).optional(),
  /** Campo isca, invisível para pessoas: robô preenche (Etapa 15.4). */
  site: z.string().max(200).optional(),
  /** Quando o formulário abriu (ms): envio rápido demais é robô. */
  abertoEm: z.number().optional(),
  /** De onde veio (anúncio, campanha, site): site T2 e admin F2. */
  origem: origemCadastroSchema.nullish(),
  /** Admin F6: conversa do chat do site antes do cadastro (id e segredo, guardados no navegador). */
  chat: z.object({ id: z.uuid(), token: z.string().min(20).max(100) }).nullish(),
});
export type CadastroContaEntrada = z.infer<typeof cadastroContaSchema>;

/**
 * Abrir outro negócio com o mesmo login (duas contas, um login; ADR 0015): o dono cria mais uma
 * conta, com o mesmo e-mail e a mesma senha, e 20% de desconto na mensalidade dela.
 */
export const outroNegocioSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe o nome do negócio.' }).max(120),
  licenca: z.enum(LICENCAS),
  segmento: z.enum(SEGMENTOS).nullish(),
  plano: z.enum(PLANOS).default('basico'),
  ciclo: z.enum(CICLOS).default('mensal'),
});
export type OutroNegocioEntrada = z.infer<typeof outroNegocioSchema>;

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    error: 'Endereço inválido: use letras minúsculas, números e hífen.',
  })
  .min(3)
  .max(60);

export const agendamentoPublicoSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe seu nome.' }).max(120),
  telefone: z
    .string()
    .transform((t) => t.replace(/\D/g, ''))
    .transform(telefoneCanonico)
    .pipe(z.string().regex(/^\d{12,13}$/, { error: 'Informe o WhatsApp com DDD.' })),
  servicoIds: z.array(z.uuid()).min(1, { error: 'Escolha um serviço.' }).max(5),
  profissionalId: z.uuid(),
  inicio: z.iso.datetime({ offset: true, error: 'Horário inválido.' }),
  /** Token do link mandado pelo bot (nome e telefone já preenchidos). */
  c: z
    .string()
    .regex(/^[A-Za-z0-9_-]{10,20}$/)
    .optional(),
  /** Marcou a caixa "quero receber lembrete pelo WhatsApp" (aceite ativo, começa desmarcada). */
  lembretes: z.boolean().default(false),
  /** Respostas às perguntas de antes de marcar (ADR 0031), por pergunta. */
  respostas: respostasDadasSchema.optional(),
});
export type AgendamentoPublicoEntrada = z.infer<typeof agendamentoPublicoSchema>;

export interface UnidadePublica {
  nome: string;
  barbearia: string;
  /** Segmento da conta: o vocabulário da página (barbeiro, esteticista...). */
  segmento: Segmento;
  endereco: string | null;
  /** Link do mapa (o escolhido pela barbearia ou a busca com cidade e UF). */
  mapa: string | null;
  /** Prévia do link nas redes: logo, nome e texto escolhidos (20/11/2026). */
  previa: PreviaDoLink;
  telefone: string | null;
  /** WhatsApp da unidade para o cliente (o do bot conectado, senão o telefone): só dígitos. */
  whatsapp: string | null;
  /** Painel P4: a página pode aparecer no Google (JSON-LD e index). */
  aparecerNoGoogle: boolean;
  servicos: {
    id: string;
    nome: string;
    duracaoMin: number;
    preco: number | null;
    ehExtra: boolean;
  }[];
  /** Perguntas do dono antes de marcar (ADR 0031); vazio = nenhuma. */
  perguntas: PerguntaAgendamento[];
  /** `precos`: preço próprio do barbeiro por serviço (preço por barbeiro); sem ele, o da unidade. */
  /** `servicoIds`: os serviços que ele faz (P5); vazio = todos. */
  profissionais: {
    id: string;
    nome: string;
    precos: Record<string, number>;
    servicoIds: string[];
    /** Foto do barbeiro posta no site (lote 7g); null = sem foto. */
    foto: string | null;
  }[];
  /** WhatsApp da unidade conectado e com lembretes configurados: mostra a caixa de aceite. */
  lembretesWhatsapp: boolean;
  /** "Prefere pelo WhatsApp?": wa.me do bot com "AGENDAR POR AQUI", quando dá para marcar na conversa. */
  linkWhatsappAgendar: string | null;
  /** O plano da barbearia tem lista de espera: mostra "Avise-me se vagar". */
  listaEspera: boolean;
  /**
   * Outras unidades da mesma barbearia com o agendamento online ligado, para o cliente trocar
   * sem sair da página (vazio com uma unidade só). Sem nenhum dado interno.
   */
  outrasUnidades: { slug: string; nome: string; endereco: string | null }[];
  /** Lote 7l: a página com a cara da barbearia; null = o visual de sempre. */
  visual: VisualAgendamentoPublico | null;
}

type ServicoPublico = UnidadePublica['servicos'][number];

export interface TrocaDeUnidade {
  /** Serviços escolhidos que a unidade nova também faz (com preço lá). */
  mantidos: string[];
  /** Nomes dos escolhidos que a unidade nova não faz pelo link. */
  removidos: string[];
  /** Escolhidos que custam diferente na unidade nova. */
  precoMudou: { nome: string; de: number; para: number }[];
}

/**
 * O que acontece com a escolha do cliente ao trocar de unidade no link: os serviços são da
 * barbearia inteira (o mesmo id), mas cada unidade tem o próprio preço e pode não fazer algum.
 * O barbeiro é de cada unidade e não passa de uma para outra.
 */
export function trocarDeUnidade(
  escolhidos: readonly string[],
  antes: readonly ServicoPublico[],
  depois: readonly ServicoPublico[],
): TrocaDeUnidade {
  const r: TrocaDeUnidade = { mantidos: [], removidos: [], precoMudou: [] };
  for (const id of escolhidos) {
    const a = antes.find((s) => s.id === id);
    const d = depois.find((s) => s.id === id);
    if (!d || d.preco === null) {
      if (a) r.removidos.push(a.nome);
      continue;
    }
    r.mantidos.push(id);
    if (a && a.preco !== null && a.preco !== d.preco)
      r.precoMudou.push({ nome: d.nome, de: a.preco, para: d.preco });
  }
  return r;
}

/** Aviso para o cliente depois da troca; null quando nada do que ele escolheu mudou. */
export function avisoDaTroca(
  t: TrocaDeUnidade,
  unidade: string,
  tinhaBarbeiro: boolean,
  formatar: (centavos: number) => string,
): string | null {
  const partes: string[] = [];
  if (t.removidos.length)
    partes.push(
      `${t.removidos.join(', ')} não ${t.removidos.length === 1 ? 'está disponível' : 'estão disponíveis'} nesta unidade pelo link`,
    );
  for (const p of t.precoMudou)
    partes.push(`${p.nome} aqui custa ${formatar(p.para)} (era ${formatar(p.de)})`);
  if (tinhaBarbeiro) partes.push('escolha de novo quem vai atender, a equipe é outra');
  if (!partes.length) return null;
  return `Agora você está agendando na unidade ${unidade}: ${partes.join('; ')}.`;
}

/** Quem chegou pelo link do bot: nome e telefone para preencher o formulário. */
export interface ClienteDoLink {
  nome: string;
  /** Só os dígitos, com 55. */
  telefone: string;
}

/** Texto pronto do botão "Ativar lembretes": o bot entende e liga os avisos. */
export const TEXTO_ATIVAR_LEMBRETES = 'RECEBER LEMBRETES';

/**
 * Lembretes de quem marcou pelo site: ligados (já conversou com a barbearia), falta ativar
 * (o número precisa escrever primeiro: proteção do WhatsApp) ou não pediu.
 */
export type LembretesDoSite = 'ligados' | 'ativar' | null;

export interface AgendamentoPublicoCriado {
  inicio: string;
  fim: string;
  profissional: string;
  servicos: string[];
  total: number;
  /** Link wa.me para o cliente confirmar com a barbearia (quando a unidade tem telefone). */
  linkWhatsapp: string | null;
  /** Caminho do link para ver, remarcar ou cancelar (/horario?t=token). */
  linkGerenciar: string;
  /** Link da ficha que o serviço pede, quando o cliente ainda não respondeu (Fase 1d). */
  linkFicha?: string | null;
  lembretes: LembretesDoSite;
  /** wa.me do número do bot com "RECEBER LEMBRETES" pronto, quando falta ativar. */
  linkLembretes: string | null;
  /** Foi empurrado para depois e aceita mensagens: oferece "me avise se vagar antes". */
  podeAntecipar: boolean;
  /** Atraso tolerado (minutos) da unidade, avisado na confirmação. */
  toleranciaMin: number;
}

/** "Avise-me se vagar" no site, quando o dia não tem horário livre. */
export const esperaPublicaSchema = z.object({
  nome: z.string().trim().min(2, { error: 'Informe seu nome.' }).max(120),
  telefone: z
    .string()
    .transform((t) => t.replace(/\D/g, ''))
    .transform(telefoneCanonico)
    .pipe(z.string().regex(/^\d{12,13}$/, { error: 'Informe o WhatsApp com DDD.' })),
  servicoIds: z.array(z.uuid()).min(1, { error: 'Escolha um serviço.' }).max(5),
  profissionalId: z.uuid().nullable(),
  dia: z.iso.date(),
  c: z
    .string()
    .regex(/^[A-Za-z0-9_-]{10,20}$/)
    .optional(),
});
export type EsperaPublicaEntrada = z.infer<typeof esperaPublicaSchema>;

export interface EsperaPublicaCriada {
  lembretes: LembretesDoSite;
  linkLembretes: string | null;
}

// ─── Endereço da página de agendamento (painel P3) ─────────────────────────

/**
 * O endereço público da unidade: `/b/<slug>`, curto e bom para o Instagram. O antigo
 * `/agendar?u=<slug>` redireciona para cá (301), então link já divulgado continua valendo.
 * `codigo` é o do bot (nome e telefone já preenchidos).
 */
export function linkDeAgendamento(base: string, slug: string, codigo?: string | null): string {
  const url = `${base.replace(/\/$/, '')}/b/${encodeURIComponent(slug)}`;
  return codigo ? `${url}?c=${encodeURIComponent(codigo)}` : url;
}
