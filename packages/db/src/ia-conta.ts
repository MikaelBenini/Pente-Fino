// A IA da conta pode responder agora? (Fase 4, ADR 0020). Separado de ia-bot.ts para o bot
// consultar sem depender das ferramentas.
import {
  dataLocal,
  lerConfigIa,
  milesimosParaCentavos,
  SALDO_MINIMO_IA_MILESIMOS,
  type ConfigIa,
} from '@pente-fino/shared';
import { contaParada } from './assinatura.js';
import { chaveDaConta, decifrar } from './cifra.js';
import type { Prisma } from './generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

const inicioDoMesLocal = (agora: Date) =>
  new Date(`${dataLocal(agora).slice(0, 7)}-01T00:00:00-03:00`);

/** Gasto da IA no mês (centavos) e o saldo de créditos (milésimos de centavo). */
export async function gastoESaldoDaIa(tx: Tx, agora: Date) {
  const [gasto, saldo] = await Promise.all([
    tx.usoIa.aggregate({
      where: { criadoEm: { gte: inicioDoMesLocal(agora) } },
      _sum: { cobradoMilesimos: true },
    }),
    tx.creditoIa.aggregate({ _sum: { valorMilesimos: true } }),
  ]);
  return {
    gastoMesCentavos: milesimosParaCentavos(gasto._sum.cobradoMilesimos ?? 0),
    saldoMilesimos: saldo._sum.valorMilesimos ?? 0,
  };
}

export type IaDisponivel =
  | { pode: true; config: ConfigIa }
  | {
      pode: false;
      motivo: 'desligada' | 'sem_chave' | 'sem_saldo' | 'limite_do_mes' | 'conta_parada';
    };

/** Se a IA pode responder agora nesta conta. */
export async function iaDisponivel(tx: Tx, agora: Date): Promise<IaDisponivel> {
  const conta = await tx.conta.findFirstOrThrow({ select: { ia: true, iaChaveCifrada: true } });
  const config = lerConfigIa(conta.ia);
  if (config.modo === 'desligada') return { pode: false, motivo: 'desligada' };
  if (await contaParada(tx, agora)) return { pode: false, motivo: 'conta_parada' };
  if (config.modo === 'chave_propria' && !conta.iaChaveCifrada)
    return { pode: false, motivo: 'sem_chave' };
  const { gastoMesCentavos, saldoMilesimos } = await gastoESaldoDaIa(tx, agora);
  if (config.modo === 'creditos' && saldoMilesimos < SALDO_MINIMO_IA_MILESIMOS)
    return { pode: false, motivo: 'sem_saldo' };
  if (gastoMesCentavos >= config.limiteMensalCentavos)
    return { pode: false, motivo: 'limite_do_mes' };
  return { pode: true, config };
}

/** Com o que a conta chama o provedor: a chave própria decifrada ou a nossa (créditos). */
export type AcessoIa =
  | { pode: true; config: ConfigIa; modo: 'chave_propria' | 'creditos'; chave: string }
  | { pode: false; motivo: Extract<IaDisponivel, { pode: false }>['motivo'] };

export async function acessoDaIa(
  tx: Tx,
  d: { contaId: string; agora: Date; chavePlataforma?: Buffer; chaveCreditos?: string },
): Promise<AcessoIa> {
  const disp = await iaDisponivel(tx, d.agora);
  if (!disp.pode) return disp;
  const modo = disp.config.modo as 'chave_propria' | 'creditos';
  let chave = modo === 'creditos' ? d.chaveCreditos : undefined;
  if (modo === 'chave_propria' && d.chavePlataforma) {
    const { iaChaveCifrada } = await tx.conta.findFirstOrThrow({
      select: { iaChaveCifrada: true },
    });
    if (iaChaveCifrada)
      chave = decifrar(iaChaveCifrada, chaveDaConta(d.chavePlataforma, d.contaId, 'ia'));
  }
  return chave
    ? { pode: true, config: disp.config, modo, chave }
    : { pode: false, motivo: 'sem_chave' };
}
