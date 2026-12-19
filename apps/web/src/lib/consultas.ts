'use client';

import type {
  Funcao,
  Licenca,
  Segmento,
  CaixaDeAvisos,
  ConfigPrecoLivre,
  SaudeDaConta,
  OcupacaoDaUnidade,
  DiaCalendario,
  ProfissionalDetalhe,
  ServicoDetalhe,
  TabelaPrecos,
  UnidadeDetalhe,
  UsuarioEquipe,
  ResumoAnuncios,
} from '@pente-fino/shared';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from './api';
import { usePrecosDoServidor } from './precos-do-servidor';
import type {
  AssinaturaDetalhe,
  ConexaoBot,
  EstadoNumeroWhatsapp,
  NumerosDaUnidade,
  EstadoDaConta,
  EnvioParaCliente,
  EstadoBot,
  EtiquetaDetalhe,
  EtiquetasWhatsapp,
  ListaConversas,
  MetricasAtendimentoNaTela,
  EstadoConversaRegistro,
  TrocaDeResponsavel,
  CarteiraNaTela,
  MensagemDoCliente,
  ResumoDoDia,
  ResumoDoMes,
  FichaProfissional,
  FixaParaCopiar,
  DespesaDetalhe,
  DesempenhoBarbeiro,
  ExtratoComissao,
  MetaDetalhe,
  PainelBarbeiro,
  RespostaIndicadores,
  RespostaLucratividade,
  LinhaCanal,
  ResumoAvaliacoes,
  ResumoComissao,
} from '@pente-fino/shared';

import type {
  Agenda,
  CaixaDia,
  ClienteDetalhe,
  ClienteResumo,
  ComandaDetalhe,
  ComandaResumo,
  HorarioLivre,
  ProdutoDetalhe,
} from '@pente-fino/shared';
import {
  temComissoes,
  recursoDaConta,
  type Recurso,
  type PlanoConta,
  type TabelaPrecosPlanos,
} from '@pente-fino/shared';

export interface ContaResumo {
  licenca: Licenca;
  segmento: Segmento;
  funcoes: Funcao[];
  /** Fase 1c (A5): tolerância do check-in depois do vencimento, em dias. */
  checkinCarenciaDias: number;
  id: string;
  nome: string;
  plano: PlanoConta;
  ciclo: 'mensal' | 'anual';
  status: string;
  /** Fim do teste grátis (ISO), quando a conta está em teste. */
  testeAte: string | null;
  uso: { unidades: number; profissionais: number };
  limites: { unidades: number | null; profissionais: number | null };
}

export const chaves = {
  conta: ['conta'] as const,
  unidades: ['unidades'] as const,
  calendario: (unidadeId: string, de: string, ate: string) =>
    ['calendario', unidadeId, de, ate] as const,
  usuarios: ['usuarios'] as const,
  servicos: ['servicos'] as const,
  precoLivre: ['servicos', 'preco-livre'] as const,
  precos: ['precos'] as const,
  profissionais: ['profissionais'] as const,
};

/** Preço livre: se o barbeiro também digita o valor (Serviços → Catálogo). */
export const useConfigPrecoLivre = () =>
  useQuery({
    queryKey: chaves.precoLivre,
    queryFn: () => api<ConfigPrecoLivre>('servicos/preco-livre'),
  });

export const useConta = () =>
  useQuery({ queryKey: chaves.conta, queryFn: () => api<ContaResumo>('conta') });
export const useUnidadesDetalhe = () =>
  useQuery({ queryKey: chaves.unidades, queryFn: () => api<UnidadeDetalhe[]>('unidades') });
export const useUsuariosEquipe = () =>
  useQuery({ queryKey: chaves.usuarios, queryFn: () => api<UsuarioEquipe[]>('usuarios') });
export const useServicos = () =>
  useQuery({ queryKey: chaves.servicos, queryFn: () => api<ServicoDetalhe[]>('servicos') });
export const usePrecos = () =>
  useQuery({ queryKey: chaves.precos, queryFn: () => api<TabelaPrecos>('precos') });
/** `ativo` = false não busca (ex.: barbeiro na tela de Serviços, que não vê a margem). */
export const useProfissionais = (ativo = true) =>
  useQuery({
    queryKey: chaves.profissionais,
    queryFn: () => api<ProfissionalDetalhe[]>('profissionais'),
    enabled: ativo,
  });

export function useCalendario(unidadeId: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: chaves.calendario(unidadeId ?? '', de, ate),
    queryFn: () => api<DiaCalendario[]>(`unidades/${unidadeId}/calendario?de=${de}&ate=${ate}`),
    enabled: !!unidadeId,
  });
}

/** Mutação que, ao dar certo, atualiza as listas afetadas. */
export function useAcao<E, S>(fn: (entrada: E) => Promise<S>, invalidar: QueryKey[]) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all(invalidar.map((queryKey) => cliente.invalidateQueries({ queryKey })));
    },
  });
}

// ─── Operação (6B) ────────────────────────────────────────────────────────

export const chavesOperacao = {
  clientes: ['clientes'] as const,
  agenda: ['agenda'] as const,
  comandas: ['comandas'] as const,
  caixa: ['caixa'] as const,
  produtos: ['produtos'] as const,
};

export const useProdutos = () =>
  useQuery({ queryKey: chavesOperacao.produtos, queryFn: () => api<ProdutoDetalhe[]>('produtos') });

export const chaveEtiquetas = ['etiquetas'] as const;
/** Etiquetas de cliente (ADR 0028), com quantos têm cada uma. */
export const useEtiquetas = (ativo = true) =>
  useQuery({
    queryKey: chaveEtiquetas,
    queryFn: () => api<EtiquetaDetalhe[]>('etiquetas'),
    enabled: ativo,
  });

export const chaveEtiquetasWhatsapp = (unidadeId: string) =>
  ['etiquetas-whatsapp', unidadeId] as const;
/** Etiquetas do WhatsApp Business no número da unidade (ADR 0032); o servidor relê a cada minuto. */
export const useEtiquetasWhatsapp = (unidadeId: string) =>
  useQuery({
    queryKey: chaveEtiquetasWhatsapp(unidadeId),
    queryFn: () => api<EtiquetasWhatsapp>(`bot/etiquetas-whatsapp/${unidadeId}`),
    refetchInterval: 30_000,
  });

export function useClientes(busca: string, etiquetaId = '') {
  return useQuery({
    queryKey: [...chavesOperacao.clientes, 'lista', busca, etiquetaId],
    queryFn: () =>
      api<ClienteResumo[]>(
        `clientes?busca=${encodeURIComponent(busca)}${etiquetaId ? `&etiquetaId=${etiquetaId}` : ''}`,
      ),
    placeholderData: (anterior) => anterior,
  });
}

export function useCliente(id: string | null) {
  return useQuery({
    queryKey: [...chavesOperacao.clientes, id],
    queryFn: () => api<ClienteDetalhe>(`clientes/${id}`),
    enabled: !!id,
  });
}

export function useAgenda(unidadeId: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesOperacao.agenda, unidadeId, de, ate],
    queryFn: () => api<Agenda>(`agenda?unidadeId=${unidadeId}&de=${de}&ate=${ate}`),
    enabled: !!unidadeId,
    refetchInterval: 60_000,
  });
}

export function useLivres(
  unidadeId: string | null,
  data: string,
  duracaoMin: number,
  profissionalId?: string,
) {
  return useQuery({
    queryKey: [...chavesOperacao.agenda, 'livres', unidadeId, data, duracaoMin, profissionalId],
    queryFn: () =>
      api<HorarioLivre[]>(
        `agenda/horarios-livres?unidadeId=${unidadeId}&data=${data}&duracaoMin=${duracaoMin}${profissionalId ? `&profissionalId=${profissionalId}` : ''}`,
      ),
    enabled: !!unidadeId && !!data && duracaoMin > 0,
  });
}

export function useComandas(unidadeId: string | null, data: string) {
  return useQuery({
    queryKey: [...chavesOperacao.comandas, unidadeId, data],
    queryFn: () =>
      api<ComandaResumo[]>(`comandas?data=${data}${unidadeId ? `&unidadeId=${unidadeId}` : ''}`),
    refetchInterval: 30_000,
  });
}

export function useComanda(id: string | null) {
  return useQuery({
    queryKey: [...chavesOperacao.comandas, 'detalhe', id],
    queryFn: () => api<ComandaDetalhe>(`comandas/${id}`),
    enabled: !!id,
  });
}

export function useCaixa(unidadeId: string | null, data: string) {
  return useQuery({
    queryKey: [...chavesOperacao.caixa, unidadeId, data],
    queryFn: () => api<CaixaDia>(`caixa?unidadeId=${unidadeId}&data=${data}`),
    enabled: !!unidadeId,
  });
}

/** Tudo que muda quando uma comanda muda. */
export const INVALIDAR_OPERACAO = [
  chavesOperacao.comandas,
  chavesOperacao.agenda,
  chavesOperacao.caixa,
  chavesOperacao.clientes,
];

// ─── Resultados (6C) ──────────────────────────────────────────────────────

export const chavesResultados = {
  indicadores: ['indicadores'] as const,
  despesas: ['despesas'] as const,
  comissoes: ['comissoes'] as const,
  metas: ['metas'] as const,
  me: ['me'] as const,
  desempenho: ['desempenho'] as const,
};

const comUnidade = (unidade: string | null) =>
  unidade && unidade !== 'todas' ? `&unidadeId=${unidade}` : '';

export function useIndicadores(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, unidade, de, ate],
    queryFn: () =>
      api<RespostaIndicadores>(`indicadores?de=${de}&ate=${ate}${comUnidade(unidade)}`),
  });
}

export function useLucratividade(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, 'lucro', unidade, de, ate],
    queryFn: () =>
      api<RespostaLucratividade>(`lucratividade?de=${de}&ate=${ate}${comUnidade(unidade)}`),
    enabled: useLiberado('lucroReal'),
  });
}

export function useMetas(unidade: string | null, mes: string) {
  return useQuery({
    queryKey: [...chavesResultados.metas, unidade, mes],
    queryFn: () => api<MetaDetalhe[]>(`metas?mes=${mes}${comUnidade(unidade)}`),
  });
}

export function useDespesas(unidade: string | null, mes: string) {
  return useQuery({
    queryKey: [...chavesResultados.despesas, unidade, mes],
    queryFn: () => api<DespesaDetalhe[]>(`despesas?mes=${mes}${comUnidade(unidade)}`),
  });
}

/** Prévia do "Copiar fixas do mês anterior" (só quando o diálogo está aberto). */
export function useFixasParaCopiar(unidade: string | null, mes: string, ativo: boolean) {
  return useQuery({
    queryKey: [...chavesResultados.despesas, 'fixas-para-copiar', unidade, mes],
    queryFn: () =>
      api<FixaParaCopiar[]>(`despesas/fixas-para-copiar?mes=${mes}${comUnidade(unidade)}`),
    enabled: ativo,
  });
}

export const useCategoriasDespesa = () =>
  useQuery({
    queryKey: [...chavesResultados.despesas, 'categorias'],
    queryFn: () =>
      api<{ id: string; nome: string; grupo: DespesaDetalhe['grupo'] }[]>('categorias-despesa'),
  });

export function useResumoComissoes(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.comissoes, unidade, de, ate],
    queryFn: () => api<ResumoComissao[]>(`comissoes?de=${de}&ate=${ate}${comUnidade(unidade)}`),
    enabled: useLiberado('comissoes'),
  });
}

export function useExtrato(profissionalId: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.comissoes, 'extrato', profissionalId, de, ate],
    queryFn: () => api<ExtratoComissao>(`comissoes/${profissionalId}/extrato?de=${de}&ate=${ate}`),
    enabled: useLiberado('comissoes') && !!profissionalId,
  });
}

export const useMeHoje = () =>
  useQuery({
    queryKey: [...chavesResultados.me, 'hoje'],
    queryFn: () => api<PainelBarbeiro>('me/hoje'),
    refetchInterval: 60_000,
  });
export const useMeDesempenho = (mes: string) =>
  useQuery({
    queryKey: [...chavesResultados.me, 'desempenho', mes],
    queryFn: () => api<DesempenhoBarbeiro>(`me/desempenho?mes=${mes}`),
  });
export const useMeComissoes = (de: string, ate: string) =>
  useQuery({
    queryKey: [...chavesResultados.me, 'comissoes', de, ate],
    queryFn: () => api<ExtratoComissao[]>(`me/comissoes?de=${de}&ate=${ate}`),
    enabled: useLiberado('comissoes'),
  });

/** Ficha do profissional (dono, gestor da unidade ou o próprio barbeiro). */
export const useFichaProfissional = (id: string | null, de: string, ate: string) =>
  useQuery({
    queryKey: [...chavesResultados.desempenho, 'ficha', id, de, ate],
    queryFn: () => api<FichaProfissional>(`profissionais/${id}/desempenho?de=${de}&ate=${ate}`),
    enabled: useLiberado('fichaProfissional') && !!id,
  });

/** Ranking da equipe no período; unidade ativa ou a rede inteira. */
const comProfissional = (id: string | null) => (id ? `&profissionalId=${id}` : '');

/** O que tem para o dia e o que já foi feito; atualiza sozinho a cada minuto. */
/** Saúde da conta no Início (seção 7): caixa de dia anterior aberto e comandas paradas. */
export const useSaudeConta = (unidade: string | null, ativo: boolean) =>
  useQuery({
    queryKey: [...chavesResultados.desempenho, 'saude', unidade],
    queryFn: () =>
      api<SaudeDaConta>(
        `resumo/saude${unidade && unidade !== 'todas' ? `?unidadeId=${unidade}` : ''}`,
      ),
    enabled: ativo,
    refetchInterval: 5 * 60_000,
  });

export const useResumoDia = (unidade: string | null, data: string, profissional: string | null) =>
  useQuery({
    queryKey: [...chavesResultados.desempenho, 'dia', unidade, data, profissional],
    queryFn: () =>
      api<ResumoDoDia>(
        `resumo/dia?data=${data}${comUnidade(unidade)}${comProfissional(profissional)}`,
      ),
    refetchInterval: 60_000,
  });

export const useResumoMes = (unidade: string | null, mes: string, profissional: string | null) =>
  useQuery({
    queryKey: [...chavesResultados.desempenho, 'mes', unidade, mes, profissional],
    queryFn: () =>
      api<ResumoDoMes>(
        `resumo/mes?mes=${mes}${comUnidade(unidade)}${comProfissional(profissional)}`,
      ),
  });

export const chaveBot = ['bot'] as const;
/** Menu publicado e rascunho, mensagens prontas e horário das unidades. */
export const useBot = (ativo = true, unidadeId: string | null = null) =>
  useQuery({
    // Padrão da barbearia ou uma unidade (decisão do dono em 16/11/2026).
    // "instagram": o fluxo próprio do Direct (pedido do dono em 11/12/2026).
    queryKey: unidadeId ? [...chaveBot, 'escopo', unidadeId] : chaveBot,
    queryFn: () =>
      api<EstadoBot>(
        unidadeId === 'instagram'
          ? 'bot?canal=instagram'
          : unidadeId?.startsWith('etiqueta:')
            ? `bot?etiquetaId=${unidadeId.slice(9)}`
            : unidadeId
              ? `bot?unidadeId=${unidadeId}`
              : 'bot',
      ),
    enabled: ativo,
  });

/** Conexão do WhatsApp da unidade. Enquanto espera a leitura do QR, consulta a cada 3 s. */
export const useConexaoBot = (unidadeId: string, ativo: boolean) =>
  useQuery({
    queryKey: [...chaveBot, 'conexao', unidadeId],
    queryFn: () => api<ConexaoBot>(`bot/conexao/${unidadeId}`),
    enabled: ativo,
    refetchInterval: (q) => (q.state.data?.status === 'aguardando_qr' ? 3_000 : false),
  });

/** Números de WhatsApp da unidade (ADR 0042): o principal e os a mais. */
export const useNumerosWhatsapp = (unidadeId: string, ativo: boolean) =>
  useQuery({
    queryKey: [...chaveBot, 'numeros', unidadeId],
    queryFn: () => api<NumerosDaUnidade>(`bot/numeros/${unidadeId}`),
    enabled: ativo,
  });

/** Estado de um número a mais, consultando o WhatsApp; a cada 3 s enquanto espera o QR. */
export const useEstadoNumero = (unidadeId: string, id: string, ativo: boolean) =>
  useQuery({
    queryKey: [...chaveBot, 'numeros', unidadeId, id],
    queryFn: () => api<EstadoNumeroWhatsapp>(`bot/numeros/${unidadeId}/${id}`),
    enabled: ativo,
    refetchInterval: (q) => (q.state.data?.status === 'aguardando_qr' ? 3_000 : false),
  });

/** Conversa do WhatsApp com o cliente (recepção, gestor e dono). */
export const useMensagensCliente = (clienteId: string | null, ativo: boolean) =>
  useQuery({
    queryKey: [...chavesOperacao.clientes, clienteId, 'mensagens'],
    queryFn: () => api<MensagemDoCliente[]>(`clientes/${clienteId}/mensagens`),
    enabled: !!clienteId && ativo,
  });

// ─── Conversas do bot (recepção, gestor e dono) ───────────────────────────

export const chaveConversas = ['conversas'] as const;

/**
 * Lista da unidade; consulta a cada 15 s para a fila de quem espera atendente andar sozinha.
 * `canal: 'instagram'` = só o Direct (aba Instagram).
 */
export const useConversas = (
  unidade: string,
  ativo = true,
  canal?: 'instagram',
  /** Só as conversas de um número da unidade (ADR 0042). */
  numero?: string,
) =>
  useQuery({
    queryKey: [...chaveConversas, 'lista', unidade, canal ?? 'conversas', numero ?? 'todos'],
    queryFn: () => {
      const q = new URLSearchParams();
      if (unidade !== 'todas') q.set('unidadeId', unidade);
      if (canal) q.set('canal', canal);
      if (numero) q.set('numero', numero);
      const s = q.toString();
      return api<ListaConversas>(`conversas${s ? `?${s}` : ''}`);
    },
    enabled: ativo,
    refetchInterval: 15_000,
  });

/** Números do atendimento no período (dono e gestor). */
export const useMetricasAtendimento = (unidade: string, de: string, ate: string, ativo = true) =>
  useQuery({
    queryKey: [...chaveConversas, 'metricas', unidade, de, ate],
    queryFn: () => {
      const q = new URLSearchParams({ de, ate });
      if (unidade !== 'todas') q.set('unidadeId', unidade);
      return api<MetricasAtendimentoNaTela>(`conversas/metricas?${q}`);
    },
    enabled: ativo,
    refetchInterval: 60_000,
  });

/** Mensagens da conversa aberta, a cada 5 s (a resposta do cliente aparece sem recarregar). */
export const useMensagensConversa = (id: string | null) =>
  useQuery({
    queryKey: [...chaveConversas, 'mensagens', id],
    queryFn: () => api<MensagemDoCliente[]>(`conversas/${id}/mensagens`),
    enabled: !!id,
    refetchInterval: 5_000,
  });

/** Histórico do estado da conversa aberta (testes de 19/11/2026). */
export const useEstadosConversa = (id: string | null) =>
  useQuery({
    queryKey: [...chaveConversas, 'estados', id],
    queryFn: () => api<EstadoConversaRegistro[]>(`conversas/${id}/estados`),
    enabled: !!id,
    refetchInterval: 15_000,
  });

/** Quem já respondeu por esta conversa (carteira de clientes, ADR 0040). */
export const useTrocasDeResponsavel = (id: string | null, ativo = true) =>
  useQuery({
    queryKey: [...chaveConversas, 'responsaveis', id],
    queryFn: () => api<TrocaDeResponsavel[]>(`conversas/${id}/responsaveis`),
    enabled: !!id && ativo,
  });

/** Como as conversas se dividem e quem atende (Equipe → Dividir as conversas). */
export const useCarteira = (ativo = true) =>
  useQuery({
    queryKey: [...chaveConversas, 'carteira'],
    queryFn: () => api<CarteiraNaTela>('conversas/carteira'),
    enabled: ativo,
  });

/** Dá para mandar pelo número da barbearia? Consulta só com a janela aberta. */
export const useEnvioParaCliente = (clienteId: string, ativo: boolean) =>
  useQuery({
    queryKey: [...chaveConversas, 'cliente', clienteId],
    queryFn: () => api<EnvioParaCliente>(`conversas/cliente/${clienteId}`),
    enabled: ativo,
  });

/** Avaliações da barbearia no período (dono e gestor). */
export function useAvaliacoes(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, 'avaliacoes', unidade, de, ate],
    queryFn: () => api<ResumoAvaliacoes>(`avaliacoes?de=${de}&ate=${ate}${comUnidade(unidade)}`),
    enabled: useLiberado('avaliacoes'),
  });
}

// ─── Assinatura do Pente Fino ─────────────────────────────────────────────

/** O plano da conta tem o recurso? (false enquanto carrega: não chama a API do recurso.) */
function useLiberado(r: Recurso): boolean {
  const situacao = useSituacaoConta().data;
  return situacao !== undefined && recursoDaConta(situacao, r);
}

export const chaveAssinatura = ['assinatura'] as const;

/** Situação da conta para o aviso do painel (todos os papéis); revê a cada 5 minutos. */
export const useSituacaoConta = (ativo = true) =>
  useQuery({
    queryKey: [...chaveAssinatura, 'situacao'],
    queryFn: () => api<EstadoDaConta>('conta/situacao'),
    enabled: ativo,
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  });

/** Aba Assinatura (só o dono). */
export const useAssinatura = (ativo: boolean) =>
  useQuery({
    queryKey: [...chaveAssinatura, 'detalhe'],
    queryFn: () => api<AssinaturaDetalhe>('conta/assinatura'),
    enabled: ativo,
  });

/** Por onde os clientes marcam (dono e gestor). */
export function useCanais(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, 'canais', unidade, de, ate],
    queryFn: () => api<LinhaCanal[]>(`canais?de=${de}&ate=${ate}${comUnidade(unidade)}`),
    enabled: useLiberado('canais'),
  });
}

/** Clientes de anúncio no período (sugestão aprovada em 16/11/2026). */
export function useAnuncios(unidade: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, 'anuncios', unidade, de, ate],
    queryFn: () => api<ResumoAnuncios>(`anuncios?de=${de}&ate=${ate}${comUnidade(unidade)}`),
  });
}

/** Ocupação de uma unidade (cadeiras × expediente) no período; só conta até hoje. */
export function useOcupacao(unidadeId: string | null, de: string, ate: string) {
  return useQuery({
    queryKey: [...chavesResultados.indicadores, 'ocupacao', unidadeId, de, ate],
    queryFn: () => api<OcupacaoDaUnidade>(`ocupacao?unidadeId=${unidadeId}&de=${de}&ate=${ate}`),
    enabled: !!unidadeId,
  });
}

// ─── Central de avisos ────────────────────────────────────────────────────

export const chaveAvisos = ['avisos'] as const;

/** Meus avisos; revê a cada minuto (a rotina das pendentes roda de 15 em 15). */
export const useAvisos = () =>
  useQuery({
    queryKey: chaveAvisos,
    queryFn: () => api<CaixaDeAvisos>('avisos'),
    refetchInterval: 60_000,
  });

/** Preços dos planos que valem hoje (painel da administração); até carregar, os que o servidor leu. */
export const useTabelaPrecos = () => {
  const doServidor = usePrecosDoServidor();
  return (
    useQuery({
      queryKey: ['publico', 'precos'],
      queryFn: () => api<TabelaPrecosPlanos>('publico/precos'),
      // Resposta de uma versão anterior da API: completa com o que falta.
      select: (t) => ({ ...doServidor, ...t }),
      placeholderData: doServidor,
      staleTime: 60_000,
    }).data ?? doServidor
  );
};

/**
 * A licença trabalha com comissão? No Bot de WhatsApp, não: comissão, valor fixo e a ficha de
 * desempenho ficam fora (temComissoes). Enquanto a conta carrega, nada de comissão na tela.
 */
export function useComComissao(): boolean {
  const conta = useConta();
  return conta.data ? temComissoes(conta.data.licenca) : false;
}
