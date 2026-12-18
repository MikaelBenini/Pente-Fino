// Central de avisos (Etapa 15): cada papel recebe só o aviso em que precisa agir. Regras puras;
// o banco grava (packages/db/src/avisos.ts) e o worker manda para o celular de quem ligou o push.
import { z } from 'zod';
import type { ResumoUnidade } from './assistente.js';
import { formatarHora, formatarMoeda } from './formatacao.js';
import type { Papel } from './papeis.js';
import { NOME_FORMA, type FormaPagamento } from './esquemas-operacao.js';

export const TIPOS_AVISO = [
  'comandas_pendentes',
  'caixa_divergente',
  'caixa_sem_fechar',
  'caixa_fechado',
  'resumo_dia',
  'clube_online',
  'whatsapp_caiu',
  // Pedido do dono em 16/11/2026 ("dá para pôr mais coisa útil?"):
  'cliente_esperando',
  'contato_anuncio',
  'nota_baixa',
  // Proteção dos números (27/11/2026): as automáticas pararam por sinal de risco.
  'whatsapp_protegido',
  // Mentoria financeira (Fase 3, F5): serviço no prejuízo, clube arriscado, despesa subindo.
  'mentoria',
  // Academia (Fase 1c, A5): alunos com a mensalidade do plano de acesso vencida.
  'mensalidade_vencida',
  // IA do bot (Fase 4): gasto do mês em 50, 80 e 100% do limite.
  'ia_limite',
  // Instagram adicional (ADR 0026): a Meta recusou o token (vencido ou revogado).
  'instagram_caiu',
  // Agenda Google (ADR 0030): a pessoa tirou o acesso ou ele venceu.
  'agenda_google_caiu',
  // A pessoa moveu ou apagou o horário no Google: valeu aqui, ou voltou e por quê.
  'agenda_google_mexida',
  // Postagem do Instagram que a Meta não aceitou (I4).
  'instagram_postagem_falhou',
  // Clube online: o cartão do assinante foi recusado ou a cobrança venceu.
  'clube_atrasado',
  // Carteira de clientes (ADR 0040): cliente da pessoa pediu atendente ou escreveu de novo.
  'conversa_sua',
] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

export const NOME_TIPO_AVISO: Readonly<Record<TipoAviso, string>> = {
  comandas_pendentes: 'Comandas esperando confirmação de quem atendeu',
  caixa_divergente: 'Caixa do dia fechado com diferença',
  caixa_sem_fechar: 'Caixa que ficou sem fechar no fim do dia',
  caixa_fechado: 'Resumo do fechamento do caixa',
  resumo_dia: 'Resumo do dia da unidade',
  clube_online: 'Cliente que assinou o clube pelo link',
  whatsapp_caiu: 'WhatsApp da unidade desconectado (o bot parou)',
  whatsapp_protegido: 'Mensagens automáticas pausadas para proteger o número',
  mentoria: 'Alerta da mentoria (preço, clube ou despesa)',
  mensalidade_vencida: 'Alunos com a mensalidade vencida',
  ia_limite: 'Gasto do assistente com IA perto do limite do mês',
  instagram_caiu: 'Instagram da unidade desconectado (a Meta recusou o token)',
  agenda_google_caiu: 'Sua Agenda Google desconectada',
  agenda_google_mexida: 'Horário que você mudou pelo Google',
  instagram_postagem_falhou: 'Postagem do Instagram que não saiu',
  clube_atrasado: 'Cobrança do clube online que não passou',
  cliente_esperando: 'Cliente esperando resposta no WhatsApp',
  contato_anuncio: 'Contato novo que veio de anúncio',
  nota_baixa: 'Avaliação baixa (nota 1 ou 2)',
  conversa_sua: 'Cliente seu escrevendo no WhatsApp',
};

/** Assunto curto de cada aviso, para a etiqueta e o filtro da tela. */
export const ASSUNTO_AVISO: Readonly<Record<TipoAviso, string>> = {
  comandas_pendentes: 'Comandas',
  caixa_divergente: 'Caixa',
  caixa_sem_fechar: 'Caixa',
  caixa_fechado: 'Caixa',
  resumo_dia: 'Resumo',
  clube_online: 'Clube',
  whatsapp_caiu: 'WhatsApp',
  whatsapp_protegido: 'WhatsApp',
  mentoria: 'Mentoria',
  mensalidade_vencida: 'Clube',
  ia_limite: 'Assistente',
  instagram_caiu: 'Instagram',
  agenda_google_caiu: 'Agenda',
  agenda_google_mexida: 'Agenda',
  instagram_postagem_falhou: 'Instagram',
  clube_atrasado: 'Clube',
  cliente_esperando: 'WhatsApp',
  contato_anuncio: 'Anúncio',
  nota_baixa: 'Avaliação',
  conversa_sua: 'WhatsApp',
};

/**
 * Quem recebe, em ordem: o primeiro grupo que existir na unidade leva o aviso. Comandas
 * pendentes são da recepção; sem recepção na unidade, vão para o gestor e, sem gestor, ao dono.
 */
export const QUEM_RECEBE: Readonly<Record<TipoAviso, readonly (readonly Papel[])[]>> = {
  comandas_pendentes: [['recepcao'], ['gestor'], ['dono']],
  caixa_divergente: [['gestor', 'dono']],
  caixa_sem_fechar: [['gestor', 'dono']],
  caixa_fechado: [['dono', 'gestor']],
  resumo_dia: [['dono', 'gestor']],
  clube_online: [['dono', 'gestor']],
  whatsapp_caiu: [['dono', 'gestor']],
  whatsapp_protegido: [['dono', 'gestor']],
  mentoria: [['dono', 'gestor']],
  // A recepção cobra quando o aluno chega; dono e gestor acompanham.
  mensalidade_vencida: [['recepcao', 'gestor', 'dono']],
  ia_limite: [['dono', 'gestor']],
  // Só o dono conecta o Instagram (Configurações).
  instagram_caiu: [['dono']],
  // Vai só para quem conectou (`avisarAgendaGoogleCaiu`); aqui, quem pode escolher no Perfil.
  agenda_google_caiu: [['profissional', 'dono', 'gestor']],
  agenda_google_mexida: [['profissional', 'dono', 'gestor']],
  instagram_postagem_falhou: [['dono', 'gestor']],
  clube_atrasado: [['recepcao', 'gestor', 'dono']],
  // Quem responde as conversas: a recepção; sem ela, o gestor; sem ele, o dono.
  cliente_esperando: [['recepcao'], ['gestor'], ['dono']],
  contato_anuncio: [['recepcao', 'gestor', 'dono']],
  nota_baixa: [['dono', 'gestor']],
  // Vai só para o responsável da conversa (ADR 0040); aqui, quem pode escolher no Perfil.
  conversa_sua: [['profissional', 'recepcao', 'gestor', 'dono']],
};

/** A rotina das comandas pendentes roda a cada 15 minutos. */
export const INTERVALO_PENDENTES_MIN = 15;

export function destinatariosDoAviso(
  tipo: TipoAviso,
  pessoas: readonly { usuarioId: string; papeis: readonly Papel[] }[],
): string[] {
  for (const grupo of QUEM_RECEBE[tipo]) {
    const ids = pessoas
      .filter((p) => p.papeis.some((x) => grupo.includes(x)))
      .map((p) => p.usuarioId);
    if (ids.length) return [...new Set(ids)];
  }
  return [];
}

export interface AvisoNovo {
  tipo: TipoAviso;
  titulo: string;
  texto: string;
  link: string | null;
  /** Mesmo aviso, mesma chave: não repete para a mesma pessoa. */
  chave: string;
}

const primeiro = (n: string | null) => (n ? (n.trim().split(/\s+/)[0] ?? n) : 'Cliente');

/**
 * Uma vez por dia e unidade: quem está com a mensalidade do plano de acesso vencida nos últimos 30
 * dias (Fase 1c, A5). Sem ninguém, nada.
 */
export function avisoMensalidadesVencidas(d: {
  unidadeId: string;
  dia: string;
  alunos: readonly string[];
}): AvisoNovo | null {
  if (d.alunos.length === 0) return null;
  const nomes = d.alunos.slice(0, 3).map(primeiro);
  const mais = d.alunos.length > 3 ? ` e mais ${d.alunos.length - 3}` : '';
  const n = d.alunos.length;
  return {
    tipo: 'mensalidade_vencida',
    titulo: n === 1 ? '1 aluno com a mensalidade vencida' : `${n} alunos com a mensalidade vencida`,
    texto: `${nomes.join(', ')}${mais}. Cobre quando chegarem ou mande o Pix pelo Clube.`,
    link: '/clube',
    chave: `mensalidade_vencida:${d.unidadeId}:${d.dia}`,
  };
}

export function avisoComandasPendentes(d: {
  unidadeId: string;
  novas: readonly {
    comandaId: string;
    cliente: string | null;
    profissional: string;
    fim: string;
  }[];
  total: number;
}): AvisoNovo | null {
  if (d.novas.length === 0) return null;
  const [a, ...resto] = d.novas;
  const linha = `${primeiro(a!.cliente)} (${primeiro(a!.profissional)}, até ${formatarHora(a!.fim)})`;
  const mais = resto.length ? ` e mais ${resto.length}` : '';
  return {
    tipo: 'comandas_pendentes',
    titulo:
      d.novas.length === 1
        ? 'Comanda esperando confirmação'
        : `${d.novas.length} comandas esperando confirmação`,
    texto: `${linha}${mais}. ${d.total === 1 ? '1 comanda pendente' : `${d.total} comandas pendentes`} para resolver com quem atendeu.`,
    link: '/comandas',
    chave: `pendentes:${d.unidadeId}:${d.novas
      .map((n) => n.comandaId)
      .sort()
      .join(',')}`,
  };
}

/** Totais do fechamento: o recebido do dia por forma de pagamento (seção 7). */
export interface TotaisDoFechamento {
  totalRecebido: number;
  fechadas: number;
  porForma: { forma: FormaPagamento; total: number }[];
}

/** "R$ 1.230,00 recebidos em 18 comandas: Pix R$ 600,00, Dinheiro R$ 300,00." */
export function linhaDosTotais(t: TotaisDoFechamento): string {
  const formas = t.porForma
    .filter((f) => f.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((f) => `${NOME_FORMA[f.forma]} ${formatarMoeda(f.total)}`);
  return `${formatarMoeda(t.totalRecebido)} recebidos em ${t.fechadas} ${t.fechadas === 1 ? 'comanda' : 'comandas'}${formas.length ? `: ${formas.join(', ')}` : ''}.`;
}

/**
 * Resumo do fechamento do caixa (seção 7): sai para dono e gestor quando a recepção fecha o caixa
 * sem diferença. Com diferença, o aviso de diferença leva os mesmos totais (um aviso só).
 */
export function avisoCaixaFechado(d: {
  caixaId: string;
  unidade: string;
  dia: string;
  fechadoPor: string | null;
  totais: TotaisDoFechamento;
}): AvisoNovo {
  const ddmm = `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}`;
  return {
    tipo: 'caixa_fechado',
    titulo: `Caixa de ${ddmm} fechado · ${d.unidade}`,
    texto: `${linhaDosTotais(d.totais)} Gaveta conferida, sem diferença.${d.fechadoPor ? ` Fechado por ${primeiro(d.fechadoPor)}.` : ''}`,
    link: `/caixa?dia=${d.dia}`,
    chave: `caixa-fechado:${d.caixaId}`,
  };
}

export function avisoCaixaDivergente(d: {
  caixaId: string;
  unidade: string;
  dia: string;
  totalSistema: number;
  totalInformado: number;
  fechadoPor: string | null;
  totais?: TotaisDoFechamento;
  /** Conferência das outras formas (Fase 2, I4): só as que não bateram entram no aviso. */
  outras?: readonly { forma: FormaPagamento; diferenca: number }[];
}): AvisoNovo | null {
  const diferenca = d.totalInformado - d.totalSistema;
  const outras = (d.outras ?? []).filter((o) => o.diferenca !== 0);
  if (diferenca === 0 && outras.length === 0) return null;
  const ddmm = `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}`;
  const sobraOuFalta = (v: number) =>
    v > 0 ? `sobram ${formatarMoeda(v)}` : `faltam ${formatarMoeda(-v)}`;
  const gaveta =
    diferenca === 0
      ? ''
      : `${d.unidade}: sistema ${formatarMoeda(d.totalSistema)}, contado ${formatarMoeda(d.totalInformado)} (${sobraOuFalta(diferenca)}).`;
  const formas = outras
    .map((o) => `${NOME_FORMA[o.forma]}: ${sobraOuFalta(o.diferenca)}.`)
    .join(' ');
  return {
    tipo: 'caixa_divergente',
    titulo: `Caixa de ${ddmm} fechado com diferença`,
    texto: `${[gaveta || `${d.unidade}: a gaveta bateu.`, formas].filter(Boolean).join(' ')}${d.fechadoPor ? ` Fechado por ${primeiro(d.fechadoPor)}.` : ''}${d.totais ? ` ${linhaDosTotais(d.totais)}` : ''}`,
    link: `/caixa?dia=${d.dia}`,
    chave: `caixa:${d.caixaId}:${d.totalInformado}:${outras.map((o) => o.diferenca).join(',')}`,
  };
}

/**
 * O link que o aviso abre, já na unidade dele (revisão de 16/11/2026: o resumo da segunda unidade
 * abria o Início da unidade que estava selecionada). Vale também para os avisos antigos: o resumo
 * que apontava para /inicio passa a abrir o dia do resumo. O painel troca para a unidade do
 * `?unidade=` só se a pessoa tem acesso a ela; a API confere de novo em cada consulta.
 */
export function linkDoAviso(a: {
  tipo: string;
  link: string | null;
  chave: string;
  unidadeId: string | null;
}): string | null {
  let link = a.link;
  if (a.tipo === 'resumo_dia' && (link === '/inicio' || link === null)) {
    const dia = /:(\d{4}-\d{2}-\d{2})$/.exec(a.chave)?.[1];
    link = dia ? `/dia?dia=${dia}` : '/inicio';
  }
  if (!link || !a.unidadeId || /[?&]unidade=/.test(link)) return link;
  return `${link}${link.includes('?') ? '&' : '?'}unidade=${a.unidadeId}`;
}

/** Esperando resposta da equipe há este tempo, o aviso sai (a rotina roda a cada 15 min). */
export const ESPERA_PARA_AVISAR_MIN = 10;

/** Cliente pediu atendente no WhatsApp e ninguém respondeu ainda. */
export function avisoClienteEsperando(d: {
  unidadeId: string;
  sessaoId: string;
  cliente: string;
  desde: string;
  minutos: number;
  /** Instagram (ADR 0026): escreveu no Direct (sem o bot lá, espera a equipe desde a 1ª). */
  canal?: 'whatsapp' | 'instagram';
}): AvisoNovo {
  const instagram = d.canal === 'instagram';
  return {
    tipo: 'cliente_esperando',
    titulo: `${d.cliente} espera resposta no ${instagram ? 'Instagram' : 'WhatsApp'}`,
    texto: instagram
      ? `Escreveu no Direct há ${d.minutos} min e ninguém respondeu ainda. Responda na aba Instagram (a Meta só deixa responder até 24 horas).`
      : `Pediu atendente há ${d.minutos} min e ninguém respondeu ainda. Responda em Conversas.`,
    // A aba Instagram mostra o Direct sempre (Conversas, só se o dono quiser).
    link: instagram ? '/instagram' : '/conversas',
    chave: `esperando:${d.sessaoId}:${d.desde}`,
  };
}

/**
 * Carteira de clientes (ADR 0040): o cliente da pessoa pediu atendente (uma vez por pedido) ou
 * escreveu com a conversa na equipe (no máximo um aviso por hora e conversa).
 */
export function avisoConversaSua(d: {
  sessaoId: string;
  cliente: string;
  /** Início da espera (pediu atendente) ou null (escreveu com a conversa já na equipe). */
  pediuEm: string | null;
  agora: Date;
}): AvisoNovo {
  return {
    tipo: 'conversa_sua',
    titulo: d.pediuEm
      ? `${d.cliente} quer falar com você no WhatsApp`
      : `${d.cliente} escreveu no WhatsApp`,
    texto: d.pediuEm
      ? 'Seu cliente pediu atendente. Responda em Conversas.'
      : 'Mensagem nova numa conversa sua. Responda em Conversas.',
    link: '/conversas',
    chave: d.pediuEm
      ? `sua:${d.sessaoId}:${d.pediuEm}`
      : `sua:${d.sessaoId}:${d.agora.toISOString().slice(0, 13)}`,
  };
}

/** Alguém chegou pelo anúncio (o WhatsApp marcou, ou a frase do anúncio abriu a conversa). */
export function avisoContatoAnuncio(d: {
  sessaoId: string;
  desde: string;
  cliente: string;
  titulo: string | null;
}): AvisoNovo {
  return {
    tipo: 'contato_anuncio',
    titulo: `Contato novo de anúncio: ${d.cliente}`,
    texto: d.titulo
      ? `Chegou pelo anúncio "${d.titulo}". Acompanhe em Conversas.`
      : 'Chegou por um anúncio. Acompanhe em Conversas.',
    link: '/conversas',
    chave: `anuncio:${d.sessaoId}:${d.desde}`,
  };
}

/** Nota 1 ou 2 depois do atendimento. */
export function avisoNotaBaixa(d: {
  avaliacaoId: string;
  cliente: string;
  profissional: string;
  nota: number;
  comentario: string | null;
}): AvisoNovo {
  return {
    tipo: 'nota_baixa',
    titulo: `Nota ${d.nota} de ${d.cliente}`,
    texto: `Atendimento com ${d.profissional}.${d.comentario ? ` "${d.comentario.slice(0, 140)}"` : ' Sem comentário.'} Vale falar com o cliente.`,
    link: '/resultados',
    chave: `nota:${d.avaliacaoId}`,
  };
}

export interface AvisoDetalhe {
  id: string;
  tipo: TipoAviso;
  titulo: string;
  texto: string;
  link: string | null;
  criadoEm: string;
  lidoEm: string | null;
}

export interface CaixaDeAvisos {
  naoLidos: number;
  avisos: AvisoDetalhe[];
}

// ─── Fim do dia ───────────────────────────────────────────────────────────

/** O fim do dia da unidade é meia hora depois do último turno de hoje. */
export const DEPOIS_DO_EXPEDIENTE_MIN = 30;

/** Minuto (desde 00:00) em que o dia da unidade acaba; null = sem expediente hoje. */
export function fimDoDiaDaUnidade(turnos: readonly { fimMin: number }[]): number | null {
  if (turnos.length === 0) return null;
  return Math.min(24 * 60 - 1, Math.max(...turnos.map((t) => t.fimMin)) + DEPOIS_DO_EXPEDIENTE_MIN);
}

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Linhas do resumo do dia (aviso e e-mail): sem emoji, uma informação por linha. */
export function linhasDoResumo(r: ResumoUnidade): string[] {
  const ticket =
    r.clientes > 0 ? ` · ticket ${formatarMoeda(Math.round(r.faturamento / r.clientes))}` : '';
  return [
    `Hoje: ${formatarMoeda(r.faturamento)} em ${r.clientes} ${r.clientes === 1 ? 'cliente' : 'clientes'}${ticket}.`,
    ...(r.mes
      ? [
          `Mês: ${formatarMoeda(r.mes.faturamento)} até hoje, projeção de ${formatarMoeda(r.mes.projecao)}.`,
        ]
      : []),
    ...(r.faltas > 0 ? [`${r.faltas} ${r.faltas === 1 ? 'falta' : 'faltas'}.`] : []),
    ...(r.notasBaixas > 0
      ? [`${r.notasBaixas} ${r.notasBaixas === 1 ? 'nota baixa' : 'notas baixas'} para resolver.`]
      : []),
    ...(r.abertas > 0
      ? [`${r.abertas} ${r.abertas === 1 ? 'comanda esperando' : 'comandas esperando'} fechamento.`]
      : []),
  ];
}

export function avisoResumoDoDia(d: {
  unidadeId: string;
  dia: string;
  resumo: ResumoUnidade;
}): AvisoNovo {
  return {
    tipo: 'resumo_dia',
    titulo: `Resumo de ${ddmm(d.dia)} · ${d.resumo.unidade}`,
    texto: linhasDoResumo(d.resumo).join(' '),
    // O resumo daquele dia, não o de hoje (revisão de 16/11/2026).
    link: `/dia?dia=${d.dia}`,
    chave: `resumo:${d.unidadeId}:${d.dia}`,
  };
}

export function avisoCaixaSemFechar(d: {
  unidadeId: string;
  unidade: string;
  dia: string;
  recebido: number;
}): AvisoNovo | null {
  if (d.recebido <= 0) return null;
  return {
    tipo: 'caixa_sem_fechar',
    titulo: `Caixa de ${ddmm(d.dia)} ainda aberto`,
    texto: `${d.unidade}: o expediente acabou e o caixa não foi fechado (${formatarMoeda(d.recebido)} recebidos hoje). Conte a gaveta e feche.`,
    link: `/caixa?dia=${d.dia}`,
    chave: `caixa-aberto:${d.unidadeId}:${d.dia}`,
  };
}

/** E-mail do resumo do dia (para quem escolheu receber por e-mail no Perfil). */
export function emailResumoDoDia(d: {
  nome: string;
  dia: string;
  resumo: ResumoUnidade;
  link: string;
}): { assunto: string; texto: string } {
  const primeiroNome = d.nome.trim().split(/\s+/)[0] ?? d.nome;
  return {
    assunto: `Resumo de ${ddmm(d.dia)} · ${d.resumo.unidade}`,
    texto: [
      `Oi, ${primeiroNome}.`,
      '',
      ...linhasDoResumo(d.resumo),
      '',
      `Ver no painel: ${d.link}`,
      '',
      'Para parar de receber, desligue em Perfil → Notificações.',
    ].join('\n'),
  };
}

// ─── Preferências (Perfil → Notificações) ───────────────────────────────────────

export const preferenciasAvisosSchema = z.object({
  /** Tipo → vai para o celular? Sem a chave, vai (padrão ligado). */
  celular: z.partialRecord(z.enum(TIPOS_AVISO), z.boolean()).default({}),
  resumoPorEmail: z.boolean().default(false),
  /** Segunda de manhã: a semana do número de WhatsApp (dono e gestor; padrão ligado). */
  semanaWhatsappPorEmail: z.boolean().default(true),
  /**
   * Dia 1º: o relatório do mês em PDF (só o dono). Desligado até o dono escolher como receber
   * (pedido do dono em 12/12/2026: o cliente decide se recebe ou não). Por WhatsApp, vai pelo assistente da equipe; sem
   * ele ligado, ou com o número fora do ar, vai por e-mail.
   */
  relatorioMensal: z.enum(['whatsapp', 'email', 'nao']).default('nao'),
  /** Segunda: o raio-X da semana no WhatsApp (só o dono, com o assistente ligado). Desligado até ele ligar. */
  raioXSemanal: z.boolean().default(false),
  /** Horário novo, remarcado ou cancelado na minha agenda (quem atende). */
  agendaNoCelular: z.boolean().default(true),
});
export type PreferenciasAvisos = z.infer<typeof preferenciasAvisosSchema>;

/** Lê o JSON do banco sem quebrar com lixo antigo: o que não vale vira o padrão. */
export function lerPreferenciasAvisos(json: unknown): PreferenciasAvisos {
  const r = preferenciasAvisosSchema.safeParse(json ?? {});
  return r.success ? r.data : preferenciasAvisosSchema.parse({});
}

export const vaiParaOCelular = (p: PreferenciasAvisos, tipo: TipoAviso) =>
  p.celular[tipo] !== false;

/** Os tipos de aviso que fazem sentido para quem tem estes papéis (para o Perfil). */
export function tiposDoPapel(papeis: readonly Papel[]): TipoAviso[] {
  return TIPOS_AVISO.filter((t) => QUEM_RECEBE[t].some((g) => g.some((p) => papeis.includes(p))));
}

// ─── Alertas da mentoria (Fase 3, F5) ───────────────────────────────────────

/** Despesa subindo: três meses seguidos, cada um maior que o anterior (o primeiro com valor). */
export const despesaSubindo = (valores: readonly number[]): boolean =>
  valores.length >= 3 && valores[0]! > 0 && valores.slice(1).every((v, i) => v > valores[i]!);

/**
 * Os alertas da semana de uma unidade (conferidos na segunda às 9 h). Chave por mês: cada alerta
 * sai no máximo uma vez por mês, mesmo conferido toda semana.
 */
export function avisosDaMentoria(d: {
  unidadeId: string;
  mes: string;
  servicosNoPrejuizo: readonly string[];
  planosArriscados: readonly { nome: string; explicacao: string }[];
  despesasSubindo: readonly { categoria: string; valores: readonly number[] }[];
}): AvisoNovo[] {
  const lista: AvisoNovo[] = [];
  const brl = (c: number) =>
    `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (d.servicosNoPrejuizo.length) {
    const n = d.servicosNoPrejuizo.length;
    lista.push({
      tipo: 'mentoria',
      titulo: n === 1 ? 'Um serviço está no prejuízo' : `${n} serviços estão no prejuízo`,
      texto: `${d.servicosNoPrejuizo.slice(0, 3).join(', ')}${n > 3 ? ' e outros' : ''}: o preço não paga o tempo, a comissão e o produto. Veja quanto cobrar.`,
      link: '/mentoria',
      chave: `mentoria:servicos:${d.unidadeId}:${d.mes}`,
    });
  }
  for (const p of d.planosArriscados)
    lista.push({
      tipo: 'mentoria',
      titulo: `Clube "${p.nome}" está arriscado`,
      texto: p.explicacao,
      link: '/mentoria',
      chave: `mentoria:clube:${d.unidadeId}:${p.nome}:${d.mes}`,
    });
  for (const c of d.despesasSubindo)
    lista.push({
      tipo: 'mentoria',
      titulo: `"${c.categoria}" subiu 3 meses seguidos`,
      texto: `${c.valores.map(brl).join(' → ')}. Vale conferir o que mudou.`,
      link: '/financeiro',
      chave: `mentoria:despesa:${d.unidadeId}:${c.categoria}:${d.mes}`,
    });
  return lista;
}
