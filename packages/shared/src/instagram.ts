import { z } from 'zod';
import type { Licenca } from './licencas.js';
import type { PlanoConta, PrecoPlano } from './planos.js';

/**
 * Instagram adicional (ADR 0026): R$ 10,00 por mês (anual R$ 8,25) por conta do Instagram
 * conectada, igual à Agenda adicional. Incluído no Pro e no Premium (respostas do dono em
 * 11/12/2026); pagam o Agenda, o Básico e a Licença Atendimento.
 */
export const PRECO_INSTAGRAM: PrecoPlano = { mensal: 1000, anualPorMes: 825 };

/** Pro e Premium trazem o Instagram sem custo a mais (fora da Licença Atendimento, que não os tem). */
export const instagramIncluso = (plano: PlanoConta, licenca: Licenca) =>
  licenca !== 'atendimento' && (plano === 'pro' || plano === 'premium');

/** Quanto o Instagram soma por mês (centavos): contas conectadas × preço, quando não vem incluso. */
export function valorDoInstagram(
  plano: PlanoConta,
  licenca: Licenca,
  contas: number,
  periodo: keyof PrecoPlano = 'mensal',
  /** O preço da tabela que a conta contratou. */
  preco: PrecoPlano = PRECO_INSTAGRAM,
): number {
  if (contas <= 0 || instagramIncluso(plano, licenca)) return 0;
  return contas * preco[periodo];
}

/** Se o Instagram entra na cobrança: há conta conectada e o plano não o traz. */
export const instagramCobrado = (plano: PlanoConta, licenca: Licenca, contas: number) =>
  contas > 0 && !instagramIncluso(plano, licenca);

/** No Instagram, a conversa e as mensagens guardam o contato como "ig:" + o IGSID da Meta. */
export const PREFIXO_CONTATO_INSTAGRAM = 'ig:';
export const contatoInstagram = (igsid: string) => `${PREFIXO_CONTATO_INSTAGRAM}${igsid}`;
/** O IGSID de um contato do Instagram; null quando é telefone (WhatsApp). */
export const igsidDoContato = (contato: string) =>
  contato.startsWith(PREFIXO_CONTATO_INSTAGRAM)
    ? contato.slice(PREFIXO_CONTATO_INSTAGRAM.length)
    : null;

/** Uma mensagem do Direct como a API põe na fila de entrada (o worker grava). */
export interface MensagemInstagramNaFila {
  /** IGSID de quem escreveu (ou, no eco, de quem recebeu). */
  contato: string;
  idExterno: string;
  texto: string;
  conteudo: 'texto' | 'midia';
  /** Mandada pela própria conta (pelo aplicativo do Instagram ou pelo painel). */
  eco: boolean;
  recebidaEm: string;
}

export interface TrabalhoInstagramEntrada {
  contaId: string;
  unidadeId: string;
  mensagens: MensagemInstagramNaFila[];
}

/** Fila instagram-postagens, trabalho "exclusao": apaga o que os pedidos da Meta mandam (I5). */
export const TRABALHO_EXCLUSAO_INSTAGRAM = 'exclusao';

export interface TrabalhoInstagramSaida {
  contaId: string;
  mensagemId: string;
}

/** Renova o token quando faltam 15 dias ou menos (ele dura 60); a rotina roda todo dia. */
/** Fila instagram-saida: limite da Meta espera e tenta depois (1, 2, 4 minutos), nunca na hora. */
export const TENTATIVAS_SAIDA_INSTAGRAM = {
  attempts: 4,
  backoff: { type: 'exponential' as const, delay: 60_000 },
};

export const RENOVAR_TOKEN_INSTAGRAM_DIAS = 15;

/**
 * Se a rotina diária tenta renovar o token: a Meta só aceita token com 24 horas ou mais, e sem
 * data de validade (ainda não renovado ou do login unificado) tenta para descobrir.
 */
export function deveRenovarTokenInstagram(c: {
  tokenDesde: Date;
  tokenExpiraEm: Date | null;
  agora: Date;
}): boolean {
  const dia = 86_400_000;
  if (c.agora.getTime() - c.tokenDesde.getTime() < dia) return false;
  if (!c.tokenExpiraEm) return true;
  return c.tokenExpiraEm.getTime() - c.agora.getTime() <= RENOVAR_TOKEN_INSTAGRAM_DIAS * dia;
}

/** Token colado pelo dono (gerado no painel do aplicativo na Meta). */
export const conectarInstagramSchema = z.object({
  token: z
    .string()
    .trim()
    .min(20, 'Cole o token inteiro, como a Meta mostrou.')
    .max(2000, 'Esse texto é grande demais para um token.')
    .regex(/^\S+$/, 'O token não tem espaços. Copie de novo, sem quebras de linha.'),
});
export type ConectarInstagramEntrada = z.infer<typeof conectarInstagramSchema>;

/** Como a tela vê a conta do Instagram de uma unidade (o token nunca volta). */
export interface ConexaoInstagram {
  unidadeId: string;
  unidade: string;
  conectada: {
    usuario: string;
    status: 'conectado' | 'desconectado';
    /** Quando o bot responde no Direct desta conta (I3). */
    botModo: ModoBotInstagram;
    tokenExpiraEm: string | null;
    ultimoWebhookEm: string | null;
    conectadaEm: string;
  } | null;
}

/** O que a tela Configurações → Instagram mostra. */
export interface EstadoInstagram {
  /** URL de callback e se o servidor já tem a chave e o token de verificação no .env. */
  webhook: { url: string; pronto: boolean };
  /** O botão "Conectar com o Instagram" funciona (aplicativo e configuração de login no .env). */
  loginPronto: boolean;
  /** Quanto cada conta soma por mês (centavos, no ciclo da conta); 0 quando o plano já o traz. */
  preco: { incluso: boolean; porConta: number };
  /** Onde as conversas do Direct aparecem (conta toda). */
  directEm: LugarDirect;
  /** O bot no Direct usa o menu do WhatsApp ou um fluxo próprio (conta toda). */
  fluxo: FluxoInstagram;
  /** O fluxo próprio já foi publicado (sem ele, o Direct segue com o menu do WhatsApp). */
  fluxoPublicado: boolean;
  unidades: ConexaoInstagram[];
}

// ─── Bot no Instagram (ADR 0026, I3) ───────────────────────────────────────

/**
 * "Responder também no Instagram", por conta conectada: desligado (padrão, a equipe responde),
 * sempre ou só fora do horário do bot. Mesmo bot do WhatsApp, só respondendo a quem escreveu.
 */
export const MODOS_BOT_INSTAGRAM = ['desligado', 'sempre', 'fora_do_horario'] as const;
export type ModoBotInstagram = (typeof MODOS_BOT_INSTAGRAM)[number];

export const ROTULO_MODO_BOT_INSTAGRAM: Record<ModoBotInstagram, string> = {
  desligado: 'Não: a equipe responde',
  sempre: 'Sim, sempre',
  fora_do_horario: 'Só fora do horário',
};

export const botInstagramSchema = z.object({
  modo: z.enum(MODOS_BOT_INSTAGRAM, { error: 'Escolha quando o bot responde no Instagram.' }),
});
export type BotInstagramEntrada = z.infer<typeof botInstagramSchema>;

export const lerModoBotInstagram = (v: string | null | undefined): ModoBotInstagram =>
  (MODOS_BOT_INSTAGRAM as readonly string[]).includes(v ?? '')
    ? (v as ModoBotInstagram)
    : 'desligado';

/** Se o bot responde agora esta mensagem do Direct (fora disso, a conversa espera a equipe). */
export function botRespondeNoInstagram(modo: ModoBotInstagram, dentroDoHorario: boolean): boolean {
  if (modo === 'sempre') return true;
  return modo === 'fora_do_horario' && !dentroDoHorario;
}

/** PDF do menu no Direct: /f/<id>.pdf (o id não se adivinha; o arquivo é o que o bot manda). */
export const NOME_ARQUIVO_PDF_MENU =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.pdf$/;

/** O que o motor do bot devolve para mandar (texto, foto do item e anexos da opção). */
export interface SaidasDoBot {
  respostas: string[];
  fotos?: { fotoId: string; legenda: string }[];
  anexos?: { id: string; tipo: 'imagem' | 'pdf'; nome: string }[];
  respostasDepois?: string[];
}

/**
 * No Direct o bot só manda texto: a foto do item e a foto da opção vão como link (/f/<id>.webp)
 * e o PDF do menu como link (/f/<id>.pdf), na ordem em que sairiam no WhatsApp.
 */
export function textosDoDirect(r: SaidasDoBot, appUrl: string): string[] {
  const base = appUrl.replace(/\/+$/, '');
  const foto = (id: string) => `${base}/f/${id}-1600.webp`;
  return [
    ...r.respostas,
    ...(r.fotos ?? []).map((f) => (f.legenda ? `${f.legenda}\n${foto(f.fotoId)}` : foto(f.fotoId))),
    ...(r.anexos ?? []).map((a) =>
      a.tipo === 'pdf'
        ? `📄 ${a.nome}: ${base}/f/${a.id}.pdf`
        : a.nome
          ? `${a.nome}\n${foto(a.id)}`
          : foto(a.id),
    ),
    ...(r.respostasDepois ?? []),
  ].filter((t) => t.trim() !== '');
}

// ─── Aba Instagram (ADR 0026): onde as conversas do Direct aparecem ─────────

/**
 * "conversas": junto com o WhatsApp na tela Conversas (padrão) e também na aba Instagram;
 * "instagram": só na aba Instagram (quem só cuida do Instagram não mistura com o WhatsApp).
 */
export const LUGARES_DIRECT = ['conversas', 'instagram'] as const;
export type LugarDirect = (typeof LUGARES_DIRECT)[number];

export const ROTULO_LUGAR_DIRECT: Record<LugarDirect, string> = {
  conversas: 'Em Conversas, junto com o WhatsApp (e aqui)',
  instagram: 'Só aqui na aba Instagram',
};

export const lugarDirectSchema = z.object({
  lugar: z.enum(LUGARES_DIRECT, { error: 'Escolha onde as conversas do Direct aparecem.' }),
});
export type LugarDirectEntrada = z.infer<typeof lugarDirectSchema>;

export const lerLugarDirect = (v: string | null | undefined): LugarDirect =>
  v === 'instagram' ? 'instagram' : 'conversas';

/** A tela Conversas mostra o Direct? (a aba Instagram mostra sempre). */
export const directEmConversas = (lugar: LugarDirect) => lugar === 'conversas';

/**
 * Fluxo do bot no Direct (pedido do dono em 11/12/2026): "whatsapp" usa o mesmo menu do
 * WhatsApp (padrão); "proprio" libera um menu só do Instagram, da conta toda, que começa como
 * cópia do menu do WhatsApp. Sem o fluxo próprio publicado, o Direct segue com o do WhatsApp.
 */
export const FLUXOS_INSTAGRAM = ['whatsapp', 'proprio'] as const;
export type FluxoInstagram = (typeof FLUXOS_INSTAGRAM)[number];

export const ROTULO_FLUXO_INSTAGRAM: Record<FluxoInstagram, string> = {
  whatsapp: 'Usar o do WhatsApp',
  proprio: 'Criar um diferente para o Instagram',
};

export const fluxoInstagramSchema = z.object({
  fluxo: z.enum(FLUXOS_INSTAGRAM, { error: 'Escolha o fluxo do bot no Instagram.' }),
});
export type FluxoInstagramEntrada = z.infer<typeof fluxoInstagramSchema>;

export const lerFluxoInstagram = (v: string | null | undefined): FluxoInstagram =>
  v === 'proprio' ? 'proprio' : 'whatsapp';

/** De que canal sai o menu que o bot usa no Direct. */
export const canalDoMenuNoDirect = (
  fluxo: FluxoInstagram,
  temFluxoPublicado: boolean,
): 'whatsapp' | 'instagram' =>
  fluxo === 'proprio' && temFluxoPublicado ? 'instagram' : 'whatsapp';

// ─── Conectar com o Instagram (ADR 0026, I5) ───────────────────────────────

/** O que volta da Meta para a tela /instagram/retorno, conferido no servidor. */
export const retornoInstagramSchema = z.object({
  codigo: z.string().trim().min(1).max(4000),
  estado: z.string().trim().min(1).max(2000),
});
export type RetornoInstagramEntrada = z.infer<typeof retornoInstagramSchema>;

/** O login liberou mais de uma conta: a que fica nesta unidade. */
export const escolhaInstagramSchema = z.object({ contaIg: z.string().trim().min(1).max(100) });
export type EscolhaInstagramEntrada = z.infer<typeof escolhaInstagramSchema>;

export type ResultadoLoginInstagram =
  | { tipo: 'conectado'; usuario: string }
  | { tipo: 'escolher'; contas: { id: string; usuario: string }[] };

/** Minutos para terminar o login na Meta e, se precisar, escolher a conta. */
export const VALIDADE_LOGIN_INSTAGRAM_MIN = 15;

/** Acompanhamento do pedido de exclusão (página pública, pelo código). */
export interface PedidoExclusaoPublico {
  codigo: string;
  recebidoEm: string;
  concluidoEm: string | null;
  encontrou: boolean;
}
export const CODIGO_EXCLUSAO_INSTAGRAM = /^[A-Z0-9]{20}$/;
