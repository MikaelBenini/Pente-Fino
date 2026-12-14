/**
 * Por que uma mensagem do WhatsApp não saiu, em palavras de quem usa (testes da conta de QA,
 * 05/12/2026: as respostas do bot apareciam só como "não enviada", sem motivo).
 */

/** O erro do provedor indica que a sessão do WhatsApp caiu (o número não está enviando). */
export function falhaDeConexao(erro: string | null | undefined): boolean {
  if (!erro) return false;
  return /connection closed|not connected|disconnected|connection lost|instance .*(not found|does not exist)|→ 404/i.test(
    erro,
  );
}

/** Texto curto do motivo, para o painel. */
export function motivoDaFalha(erro: string | null | undefined): string {
  if (!erro) return 'O WhatsApp não aceitou a mensagem.';
  // Instagram (ADR 0026): o erro já vem em palavras de quem usa (regra da Meta ou o que ela disse).
  if (/^instagram:/i.test(erro)) return erro.slice('instagram:'.length).trim();
  // API oficial (ADR 0038): idem.
  if (/^(a meta |passaram 24 horas|modelo "|o whatsapp não entregou)/i.test(erro)) return erro;
  if (/não está conectado|nao esta conectado/i.test(erro) || falhaDeConexao(erro))
    return 'O WhatsApp da unidade estava desconectado.';
  if (/nunca falou/i.test(erro)) return 'O número nunca escreveu para a unidade.';
  if (/outra unidade conectada/i.test(erro)) return 'O número é de outra unidade do sistema.';
  if (/não respondeu|timeout|ECONNREFUSED|fetch failed/i.test(erro))
    return 'O serviço do WhatsApp não respondeu.';
  if (/^ia:/i.test(erro)) return 'Resposta trocada por uma mais nova.';
  return 'O WhatsApp não aceitou a mensagem.';
}
