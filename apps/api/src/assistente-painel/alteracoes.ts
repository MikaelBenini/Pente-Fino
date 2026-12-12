// O que o assistente do painel sabe mudar, e como desfazer (IA5, ADR 0027). Cada tipo diz como ler o
// valor de agora, gravar e voltar atrás, sempre pelas rotas da API.
import {
  type DadosAlteracao,
  type DespesaDetalhe,
  type MetaDetalhe,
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
};
