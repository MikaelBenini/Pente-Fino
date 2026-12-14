// As ferramentas do assistente do painel (IA5, ADR 0027). As de consulta são rotas de leitura da API;
// as de mudança só montam a proposta (antes → depois) que a pessoa confirma na tela.
import { ferramenta, type FerramentaIa } from '@pente-fino/ia';
import {
  cabeNoPedido,
  type DadosAlteracao,
  type DespesaDetalhe,
  enxugarParaIa,
  formatarData,
  formatarMoeda,
  ITENS_POR_PROPOSTA,
  type LinhaAlteracao,
  type ProfissionalDetalhe,
  textoDaDespesa,
  telasDoAssistente,
  type IdTelaAssistente,
  type Papel,
  TELAS_DO_ASSISTENTE,
  type TipoAlteracao,
  type Vocabulario,
} from '@pente-fino/shared';
import { z } from 'zod';
import { EXECUTORES } from './alteracoes.js';
import { ferramentasDeCadastro } from './ferramentas-cadastro.js';
import { comConsulta, type ChamarRota } from './rota-interna.js';

export interface PropostaNova {
  tipo: TipoAlteracao;
  resumo: string;
  linhas: LinhaAlteracao[];
  dados: DadosAlteracao;
  antes: unknown;
}

const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('AAAA-MM-DD');
const mes = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .describe('AAAA-MM');
const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .describe('HH:MM');
const unidade = z
  .uuid()
  .nullable()
  .describe('id da unidade, ou nulo para todas as que a pessoa vê');
const umaUnidade = z.uuid().describe('id da unidade');
const valorEmCentavos = z.number().int().min(0).describe('em centavos: R$ 45,00 = 4500');

const porData = (d: string) => formatarData(`${d}T12:00:00Z`);

export function ferramentasDoPainel(d: {
  chamar: ChamarRota;
  dono: boolean;
  /** Quem mudou o quê (lido da auditoria da conta; só o dono). */
  mudancas: (p: { de: string; ate: string }) => Promise<unknown>;
  propor: (p: PropostaNova) => Promise<void>;
  vocabulario: Vocabulario;
  papeis: readonly Papel[];
  /** As telas do menu de quem pergunta (vazio = só pelo papel). */
  telas: readonly string[];
  /** Mostra na resposta o botão que abre a tela. */
  oferecer: (tela: IdTelaAssistente) => void;
}): FerramentaIa[] {
  const { chamar } = d;
  const telas = telasDoAssistente(d.papeis, d.telas);
  const extras: FerramentaIa[] = [
    ferramenta({
      nome: 'mostrar_botao',
      descricao: `Mostra na resposta um botão que abre a tela certa. Use quando a pessoa quer conectar, configurar ou fazer algo que você não propõe, ou pergunta onde fica. Telas: ${telas.map((t) => `${t} (${TELAS_DO_ASSISTENTE[t].serve})`).join('; ')}.`,
      entrada: z.object({ telas: z.array(z.enum(telas)).min(1).max(3) }),
      estrita: false,
      executar: async (e) => {
        for (const t of e.telas) {
          if (t === 'agenda_google') {
            const g = await chamar<{ disponivel: boolean; conectada: unknown }>(
              'GET',
              '/me/agenda-google',
            );
            if (!g.disponivel && !g.conectada)
              throw new Error(
                'A Agenda Google não está disponível para esta pessoa: só conecta quem atende, com a ligação liberada no sistema.',
              );
          }
          d.oferecer(t);
        }
        return { botoes: e.telas.map((t) => TELAS_DO_ASSISTENTE[t].rotulo) };
      },
    }),
    ...ferramentasDeCadastro(d),
  ];

  const consulta = <T extends z.ZodType>(
    nome: string,
    descricao: string,
    entrada: T,
    rota: (e: z.infer<T>) => string,
  ) =>
    ferramenta({
      nome,
      descricao,
      entrada,
      // Só as propostas são estritas: as consultas juntas passam do limite da API por pedido.
      estrita: false,
      executar: async (e) => {
        const r = enxugarParaIa(await chamar('GET', rota(e)));
        if (!cabeNoPedido(r))
          throw new Error('Veio coisa demais. Peça um período menor ou uma unidade só.');
        return r;
      },
    });
  const periodo = z.object({ de: dia, ate: dia, unidadeId: unidade });
  const doPeriodo = (rota: string) => (e: z.infer<typeof periodo>) => comConsulta(rota, e);

  const leituras: FerramentaIa[] = [
    consulta(
      'indicadores',
      'Faturamento, clientes, ticket médio, atendimentos, despesas, lucro e projeção de um período.',
      periodo,
      doPeriodo('/indicadores'),
    ),
    consulta(
      'comparar_mes',
      'O mês contra o mês anterior, por indicador, profissional e tipo de serviço, com os 12 meses. Use para "como foi o mês" e "o que mudou".',
      z.object({ mes, unidadeId: unidade }),
      (e) => comConsulta('/relatorio/mes', e),
    ),
    consulta(
      'lucro_por_servico',
      'Lucro e margem de cada serviço no período (receita menos produto e comissão).',
      periodo,
      doPeriodo('/lucratividade'),
    ),
    consulta(
      'desempenho_da_equipe',
      'Faturamento, clientes e ticket de cada profissional no período.',
      periodo,
      doPeriodo('/profissionais/desempenho'),
    ),
    consulta(
      'comissoes',
      'Comissão de cada profissional no período: prevista, fechada, paga e a pagar.',
      periodo,
      doPeriodo('/comissoes'),
    ),
    consulta(
      'despesas',
      'Despesas lançadas na competência (mês), com categoria, valor e se já foi paga.',
      z.object({ mes, unidadeId: unidade }),
      (e) => comConsulta('/despesas', e),
    ),
    consulta(
      'categorias_de_despesa',
      'As categorias de despesa e os ids (necessário para lançar uma despesa).',
      z.object({}),
      () => '/categorias-despesa',
    ),
    consulta(
      'fluxo_de_caixa',
      'O que entra e sai nos próximos 3 meses e a reserva sugerida.',
      z.object({ unidadeId: unidade }),
      (e) => comConsulta('/fluxo-caixa', e),
    ),
    consulta(
      'caixa_do_dia',
      'Caixa de um dia numa unidade: entradas por forma, a receber e diferença.',
      z.object({ data: dia, unidadeId: umaUnidade }),
      (e) => comConsulta('/caixa', e),
    ),
    consulta(
      'dia_na_agenda',
      'O dia por profissional: horários marcados, atendidos, faltas e o que ainda vem.',
      z.object({ data: dia, unidadeId: unidade }),
      (e) => comConsulta('/resumo/dia', e),
    ),
    consulta(
      'mes_na_agenda',
      'O mês dia a dia: agendamentos, faltas, clientes e faturamento.',
      z.object({ mes, unidadeId: unidade }),
      (e) => comConsulta('/resumo/mes', e),
    ),
    consulta(
      'saude_dos_clientes',
      'Retorno, faltas e quem está sumindo no período.',
      periodo,
      doPeriodo('/saude-clientes'),
    ),
    consulta(
      'metas',
      'Metas do mês e quanto já foi feito.',
      z.object({ mes, unidadeId: unidade }),
      (e) => comConsulta('/metas', e),
    ),
    consulta(
      'quanto_cobrar',
      'Custo da hora da unidade e o preço mínimo e sugerido de cada serviço.',
      z.object({ unidadeId: umaUnidade }),
      (e) => comConsulta('/mentoria/precos', e),
    ),
    consulta(
      'equipe',
      'Profissionais com o id, a unidade e os horários de trabalho (minutos desde a meia-noite).',
      z.object({ unidadeId: unidade }),
      (e) => comConsulta('/profissionais', e),
    ),
    ferramenta({
      nome: 'servicos_e_precos',
      descricao: 'Serviços com o id e o preço de hoje em cada unidade.',
      entrada: z.object({}),
      estrita: false,
      executar: async () => {
        const [servicos, precos] = await Promise.all([servicosDaConta(), chamar('GET', '/precos')]);
        const t = precos as { vigentes: { servicoId: string; unidadeId: string; valor: number }[] };
        return servicos.map((s) => ({
          ...s,
          precos: t.vigentes
            .filter((p) => p.servicoId === s.id)
            .map((p) => ({ unidadeId: p.unidadeId, valor: p.valor })),
        }));
      },
    }),
  ];

  const servicosDaConta = async () =>
    (await chamar<{ id: string; nome: string; ativo?: boolean }[]>('GET', '/servicos')).map(
      (s) => ({ id: s.id, nome: s.nome, ativo: s.ativo }),
    );
  const nomeDaUnidade = async (id: string | null) => {
    if (!id) return 'negócio inteiro';
    const u = (await chamar<{ id: string; nome: string }[]>('GET', '/unidades')).find(
      (x) => x.id === id,
    );
    if (!u) throw new Error('Unidade não encontrada. Use o id da lista de unidades.');
    return u.nome;
  };
  const nomeDoServico = async (id: string) => {
    const s = (await servicosDaConta()).find((x) => x.id === id);
    if (!s) throw new Error('Serviço não encontrado. Consulte servicos_e_precos.');
    return s.nome;
  };

  const proposta = <T extends z.ZodType>(
    nome: string,
    descricao: string,
    entrada: T,
    montar: (e: z.infer<T>) => Promise<PropostaNova>,
  ) =>
    ferramenta({
      nome,
      descricao: `${descricao} Só monta a proposta: nada muda até a pessoa confirmar na tela.`,
      entrada,
      executar: async (e) => {
        const p = await montar(e);
        await d.propor(p);
        return { proposta: p.resumo, situacao: 'esperando a pessoa confirmar na tela' };
      },
    });

  const mudancas: FerramentaIa[] = [
    proposta(
      'propor_despesa',
      'Lançar uma despesa.',
      z.object({
        unidadeId: z
          .uuid()
          .nullable()
          .describe('id da unidade; nulo = do negócio inteiro (só o dono)'),
        categoriaId: z.uuid().describe('id de categorias_de_despesa'),
        descricao: z.string().min(2).max(120),
        valor: valorEmCentavos.min(1),
        competencia: mes,
        vencimento: dia.nullable(),
        pago: z.boolean(),
      }),
      async (e) => {
        const categoria = (
          await chamar<{ id: string; nome: string }[]>('GET', '/categorias-despesa')
        ).find((c) => c.id === e.categoriaId);
        if (!categoria)
          throw new Error('Categoria não encontrada. Consulte categorias_de_despesa.');
        return {
          tipo: 'despesa',
          resumo: `Lançar a despesa "${e.descricao}" em ${await nomeDaUnidade(e.unidadeId)}`,
          linhas: [{ rotulo: e.descricao, antes: null, depois: textoDaDespesa(e, categoria.nome) }],
          dados: e,
          antes: null,
        };
      },
    ),
    proposta(
      'propor_despesa_paga',
      'Marcar uma despesa já lançada como paga ou como a pagar.',
      z.object({
        despesaId: z.uuid(),
        mes: mes.describe('competência da despesa'),
        pago: z.boolean(),
      }),
      async (e) => {
        const x = (
          await chamar<DespesaDetalhe[]>('GET', comConsulta('/despesas', { mes: e.mes }))
        ).find((l) => l.id === e.despesaId);
        if (!x) throw new Error('Despesa não encontrada nesse mês. Consulte despesas.');
        if (x.pago === e.pago) throw new Error(`Ela já está ${e.pago ? 'paga' : 'a pagar'}.`);
        const texto = (pago: boolean) => `${formatarMoeda(x.valor)} · ${pago ? 'paga' : 'a pagar'}`;
        return {
          tipo: 'despesa_paga',
          resumo: `Marcar "${x.descricao}" como ${e.pago ? 'paga' : 'a pagar'}`,
          linhas: [{ rotulo: x.descricao, antes: texto(x.pago), depois: texto(e.pago) }],
          dados: e,
          antes: await EXECUTORES.despesa_paga.ler(chamar, e),
        };
      },
    ),
    proposta(
      'propor_bloqueio',
      'Bloquear um horário da agenda de um profissional num dia (folga, médico, compromisso).',
      z.object({ profissionalId: z.uuid(), dia, das: hora, ate: hora, motivo: z.string().max(80) }),
      async (e) => {
        const p = (await chamar<ProfissionalDetalhe[]>('GET', '/profissionais')).find(
          (x) => x.id === e.profissionalId,
        );
        if (!p) throw new Error('Profissional não encontrado. Consulte equipe.');
        if (e.das >= e.ate) throw new Error('O fim precisa ser depois do início.');
        return {
          tipo: 'bloqueio',
          resumo: `Bloquear a agenda de ${p.nome} em ${porData(e.dia)}`,
          linhas: [
            {
              rotulo: p.nome,
              antes: null,
              depois: `${porData(e.dia)}, das ${e.das} às ${e.ate}${e.motivo ? ` · ${e.motivo}` : ''}`,
            },
          ],
          dados: e,
          antes: null,
        };
      },
    ),
    proposta(
      'propor_dia_de_folga',
      'Marcar um dia da unidade como fechado (feriado, folga) ou como dia extra de trabalho.',
      z.object({
        unidadeId: umaUnidade,
        dia,
        trabalha: z.boolean().describe('false = fechado; true = dia extra'),
        motivo: z.string().max(80),
      }),
      async (e) => {
        const antes = (await EXECUTORES.dia.ler(chamar, e)) as { trabalha: boolean } | null;
        const texto = (t: boolean) => (t ? 'aberto (dia extra)' : 'fechado');
        return {
          tipo: 'dia',
          resumo: `${e.trabalha ? 'Abrir' : 'Fechar'} ${await nomeDaUnidade(e.unidadeId)} em ${porData(e.dia)}`,
          linhas: [
            {
              rotulo: porData(e.dia),
              antes: antes ? texto(antes.trabalha) : 'expediente normal',
              depois: `${texto(e.trabalha)}${e.motivo ? ` · ${e.motivo}` : ''}`,
            },
          ],
          dados: e,
          antes,
        };
      },
    ),
  ];
  if (!d.dono) return [...leituras, ...mudancas, ...extras];

  return [
    ...leituras,
    ferramenta({
      nome: 'o_que_mudou_no_sistema',
      descricao:
        'O histórico de mudanças (preço, comanda, despesa, equipe, configuração): quem mudou, quando, antes e depois. Use para explicar por que um número mudou.',
      entrada: z.object({ de: dia, ate: dia }),
      estrita: false,
      executar: d.mudancas,
    }),
    ...mudancas,
    proposta(
      'propor_precos',
      `Mudar o preço de um ou mais serviços, de hoje em diante (até ${ITENS_POR_PROPOSTA}). O que já foi cobrado não muda.`,
      z.object({
        itens: z
          .array(z.object({ servicoId: z.uuid(), unidadeId: umaUnidade, valor: valorEmCentavos }))
          .min(1)
          .max(ITENS_POR_PROPOSTA),
      }),
      async (e) => {
        const antes = (await EXECUTORES.preco.ler(chamar, e)) as (number | null)[];
        const linhas: LinhaAlteracao[] = [];
        for (const [n, i] of e.itens.entries()) {
          const nome = await nomeDoServico(i.servicoId);
          const onde = await nomeDaUnidade(i.unidadeId);
          const atual = antes[n];
          if (atual === null || atual === undefined)
            throw new Error(`${nome} não tem preço em ${onde}: cadastre na tela Serviços.`);
          if (atual === i.valor) throw new Error(`${nome} em ${onde} já custa esse valor.`);
          linhas.push({
            rotulo: `${nome} · ${onde}`,
            antes: formatarMoeda(atual),
            depois: formatarMoeda(i.valor),
          });
        }
        return {
          tipo: 'preco',
          resumo:
            linhas.length === 1
              ? `Mudar o preço de ${linhas[0]!.rotulo}`
              : `Mudar ${linhas.length} preços`,
          linhas,
          dados: e,
          antes,
        };
      },
    ),
    proposta(
      'propor_meta',
      'Definir a meta do mês de uma unidade: faturamento (objetivo em centavos) ou quantidade de um serviço (objetivo em vendas).',
      z.object({
        unidadeId: umaUnidade,
        mes,
        tipo: z.enum(['faturamento', 'servico']),
        servicoId: z.uuid().nullable().describe('só na meta de serviço; nulo na de faturamento'),
        objetivo: z.number().int().min(1),
      }),
      async (e) => {
        const antes = (await EXECUTORES.meta.ler(chamar, e)) as { objetivo: number } | null;
        const texto = (o: number) => (e.tipo === 'faturamento' ? formatarMoeda(o) : `${o} vendas`);
        const alvo = e.servicoId ? await nomeDoServico(e.servicoId) : 'Faturamento';
        return {
          tipo: 'meta',
          resumo: `Meta de ${e.mes.slice(5)}/${e.mes.slice(0, 4)} em ${await nomeDaUnidade(e.unidadeId)}`,
          linhas: [
            {
              rotulo: alvo,
              antes: antes ? texto(antes.objetivo) : null,
              depois: texto(e.objetivo),
            },
          ],
          dados: e,
          antes,
        };
      },
    ),
    ...extras,
  ];
}
