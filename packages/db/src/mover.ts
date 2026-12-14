// Aviso ao cliente depois que a barbearia moveu o horário na agenda (Etapa 14). Sai depois do
// tempo de "Desfazer" e só se o horário ainda é o do movimento.
import {
  caminhoDoHorario,
  dataLocal,
  formatarHora,
  rotuloDoDia,
  textoHorarioCancelado,
  textoHorarioMudou,
  usarModelo,
  variantesTelefone,
  type HorarioCancelado,
  type HorarioMudou,
} from '@pente-fino/shared';
import { json } from './bot.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { naConta } from './index.js';
import { criarLinkDoHorario } from './link-horario.js';

const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/** null = nada a mandar (desfeito, cancelado, sem aceite ou sem conversa com a unidade). */
export async function avisoHorarioMudou(
  prisma: PrismaClient,
  job: Omit<HorarioMudou, 'tipo'>,
  agora = new Date(),
  appUrl = '',
): Promise<{ contaId: string; instancia: string; mensagemIds: string[] } | null> {
  return naConta(prisma, job.contaId, async (tx) => {
    const ag = await tx.agendamento.findUnique({
      where: { id: job.agendamentoId },
      include: {
        cliente: true,
        profissional: { include: { usuario: { select: { nome: true } } } },
        unidade: { include: { botConexao: true } },
      },
    });
    if (!ag || !['agendado', 'confirmado'].includes(ag.status)) return null;
    if (ag.inicio.toISOString() !== job.inicio || ag.profissionalId !== job.profissionalId)
      return null;
    if (ag.inicio <= agora) return null;
    const cliente = ag.cliente;
    if (!cliente?.consentimentoMsg || !cliente.telefone) return null;
    const conexao = ag.unidade.botConexao;
    if (conexao?.status !== 'conectado') return null;
    const falou = await tx.mensagem.findFirst({
      where: {
        unidadeId: ag.unidadeId,
        telefone: { in: variantesTelefone(cliente.telefone) },
        direcao: 'entrada',
      },
      orderBy: { criadoEm: 'desc' },
      select: { telefone: true },
    });
    if (!falou) return null;
    const link = appUrl
      ? `${appUrl}${caminhoDoHorario(await criarLinkDoHorario(tx, ag.id))}`
      : null;
    const texto = textoHorarioMudou({
      cliente: cliente.nome,
      diaRotulo: rotuloDoDia(dataLocal(ag.inicio), dataLocal(agora)),
      inicio: ag.inicio.toISOString(),
      profissional: ag.profissional.usuario.nome,
      mudouHorario: job.mudouHorario,
      link,
    });
    const m = await tx.mensagem.create({
      data: {
        unidadeId: ag.unidadeId,
        telefone: falou.telefone,
        clienteId: cliente.id,
        direcao: 'saida',
        texto,
        status: 'pendente',
        modelo: json(
          usarModelo('horario_mudou', [
            primeiroNome(cliente.nome),
            ag.unidade.nome,
            rotuloDoDia(dataLocal(ag.inicio), dataLocal(agora)),
            formatarHora(ag.inicio),
            primeiroNome(ag.profissional.usuario.nome),
          ]),
        ),
      },
      select: { id: true },
    });
    return { contaId: job.contaId, instancia: conexao.instancia, mensagemIds: [m.id] };
  });
}

/**
 * A barbearia cancelou o horário com "Avisar o cliente": manda o aviso se o horário ainda está
 * cancelado (não virou falta nem foi reaberto), é futuro, o cliente aceita mensagens, já falou com
 * a unidade e o WhatsApp está conectado. null = nada a mandar.
 */
export async function avisoHorarioCancelado(
  prisma: PrismaClient,
  job: Omit<HorarioCancelado, 'tipo'>,
  agora = new Date(),
): Promise<{ contaId: string; instancia: string; mensagemIds: string[] } | null> {
  return naConta(prisma, job.contaId, async (tx) => {
    const ag = await tx.agendamento.findUnique({
      where: { id: job.agendamentoId },
      include: {
        cliente: true,
        unidade: { include: { botConexao: true } },
        comanda: { include: { itens: { include: { servico: { select: { nome: true } } } } } },
      },
    });
    if (!ag || ag.status !== 'cancelado' || ag.inicio <= agora) return null;
    const cliente = ag.cliente;
    if (!cliente?.consentimentoMsg || !cliente.telefone) return null;
    const conexao = ag.unidade.botConexao;
    if (conexao?.status !== 'conectado') return null;
    const falou = await tx.mensagem.findFirst({
      where: {
        unidadeId: ag.unidadeId,
        telefone: { in: variantesTelefone(cliente.telefone) },
        direcao: 'entrada',
      },
      orderBy: { criadoEm: 'desc' },
      select: { telefone: true },
    });
    if (!falou) return null;
    const servicos = (ag.comanda?.itens ?? [])
      .filter((i) => i.tipo === 'servico' && i.servico)
      .map((i) => i.servico!.nome);
    const texto = textoHorarioCancelado({
      cliente: cliente.nome,
      diaRotulo: rotuloDoDia(dataLocal(ag.inicio), dataLocal(agora)),
      inicio: ag.inicio.toISOString(),
      servicos: [...new Set(servicos)],
    });
    const m = await tx.mensagem.create({
      data: {
        unidadeId: ag.unidadeId,
        telefone: falou.telefone,
        clienteId: cliente.id,
        direcao: 'saida',
        texto,
        status: 'pendente',
        modelo: json(
          usarModelo('horario_cancelado', [
            primeiroNome(cliente.nome),
            ag.unidade.nome,
            rotuloDoDia(dataLocal(ag.inicio), dataLocal(agora)),
            formatarHora(ag.inicio),
          ]),
        ),
      },
      select: { id: true },
    });
    return { contaId: job.contaId, instancia: conexao.instancia, mensagemIds: [m.id] };
  });
}
