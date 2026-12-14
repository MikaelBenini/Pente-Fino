// O que o assistente do painel faz além dos números (ADR 0033): catálogo, equipe, agenda e bot. Como
// em `ferramentas.ts`, as consultas são rotas de leitura e as mudanças só montam a proposta. Não são
// estritas (o pedido passaria do limite da API): a entrada é conferida no zod, e a recusa volta para
// a IA corrigir.
import { ferramenta, type FerramentaIa } from '@pente-fino/ia';
import {
  type Agenda,
  type ClienteResumo,
  convidarUsuarioSchema,
  type DadosAlteracao,
  type EstadoBot,
  formatarData,
  formatarMoeda,
  type HorarioLivre,
  mensagensBotSchema,
  mesmoValor,
  NOME_TIPO_PERGUNTA_AGENDA,
  type PerguntasAgendamento,
  perguntasAgendamentoSchema,
  type ProfissionalDetalhe,
  type ServicoDetalhe,
  sobreMensagemBot,
  telefoneCanonico,
  TIPOS_MENSAGEM_BOT,
  TIPOS_PERGUNTA_AGENDA,
  type TipoMensagemBot,
  type UsuarioEquipe,
  VARIAVEIS_BOT,
  type Vocabulario,
} from '@pente-fino/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { emOrdem, EXECUTORES, horarioNaAgenda, lerChaveDoBot, lerServico } from './alteracoes.js';
import type { PropostaNova } from './ferramentas.js';
import { comConsulta, type ChamarRota } from './rota-interna.js';

const dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('AAAA-MM-DD');
const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .describe('HH:MM');
const centavos = z.number().int().min(0).describe('em centavos: R$ 45,00 = 4500');
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const turnosDaIa = z
  .array(
    z.object({
      dias: z.array(z.number().int().min(0).max(6)).min(1).describe('0 = domingo ... 6 = sábado'),
      das: hora,
      ate: hora.describe('HH:MM; meia-noite = 23:59'),
    }),
  )
  .min(1)
  .describe('a semana inteira, com os dias que não mudam; intervalo de almoço = dois turnos');

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
const relogio = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const quando = (d: string, h: string) => `${formatarData(`${d}T12:00:00Z`)} às ${h}`;
/** "2026-12-14T13:00:00.000Z" → o dia e a hora em São Paulo. */
const diaEHora = (inicio: string) => {
  const t = new Date(new Date(inicio).getTime() - 3 * 3_600_000).toISOString();
  return quando(t.slice(0, 10), t.slice(11, 16));
};

type Turno = { diaSemana: number; inicioMin: number; fimMin: number };
/** "segunda: 09:00 às 12:00 e 13:00 às 19:00", um por dia. */
function porDia(turnos: readonly Turno[], d: number): string {
  const t = turnos.filter((x) => x.diaSemana === d);
  return t.length
    ? t.map((x) => `${relogio(x.inicioMin)} às ${relogio(x.fimMin)}`).join(' e ')
    : 'fechado';
}
function linhasDaSemana(antes: readonly Turno[], depois: readonly Turno[]) {
  return DIAS.map((rotulo, d) => ({ rotulo, antes: porDia(antes, d), depois: porDia(depois, d) }))
    .filter((l) => l.antes !== l.depois)
    .map((l) => ({ ...l, rotulo: l.rotulo[0]!.toUpperCase() + l.rotulo.slice(1) }));
}
function paraTurnos(e: z.infer<typeof turnosDaIa>): Turno[] {
  const t = emOrdem(
    e.flatMap((x) =>
      x.dias.map((diaSemana) => ({
        diaSemana,
        inicioMin: minutos(x.das),
        fimMin: minutos(x.ate),
      })),
    ),
  );
  for (const [n, x] of t.entries()) {
    if (x.inicioMin >= x.fimMin) throw new Error('O fim precisa ser depois do início.');
    const anterior = t[n - 1];
    if (anterior?.diaSemana === x.diaSemana && x.inicioMin < anterior.fimMin)
      throw new Error(`Os turnos de ${DIAS[x.diaSemana]} se sobrepõem.`);
  }
  return t;
}

const NOME_CHAVE = {
  pesquisa: 'Pesquisa de 1 a 5 depois do atendimento',
  fotos: 'Foto do item quando o cliente pede',
  retorno: 'Convite para o cliente voltar',
  aniversario: 'Parabéns no aniversário',
} as const;
const CATALOGO_MAXIMO = 20;

export function ferramentasDeCadastro(d: {
  chamar: ChamarRota;
  dono: boolean;
  vocabulario: Vocabulario;
  propor: (p: PropostaNova) => Promise<void>;
}): FerramentaIa[] {
  const { chamar } = d;
  const sobre = sobreMensagemBot(d.vocabulario);
  const consulta = <T extends z.ZodType>(
    nome: string,
    descricao: string,
    entrada: T,
    executar: (e: z.infer<T>) => Promise<unknown>,
  ) => ferramenta({ nome, descricao, entrada, estrita: false, executar });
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
      estrita: false,
      executar: async (e) => {
        const p = await montar(e);
        await d.propor(p);
        return { proposta: p.resumo, situacao: 'esperando a pessoa confirmar na tela' };
      },
    });

  const unidades = () =>
    chamar<{ id: string; nome: string; ativa: boolean }[]>('GET', '/unidades').then((l) =>
      l.filter((u) => u.ativa),
    );
  const unidade = async (id: string) => {
    const u = (await unidades()).find((x) => x.id === id);
    if (!u) throw new Error('Unidade não encontrada. Use o id da lista de unidades.');
    return u.nome;
  };
  /** As unidades pedidas (nenhuma = todas), com os nomes. */
  const ondeVale = async (ids: string[]) => {
    const todas = await unidades();
    const l = ids.length ? todas.filter((u) => ids.includes(u.id)) : todas;
    if (l.length < ids.length || !l.length) throw new Error('Unidade não encontrada.');
    return { ids: l.map((u) => u.id), nomes: l.map((u) => u.nome).join(', ') };
  };
  const profissional = async (id: string) => {
    const p = (await chamar<ProfissionalDetalhe[]>('GET', '/profissionais')).find(
      (x) => x.id === id,
    );
    if (!p) throw new Error('Profissional não encontrado. Consulte equipe.');
    return p;
  };
  const servicos = () => chamar<ServicoDetalhe[]>('GET', '/servicos');
  const telefone = (t: string) => {
    if (!t.trim()) return null;
    const n = telefoneCanonico(t);
    if (!/^\d{12,13}$/.test(n)) throw new Error('Telefone incompleto: peça o DDD e o número.');
    return n;
  };

  // O horário precisa estar livre na hora da proposta (a rota confere de novo ao confirmar).
  const exigirLivre = async (e: {
    unidadeId: string;
    profissionalId: string;
    dia: string;
    hora: string;
    duracaoMin: number;
  }) => {
    const livres = await chamar<HorarioLivre[]>(
      'GET',
      comConsulta('/agenda/horarios-livres', {
        unidadeId: e.unidadeId,
        data: e.dia,
        duracaoMin: String(e.duracaoMin),
        profissionalId: e.profissionalId,
      }),
    );
    const pedido = new Date(`${e.dia}T${e.hora}:00-03:00`).getTime();
    const inicios = livres.flatMap((l) => l.inicios);
    if (!inicios.some((i) => new Date(i).getTime() === pedido))
      throw new Error(
        `Esse horário não está livre. Livres no dia: ${
          inicios.map((i) => diaEHora(i).slice(-5)).join(', ') || 'nenhum'
        }.`,
      );
  };

  const daAgenda: FerramentaIa[] = [
    consulta(
      'buscar_cliente',
      'Procura clientes pelo nome (ou pelo telefone que a pessoa escreveu) e devolve o id.',
      z.object({ busca: z.string().min(2).max(80) }),
      async (e) =>
        (await chamar<ClienteResumo[]>('GET', comConsulta('/clientes', { busca: e.busca })))
          .slice(0, 10)
          .map((c) => ({ id: c.id, nome: c.nome, ultimaVisita: c.ultimaVisita })),
    ),
    consulta(
      'horarios_marcados',
      'Os horários marcados num dia da unidade, com o agendamentoId (para remarcar ou cancelar).',
      z.object({ unidadeId: z.uuid(), dia }),
      async (e) => {
        const a = await chamar<Agenda>(
          'GET',
          comConsulta('/agenda', { unidadeId: e.unidadeId, de: e.dia, ate: e.dia }),
        );
        return a.itens.map((i) => ({
          agendamentoId: i.agendamentoId,
          profissional: a.profissionais.find((p) => p.id === i.profissionalId)?.nome,
          cliente: i.cliente,
          servicos: i.servicos,
          inicio: diaEHora(i.inicio),
          status: i.status,
        }));
      },
    ),
    consulta(
      'horarios_livres',
      'Os horários livres de cada profissional num dia, para os serviços pedidos.',
      z.object({
        unidadeId: z.uuid(),
        dia,
        servicoIds: z.array(z.uuid()).min(1).max(10),
      }),
      async (e) => {
        const ss = (await servicos()).filter((s) => e.servicoIds.includes(s.id));
        const livres = await chamar<HorarioLivre[]>(
          'GET',
          comConsulta('/agenda/horarios-livres', {
            unidadeId: e.unidadeId,
            data: e.dia,
            duracaoMin: String(ss.reduce((n, s) => n + s.duracaoMin, 0) || 30),
          }),
        );
        return livres.map((l) => ({
          profissionalId: l.profissionalId,
          livres: l.inicios.map((i) => diaEHora(i).slice(-5)),
        }));
      },
    ),
    proposta(
      'propor_horario',
      'Marcar um horário para um cliente, num horário livre.',
      z.object({
        unidadeId: z.uuid(),
        profissionalId: z.uuid(),
        clienteId: z.uuid().nullable().describe('de buscar_cliente; nulo = cliente novo'),
        clienteNovo: z
          .object({ nome: z.string().min(2).max(120), telefone: z.string().max(20) })
          .nullable()
          .describe('só quando não está em Clientes; telefone vazio se a pessoa não disse'),
        dia,
        hora,
        servicoIds: z.array(z.uuid()).min(1).max(10),
      }),
      async (e) => {
        const p = await profissional(e.profissionalId);
        const ss = (await servicos()).filter((s) => e.servicoIds.includes(s.id));
        if (ss.length < new Set(e.servicoIds).size)
          throw new Error('Serviço não encontrado. Consulte servicos_e_precos.');
        if (!e.clienteId && !e.clienteNovo) throw new Error('Pergunte para qual cliente é.');
        const nome = e.clienteId
          ? (await chamar<{ nome: string }>('GET', `/clientes/${e.clienteId}`)).nome
          : e.clienteNovo!.nome;
        await exigirLivre({ ...e, duracaoMin: ss.reduce((n, s) => n + s.duracaoMin, 0) });
        return {
          tipo: 'horario_novo',
          resumo: `Marcar ${nome} em ${await unidade(e.unidadeId)}`,
          linhas: [
            {
              rotulo: e.clienteId ? nome : `${nome} (cliente novo)`,
              antes: null,
              depois: `${quando(e.dia, e.hora)} · ${ss.map((s) => s.nome).join(', ')} · com ${p.nome}`,
            },
          ],
          dados: {
            ...e,
            clienteNovo: e.clienteId
              ? null
              : { nome: e.clienteNovo!.nome, telefone: telefone(e.clienteNovo!.telefone) },
          },
          antes: null,
        };
      },
    ),
    proposta(
      'propor_remarcar',
      'Mudar o dia, a hora ou o profissional de um horário marcado.',
      z.object({
        unidadeId: z.uuid(),
        agendamentoId: z.uuid().describe('de horarios_marcados'),
        diaDeAntes: dia.describe('o dia em que está marcado hoje'),
        dia,
        hora,
        profissionalId: z.uuid().nullable().describe('nulo = continua com o mesmo'),
        avisarCliente: z.boolean().describe('mandar o aviso pelo WhatsApp; na dúvida, true'),
      }),
      async (e) => {
        const i = await horarioNaAgenda(chamar, { ...e, dias: [e.diaDeAntes] });
        if (!i) throw new Error('Horário não encontrado nesse dia. Consulte horarios_marcados.');
        const p = await profissional(e.profissionalId ?? i.profissionalId);
        const dados = { ...e, profissionalId: p.id };
        const antes = await EXECUTORES.horario_mudar.ler(chamar, dados);
        if (mesmoValor(antes, EXECUTORES.horario_mudar.depois(dados)))
          throw new Error('O horário já está assim.');
        return {
          tipo: 'horario_mudar',
          resumo: `Remarcar ${i.cliente}`,
          linhas: [
            {
              rotulo: `${i.servicos.join(', ')} · ${e.avisarCliente ? 'o cliente recebe o aviso' : 'sem avisar o cliente'}`,
              antes: `${diaEHora(i.inicio)} · com ${i.profissional?.nome ?? 'a equipe'}`,
              depois: `${quando(e.dia, e.hora)} · com ${p.nome}`,
            },
          ],
          dados,
          antes,
        };
      },
    ),
    proposta(
      'propor_cancelar_horario',
      'Cancelar um horário marcado. Não dá para desfazer.',
      z.object({
        unidadeId: z.uuid(),
        agendamentoId: z.uuid().describe('de horarios_marcados'),
        dia,
        motivo: z.string().min(3).max(200),
        avisarCliente: z.boolean().describe('mandar o aviso pelo WhatsApp; na dúvida, true'),
      }),
      async (e) => {
        const i = await horarioNaAgenda(chamar, { ...e, dias: [e.dia] });
        if (!i?.comandaId)
          throw new Error('Horário não encontrado nesse dia. Consulte horarios_marcados.');
        const dados = { ...e, comandaId: i.comandaId };
        return {
          tipo: 'horario_cancelar',
          resumo: `Cancelar o horário de ${i.cliente}`,
          linhas: [
            {
              rotulo: i.servicos.join(', '),
              antes: `${diaEHora(i.inicio)} · com ${i.profissional?.nome ?? 'a equipe'}`,
              depois: `cancelado: ${e.motivo} · ${e.avisarCliente ? 'o cliente recebe o aviso' : 'sem avisar o cliente'}`,
            },
          ],
          dados,
          antes: await EXECUTORES.horario_cancelar.ler(chamar, dados),
        };
      },
    ),
    proposta(
      'propor_cliente',
      'Cadastrar um cliente. Procure antes com buscar_cliente.',
      z.object({
        nome: z.string().min(2).max(120),
        telefone: z.string().max(20).describe('com DDD; vazio se a pessoa não disse'),
      }),
      async (e) => {
        const dados = { nome: e.nome, telefone: telefone(e.telefone) };
        return {
          tipo: 'cliente_novo',
          resumo: `Cadastrar ${e.nome} em Clientes`,
          linhas: [{ rotulo: e.nome, antes: null, depois: dados.telefone ?? 'sem telefone' }],
          dados,
          antes: null,
        };
      },
    ),
    proposta(
      'propor_expediente',
      'Mudar o expediente da semana de um profissional (substitui o atual).',
      z.object({ profissionalId: z.uuid(), turnos: turnosDaIa }),
      async (e) => {
        const p = await profissional(e.profissionalId);
        const dados = { profissionalId: p.id, turnos: paraTurnos(e.turnos) };
        const antes = emOrdem(p.horarios);
        const linhas = linhasDaSemana(antes, dados.turnos);
        if (!linhas.length) throw new Error('O expediente já é esse.');
        return {
          tipo: 'expediente',
          resumo: `Mudar o expediente de ${p.nome}`,
          linhas,
          dados,
          antes,
        };
      },
    ),
    proposta(
      'propor_funcionamento',
      'Mudar o horário de funcionamento da semana de uma unidade (substitui o atual).',
      z.object({ unidadeId: z.uuid(), turnos: turnosDaIa }),
      async (e) => {
        const dados = { unidadeId: e.unidadeId, turnos: paraTurnos(e.turnos) };
        const antes = (await EXECUTORES.funcionamento.ler(chamar, dados)) as Turno[];
        const linhas = linhasDaSemana(antes, dados.turnos);
        if (!linhas.length) throw new Error('O horário já é esse.');
        return {
          tipo: 'funcionamento',
          resumo: `Mudar o horário de funcionamento de ${await unidade(e.unidadeId)}`,
          linhas,
          dados,
          antes,
        };
      },
    ),
    proposta(
      'propor_convite',
      'Convidar alguém para a equipe (a pessoa recebe um e-mail para criar a senha). Pergunte nome, e-mail, o que a pessoa faz e, para quem atende, a comissão.',
      z.object({
        nome: z.string().min(2).max(120),
        email: z.string().max(120),
        telefone: z.string().max(20).describe('com DDD; vazio se a pessoa não disse'),
        papel: z
          .enum(['dono', 'gestor', 'recepcao', 'profissional'])
          .describe('profissional = quem atende; dono = acesso a tudo'),
        unidadeId: z.uuid().nullable().describe('nulo só para dono'),
        comissaoServicoBp: z
          .number()
          .int()
          .min(0)
          .max(10_000)
          .describe('pontos-base: 40% = 4000; 0 para quem não atende'),
        comissaoProdutoBp: z.number().int().min(0).max(10_000),
      }),
      async (e) => {
        const dados = { ...e, telefone: telefone(e.telefone) };
        const r = convidarUsuarioSchema.safeParse({
          ...dados,
          telefone: dados.telefone ?? undefined,
        });
        if (!r.success) throw new Error(r.error.issues.map((i) => i.message).join(' '));
        const email = r.data.email;
        if (
          (await chamar<UsuarioEquipe[]>('GET', '/usuarios')).some(
            (u) => u.email.toLowerCase() === email,
          )
        )
          throw new Error('Esse e-mail já está na equipe. Os acessos mudam em Equipe.');
        const papel =
          e.papel === 'profissional'
            ? d.vocabulario.profissional.um
            : { dono: 'dono', gestor: 'gestor', recepcao: 'recepção' }[e.papel];
        const onde = e.unidadeId ? await unidade(e.unidadeId) : 'todas as unidades';
        return {
          tipo: 'convite',
          resumo: `Convidar ${e.nome} para a equipe`,
          linhas: [
            {
              rotulo: `${e.nome} · ${email}`,
              antes: null,
              depois: `${papel} em ${onde}${
                e.papel === 'profissional'
                  ? ` · comissão de ${e.comissaoServicoBp / 100}% em serviço e ${e.comissaoProdutoBp / 100}% em produto`
                  : ''
              }`,
            },
          ],
          dados: { ...dados, email },
          antes: null,
        };
      },
    ),
  ];

  const doBot: FerramentaIa[] = [
    consulta(
      'configuracao_do_bot',
      'O que o bot do WhatsApp escreve (cada mensagem pronta, o que faz e o texto), o que está ligado e se cada unidade está conectada.',
      z.object({}),
      async () => {
        const e = await chamar<EstadoBot>('GET', '/bot');
        return {
          mensagens: TIPOS_MENSAGEM_BOT.map((t) => ({
            tipo: t,
            ...sobre[t],
            texto: e.mensagens[t] || '(desligada)',
          })),
          variaveis: Object.keys(VARIAVEIS_BOT).map((v) => `{${v}}`),
          ligado: Object.fromEntries(
            await Promise.all(
              (Object.keys(NOME_CHAVE) as (keyof typeof NOME_CHAVE)[]).map(async (k) => [
                k,
                await lerChaveDoBot(chamar, k),
              ]),
            ),
          ),
          unidades: e.unidades.map((u) => ({
            nome: u.nome,
            whatsapp: u.conexao?.status ?? 'nunca conectado',
          })),
        };
      },
    ),
    consulta(
      'perguntas_antes_de_marcar',
      'As perguntas que o cliente responde antes de escolher o horário e onde ele responde.',
      z.object({}),
      () => chamar('GET', '/conta/perguntas-agendamento'),
    ),
  ];
  if (!d.dono) return [...daAgenda, ...doBot];

  return [
    ...daAgenda,
    ...doBot,
    proposta(
      'propor_servicos',
      `Criar um ou mais serviços, com o preço (até ${CATALOGO_MAXIMO}). Pergunte o preço e a duração se a pessoa não disser.`,
      z.object({
        itens: z
          .array(
            z.object({
              nome: z.string().min(2).max(80),
              duracaoMin: z.number().int().min(5).max(600),
              preco: centavos,
              custoProduto: centavos.describe('produto gasto por atendimento; 0 se não souber'),
              ehExtra: z.boolean().describe('true = adicional feito junto de outro serviço'),
              categoria: z.string().max(40).describe('vazio se não disser'),
              descricao: z.string().max(300).describe('vazio se não disser'),
            }),
          )
          .min(1)
          .max(CATALOGO_MAXIMO),
        unidadeIds: z.array(z.uuid()).describe('vazio = todas'),
      }),
      async (e) => {
        const onde = await ondeVale(e.unidadeIds);
        const dados = { itens: e.itens, unidadeIds: onde.ids };
        const nomes = e.itens.map((i) => i.nome.trim().toLowerCase());
        if (new Set(nomes).size < nomes.length) throw new Error('Há nomes repetidos na lista.');
        const ja = (await EXECUTORES.servicos_novos.ler(chamar, dados)) as string[];
        if (ja.length) throw new Error(`Já existe no catálogo: ${ja.join(', ')}.`);
        return {
          tipo: 'servicos_novos',
          resumo: `${e.itens.length === 1 ? `Criar o serviço ${e.itens[0]!.nome}` : `Criar ${e.itens.length} serviços`} em ${onde.nomes}`,
          linhas: e.itens.map((i) => ({
            rotulo: `${i.nome}${i.ehExtra ? ' (extra)' : ''}`,
            antes: null,
            depois: `${formatarMoeda(i.preco)} · ${i.duracaoMin} min${i.custoProduto ? ` · ${formatarMoeda(i.custoProduto)} de produto` : ''}`,
          })),
          dados,
          antes: [],
        };
      },
    ),
    proposta(
      'propor_mudar_servico',
      'Mudar o nome, a duração ou a descrição de um serviço, ou tirar e pôr de volta no catálogo. O preço muda em propor_precos.',
      z.object({
        servicoId: z.uuid(),
        nome: z.string().max(80).optional(),
        duracaoMin: z.number().int().min(5).max(600).optional(),
        descricao: z.string().max(300).optional(),
        ativo: z.boolean().optional().describe('false = sai do catálogo'),
      }),
      async ({ servicoId, ...pedido }) => {
        const atual = await lerServico(chamar, servicoId);
        if (!atual) throw new Error('Serviço não encontrado. Consulte servicos_e_precos.');
        const muda = Object.fromEntries(
          Object.entries(pedido).filter(
            ([k, v]) => v !== undefined && v !== atual[k as keyof typeof atual],
          ),
        ) as DadosAlteracao<'servico'>['muda'];
        const NOMES = {
          nome: 'Nome',
          duracaoMin: 'Duração',
          descricao: 'Descrição',
          ativo: 'No catálogo',
        };
        const texto = (k: string, v: unknown) =>
          k === 'ativo' ? (v ? 'sim' : 'não') : k === 'duracaoMin' ? `${v} min` : `${v || 'vazia'}`;
        const linhas = Object.entries(muda).map(([k, v]) => ({
          rotulo: NOMES[k as keyof typeof NOMES],
          antes: texto(k, atual[k as keyof typeof atual]),
          depois: texto(k, v),
        }));
        if (!linhas.length) throw new Error('O serviço já está assim.');
        const dados = { servicoId, muda };
        return {
          tipo: 'servico',
          resumo: `Mudar o serviço ${atual.nome}`,
          linhas,
          dados,
          antes: await EXECUTORES.servico.ler(chamar, dados),
        };
      },
    ),
    proposta(
      'propor_produto',
      'Cadastrar um produto de venda.',
      z.object({
        nome: z.string().min(2).max(80),
        precoVenda: centavos,
        custo: centavos.describe('quanto o negócio paga; 0 se não souber'),
        unidadeIds: z.array(z.uuid()).describe('vazio = todas'),
      }),
      async (e) => {
        const onde = await ondeVale(e.unidadeIds);
        const dados = { ...e, unidadeIds: onde.ids };
        if (await EXECUTORES.produto_novo.ler(chamar, dados))
          throw new Error('Já existe um produto com esse nome.');
        return {
          tipo: 'produto_novo',
          resumo: `Cadastrar o produto ${e.nome} em ${onde.nomes}`,
          linhas: [
            {
              rotulo: e.nome,
              antes: null,
              depois: `${formatarMoeda(e.precoVenda)} · custo de ${formatarMoeda(e.custo)}`,
            },
          ],
          dados,
          antes: false,
        };
      },
    ),
    proposta(
      'propor_perguntas',
      'Montar as perguntas que o cliente responde antes de marcar. Manda a lista inteira: para acrescentar, consulte perguntas_antes_de_marcar e repita as que ficam, com o id.',
      z.object({
        onde: z
          .enum(['ambos', 'link', 'desligado'])
          .describe('ambos = na conversa do WhatsApp e no link; link = só no link de agendamento'),
        abertura: z.string().max(300).describe('frase antes da primeira pergunta; vazio = nenhuma'),
        perguntas: z
          .array(
            z.object({
              id: z.string().max(40).describe('o id da que já existe; vazio = pergunta nova'),
              texto: z.string().min(2).max(200),
              tipo: z.enum(TIPOS_PERGUNTA_AGENDA),
              opcoes: z
                .array(z.string().max(60))
                .max(20)
                .describe('só em opcoes e varias; senão, vazio'),
              obrigatoria: z.boolean(),
              servicoIds: z.array(z.uuid()).describe('vazio = todos os serviços'),
            }),
          )
          .max(50),
      }),
      async (e) => {
        const antes = await chamar<PerguntasAgendamento>('GET', '/conta/perguntas-agendamento');
        const ids = new Set(antes.perguntas.map((p) => p.id));
        const r = perguntasAgendamentoSchema.safeParse({
          ...e,
          perguntas: e.perguntas.map((p) => ({ ...p, id: ids.has(p.id) ? p.id : randomUUID() })),
        });
        if (!r.success) throw new Error(r.error.issues.map((i) => i.message).join(' '));
        const ONDE = {
          desligado: 'desligadas',
          ambos: 'no WhatsApp e no link',
          link: 'só no link',
        };
        const texto = (p: PerguntasAgendamento['perguntas'][number]) =>
          `${p.texto} (${p.opcoes.length ? p.opcoes.join(', ') : NOME_TIPO_PERGUNTA_AGENDA[p.tipo].toLowerCase()}${p.obrigatoria ? '' : '; pode pular'}${p.servicoIds.length ? '; só em alguns serviços' : ''})`;
        const linhas = [
          ...(antes.onde === r.data.onde
            ? []
            : [
                {
                  rotulo: 'Onde o cliente responde',
                  antes: ONDE[antes.onde],
                  depois: ONDE[r.data.onde],
                },
              ]),
          ...(antes.abertura === r.data.abertura
            ? []
            : [
                {
                  rotulo: 'Frase de abertura',
                  antes: antes.abertura || 'nenhuma',
                  depois: r.data.abertura || 'nenhuma',
                },
              ]),
          ...r.data.perguntas.flatMap((p, n) => {
            const velha = antes.perguntas.find((x) => x.id === p.id);
            return velha && mesmoValor(velha, p)
              ? []
              : [
                  {
                    rotulo: `Pergunta ${n + 1}`,
                    antes: velha ? texto(velha) : null,
                    depois: texto(p),
                  },
                ];
          }),
          ...antes.perguntas
            .filter((v) => !r.data.perguntas.some((p) => p.id === v.id))
            .map((v) => ({ rotulo: `Sai: ${v.texto}`, antes: texto(v), depois: 'apagada' })),
        ];
        if (!linhas.length) {
          if (mesmoValor(antes, r.data)) throw new Error('As perguntas já estão assim.');
          linhas.push({ rotulo: 'Ordem das perguntas', antes: 'a de hoje', depois: 'a nova' });
        }
        return {
          tipo: 'perguntas',
          resumo: 'Mudar as perguntas antes de marcar',
          linhas,
          dados: r.data,
          antes,
        };
      },
    ),
    proposta(
      'propor_mensagens_do_bot',
      'Mudar o texto de uma ou mais mensagens prontas do bot (veja configuracao_do_bot). Texto vazio desliga a mensagem, quando ela pode ser desligada.',
      z.object({
        mensagens: z
          .array(z.object({ tipo: z.enum(TIPOS_MENSAGEM_BOT), texto: z.string().max(1_000) }))
          .min(1)
          .max(TIPOS_MENSAGEM_BOT.length),
      }),
      async (e) => {
        const r = mensagensBotSchema.safeParse({
          mensagens: Object.fromEntries(e.mensagens.map((m) => [m.tipo, m.texto.trim()])),
        });
        if (!r.success) throw new Error(r.error.issues.map((i) => i.message).join(' '));
        const agora = (await chamar<EstadoBot>('GET', '/bot')).mensagens;
        const mudam = (Object.entries(r.data.mensagens) as [TipoMensagemBot, string][]).filter(
          ([t, v]) => agora[t] !== v,
        );
        if (!mudam.length) throw new Error('O texto já é esse.');
        const dados = { mensagens: Object.fromEntries(mudam) };
        return {
          tipo: 'bot_mensagens',
          resumo:
            mudam.length === 1
              ? `Mudar a mensagem "${sobre[mudam[0]![0]].nome}" do bot`
              : `Mudar ${mudam.length} mensagens do bot`,
          linhas: mudam.map(([t, v]) => ({
            rotulo: sobre[t].nome,
            antes: agora[t] || 'desligada',
            depois: v || 'desligada',
          })),
          dados,
          antes: await EXECUTORES.bot_mensagens.ler(chamar, dados),
        };
      },
    ),
    proposta(
      'propor_ligar_no_bot',
      'Ligar ou desligar no bot: pesquisa depois do atendimento, foto do item, convite de retorno ou parabéns.',
      z.object({
        chave: z.enum(['pesquisa', 'fotos', 'retorno', 'aniversario']),
        ligado: z.boolean(),
      }),
      async (e) => {
        const antes = await lerChaveDoBot(chamar, e.chave);
        if (antes === e.ligado) throw new Error(`Já está ${antes ? 'ligado' : 'desligado'}.`);
        const t = (l: boolean) => (l ? 'ligado' : 'desligado');
        return {
          tipo: 'bot_ligar',
          resumo: `${e.ligado ? 'Ligar' : 'Desligar'}: ${NOME_CHAVE[e.chave]}`,
          linhas: [{ rotulo: NOME_CHAVE[e.chave], antes: t(antes), depois: t(e.ligado) }],
          dados: e,
          antes,
        };
      },
    ),
  ];
}
