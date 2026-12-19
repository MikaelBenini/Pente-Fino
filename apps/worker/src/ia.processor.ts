// Respostas da IA do bot (Fase 4, ADR 0020): fila própria, fora da transação da mensagem. Chama o
// provedor com as ferramentas presas ao telefone, mede o uso (limite do mês, créditos), grava a
// resposta e a manda pela fila de saída de sempre (ritmo e "digitando..." da proteção do número).
import {
  avisarEquipeSobreHorario,
  chaveIaCreditos,
  avisarProblemaDaIa,
  contextoDaIa,
  ferramentasDaIa,
  gravarRespostaDaIa,
  lembretesDoAgendamento,
  naConta,
  notificacaoDoHorario,
  registrarUsoDaIa,
  type EfeitoDaIa,
  type PrismaClient,
} from '@pente-fino/db';
import { ErroProvedorIa, responderComIa, type FerramentaIa } from '@pente-fino/ia';
import {
  ESPERA_ATENDENTE_MAX_MIN,
  TEXTO_IA_FALHOU,
  TEXTO_IA_INDISPONIVEL,
  TENTATIVAS_REPETIVEIS,
  type TrabalhoIa,
  type TrabalhoNotificacao,
  type TrabalhoWhatsappEntrada,
} from '@pente-fino/shared';
import type { Job } from 'bullmq';

const TEXTO_EQUIPE_VAI_RESPONDER = 'Certo! Alguém da equipe vai responder por aqui.';

export interface DependenciasDaIa {
  prisma: PrismaClient;
  appUrl: string;
  /** Chave da plataforma (decifra a chave própria da barbearia). */
  chavePlataforma?: Buffer;
  /** Nossa chave da Anthropic do ambiente, para quem usa créditos (a da administração vem antes). */
  chaveCreditos?: string;
  /** Põe as respostas gravadas na fila de saída (mesmo ritmo das outras). */
  agendar: (r: { contaId: string; instancia: string; saidas: string[] }) => Promise<void>;
  /** No Direct do Instagram (ADR 0026, I3): as respostas vão para a fila instagram-saida. */
  agendarDirect: (contaId: string, saidas: string[]) => Promise<void>;
  adicionarEntrada: (
    nome: string,
    dados: TrabalhoWhatsappEntrada,
    opcoes: { delay?: number; jobId?: string; attempts?: number },
  ) => Promise<unknown>;
  adicionarNotificacao: (n: TrabalhoNotificacao) => Promise<unknown>;
  /** Para os testes: o provedor falso. */
  responder?: typeof responderComIa;
}

export function processadorDaIa(dep: DependenciasDaIa) {
  const responder = dep.responder ?? responderComIa;
  return async (job: Job<TrabalhoIa>): Promise<string> => {
    const t = job.data;
    const agora = new Date();
    const ctx = await contextoDaIa(dep.prisma, {
      contaId: t.contaId,
      unidadeId: t.unidadeId,
      linha: t.linha,
      telefone: t.telefone,
      agora,
      appUrl: dep.appUrl,
      chavePlataforma: dep.chavePlataforma,
      // A chave da administração vale na hora (sem reiniciar o worker); sem ela, a do ambiente.
      chaveCreditos: await chaveIaCreditos(dep.prisma, dep.chavePlataforma, dep.chaveCreditos),
    });
    const enviar = async (
      textos: string[],
      paraEquipe: boolean,
      fotos: { fotoId: string; legenda: string }[] = [],
    ) => {
      const g = await gravarRespostaDaIa(dep.prisma, {
        contaId: t.contaId,
        unidadeId: t.unidadeId,
        telefone: t.telefone,
        mensagemId: t.mensagemId,
        textos,
        paraEquipe,
        fotos,
        appUrl: dep.appUrl,
        agora,
      });
      if (!g) return false;
      if (g.canal === 'instagram') await dep.agendarDirect(t.contaId, g.saidas);
      else await dep.agendar({ contaId: t.contaId, instancia: t.instancia, saidas: g.saidas });
      if (g.esperaAtendente)
        await dep.adicionarEntrada(
          'atendente_expira',
          {
            tipo: 'atendente_expira',
            contaId: t.contaId,
            unidadeId: t.unidadeId,
            linha: t.linha,
            telefone: t.telefone,
            desde: g.esperaAtendente,
          },
          {
            delay: (g.devolverMin ?? ESPERA_ATENDENTE_MAX_MIN) * 60_000,
            jobId: `atendente_${t.unidadeId}_${t.telefone}_${Date.parse(g.esperaAtendente)}`,
          },
        );
      return true;
    };

    // Sem IA agora (limite do mês, sem saldo, chave apagada): o menu de sempre.
    if ('indisponivel' in ctx) {
      await enviar([TEXTO_IA_INDISPONIVEL], false);
      return `ia: indisponível (${ctx.indisponivel})`;
    }

    const efeitos: EfeitoDaIa[] = [];
    let r;
    try {
      r = await responder({
        chave: ctx.chave,
        sistema: ctx.sistema,
        historico: ctx.historico,
        ferramentas: ferramentasDaIa(dep.prisma, ctx, efeitos) as unknown as FerramentaIa[],
      });
    } catch (e) {
      if (!(e instanceof ErroProvedorIa)) throw e;
      // Nunca deixa o cliente sem resposta: chama a equipe (o aviso repetido era barrado).
      await enviar([TEXTO_IA_FALHOU], true);
      // Só o dono resolve: avisa na central (uma vez por dia e motivo).
      if (
        e.motivo === 'chave_invalida' ||
        e.motivo === 'sem_credito' ||
        e.motivo === 'pedido_recusado'
      )
        for (const n of await avisarProblemaDaIa(dep.prisma, {
          contaId: t.contaId,
          unidadeId: t.unidadeId,
          motivo: e.motivo,
          detalhe: e.detalhe,
          modo: ctx.modo,
          agora,
        }))
          await dep.adicionarNotificacao(n);
      return `ia: provedor (${e.motivo})${e.detalhe ? `: ${e.detalhe}` : ''}`;
    }

    if (r.uso.entrada + r.uso.saida > 0) {
      const u = await registrarUsoDaIa(dep.prisma, {
        contaId: t.contaId,
        unidadeId: t.unidadeId,
        modo: ctx.modo,
        uso: r.uso,
        ferramentas: r.chamadas,
        limiteMensalCentavos: ctx.config.limiteMensalCentavos,
        agora,
      });
      for (const n of u.notificacoes) await dep.adicionarNotificacao(n);
    }

    const textos = [
      ...(ctx.jaAvisou || !ctx.aviso ? [] : [ctx.aviso]),
      r.texto ?? (r.paraEquipe ? TEXTO_EQUIPE_VAI_RESPONDER : TEXTO_IA_INDISPONIVEL),
      // O resumo do horário marcado ou remarcado, como o bot manda (com o link ou MEUS HORÁRIOS).
      ...efeitos.flatMap((e) => (e.confirmacao ? [e.confirmacao] : [])),
    ];
    // A foto do item que o cliente pediu para ver vai depois do texto (07/12/2026).
    const fotos = efeitos.flatMap((e) => (e.foto ? [e.foto] : [])).slice(0, 1);
    const saiu = await enviar(textos, r.paraEquipe, fotos);

    // Marcou, remarcou ou cancelou pela IA: lembretes, aviso à equipe e a lista de espera.
    for (const e of efeitos) {
      if (e.agendamento) {
        const trabalhos = await naConta(dep.prisma, t.contaId, (tx) =>
          lembretesDoAgendamento(tx, t.contaId, e.agendamento!.id),
        );
        for (const l of trabalhos)
          await dep.adicionarEntrada(l.dados.tipo, l.dados, {
            delay: l.atrasoMs,
            jobId: l.jobId,
            ...(l.dados.tipo === 'lembrete' ? TENTATIVAS_REPETIVEIS : {}),
          });
      }
      if (e.mudanca) {
        const m = e.mudanca;
        const aviso = await naConta(dep.prisma, t.contaId, async (tx) => ({
          equipe: await avisarEquipeSobreHorario(tx, m.agendamentoId, m.tipo, agora),
          push: await notificacaoDoHorario(tx, m.agendamentoId, m.tipo, agora),
        }));
        if (aviso.equipe && 'mensagemIds' in aviso.equipe && aviso.equipe.mensagemIds?.length)
          await dep.agendar({
            contaId: t.contaId,
            instancia: aviso.equipe.instancia,
            saidas: aviso.equipe.mensagemIds,
          });
        if (aviso.push) await dep.adicionarNotificacao(aviso.push);
      }
      if (e.vaga)
        await dep.adicionarEntrada('vaga', e.vaga, {
          jobId: `vaga_${e.vaga.profissionalId}_${Date.parse(e.vaga.inicio)}_${Date.now()}`,
        });
    }
    return saiu
      ? `ia: respondeu (${r.chamadas.join(', ') || 'sem ferramenta'})`
      : 'ia: descartada (mensagem nova)';
  };
}
