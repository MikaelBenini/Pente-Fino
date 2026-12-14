// Automações do pós-atendimento (Etapa 12): a rotina diária do worker escolhe quem recebe o
// convite de retorno e o parabéns, grava as mensagens marcadas com a automação e devolve o que
// pôr na fila de saída. Também calcula os números de cada automação.
import {
  AGENDOU_ATE_DIAS,
  AUTOMACOES,
  AVISO_CLUBE_DIAS,
  formatarMoeda,
  pixCopiaECola,
  recebimentoPixSchema,
  dataLocal,
  deveConvidarRetorno,
  ehAniversario,
  intervaloDeRetorno,
  unidadeMaisFrequentada,
  lerAutomacoes,
  LIMITE_AUTOMACOES_DIA,
  preencher,
  RESPOSTA_ATE_H,
  temRecurso,
  usarModelo,
  automacoesIncluidasNaLicenca,
  variantesTelefone,
  type Automacao,
  type NumerosAutomacao,
  formatarHora,
  horaDoCliente,
  horarioDoEnvio,
} from '@pente-fino/shared';
import { contaParada } from './assinatura.js';
import { json, mensagensDoBot, situacaoDaUnidade } from './bot.js';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';

type Tx = Prisma.TransactionClient;

const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);
/** Coluna date do banco (meia-noite UTC). */
const dataBanco = (dia: string) => new Date(`${dia}T00:00:00.000Z`);
const somarDiasIso = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Contas com alguma automação ligada (política conta_rotina_automacoes). */
export async function contasComAutomacoes(prisma: PrismaClient): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.rotina', 'automacoes', true)`;
    const contas = await tx.conta.findMany({ select: { id: true } });
    return contas.map((c) => c.id);
  });
}

export interface EnvioDaRotina {
  contaId: string;
  instancia: string;
  /** As que saem agora (na fila, no ritmo do número). */
  mensagemIds: string[];
  /** As que esperam a hora do cliente: id → quando sai (ISO). */
  maisTarde: { mensagemId: string; quando: string }[];
}

/**
 * Rotina do dia numa conta: retorno e aniversário para quem aceitou mensagens e já conversou
 * com a unidade (proteção do número), pela unidade da última visita, com WhatsApp conectado e
 * até LIMITE_AUTOMACOES_DIA por número no dia.
 */
export async function rodarAutomacoes(
  prisma: PrismaClient,
  contaId: string,
  agora = new Date(),
  appUrl = '',
  aleatorio: () => number = Math.random,
): Promise<EnvioDaRotina[]> {
  return naConta(prisma, contaId, async (tx) => {
    const conta = await tx.conta.findUniqueOrThrow({ where: { id: contaId } });
    const config = lerAutomacoes(conta.automacoes);
    if (!config.retorno && !config.aniversario && !config.avisoClube) return [];
    // Plano sem as Automações (Agenda ou Básico sem contratar): nada sai.
    // Conta só para consulta: nada sai (pedido do dono em 06/12/2026).
    if (await contaParada(tx, agora)) return [];
    // A licença Bot de WhatsApp já traz as Automações (06/12/2026: antes nada saía para ela).
    if (
      !temRecurso(
        conta.plano,
        'automacoes',
        conta.automacoesContratadas || automacoesIncluidasNaLicenca(conta.licenca),
      )
    )
      return [];
    const hoje = dataLocal(agora);
    // Mensagens de cada unidade (a que personalizou usa as dela; decisão do dono em 16/11/2026).
    const mensagensPorUnidade = new Map<string, Awaited<ReturnType<typeof mensagensDoBot>>>();
    const mensagensDe = async (unidadeId: string) => {
      if (!mensagensPorUnidade.has(unidadeId))
        mensagensPorUnidade.set(unidadeId, await mensagensDoBot(tx, unidadeId));
      return mensagensPorUnidade.get(unidadeId)!;
    };

    // Visitas do último ano (comandas fechadas com cliente), da mais recente para a mais antiga.
    const fechadas = await tx.comanda.findMany({
      where: {
        status: 'fechada',
        clienteId: { not: null },
        fechadaEm: { gte: new Date(agora.getTime() - 365 * 86_400_000) },
      },
      select: {
        clienteId: true,
        unidadeId: true,
        fechadaEm: true,
        itens: { select: { servico: { select: { retornoDias: true } } } },
      },
      orderBy: { fechadaEm: 'desc' },
    });
    // retornos: o retorno próprio dos serviços da última visita (ex.: unhas em 21 dias).
    // porUnidade: visitas em cada unidade, para o convite sair da que o cliente mais frequenta.
    const visitas = new Map<
      string,
      {
        unidadeId: string;
        datas: Date[];
        retornos: (number | null)[];
        porUnidade: Map<string, number>;
      }
    >();
    for (const c of fechadas) {
      const v = visitas.get(c.clienteId!) ?? {
        unidadeId: c.unidadeId,
        datas: [],
        retornos: c.itens.map((i) => i.servico?.retornoDias ?? null),
        porUnidade: new Map<string, number>(),
      };
      v.datas.push(c.fechadaEm!);
      v.porUnidade.set(c.unidadeId, (v.porUnidade.get(c.unidadeId) ?? 0) + 1);
      visitas.set(c.clienteId!, v);
    }

    const unidades = new Map<
      string,
      {
        instancia: string;
        nome: string;
        link: string | null;
        enviadas: number;
        ids: string[];
        maisTarde: { mensagemId: string; quando: string }[];
      }
    >();
    const unidadeDoEnvio = async (unidadeId: string) => {
      if (unidades.has(unidadeId)) return unidades.get(unidadeId)!;
      const u = await tx.unidade.findUnique({
        where: { id: unidadeId },
        include: { botConexao: true, profissionais: { include: { horarios: true } } },
      });
      if (!u || u.botConexao?.status !== 'conectado') return null;
      const enviadas = await tx.mensagem.count({
        where: {
          unidadeId,
          automacao: { in: ['retorno', 'aniversario', 'clube'] },
          criadoEm: { gte: inicioDoDia(hoje) },
        },
      });
      const s = await situacaoDaUnidade(tx, u, agora, appUrl);
      const dados = {
        instancia: u.botConexao.instancia,
        nome: u.nome,
        link: s.link,
        enviadas,
        ids: [] as string[],
        maisTarde: [] as { mensagemId: string; quando: string }[],
      };
      unidades.set(unidadeId, dados);
      return dados;
    };
    const conversou = async (unidadeId: string, telefone: string) =>
      !!(await tx.mensagem.findFirst({
        where: { unidadeId, telefone: { in: variantesTelefone(telefone) }, direcao: 'entrada' },
        select: { id: true },
      }));
    const enviar = async (
      unidadeId: string,
      cliente: { id: string; nome: string; telefone: string },
      automacao: Automacao,
      tipo: 'convite_retorno' | 'parabens' | 'aviso_clube' | 'cobranca_clube',
      valores: Partial<Record<'plano' | 'valor' | 'vencimento' | 'link', string>> = {},
      depois: string[] = [],
    ) => {
      const u = await unidadeDoEnvio(unidadeId);
      if (!u || u.enviadas >= LIMITE_AUTOMACOES_DIA) return false;
      if (!(await conversou(unidadeId, cliente.telefone))) return false;
      const texto = preencher((await mensagensDe(unidadeId))[tipo], {
        cliente: primeiroNome(cliente.nome),
        barbearia: conta.nome,
        unidade: u.nome,
        link: u.link,
        ...valores,
      });
      // Hora do cliente: a hora em que ele costuma escrever (as últimas 30 mensagens dele).
      const dele = await tx.mensagem.findMany({
        where: {
          unidadeId,
          telefone: { in: variantesTelefone(cliente.telefone) },
          direcao: 'entrada',
        },
        orderBy: { criadoEm: 'desc' },
        take: 30,
        select: { criadoEm: true },
      });
      const quando = horarioDoEnvio(
        hoje,
        horaDoCliente(dele.map((d) => Number(formatarHora(d.criadoEm).slice(0, 2)))),
        agora,
        aleatorio(),
      );
      // Modelo da API oficial (ADR 0038), se a conversa estiver fechada. O Pix que vem depois não
      // tem modelo: fora das 24 horas, só a primeira mensagem sai.
      const modelo =
        tipo === 'aviso_clube'
          ? usarModelo('aviso_clube', [
              primeiroNome(cliente.nome),
              valores.plano ?? '',
              conta.nome,
              valores.vencimento ?? '',
              valores.valor ?? '',
            ])
          : tipo === 'cobranca_clube'
            ? usarModelo('cobranca_clube', [
                primeiroNome(cliente.nome),
                valores.plano ?? '',
                conta.nome,
                valores.valor ?? '',
                valores.link ?? '',
              ])
            : usarModelo(tipo === 'parabens' ? 'aniversario' : 'retorno', [
                primeiroNome(cliente.nome),
                conta.nome,
              ]);
      for (const [i, t] of [texto, ...depois].entries()) {
        const m = await tx.mensagem.create({
          data: {
            unidadeId,
            clienteId: cliente.id,
            telefone: cliente.telefone,
            direcao: 'saida',
            texto: t,
            status: 'pendente',
            automacao,
            ...(i === 0 ? { modelo: json(modelo) } : {}),
          },
          select: { id: true },
        });
        if (quando) u.maisTarde.push({ mensagemId: m.id, quando: quando.toISOString() });
        else u.ids.push(m.id);
      }
      u.enviadas++;
      return true;
    };

    const clientes = await tx.cliente.findMany({
      where: { consentimentoMsg: true, telefone: { not: null } },
      select: {
        id: true,
        nome: true,
        telefone: true,
        aniversario: true,
        retornoConvidadoEm: true,
        aniversarioEnviadoEm: true,
      },
    });
    const comHorario = new Set(
      (
        await tx.agendamento.findMany({
          where: {
            inicio: { gt: agora },
            status: { in: ['agendado', 'confirmado'] },
            clienteId: { not: null },
          },
          select: { clienteId: true },
        })
      ).map((a) => a.clienteId!),
    );

    for (const c of clientes) {
      const cliente = { id: c.id, nome: c.nome, telefone: c.telefone! };
      const v = visitas.get(c.id);
      // Aniversário: uma vez por ano, pela unidade da última visita.
      if (
        config.aniversario &&
        v &&
        c.aniversario &&
        ehAniversario(c.aniversario.toISOString().slice(0, 10), hoje) &&
        (!c.aniversarioEnviadoEm ||
          dataLocal(c.aniversarioEnviadoEm).slice(0, 4) !== hoje.slice(0, 4))
      ) {
        if (await enviar(v.unidadeId, cliente, 'aniversario', 'parabens')) {
          await tx.cliente.update({ where: { id: c.id }, data: { aniversarioEnviadoEm: agora } });
          continue; // no dia do parabéns, não manda o convite de retorno também
        }
      }
      // Convite pela unidade que o cliente mais frequenta; se o WhatsApp dela não pode mandar
      // (caiu, ou ele nunca escreveu lá), pela da última visita.
      const convidar = async (visita: NonNullable<typeof v>) => {
        const preferida = unidadeMaisFrequentada(visita.porUnidade) ?? visita.unidadeId;
        if (await enviar(preferida, cliente, 'retorno', 'convite_retorno')) return true;
        return (
          preferida !== visita.unidadeId &&
          (await enviar(visita.unidadeId, cliente, 'retorno', 'convite_retorno'))
        );
      };
      if (
        config.retorno &&
        v &&
        deveConvidarRetorno({
          ultimaVisita: v.datas[0]!,
          intervaloDias: intervaloDeRetorno(v.datas, config.retornoDiasPadrao, v.retornos),
          convidadoEm: c.retornoConvidadoEm,
          temHorarioMarcado: comHorario.has(c.id),
          agora,
        }) &&
        (await convidar(v))
      )
        await tx.cliente.update({ where: { id: c.id }, data: { retornoConvidadoEm: agora } });
    }

    // Clube: aviso ao assinante até 3 dias antes de renovar, um por ciclo, com o Pix.
    if (config.avisoClube) {
      const limite = somarDiasIso(hoje, AVISO_CLUBE_DIAS);
      const adesoes = await tx.adesaoClube.findMany({
        where: {
          status: 'ativa',
          avisoVencimentoEm: null,
          vencimento: { gt: dataBanco(hoje), lte: dataBanco(limite) },
          // Quem assina pelo link já é cobrado pelo Asaas: o Pix do balcão cobraria duas vezes.
          NOT: { assinaturaOnline: { status: 'ativa' } },
          cliente: { consentimentoMsg: true, telefone: { not: null } },
        },
        include: { cliente: true, itemClube: true },
      });
      const pix = recebimentoPixSchema.safeParse(conta.pix);
      for (const a of adesoes) {
        const vencimento = a.vencimento.toISOString().slice(0, 10);
        const copia = pix.success
          ? pixCopiaECola({
              ...pix.data,
              valor: a.itemClube.valor,
              identificador: `CLUBE${a.id.slice(0, 8)}`,
            })
          : null;
        const enviou = await enviar(
          a.itemClube.unidadeId,
          { id: a.cliente.id, nome: a.cliente.nome, telefone: a.cliente.telefone! },
          'clube',
          'aviso_clube',
          {
            plano: a.itemClube.nome,
            valor: formatarMoeda(a.itemClube.valor),
            vencimento: `${vencimento.slice(8, 10)}/${vencimento.slice(5, 7)}`,
          },
          copia ? [copia] : [],
        );
        if (enviou)
          await tx.adesaoClube.update({ where: { id: a.id }, data: { avisoVencimentoEm: agora } });
      }

      // Cobrança online que não passou (cartão recusado ou atrasada): o link para pagar, uma vez.
      const falhas = await tx.assinaturaClubeOnline.findMany({
        where: {
          status: 'ativa',
          falha: { not: null },
          falhaAvisadaEm: null,
          linkCobranca: { not: null },
          adesao: { status: 'ativa' },
          cliente: { consentimentoMsg: true, telefone: { not: null } },
        },
        include: { cliente: true, itemClube: true },
      });
      for (const f of falhas) {
        const enviou = await enviar(
          f.itemClube.unidadeId,
          { id: f.cliente.id, nome: f.cliente.nome, telefone: f.cliente.telefone! },
          'clube',
          'cobranca_clube',
          {
            plano: f.itemClube.nome,
            valor: formatarMoeda(f.itemClube.valor),
            link: f.linkCobranca!,
          },
        );
        if (enviou)
          await tx.assinaturaClubeOnline.update({
            where: { id: f.id },
            data: { falhaAvisadaEm: agora },
          });
      }
    }
    return [...unidades.values()]
      .filter((u) => u.ids.length > 0 || u.maisTarde.length > 0)
      .map((u) => ({
        contaId,
        instancia: u.instancia,
        mensagemIds: u.ids,
        maisTarde: u.maisTarde,
      }));
  });
}

/**
 * Números de cada automação no período: mensagens que saíram (não descartadas), quantas o
 * cliente respondeu em até 48 h e quantos horários ele marcou em até 7 dias.
 */
export async function numerosDasAutomacoes(
  tx: Tx,
  filtro: Prisma.MensagemWhereInput,
  de: Date,
  ate: Date,
): Promise<NumerosAutomacao[]> {
  const saidas = await tx.mensagem.findMany({
    where: {
      ...filtro,
      direcao: 'saida',
      automacao: { in: [...AUTOMACOES] },
      status: { not: 'descartada' },
      criadoEm: { gte: de, lt: ate },
    },
    select: { unidadeId: true, telefone: true, clienteId: true, automacao: true, criadoEm: true },
  });
  const numeros = new Map<string, NumerosAutomacao>(
    AUTOMACOES.map((a) => [a, { automacao: a, enviadas: 0, respondidas: 0, agendamentos: 0 }]),
  );
  for (const m of saidas) {
    const n = numeros.get(m.automacao!)!;
    n.enviadas++;
    const respondeu = await tx.mensagem.findFirst({
      where: {
        unidadeId: m.unidadeId,
        telefone: { in: variantesTelefone(m.telefone) },
        direcao: 'entrada',
        criadoEm: {
          gt: m.criadoEm,
          lte: new Date(m.criadoEm.getTime() + RESPOSTA_ATE_H * 3_600_000),
        },
      },
      select: { id: true },
    });
    if (respondeu) n.respondidas++;
    if (m.clienteId) {
      const marcou = await tx.agendamento.findFirst({
        where: {
          clienteId: m.clienteId,
          criadoEm: {
            gt: m.criadoEm,
            lte: new Date(m.criadoEm.getTime() + AGENDOU_ATE_DIAS * 86_400_000),
          },
        },
        select: { id: true },
      });
      if (marcou) n.agendamentos++;
    }
  }
  return [...numeros.values()];
}
