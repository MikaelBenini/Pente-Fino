// Saúde dos clientes (Fase 2, I8): as métricas do negócio inteiro que mostram se o cliente volta,
// falta ou some, e se o clube cresce. Cada uma no cartão padrão (I7): o valor, o que significa e,
// quando pede atenção, o que fazer. O retorno e quem sumiu saem de `analisarClientes`
// (desempenho.ts), a mesma conta do desempenho por profissional.

/** Faltas acima disto pedem a confirmação automática. */
export const LIMITE_FALTAS = 0.08;
/** Retorno abaixo disto pede o lembrete de retorno. */
export const LIMITE_RETORNO = 0.4;

/** Faltas no período: horários que chegaram ao dia (atendidos ou faltas) e quantos faltaram. */
export function taxaDeFaltas(statuses: readonly string[]): {
  marcados: number;
  faltas: number;
  fracao: number;
} {
  const faltas = statuses.filter((s) => s === 'falta').length;
  const marcados = statuses.filter((s) => s === 'falta' || s === 'atendido').length;
  return { marcados, faltas, fracao: marcados ? faltas / marcados : 0 };
}

export interface SaudeDoNegocio {
  /** Clientes atendidos no período (com cadastro) e os que voltaram no prazo. */
  retorno: { atendidos: number; novos: number; voltaramNoPrazo: number; taxa: number };
  faltas: { marcados: number; faltas: number; fracao: number };
  /** Passaram do costume de voltar e ainda dá para chamar (até hoje). */
  emRisco: number;
  /** Clube: assinantes ativos, entradas e cancelamentos no período e a receita recorrente/mês. */
  clube: { ativos: number; novos: number; cancelamentos: number; recorrenteMes: number };
}

export interface LeituraMetrica {
  significa: string;
  acao?: { texto: string; href: string };
}

/** O que cada número quer dizer e o que fazer quando pede atenção (cartão padrão, I7). */
export function lerSaude(s: SaudeDoNegocio): Record<keyof SaudeDoNegocio, LeituraMetrica> {
  return {
    retorno: {
      significa: s.retorno.atendidos
        ? `De ${s.retorno.atendidos} clientes atendidos, ${s.retorno.voltaramNoPrazo} voltaram no prazo e ${s.retorno.novos} vieram pela primeira vez.`
        : 'Sem clientes com cadastro atendidos no período.',
      ...(s.retorno.atendidos && s.retorno.taxa < LIMITE_RETORNO
        ? { acao: { texto: 'Ligar o lembrete de retorno', href: '/bot' } }
        : {}),
    },
    faltas: {
      significa: s.faltas.marcados
        ? `De cada 100 horários marcados, ${Math.round(s.faltas.fracao * 100)} não vieram (${s.faltas.faltas} de ${s.faltas.marcados}).`
        : 'Nenhum horário marcado chegou ao dia no período.',
      ...(s.faltas.fracao > LIMITE_FALTAS
        ? { acao: { texto: 'Ligar a confirmação no WhatsApp', href: '/bot' } }
        : {}),
    },
    emRisco: {
      significa:
        s.emRisco > 0
          ? `${s.emRisco} ${s.emRisco === 1 ? 'cliente passou' : 'clientes passaram'} do tempo de costume sem voltar. Ainda dá para chamar.`
          : 'Ninguém passou do tempo de costume sem voltar.',
      ...(s.emRisco > 0
        ? { acao: { texto: 'Ver quem sumiu', href: '/clientes?aba=recuperar' } }
        : {}),
    },
    clube: {
      significa: `${s.clube.ativos} ${s.clube.ativos === 1 ? 'assinante ativo' : 'assinantes ativos'}: ${s.clube.novos} entraram e ${s.clube.cancelamentos} saíram no período.`,
      ...(s.clube.cancelamentos > s.clube.novos
        ? { acao: { texto: 'Ver por que saíram', href: '/clube' } }
        : {}),
    },
  };
}
