/**
 * Regras da Meta para o Direct do Instagram (ADR 0026), num lugar só. Todo envio de mensagem no
 * Instagram precisa de uma `AutorizacaoInstagram`, que só `podeEnviarNoInstagram` cria: o tipo
 * impede chamar a Meta sem passar por aqui. Vale só para o Instagram; o WhatsApp tem as regras
 * dele em `protecao-whatsapp.ts`.
 *
 * - Ninguém escreve primeiro: só se responde a quem mandou mensagem.
 * - Janela padrão: 24 horas depois da última mensagem do cliente, para o bot e para a equipe.
 * - Depois disso, só uma pessoa da equipe, até 7 dias, com a marca HUMAN_AGENT, e só quando a Meta
 *   liberou essa permissão para o aplicativo. O bot nunca usa essa marca.
 * - Texto de até 1.000 bytes por mensagem (o resto vai em partes).
 */

/** Horas da janela padrão de resposta (bot e equipe). */
export const JANELA_INSTAGRAM_HORAS = 24;
/** Dias que uma pessoa da equipe ainda pode responder, com a marca HUMAN_AGENT. */
export const JANELA_HUMANO_INSTAGRAM_DIAS = 7;
/** Tamanho máximo do texto de uma mensagem do Direct (UTF-8). */
export const MAXIMO_BYTES_TEXTO_INSTAGRAM = 1000;

declare const marca: unique symbol;

/** Prova de que a regra foi conferida antes de enviar (só `podeEnviarNoInstagram` cria). */
export type AutorizacaoInstagram = {
  readonly [marca]: true;
  /** Marca da Meta para a resposta da equipe fora das 24 horas. */
  readonly tag: 'HUMAN_AGENT' | null;
};

export type MotivoSemEnvioInstagram =
  /** O cliente nunca escreveu: no Instagram ninguém escreve primeiro. */
  | 'sem_mensagem_do_cliente'
  /** Passou das 24 horas: o bot não responde mais. */
  | 'janela_fechada'
  /** Passou das 24 horas e a Meta ainda não liberou a resposta da equipe até 7 dias. */
  | 'sem_permissao_humano'
  /** Passou dos 7 dias: nem a equipe responde. */
  | 'janela_humano_fechada';

export type ResultadoEnvioInstagram =
  | { pode: true; autorizacao: AutorizacaoInstagram }
  | { pode: false; motivo: MotivoSemEnvioInstagram };

export const TEXTO_SEM_ENVIO_INSTAGRAM: Record<MotivoSemEnvioInstagram, string> = {
  sem_mensagem_do_cliente: 'No Instagram só dá para responder a quem mandou mensagem primeiro.',
  janela_fechada:
    'A última mensagem do cliente tem mais de 24 horas: a Meta não deixa mais responder por aqui. Espere ele escrever de novo.',
  sem_permissao_humano:
    'A última mensagem do cliente tem mais de 24 horas. Responder depois disso depende de uma liberação da Meta que o Pente Fino ainda não tem.',
  janela_humano_fechada:
    'A última mensagem do cliente tem mais de 7 dias: a Meta não deixa mais responder por aqui. Espere ele escrever de novo.',
};

const autorizar = (tag: AutorizacaoInstagram['tag']): ResultadoEnvioInstagram => ({
  pode: true,
  autorizacao: { tag } as AutorizacaoInstagram,
});

/**
 * A Meta liberou a permissão Human Agent (etapa I5)? Até lá, a equipe responde só em 24 horas.
 * Liberou, troque para true: a tela e o worker passam a aceitar a resposta da equipe até 7 dias.
 */
export const INSTAGRAM_HUMANO_LIBERADO: boolean = false;

/**
 * Pode mandar esta mensagem no Direct agora? `ultimaDoCliente` = a última mensagem que o cliente
 * mandou (não a da equipe nem a do bot). `quem`: o bot (automática) ou uma pessoa da equipe.
 */
export function podeEnviarNoInstagram(d: {
  ultimaDoCliente: Date | null;
  agora: Date;
  quem: 'bot' | 'equipe';
  /** A Meta liberou a permissão Human Agent para o aplicativo (padrão: INSTAGRAM_HUMANO_LIBERADO). */
  humanoLiberado?: boolean;
}): ResultadoEnvioInstagram {
  if (!d.ultimaDoCliente) return { pode: false, motivo: 'sem_mensagem_do_cliente' };
  const passou = d.agora.getTime() - d.ultimaDoCliente.getTime();
  // Relógio do cliente adiantado: conta como agora (nunca abre a janela por mais tempo).
  if (passou <= JANELA_INSTAGRAM_HORAS * 3_600_000) return autorizar(null);
  if (d.quem === 'bot') return { pode: false, motivo: 'janela_fechada' };
  if (!(d.humanoLiberado ?? INSTAGRAM_HUMANO_LIBERADO))
    return { pode: false, motivo: 'sem_permissao_humano' };
  if (passou <= JANELA_HUMANO_INSTAGRAM_DIAS * 86_400_000) return autorizar('HUMAN_AGENT');
  return { pode: false, motivo: 'janela_humano_fechada' };
}

/**
 * Parte o texto em mensagens de até 1.000 bytes, sem cortar palavra nem caractere (acento ou
 * emoji) quando dá; uma palavra maior que o limite é cortada por caractere.
 */
export function partirTextoInstagram(
  texto: string,
  maximo = MAXIMO_BYTES_TEXTO_INSTAGRAM,
): string[] {
  // TextEncoder (e não Buffer): o shared também roda no navegador.
  const codificador = new TextEncoder();
  const bytes = (s: string) => codificador.encode(s).length;
  const limpo = texto.trim();
  if (!limpo) return [];
  if (bytes(limpo) <= maximo) return [limpo];
  const partes: string[] = [];
  let atual = '';
  const fechar = () => {
    if (atual.trim()) partes.push(atual.trim());
    atual = '';
  };
  for (const palavra of limpo.split(/(\s+)/)) {
    if (bytes(atual + palavra) <= maximo) {
      atual += palavra;
      continue;
    }
    fechar();
    if (bytes(palavra) <= maximo) {
      atual = palavra.trimStart();
      continue;
    }
    for (const c of Array.from(palavra)) {
      if (bytes(atual + c) > maximo) fechar();
      atual += c;
    }
  }
  fechar();
  return partes;
}
