// O que o assistente do painel sabe mudar, e como desfazer (IA5, ADR 0027). Cada tipo diz como ler o
// valor de agora, gravar e voltar atrás, sempre pelas rotas da API.
import {
  type Agenda,
  type EstadoAutomacoes,
  type ChaveDoBot,
  type DadosAlteracao,
  type DespesaDetalhe,
  type EstadoBot,
  type HorarioFuncionamento,
  type MetaDetalhe,
  type PerguntasAgendamento,
  type ProdutoDetalhe,
  type ProfissionalDetalhe,
  type ServicoDetalhe,
  type TabelaPrecos,
  type TipoAlteracao,
  dataLocal,
} from '@pente-fino/shared';
import { comConsulta, type ChamarRota } from './rota-interna.js';

interface Executor<T extends TipoAlteracao> {
  /** O valor de agora do que vai mudar; null quando a alteração cria algo novo. */
  ler: (c: ChamarRota, d: DadosAlteracao<T>) => Promise<unknown>;
  /** Como `ler` deve responder depois de gravado (para só desfazer se ninguém mexeu de novo). */
  depois: (d: DadosAlteracao<T>) => unknown;
  fazer: (c: ChamarRota, d: DadosAlteracao<T>) => Promise<unknown>;
  desfazer: (
    c: ChamarRota,
    d: DadosAlteracao<T>,
    antes: unknown,
    resultado: unknown,
  ) => Promise<unknown>;
  /** Link para quem confirmou; nunca fica guardado (o do convite leva o código de acesso). */
  link?: (resultado: unknown) => { rotulo: string; url: string } | undefined;
}

const semVolta = async () => {
  throw new Error('Esta mudança não volta por aqui. Use a tela dela.');
};
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type Turno = { diaSemana: number; inicioMin: number; fimMin: number };
/** Na ordem da semana e só com os campos da regra, para comparar. */
export const emOrdem = (t: readonly Turno[]): Turno[] =>
  t
    .map(({ diaSemana, inicioMin, fimMin }) => ({ diaSemana, inicioMin, fimMin }))
    .sort((a, b) => a.diaSemana - b.diaSemana || a.inicioMin - b.inicioMin);

/** O horário na agenda da unidade, procurado nos dias informados. */
export async function horarioNaAgenda(
  c: ChamarRota,
  d: { unidadeId: string; agendamentoId: string; dias: string[] },
) {
  for (const dia of new Set(d.dias)) {
    const a = await c<Agenda>(
      'GET',
      comConsulta('/agenda', { unidadeId: d.unidadeId, de: dia, ate: dia }),
    );
    const i = a.itens.find((x) => x.agendamentoId === d.agendamentoId);
    if (i) return { ...i, profissional: a.profissionais.find((p) => p.id === i.profissionalId) };
  }
  return null;
}

/** Cria no catálogo; se o item já existiu e foi desligado (o "desfazer"), ele volta com os dados novos. */
async function criarNoCatalogo(
  c: ChamarRota,
  rota: '/servicos' | '/produtos',
  corpo: { nome: string; [campo: string]: unknown },
): Promise<string> {
  const antigo = (await c<{ id: string; nome: string; ativo: boolean }[]>('GET', rota)).find(
    (x) => !x.ativo && igual(x.nome, corpo.nome),
  );
  return (
    antigo
      ? await c<{ id: string }>('PATCH', `${rota}/${antigo.id}`, { ...corpo, ativo: true })
      : await c<{ id: string }>('POST', rota, corpo)
  ).id;
}

const doServico = (s: ServicoDetalhe) => ({
  nome: s.nome,
  duracaoMin: s.duracaoMin,
  descricao: s.descricao ?? '',
  ativo: s.ativo,
});
export const lerServico = async (c: ChamarRota, id: string) => {
  const s = (await c<ServicoDetalhe[]>('GET', '/servicos')).find((x) => x.id === id);
  return s ? doServico(s) : null;
};
const soOs = <T extends object>(valor: T, campos: object) =>
  Object.fromEntries(Object.entries(valor).filter(([k]) => k in campos));

export const lerChaveDoBot = async (c: ChamarRota, chave: ChaveDoBot): Promise<boolean> => {
  if (chave === 'retorno' || chave === 'aniversario')
    return (await c<EstadoAutomacoes>('GET', '/bot/automacoes')).config[chave];
  const e = await c<EstadoBot>('GET', '/bot');
  return chave === 'pesquisa' ? e.pesquisaAtiva : e.fotosAtivas;
};
async function gravarChaveDoBot(c: ChamarRota, chave: ChaveDoBot, ligado: boolean) {
  if (chave === 'pesquisa' || chave === 'fotos')
    return c('PUT', `/bot/${chave}`, { ativa: ligado });
  const { config: a } = await c<EstadoAutomacoes>('GET', '/bot/automacoes');
  return c('PUT', '/bot/automacoes', { ...a, [chave]: ligado });
}

const idDe = (resultado: unknown) => (resultado as { id: string }).id;

const iso = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;

export const EXECUTORES: { [T in TipoAlteracao]: Executor<T> } = {
  preco: {
    ler: async (c, d) => {
      const t = await c<TabelaPrecos>('GET', '/precos');
      return d.itens.map(
        (i) =>
          t.vigentes.find((p) => p.servicoId === i.servicoId && p.unidadeId === i.unidadeId)
            ?.valor ?? null,
      );
    },
    depois: (d) => d.itens.map((i) => i.valor),
    fazer: (c, d) =>
      c('POST', '/precos', { vigenciaInicio: dataLocal(new Date()), precos: d.itens }),
    // O preço de antes volta a valer de hoje em diante; o que já foi cobrado não muda.
    desfazer: (c, d, antes) =>
      c('POST', '/precos', {
        vigenciaInicio: dataLocal(new Date()),
        precos: d.itens.map((i, n) => ({ ...i, valor: (antes as number[])[n] })),
      }),
  },
  despesa: {
    ler: async () => null,
    depois: () => null,
    fazer: (c, d) => c('POST', '/despesas', d),
    desfazer: (c, _d, _a, r) => c('DELETE', `/despesas/${idDe(r)}`),
  },
  despesa_paga: {
    ler: async (c, d) => {
      const l = await c<DespesaDetalhe[]>('GET', comConsulta('/despesas', { mes: d.mes }));
      const e = l.find((x) => x.id === d.despesaId);
      return e ? { pago: e.pago } : null;
    },
    depois: (d) => ({ pago: d.pago }),
    fazer: (c, d) => c('PATCH', `/despesas/${d.despesaId}`, { pago: d.pago }),
    desfazer: (c, d, antes) =>
      c('PATCH', `/despesas/${d.despesaId}`, { pago: (antes as { pago: boolean }).pago }),
  },
  bloqueio: {
    ler: async () => null,
    depois: () => null,
    fazer: (c, d) =>
      c('POST', `/profissionais/${d.profissionalId}/bloqueios`, {
        inicio: iso(d.dia, d.das),
        fim: iso(d.dia, d.ate),
        motivo: d.motivo || null,
      }),
    desfazer: (c, d, _a, r) =>
      c('DELETE', `/profissionais/${d.profissionalId}/bloqueios/${idDe(r)}`),
  },
  dia: {
    ler: async (c, d) => {
      const l = await c<{ data: string; trabalha: boolean; motivo: string | null }[]>(
        'GET',
        comConsulta(`/unidades/${d.unidadeId}/calendario`, { de: d.dia, ate: d.dia }),
      );
      const x = l.find((i) => i.data === d.dia);
      return x ? { trabalha: x.trabalha, motivo: x.motivo } : null;
    },
    depois: (d) => ({ trabalha: d.trabalha, motivo: d.motivo || null }),
    fazer: (c, d) =>
      c('PUT', `/unidades/${d.unidadeId}/calendario/${d.dia}`, {
        trabalha: d.trabalha,
        motivo: d.motivo || null,
      }),
    desfazer: (c, d, antes) =>
      antes
        ? c('PUT', `/unidades/${d.unidadeId}/calendario/${d.dia}`, antes)
        : c('DELETE', `/unidades/${d.unidadeId}/calendario/${d.dia}`),
  },
  meta: {
    ler: async (c, d) => {
      const l = await c<MetaDetalhe[]>(
        'GET',
        comConsulta('/metas', { mes: d.mes, unidadeId: d.unidadeId }),
      );
      const m = l.find((x) => x.tipo === d.tipo && x.servicoId === d.servicoId);
      return m ? { objetivo: m.objetivo } : null;
    },
    depois: (d) => ({ objetivo: d.objetivo }),
    fazer: (c, d) => c('PUT', '/metas', d),
    desfazer: (c, d, antes, r) =>
      antes
        ? c('PUT', '/metas', { ...d, ...(antes as { objetivo: number }) })
        : c('DELETE', `/metas/${idDe(r)}`),
  },
  servicos_novos: {
    // Os que já existem com esses nomes: a proposta nasce com nenhum.
    ler: async (c, d) =>
      (await c<ServicoDetalhe[]>('GET', '/servicos'))
        .filter((s) => s.ativo && d.itens.some((i) => igual(i.nome, s.nome)))
        .map((s) => s.nome)
        .sort(),
    depois: (d) => d.itens.map((i) => i.nome).sort(),
    fazer: async (c, d) => {
      const ids: string[] = [];
      try {
        for (const i of d.itens)
          ids.push(
            await criarNoCatalogo(c, '/servicos', {
              nome: i.nome,
              duracaoMin: i.duracaoMin,
              custoProduto: i.custoProduto,
              ehExtra: i.ehExtra,
              categoria: i.categoria || null,
              descricao: i.descricao || null,
              // Extra não conta como atendimento (docs/regras-de-negocio.md).
              pesoAtendimento: i.ehExtra ? 0 : 1,
              unidadeIds: d.unidadeIds,
            }),
          );
        await c('POST', '/precos', {
          vigenciaInicio: dataLocal(new Date()),
          precos: ids.flatMap((servicoId, n) =>
            d.unidadeIds.map((unidadeId) => ({ servicoId, unidadeId, valor: d.itens[n]!.preco })),
          ),
        });
      } catch (e) {
        // Parou no meio: nenhum fica valendo, e dá para tentar de novo.
        for (const id of ids) await c('PATCH', `/servicos/${id}`, { ativo: false });
        throw e;
      }
      return { ids };
    },
    desfazer: async (c, _d, _a, r) => {
      for (const id of (r as { ids: string[] }).ids)
        await c('PATCH', `/servicos/${id}`, { ativo: false });
    },
  },
  servico: {
    ler: async (c, d) => {
      const s = await lerServico(c, d.servicoId);
      return s && soOs(s, d.muda);
    },
    depois: (d) => d.muda,
    fazer: (c, d) => c('PATCH', `/servicos/${d.servicoId}`, d.muda),
    desfazer: (c, d, antes) => c('PATCH', `/servicos/${d.servicoId}`, antes),
  },
  produto_novo: {
    ler: async (c, d) =>
      (await c<ProdutoDetalhe[]>('GET', '/produtos')).some((p) => p.ativo && igual(p.nome, d.nome)),
    depois: () => true,
    fazer: async (c, d) => ({ id: await criarNoCatalogo(c, '/produtos', d) }),
    desfazer: (c, _d, _a, r) => c('PATCH', `/produtos/${idDe(r)}`, { ativo: false }),
  },
  cliente_novo: {
    ler: async () => null,
    depois: () => null,
    fazer: async (c, d) => ({ id: idDe(await c('POST', '/clientes', d)) }),
    desfazer: semVolta,
  },
  convite: {
    ler: async () => null,
    depois: () => null,
    fazer: (c, { comissaoServicoBp, comissaoProdutoBp, ...d }) =>
      d.papel === 'profissional'
        ? c('POST', '/profissionais', {
            unidadeId: d.unidadeId,
            nome: d.nome,
            email: d.email,
            ...(d.telefone ? { telefone: d.telefone } : {}),
            dataEntrada: dataLocal(new Date()),
            comissaoServico: { percentualBp: comissaoServicoBp, valorFixo: null },
            comissaoProduto: { percentualBp: comissaoProdutoBp, valorFixo: null },
          })
        : c('POST', '/usuarios/convites', { ...d, telefone: d.telefone ?? undefined }),
    desfazer: semVolta,
    link: (r) => {
      const { linkWhatsapp, linkConvite } = r as { linkWhatsapp?: string; linkConvite?: string };
      const url =
        linkWhatsapp ?? (linkConvite && `https://wa.me/?text=${encodeURIComponent(linkConvite)}`);
      return url ? { rotulo: 'Mandar o convite pelo WhatsApp', url } : undefined;
    },
  },
  horario_novo: {
    ler: async () => null,
    depois: () => null,
    fazer: async (c, { dia, hora, clienteId, clienteNovo, ...d }) => ({
      id: idDe(
        await c('POST', '/agendamentos', {
          ...d,
          ...(clienteId ? { clienteId } : { clienteNovo }),
          inicio: iso(dia, hora),
        }),
      ),
    }),
    desfazer: (c, _d, _a, r) =>
      c('POST', `/comandas/${idDe(r)}/cancelar`, { motivo: 'Desfeito no assistente' }),
  },
  horario_mudar: {
    ler: async (c, d) => {
      const i = await horarioNaAgenda(c, { ...d, dias: [d.diaDeAntes, d.dia] });
      return i && { inicio: new Date(i.inicio).toISOString(), profissionalId: i.profissionalId };
    },
    depois: (d) => ({
      inicio: new Date(iso(d.dia, d.hora)).toISOString(),
      profissionalId: d.profissionalId,
    }),
    fazer: async (c, d) => {
      await c('PATCH', `/agendamentos/${d.agendamentoId}`, {
        inicio: iso(d.dia, d.hora),
        profissionalId: d.profissionalId,
        avisarCliente: d.avisarCliente,
      });
    },
    desfazer: (c, d, antes) =>
      c('PATCH', `/agendamentos/${d.agendamentoId}`, {
        ...(antes as object),
        avisarCliente: d.avisarCliente,
      }),
  },
  horario_cancelar: {
    ler: async (c, d) => {
      const i = await horarioNaAgenda(c, { ...d, dias: [d.dia] });
      return i && { inicio: i.inicio, status: i.status };
    },
    depois: () => null,
    fazer: async (c, d) => {
      await c('POST', `/comandas/${d.comandaId}/cancelar`, {
        motivo: d.motivo,
        avisarCliente: d.avisarCliente,
      });
    },
    desfazer: semVolta,
  },
  expediente: {
    ler: async (c, d) => {
      const p = (await c<ProfissionalDetalhe[]>('GET', '/profissionais')).find(
        (x) => x.id === d.profissionalId,
      );
      return p ? emOrdem(p.horarios) : null;
    },
    depois: (d) => emOrdem(d.turnos),
    fazer: async (c, d) => {
      await c('PUT', `/profissionais/${d.profissionalId}/horarios`, { horarios: d.turnos });
    },
    desfazer: (c, d, antes) =>
      c('PUT', `/profissionais/${d.profissionalId}/horarios`, { horarios: antes }),
  },
  funcionamento: {
    ler: async (c, d) =>
      emOrdem(
        (await c<HorarioFuncionamento>('GET', `/unidades/${d.unidadeId}/funcionamento`)).turnos,
      ),
    depois: (d) => emOrdem(d.turnos),
    fazer: (c, d) => c('PUT', `/unidades/${d.unidadeId}/funcionamento`, { turnos: d.turnos }),
    desfazer: (c, d, antes) =>
      c('PUT', `/unidades/${d.unidadeId}/funcionamento`, { turnos: antes }),
  },
  perguntas: {
    ler: (c) => c<PerguntasAgendamento>('GET', '/conta/perguntas-agendamento'),
    depois: (d) => d,
    fazer: (c, d) => c('PUT', '/conta/perguntas-agendamento', d),
    desfazer: (c, _d, antes) => c('PUT', '/conta/perguntas-agendamento', antes),
  },
  bot_mensagens: {
    ler: async (c, d) => soOs((await c<EstadoBot>('GET', '/bot')).mensagens, d.mensagens),
    depois: (d) => d.mensagens,
    fazer: async (c, d) => {
      await c('PUT', '/bot/mensagens', { mensagens: d.mensagens });
    },
    desfazer: (c, _d, antes) => c('PUT', '/bot/mensagens', { mensagens: antes }),
  },
  bot_ligar: {
    ler: (c, d) => lerChaveDoBot(c, d.chave),
    depois: (d) => d.ligado,
    fazer: (c, d) => gravarChaveDoBot(c, d.chave, d.ligado),
    desfazer: (c, d, antes) => gravarChaveDoBot(c, d.chave, antes as boolean),
  },
};
