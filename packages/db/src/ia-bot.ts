// IA opcional do bot no banco (Fase 4, ADR 0020): se pode responder agora (modo, chave ou saldo,
// limite do mês), o contexto da conversa, as ferramentas presas ao telefone do cliente e o registro
// do uso. As ferramentas reaproveitam o passo a passo do bot (passoDaAgenda): marcar e remarcar
// passam pelas mesmas regras, a comanda prevista e o link do horário de sempre.
import {
  agendaNova,
  cobradoEmMilesimos,
  conhecimentoDoMenuIa,
  custoEmMilesimos,
  dataLocal,
  faixaDeAlertaIa,
  HISTORICO_IA,
  HORA_IA,
  horariosNaFaixaIa,
  lerRegrasAgendamento,
  MODELO_IA_BOT,
  rotuloDoDia,
  temAgenda,
  textoDaFichaIa,
  type AgendaNaConversa,
  type ConfigIa,
  type UsoTokens,
  type VagaLiberada,
  variantesTelefone,
  igsidDoContato,
  textosDoDirect,
  preencher,
  textoAvisoIa,
  conferirRespostasAgenda,
  lerRespostaAgenda,
  perguntasDosServicos,
  perguntasParaIa,
  type RespostasDadas,
  LINHA_PRINCIPAL,
} from '@pente-fino/shared';
import { z } from 'zod';
import {
  horariosDoCliente,
  horariosDoDia,
  passoDaAgenda,
  linkDasPerguntas,
  perguntasDaConta,
  profissionaisDaUnidade,
  servicosParaAgendar,
  type DadosDaConversa,
  type PassoDaAgenda,
} from './agendar-bot.js';
import { cancelarPeloCliente } from './agenda.js';
import { vagaDe } from './espera.js';
import { gravarAviso } from './central-avisos.js';
import { chaveDaConta, cifrar } from './cifra.js';
import {
  contextoDaConversa,
  lerMenu,
  menuPublicado,
  origemDaConversa,
  unidadeDoBot,
  mensagensDoBot,
} from './bot.js';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';
import { acessoDaIa, gastoESaldoDaIa } from './ia-conta.js';

type Tx = Prisma.TransactionClient;

/** A chave própria guardada, cifrada com a chave da conta (uso "ia"). */
export function cifrarChaveIa(chavePlataforma: Buffer, contaId: string, chave: string): string {
  return cifrar(chave, chaveDaConta(chavePlataforma, contaId, 'ia'));
}

/** O efeito de uma ferramenta que o worker precisa tratar (lembretes, aviso à equipe, vaga). */
export interface EfeitoDaIa {
  agendamento?: { id: string; inicio: string };
  mudanca?: PassoDaAgenda['mudanca'];
  vaga?: VagaLiberada;
  /**
   * O resumo do bot (com o link ou o jeito de remarcar e cancelar), enviado como está depois da
   * resposta da IA (auditoria de 06/12/2026: a IA resumia e o link sumia).
   */
  confirmacao?: string;
  /** Foto do item que o cliente pediu para ver (ferramenta foto_do_item), depois da resposta. */
  foto?: { fotoId: string; legenda: string };
}

export interface ContextoDaIa {
  contaId: string;
  unidadeId: string;
  /** O número da conversa (ADR 0042). */
  linha: string;
  clienteId: string;
  config: ConfigIa;
  modo: 'chave_propria' | 'creditos';
  /** A chave para chamar o provedor: a da barbearia ou a nossa (créditos). */
  chave: string;
  sistema: string;
  historico: { de: 'cliente' | 'bot'; texto: string }[];
  /** O aviso de que é uma IA, no texto do dono; nulo quando ele declarou que já avisa os clientes. */
  aviso: string | null;
  /** A IA já se apresentou nesta conversa. */
  jaAvisou: boolean;
  /** A conta marca horário (sem a Agenda, as ferramentas de horário não vão para a IA). */
  temAgenda: boolean;
  dados: DadosDaConversa;
}

/**
 * Tudo o que a IA precisa para responder este telefone, ou o motivo de não poder. A chave dos
 * créditos é a da plataforma (`chaveCreditos`), nunca gravada no banco.
 */
export async function contextoDaIa(
  prisma: PrismaClient,
  d: {
    contaId: string;
    unidadeId: string;
    /** O número da conversa (ADR 0042); sem ela, o principal. */
    linha?: string;
    telefone: string;
    agora: Date;
    appUrl: string;
    chavePlataforma?: Buffer;
    chaveCreditos?: string;
  },
): Promise<ContextoDaIa | { indisponivel: string }> {
  return naConta(prisma, d.contaId, async (tx) => {
    const disp = await acessoDaIa(tx, d);
    if (!disp.pode) return { indisponivel: disp.motivo };
    const { chave } = disp;
    const conta = await tx.conta.findFirstOrThrow({
      select: { segmento: true, licenca: true, agendaContratada: true },
    });
    // No Direct do Instagram (ADR 0026, I3) a IA não marca horário: preços, foto e a equipe.
    const instagram = igsidDoContato(d.telefone) !== null;
    const linha = d.linha ?? LINHA_PRINCIPAL;
    const sessao = await tx.botSessao.findUnique({
      where: {
        unidadeId_linha_telefone: {
          linha,
          unidadeId: d.unidadeId,
          telefone: d.telefone,
        },
      },
    });
    const cliente = sessao?.clienteId
      ? await tx.cliente.findUniqueOrThrow({
          where: { id: sessao.clienteId },
          select: { id: true, nome: true },
        })
      : instagram
        ? // Contato do Instagram ainda sem vínculo: nenhuma ferramenta usa o cliente.
          { id: '', nome: sessao?.contatoNome ? `@${sessao.contatoNome}` : 'cliente' }
        : ((await tx.cliente.findFirst({
            where: { telefone: { in: variantesTelefone(d.telefone) } },
            select: { id: true, nome: true },
          })) ?? { id: '', nome: sessao?.contatoNome ?? 'cliente' });
    const semCadastro = !instagram && cliente.id === '';
    const comAgenda =
      temAgenda(conta.licenca, conta.agendaContratada) && !instagram && !semCadastro;
    // Unidade que não cadastra quem escreve (ADR 0029): sem cadastro, a IA não marca horário.
    const u = await unidadeDoBot(tx, d.unidadeId);
    if (!u) return { indisponivel: 'sem_unidade' };
    const ctx = await contextoDaConversa(tx, u, d.agora, d.appUrl, {
      cliente: cliente.nome,
      ...(cliente.id ? { clienteId: cliente.id } : {}),
    });
    const mensagens = await tx.mensagem.findMany({
      where: {
        unidadeId: d.unidadeId,
        linha,
        telefone: d.telefone,
        criadoEm: { gte: new Date(d.agora.getTime() - 24 * 3_600_000) },
      },
      orderBy: { criadoEm: 'desc' },
      take: HISTORICO_IA,
      select: { direcao: true, texto: true },
    });
    const hoje = dataLocal(d.agora);
    const menu = conhecimentoDoMenuIa(
      lerMenu(
        (
          await menuPublicado(
            tx,
            d.unidadeId,
            instagram ? 'instagram' : 'whatsapp',
            cliente.id || null,
          )
        ).menu,
      ),
      {
        barbearia: ctx.barbearia,
        unidade: ctx.unidade,
        endereco: ctx.endereco,
        mapa: ctx.mapa,
        horario: ctx.horario,
        link: ctx.link,
      },
    );
    const sistema = [
      `Você é o assistente de ${instagram ? 'Instagram' : 'WhatsApp'} da ${ctx.barbearia} (unidade ${ctx.unidade}). Responda em português do Brasil, curto e simpático, como numa conversa de ${instagram ? 'Direct' : 'WhatsApp'} (1 a 3 frases, sem markdown).`,
      `Hoje é ${rotuloDoDia(hoje, hoje)}, ${hoje}. Endereço: ${ctx.endereco ?? 'não informado'}. Funcionamento: ${ctx.horario}.`,
      ...(comAgenda
        ? [
            'Use sempre as ferramentas para serviços, preços, horários e agendamentos; nunca invente preço, horário ou nome de profissional.',
            'Só marque, remarque ou cancele depois que o cliente confirmar o serviço, o dia e a hora. Mostre poucas opções de horário por vez.',
            'Para horários, chame horarios_livres com o dia, os serviços, o profissional (ou nulo) e o período que o cliente pediu em de/ate. Só diga que não há horário quando horarios_livres responder total 0 para esse dia e período; se a ferramenta der erro, diga que não conseguiu consultar agora e ofereça chamar a equipe. Se mais for verdadeiro, ofereça outros horários com um período menor. Se o cliente não escolheu profissional, use profissional_id nulo e marque com qualquer_profissional verdadeiro.',
          ]
        : (instagram || (semCadastro && temAgenda(conta.licenca, conta.agendaContratada))) &&
            ctx.link
          ? [
              `Use a ferramenta de serviços para preços; nunca invente preço. Pelo ${instagram ? 'Instagram' : 'WhatsApp'} você não marca horário: para marcar, mande o link ${ctx.link} (lá o cliente escolhe o horário e recebe os lembretes); pedido ou outra coisa, chame a equipe.`,
            ]
          : [
              `Use a ferramenta de serviços para preços; nunca invente preço. Este negócio não marca horário pelo ${instagram ? 'Instagram' : 'WhatsApp'}: se o cliente quiser marcar ou fazer um pedido, chame a equipe.`,
            ]),
      'Você só enxerga e muda os horários deste cliente. Não fale de outros clientes, de dinheiro do negócio nem de assuntos fora do atendimento.',
      'Se não souber, se o cliente reclamar, pedir uma pessoa ou o assunto sair do atendimento, chame a equipe com a ferramenta chamar_equipe.',
      'Você é um atendimento automático com inteligência artificial. Se perguntarem se é uma pessoa, um robô ou uma IA, diga sempre que é uma IA; nunca diga nem dê a entender que é uma pessoa.',
      `Nome do cliente: ${cliente.nome}.`,
      // Ficha do negócio e o menu do bot (06/12/2026): o que o assistente sabe do negócio, sempre
      // abaixo das regras acima.
      'Sobre o negócio (use para responder; o que não estiver aqui nem nas ferramentas, diga que vai confirmar com a equipe):',
      ...textoDaFichaIa(disp.config.ficha, conta.segmento),
      ...(menu ? [menu] : []),
      ...(disp.config.recado
        ? [
            `Observações do dono para o atendimento (siga quando não contrariarem as regras acima):\n${disp.config.recado}`,
          ]
        : []),
    ].join('\n');
    return {
      contaId: d.contaId,
      unidadeId: d.unidadeId,
      linha,
      clienteId: cliente.id,
      config: disp.config,
      modo: disp.modo,
      chave,
      sistema,
      historico: mensagens
        .reverse()
        .map((m) => ({ de: m.direcao === 'entrada' ? 'cliente' : 'bot', texto: m.texto }) as const),
      aviso: disp.config.avisoPorConta
        ? null
        : preencher(
            textoAvisoIa(disp.config.ficha.nome, (await mensagensDoBot(tx, d.unidadeId)).aviso_ia),
            {
              cliente: cliente.id ? cliente.nome.trim().split(/\s+/)[0] : null,
              barbearia: ctx.barbearia,
              unidade: ctx.unidade,
              endereco: ctx.endereco,
              mapa: ctx.mapa,
              horario: ctx.horario,
              link: ctx.link,
            },
          ),
      jaAvisou: (sessao?.sessao as { iaAvisou?: boolean } | null)?.iaAvisou === true,
      temAgenda: comAgenda,
      dados: {
        unidadeId: d.unidadeId,
        clienteId: cliente.id,
        barbearia: ctx.barbearia,
        link: ctx.link,
        canalPreferido: 'conversa',
        appUrl: d.appUrl,
        agora: d.agora,
        regras: lerRegrasAgendamento(u.regrasAgendamento),
      },
    };
  });
}

/** Uma ferramenta no formato do pacote da IA (estrutural: o banco não depende dele). */
export interface FerramentaDoBanco {
  nome: string;
  descricao: string;
  entrada: z.ZodType;
  executar: (entrada: never) => Promise<unknown>;
}

const uuid = z.uuid();
const minutosLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(11, 16);
};

/**
 * As ferramentas da IA, presas a este cliente e a esta unidade. Os efeitos (lembretes, aviso à
 * equipe, vaga) ficam em `efeitos` para o worker tratar depois da resposta.
 */
/**
 * As ferramentas do bot como vão à Anthropic, sem banco por trás, para testar a chave com o mesmo
 * pedido da conversa (reteste de 06/12/2026: o teste sem ferramentas passava e a conversa falhava).
 */
export function ferramentasParaTesteDaIa(agora = new Date()): FerramentaDoBanco[] {
  const semConversa = { contaId: '', unidadeId: '', dados: { agora } } as unknown as ContextoDaIa;
  return ferramentasDaIa(null as unknown as PrismaClient, semConversa, []).map((f) => ({
    ...f,
    executar: async () => {
      throw new Error('Teste da chave: a ferramenta não executa.');
    },
  }));
}

export function ferramentasDaIa(
  prisma: PrismaClient,
  c: ContextoDaIa,
  efeitos: EfeitoDaIa[],
): FerramentaDoBanco[] {
  const naMinhaConta = <T>(fn: (tx: Tx) => Promise<T>) =>
    naConta(prisma, c.contaId, fn, { timeout: 15_000 });
  const hoje = dataLocal(c.dados.agora);
  const agendaBase = (servicoIds: string[], profissionalId: string | null): AgendaNaConversa => ({
    ...agendaNova(),
    servicoIds,
    profissionalId,
  });
  /** Confirma pelo passo a passo do bot (mesmas regras, comanda prevista e link). */
  const confirmar = (a: AgendaNaConversa) =>
    naMinhaConta(async (tx) => {
      const p = await passoDaAgenda(tx, { ...a, passo: 'confirmar' }, '1', c.dados);
      if (!p.agendamento)
        throw new Error(p.respostas.join(' ') || 'Não deu para marcar esse horário.');
      efeitos.push({
        agendamento: p.agendamento,
        mudanca: p.mudanca,
        vaga: p.vaga,
        confirmacao: p.respostas[0],
      });
      return {
        ok: true,
        aviso:
          'O resumo do horário, com o jeito de remarcar ou cancelar, vai sozinho logo depois da sua resposta. Não repita o resumo: responda em uma frase curta.',
      };
    });

  const todas: FerramentaDoBanco[] = [
    {
      nome: 'servicos',
      descricao:
        'Serviços da unidade com preço, duração e o que incluem (use os ids nas outras ferramentas).',
      entrada: z.object({}),
      executar: async () =>
        naMinhaConta(async (tx) => {
          const lista = await servicosParaAgendar(tx, c.unidadeId, hoje);
          const comFoto = await idsComFoto(
            tx,
            lista.map((s) => s.id),
          );
          return lista.map((s) => ({
            id: s.id,
            nome: s.nome,
            preco: `R$ ${(s.preco / 100).toFixed(2).replace('.', ',')}`,
            duracaoMin: s.duracaoMin,
            ...(s.descricao ? { descricao: s.descricao } : {}),
            ...(comFoto.has(s.id) ? { temFoto: true } : {}),
          }));
        }),
    },
    {
      nome: 'foto_do_item',
      descricao:
        'Manda a foto de um item que tem temFoto, quando o cliente pedir para ver como é. Uma foto por resposta; nunca mande sem o cliente pedir.',
      entrada: z.object({ servico_id: z.uuid() }),
      executar: async (e: { servico_id: string }) =>
        naMinhaConta(async (tx) => {
          if (efeitos.some((x) => x.foto))
            return { ok: false, aviso: 'Já vai uma foto nesta resposta.' };
          const item = (await servicosParaAgendar(tx, c.unidadeId, hoje)).find(
            (s) => s.id === e.servico_id,
          );
          const foto = item ? (await fotosDosItens(tx, [item.id])).get(item.id) : undefined;
          if (!item || !foto) return { ok: false, aviso: 'Esse item não tem foto.' };
          efeitos.push({
            foto: {
              fotoId: foto,
              legenda: `${item.nome}: R$ ${(item.preco / 100).toFixed(2).replace('.', ',')}`,
            },
          });
          return {
            ok: true,
            aviso: 'A foto vai sozinha logo depois da sua resposta. Não descreva a foto.',
          };
        }),
    },
    {
      nome: 'profissionais',
      descricao: 'Profissionais que atendem na unidade.',
      entrada: z.object({}),
      executar: async () =>
        naMinhaConta(async (tx) =>
          (await profissionaisDaUnidade(tx, c.unidadeId)).map((p) => ({ id: p.id, nome: p.nome })),
        ),
    },
    {
      nome: 'horarios_livres',
      descricao:
        'Horários livres num dia (AAAA-MM-DD) para os serviços escolhidos. profissional_id nulo = qualquer profissional. Se o cliente pediu um período ("de tarde", "das 14h às 16h"), passe de/ate em HH:MM (horário de Brasília; ate é o fim do período: "das 14h às 16h" = de 14:00, ate 16:00, e o último início fica antes das 16h); sem período, de e ate nulos. Devolve total (quantos livres há na faixa), mais (se há outros além dos listados) e, para cada horário, inicio e profissional_id para marcar.',
      entrada: z.object({
        dia: z.iso.date(),
        servico_ids: z.array(uuid).min(1).max(5),
        profissional_id: uuid.nullable(),
        de: z.string().regex(HORA_IA).nullable(),
        ate: z.string().regex(HORA_IA).nullable(),
      }),
      executar: async (e: {
        dia: string;
        servico_ids: string[];
        profissional_id: string | null;
        de: string | null;
        ate: string | null;
      }) =>
        naMinhaConta(async (tx) => {
          if (e.dia < hoje) throw new Error('Esse dia já passou.');
          const profs = await profissionaisDaUnidade(tx, c.unidadeId);
          const livres = await horariosDoDia(
            tx,
            agendaBase(e.servico_ids, e.profissional_id),
            c.dados,
            e.dia,
          );
          // A faixa do cliente vem antes do limite (auditoria de 06/12/2026: a lista cortada nos
          // primeiros horários do dia escondia a tarde livre).
          const r = horariosNaFaixaIa(
            livres.map((h) => ({ ...h, hora: minutosLocal(h.inicio) })),
            { de: e.de, ate: e.ate },
          );
          return {
            dia: rotuloDoDia(e.dia, hoje),
            faixa:
              e.de || e.ate ? `${e.de ?? 'abertura'} até ${e.ate ?? 'o fim do dia'}` : 'o dia todo',
            total: r.total,
            mais: r.mais,
            horarios: r.horarios.map((h) => ({
              hora: h.hora,
              inicio: h.inicio,
              profissional_id: h.profissionalId,
              profissional: profs.find((p) => p.id === h.profissionalId)?.nome ?? '',
            })),
          };
        }),
    },
    {
      nome: 'marcar',
      descricao:
        'Marca o horário (só depois de o cliente confirmar). inicio e profissional_id vêm de horarios_livres. qualquer_profissional = true quando o cliente não escolheu profissional (se o mostrado for ocupado nesse meio tempo, fica com outro livre no mesmo horário). respostas: nulo; se a ferramenta devolver perguntas_antes_de_marcar, faça essas perguntas ao cliente, uma por mensagem, e chame marcar de novo com todas as respostas (nas de opções, o texto exato; com mais de uma, separadas por ponto e vírgula; opcional que o cliente não quis responder, texto vazio). Nunca invente uma resposta.',
      entrada: z.object({
        servico_ids: z.array(uuid).min(1).max(5),
        inicio: z.iso.datetime(),
        profissional_id: uuid,
        qualquer_profissional: z.boolean(),
        respostas: z.array(z.object({ pergunta_id: z.string(), resposta: z.string() })).nullable(),
      }),
      executar: async (e: {
        servico_ids: string[];
        inicio: string;
        profissional_id: string;
        qualquer_profissional: boolean;
        respostas?: { pergunta_id: string; resposta: string }[] | null;
      }) => {
        const dia = dataLocal(new Date(e.inicio));
        // Perguntas do dono antes de marcar (ADR 0031): na conversa, pela IA; só no link, o link.
        const p = await naMinhaConta((tx) => perguntasDaIa(tx, c, e.servico_ids, e.respostas));
        if ('devolver' in p) return p.devolver;
        return confirmar({
          respostas: p.respostas,
          ...agendaBase(e.servico_ids, e.qualquer_profissional ? null : e.profissional_id),
          dia,
          escolha: { inicio: new Date(e.inicio).toISOString(), profissionalId: e.profissional_id },
        });
      },
    },
    {
      nome: 'meus_horarios',
      descricao: 'Horários futuros deste cliente (para remarcar ou cancelar).',
      entrada: z.object({}),
      executar: async () =>
        naMinhaConta(async (tx) =>
          (await horariosDoCliente(tx, c.dados)).map((h) => ({
            agendamento_id: h.id,
            quando: `${rotuloDoDia(dataLocal(new Date(h.texto.inicio)), hoje)} às ${minutosLocal(h.texto.inicio)}`,
            servicos: h.texto.servicos,
            profissional: h.texto.profissional,
          })),
        ),
    },
    {
      nome: 'remarcar',
      descricao:
        'Remarca um horário do cliente para outro inicio (de horarios_livres, com o mesmo profissional), depois de ele confirmar.',
      entrada: z.object({ agendamento_id: uuid, inicio: z.iso.datetime() }),
      executar: async (e: { agendamento_id: string; inicio: string }) => {
        const h = await naMinhaConta(async (tx) =>
          (await horariosDoCliente(tx, c.dados)).find((x) => x.id === e.agendamento_id),
        );
        if (!h) throw new Error('Esse horário não é deste cliente ou já passou.');
        return confirmar({
          ...agendaBase(h.servicoIds, h.profissionalId),
          remarcarId: h.id,
          dia: dataLocal(new Date(e.inicio)),
          escolha: { inicio: new Date(e.inicio).toISOString(), profissionalId: h.profissionalId },
        });
      },
    },
    {
      nome: 'cancelar',
      descricao: 'Cancela um horário deste cliente, depois de ele confirmar.',
      entrada: z.object({ agendamento_id: uuid }),
      executar: async (e: { agendamento_id: string }) =>
        naMinhaConta(async (tx) => {
          const h = (await horariosDoCliente(tx, c.dados)).find((x) => x.id === e.agendamento_id);
          if (!h) throw new Error('Esse horário não é deste cliente ou já passou.');
          const liberado = await cancelarPeloCliente(tx, h.id, 'WhatsApp (assistente)');
          efeitos.push({
            mudanca: { agendamentoId: h.id, tipo: 'cancelado' },
            vaga: vagaDe(liberado.contaId, liberado),
          });
          return { ok: true };
        }),
    },
    {
      nome: 'chamar_equipe',
      descricao:
        'Passa a conversa para a equipe (dúvida que você não resolve, reclamação ou pedido de falar com uma pessoa).',
      entrada: z.object({ motivo: z.string().max(200) }),
      executar: async () => ({ ok: true, aviso: 'A equipe vai responder por aqui.' }),
    },
  ];
  // Sem a Agenda (licença Bot de WhatsApp): só preços e chamar a equipe; horário não se marca aqui.
  return c.temAgenda === false
    ? todas.filter((f) => ['servicos', 'foto_do_item', 'chamar_equipe'].includes(f.nome))
    : todas;
}

/**
 * As respostas que a IA juntou, conferidas; faltando alguma, o que devolver para ela perguntar (ou o
 * link, quando o dono não quer perguntas na conversa).
 */
async function perguntasDaIa(
  tx: Tx,
  c: ContextoDaIa,
  servicoIds: string[],
  dadas: { pergunta_id: string; resposta: string }[] | null | undefined,
): Promise<{ devolver: object } | { respostas: RespostasDadas }> {
  const config = await perguntasDaConta(tx);
  const perguntas = perguntasDosServicos(config, servicoIds);
  if (perguntas.length === 0) return { respostas: {} };
  if (config.onde === 'link' && c.dados.link)
    return {
      devolver: {
        ok: false,
        link: await linkDasPerguntas(tx, c.dados, servicoIds),
        aviso:
          'Não marque por aqui: o negócio faz umas perguntas antes, no link. Mande este link e diga que lá o cliente responde e escolhe o horário.',
      },
    };
  const respostas: RespostasDadas = {};
  for (const p of perguntas) {
    const r = dadas?.find((x) => x.pergunta_id === p.id);
    if (!r) continue;
    const lida = r.resposta.trim()
      ? p.tipo === 'varias'
        ? { valor: r.resposta.split(';').map((x) => x.trim()) }
        : lerRespostaAgenda(p, r.resposta)
      : { valor: '' };
    if ('valor' in lida) respostas[p.id] = lida.valor;
  }
  const { erros } = conferirRespostasAgenda(config, servicoIds, respostas);
  const faltam = perguntas.filter(
    (p) => respostas[p.id] === undefined || erros.some((e) => e.perguntaId === p.id),
  );
  return faltam.length
    ? { devolver: { ok: false, perguntas_antes_de_marcar: perguntasParaIa(faltam) } }
    : { respostas };
}

/** Foto de cada item, só com o envio de fotos ligado na tela do Bot (`conta.bot_fotos`). */
async function fotosDosItens(tx: Tx, ids: string[]): Promise<Map<string, string>> {
  const conta = await tx.conta.findFirst({ select: { botFotos: true } });
  if (!conta?.botFotos || ids.length === 0) return new Map();
  const itens = await tx.servico.findMany({
    where: { id: { in: ids }, fotoId: { not: null } },
    select: { id: true, fotoId: true },
  });
  return new Map(itens.map((i) => [i.id, i.fotoId!]));
}

const idsComFoto = async (tx: Tx, ids: string[]) => new Set((await fotosDosItens(tx, ids)).keys());

/**
 * Grava o uso de uma resposta (e o consumo dos créditos) e avisa dono e gestor quando o gasto do
 * mês passa de 50, 80 e 100% do limite (uma vez por faixa no mês).
 */
export async function registrarUsoDaIa(
  prisma: PrismaClient,
  d: {
    contaId: string;
    /** Nula no assistente do painel (a pergunta é sobre o negócio, não de uma unidade). */
    unidadeId: string | null;
    modo: 'chave_propria' | 'creditos';
    uso: UsoTokens;
    ferramentas: string[];
    limiteMensalCentavos: number;
    agora?: Date;
    cotacao?: number;
    /** Como aparece no extrato dos créditos. */
    descricao?: string;
  },
) {
  const agora = d.agora ?? new Date();
  return naConta(prisma, d.contaId, async (tx) => {
    const custo = custoEmMilesimos(d.uso, MODELO_IA_BOT, d.cotacao);
    const cobrado = cobradoEmMilesimos(custo, d.modo);
    const uso = await tx.usoIa.create({
      data: {
        unidadeId: d.unidadeId,
        modo: d.modo,
        modelo: MODELO_IA_BOT,
        tokensEntrada: d.uso.entrada,
        tokensSaida: d.uso.saida,
        tokensCacheLeitura: d.uso.cacheLeitura,
        tokensCacheEscrita: d.uso.cacheEscrita,
        custoMilesimos: custo,
        cobradoMilesimos: cobrado,
        ferramentas: d.ferramentas,
        criadoEm: agora,
      },
    });
    if (d.modo === 'creditos')
      await tx.creditoIa.create({
        data: {
          tipo: 'consumo',
          valorMilesimos: -cobrado,
          descricao: d.descricao ?? 'Resposta do assistente no WhatsApp',
          usoIaId: uso.id,
          criadoEm: agora,
        },
      });
    const { gastoMesCentavos } = await gastoESaldoDaIa(tx, agora);
    const faixa = faixaDeAlertaIa(gastoMesCentavos, d.limiteMensalCentavos);
    if (!faixa) return { custo, cobrado, notificacoes: [] };
    const mes = dataLocal(agora).slice(0, 7);
    // Pergunta do painel não é de uma unidade: o aviso vai para a gestão da primeira.
    const unidadeId =
      d.unidadeId ??
      (await tx.unidade.findFirst({ where: { ativa: true }, orderBy: { criadoEm: 'asc' } }))?.id;
    if (!unidadeId) return { custo, cobrado, notificacoes: [] };
    const notificacoes = await gravarAviso(tx, d.contaId, unidadeId, {
      tipo: 'ia_limite',
      titulo:
        faixa === 100
          ? 'O assistente parou: chegou ao limite do mês'
          : `O assistente usou ${faixa}% do limite do mês`,
      texto:
        faixa === 100
          ? 'O bot voltou ao menu de sempre. Aumente o limite em Configurações → Assistente com IA, se quiser.'
          : `Gasto do mês: R$ ${(gastoMesCentavos / 100).toFixed(2).replace('.', ',')} de R$ ${(d.limiteMensalCentavos / 100).toFixed(2).replace('.', ',')}.`,
      link: '/configuracoes',
      chave: `ia_limite:${mes}:${faixa}`,
    });
    return { custo, cobrado, notificacoes };
  });
}

/**
 * Grava a resposta da IA para sair pela fila de sempre. Se o cliente mandou outra mensagem enquanto
 * a IA pensava, descarta (a mensagem nova é respondida com tudo no histórico). Passou para a
 * equipe: a conversa entra em "aguardando", como no "falar com atendente".
 */
export async function gravarRespostaDaIa(
  prisma: PrismaClient,
  d: {
    contaId: string;
    unidadeId: string;
    telefone: string;
    mensagemId: string;
    textos: string[];
    paraEquipe: boolean;
    /** Foto do item que a IA mandou mostrar (ferramenta foto_do_item), depois dos textos. */
    fotos?: { fotoId: string; legenda: string }[];
    /** Endereço do sistema: no Instagram a foto vai como link (/f/<id>.webp). */
    appUrl?: string;
    agora?: Date;
  },
): Promise<{
  saidas: string[];
  canal: 'whatsapp' | 'instagram';
  esperaAtendente?: string;
  devolverMin?: number;
} | null> {
  const instagram = igsidDoContato(d.telefone) !== null;
  const canal = instagram ? 'instagram' : 'whatsapp';
  const agora = d.agora ?? new Date();
  return naConta(prisma, d.contaId, async (tx) => {
    const respondida = await tx.mensagem.findUnique({
      where: { id: d.mensagemId },
      // A resposta sai pelo número em que o cliente escreveu (ADR 0042).
      select: { criadoEm: true, clienteId: true, linha: true },
    });
    if (!respondida) return null;
    const nova = await tx.mensagem.findFirst({
      where: {
        unidadeId: d.unidadeId,
        linha: respondida.linha,
        telefone: d.telefone,
        direcao: 'entrada',
        criadoEm: { gt: respondida.criadoEm },
      },
      select: { id: true },
    });
    if (nova) return null;
    const salva = await tx.botSessao.findUnique({
      where: {
        unidadeId_linha_telefone: {
          linha: respondida.linha,
          unidadeId: d.unidadeId,
          telefone: d.telefone,
        },
      },
    });
    // A recepção assumiu enquanto a IA pensava: quem responde é ela.
    const sessaoAntes = (salva?.sessao ?? {}) as Record<string, unknown>;
    if (sessaoAntes.comAtendente === true) return null;
    const sessao = { ...sessaoAntes, iaAvisou: true, ultimaEm: agora.toISOString() };
    let esperaAtendente: string | undefined;
    if (d.paraEquipe) {
      await origemDaConversa(tx, 'ia_chamou_equipe');
      Object.assign(sessao, { comAtendente: true, comIa: false });
      esperaAtendente = agora.toISOString();
    }
    if (salva)
      await tx.botSessao.update({
        where: { id: salva.id },
        data: {
          sessao: sessao as Prisma.InputJsonValue,
          ...(d.paraEquipe ? { atendenteDesde: salva.atendenteDesde ?? agora } : {}),
        },
      });
    const saidas: string[] = [];
    // No Direct só sai texto: a foto vai como link, depois dos textos.
    const textos = instagram
      ? textosDoDirect({ respostas: d.textos, fotos: d.fotos }, d.appUrl ?? '')
      : d.textos.filter((t) => t.trim());
    for (const texto of textos) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId: d.unidadeId,
          linha: respondida.linha,
          clienteId: respondida.clienteId,
          telefone: d.telefone,
          canal,
          direcao: 'saida',
          texto,
          deIa: true,
          status: 'pendente',
        },
        select: { id: true },
      });
      saidas.push(m.id);
    }
    for (const f of instagram ? [] : (d.fotos ?? [])) {
      const m = await tx.mensagem.create({
        data: {
          unidadeId: d.unidadeId,
          linha: respondida.linha,
          clienteId: respondida.clienteId,
          telefone: d.telefone,
          direcao: 'saida',
          texto: f.legenda,
          fotoId: f.fotoId,
          status: 'pendente',
        },
        select: { id: true },
      });
      saidas.push(m.id);
    }
    // No Instagram a espera não volta ao bot com mensagem (seria uma mensagem não pedida).
    if (!esperaAtendente || salva?.atendenteDesde || instagram) return { saidas, canal };
    // O fim da espera segue o tempo da conta (Bot → Mensagens).
    const conta = await tx.conta.findFirst({ select: { botDevolverMin: true } });
    return { saidas, canal, esperaAtendente, devolverMin: conta?.botDevolverMin };
  });
}

/**
 * Problema na conta do provedor que só o dono resolve (chave recusada, sem crédito na Anthropic):
 * aviso na central para dono e gestor, uma vez por dia e motivo. O bot volta ao menu enquanto isso.
 */
export async function avisarProblemaDaIa(
  prisma: PrismaClient,
  d: {
    contaId: string;
    unidadeId: string;
    motivo: 'chave_invalida' | 'sem_credito' | 'pedido_recusado';
    /** O que o provedor respondeu (pedido recusado). */
    detalhe?: string | null;
    modo: 'chave_propria' | 'creditos';
    agora?: Date;
  },
) {
  const agora = d.agora ?? new Date();
  const titulo = {
    chave_invalida: 'O assistente parou: a chave da Anthropic foi recusada',
    sem_credito: 'O assistente parou: a conta da Anthropic está sem crédito',
    pedido_recusado: 'O assistente não conseguiu responder: a Anthropic recusou o pedido',
  }[d.motivo];
  const texto =
    d.motivo === 'pedido_recusado'
      ? `O bot respondeu com o menu de sempre. Não é a sua chave: a equipe do Pente Fino foi avisada.${d.detalhe ? ` Resposta da Anthropic: ${d.detalhe.slice(0, 300)}` : ''}`
      : d.modo === 'creditos'
        ? 'O bot voltou ao menu de sempre. A equipe do Pente Fino já foi avisada.'
        : d.motivo === 'chave_invalida'
          ? 'O bot voltou ao menu de sempre. Confira ou troque a chave em Bot → Respostas → Assistente com IA.'
          : 'O bot voltou ao menu de sempre. Ponha crédito na sua conta da Anthropic (console.anthropic.com → Plans & Billing).';
  return naConta(prisma, d.contaId, (tx) =>
    gravarAviso(tx, d.contaId, d.unidadeId, {
      tipo: 'ia_limite',
      titulo,
      texto,
      link: '/bot',
      chave: `ia_problema:${d.motivo}:${dataLocal(agora)}`,
    }),
  );
}
