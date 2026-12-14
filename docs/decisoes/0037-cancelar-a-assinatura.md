# 0037 · O dono cancela a assinatura sozinho, com uso até o fim do período pago

- **Status:** Aceita (aprovada pelo dono em 14/12/2026)
- **Data:** 2026-12-14
- **Completa:** Etapa 10.1 (assinatura) e ADR 0015 (um login, várias contas)

## Contexto

Só a administração cancelava uma conta. Quem tem mais de um negócio no mesmo login não conseguia
parar só um deles, e a página de planos já prometia cancelar sem falar com ninguém.

## Decisão

1. **Configurações → Assinatura → Cancelar a assinatura**, só para o dono, com um motivo. Vale só
   para aquele negócio.
2. **A cobrança para na hora** (a assinatura é apagada no Asaas antes de gravar; se ele não
   responder, nada muda) e o que estava em aberto deixa de ser cobrado. **O uso segue até o fim do
   período já pago** (`conta.cancela_em`, o último dia). Sem período pago pela frente, vale na hora.
3. No dia seguinte, a conta fica só para consulta (`situacaoAssinatura`, sem depender da rotina) e a
   rotina diária a marca como `cancelada`: daí contam os 90 dias dos dados.
4. **Desfazer até o último dia**, com o preço contratado: o Asaas ganha uma assinatura nova, que
   vence no dia seguinte ao fim do período pago. Depois disso, é assinar de novo: pagou, volta.
5. Em teste sem pagamento, cancelar só desfaz a assinatura: o teste segue como estava.
6. As mensalidades do clube cobradas pelo link param junto, e não voltam ao desfazer. A tela avisa.
7. Com o cancelamento marcado, não dá para trocar de plano nem contratar a Agenda: não haveria
   cobrança. O dono desfaz antes.

## Consequências

- A regra fica em `packages/shared/src/cancelamento.ts`. Cortesia, cobrança e reativar, na
  administração, tiram a data marcada; bloquear e desbloquear a mantêm. A ficha da conta mostra a data.
- Devolver dinheiro (arrependimento em 7 dias) continua pelo suporte; a tela avisa quem tem direito.
