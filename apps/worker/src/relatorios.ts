import { mesDoEnvio, semanaDoEnvio, type TrabalhoRelatorio } from '@pente-fino/shared';
import type { JobsOptions, Queue } from 'bullmq';

const DIA_S = 86_400;

/**
 * O que disparar hoje: o relatório do mês (dias 1º a 3) e o raio-X da semana (segunda), um por
 * conta. O id fixo (mês ou semana) é o que impede mandar duas vezes nos dias 1º, 2 e 3.
 */
export function trabalhosDeRelatorio(
  dia: string,
  contas: readonly string[],
): { dados: TrabalhoRelatorio; opcoes: JobsOptions }[] {
  const mes = mesDoEnvio(dia);
  const semana = semanaDoEnvio(dia);
  const opcoes = (jobId: string): JobsOptions => ({
    jobId,
    attempts: 3,
    backoff: { type: 'exponential', delay: 60_000 },
    removeOnComplete: { age: 10 * DIA_S },
    removeOnFail: { age: 10 * DIA_S },
  });
  return contas.flatMap((contaId) => [
    ...(mes
      ? [
          {
            dados: { tipo: 'mensal' as const, contaId, dia },
            opcoes: opcoes(`mensal_${contaId}_${mes}`),
          },
        ]
      : []),
    ...(semana
      ? [
          {
            dados: { tipo: 'semanal' as const, contaId, dia },
            opcoes: opcoes(`semanal_${contaId}_${semana.de}`),
          },
        ]
      : []),
  ]);
}

/** Põe na fila; o que falhou num dia anterior tenta de novo, o que já saiu não se repete. */
export async function dispararRelatorios(
  fila: Pick<Queue<TrabalhoRelatorio>, 'add' | 'getJob'>,
  trabalhos: ReturnType<typeof trabalhosDeRelatorio>,
): Promise<number> {
  let n = 0;
  for (const t of trabalhos) {
    const existente = await fila.getJob(t.opcoes.jobId!);
    if (existente) {
      if (!(await existente.isFailed())) continue;
      await existente.retry();
    } else await fila.add(t.dados.tipo, t.dados, t.opcoes);
    n++;
  }
  return n;
}
