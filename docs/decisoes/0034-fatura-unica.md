# 0034 · Uma fatura para quem tem dois negócios

- **Status:** Recusada pelo dono em 14/12/2026: cada negócio continua com a própria cobrança
- **Data:** 2026-12-14
- **Completa:** ADR 0012 (Asaas) e ADR 0015 (duas contas, um login)

## Decisão

As cobranças ficam **separadas**. Com uma fatura só, quem deixasse de pagar ou quisesse largar um dos
negócios perderia o acesso aos dois. Fica aberto, se fizer falta, um resumo só para ver: os negócios
da pessoa, o plano, o próximo vencimento e a situação de cada um, cada qual com o seu pagamento.

O resto desta página é a proposta recusada, guardada para quem pensar nisso de novo.

## Contexto

Quem tem dois negócios entra com um login só, mas paga duas cobranças por mês, em datas que podem
ser diferentes. O pedido é juntar as duas numa cobrança, mantendo os 20% do segundo negócio.

## Como ficaria para quem usa

1. Em Assinatura, o dono dos dois negócios vê "Pagar tudo numa fatura só" e escolhe qual negócio paga.
2. Antes de confirmar, vê o valor de cada um, o total e a data da próxima cobrança.
3. Nos dois negócios, Assinatura mostra a fatura com as linhas: "Barbearia X · Pro R$ 149,90" e
   "Studio Y · Básico R$ 63,92 (com 20%)".
4. Para separar, um botão desfaz. Cada negócio volta a ter a própria cobrança no vencimento seguinte.

## Proposta

- **Quem pode:** o dono, com o mesmo e-mail, nos dois negócios, e com a mesma forma de cobrança
  (mensal com mensal, anual com anual). Conta em teste, cortesia ou atrasada não entra.
- **Uma assinatura no Asaas**, a do negócio que paga, com a soma. A do outro é cancelada no Asaas só
  depois que a soma estiver gravada, para ninguém ser cobrado duas vezes nem ficar sem cobrança.
- **Cada negócio continua com o seu plano, o seu desconto e a sua fatura no sistema**, com a parte
  dele. Limites, relatórios da administração e isolamento por conta não mudam.
- **Datas diferentes:** vale o vencimento do negócio que paga. Os dias que o outro já pagou viram
  desconto na primeira fatura junta.
- **Pagou:** as duas faturas são dadas como pagas na mesma hora, uma vez só, mesmo se o Asaas repetir
  o aviso.
- **Mudou de plano, unidade ou adicional** em um deles: muda a soma na próxima cobrança, pela mesma
  conta de hoje.
- **Um negócio cancelado:** a soma diminui. Se for o que paga, a cobrança passa para o outro, com
  aviso por e-mail, e o cartão precisa ser informado de novo.

## O que o dono precisa decidir

| Pergunta | Recomendação |
| --- | --- |
| Não pagou: param os dois negócios? | **Sim**, com o mesmo prazo de hoje (15 dias). A fatura é uma só, e não dá para saber qual parte ficou sem pagar. A tela avisa antes de juntar. |
| A nota fiscal sai em nome de quem? | **Do negócio que paga**, uma nota com o total. Quem precisa de nota em cada CNPJ continua com cobranças separadas. |
| Os 20% continuam só no segundo negócio? | **Sim**, sem mudar preço para ninguém. |
| Mais de dois negócios? | **Sim**, a mesma regra serve; o desconto de cada um continua o que ele já tem. |

## Riscos e cuidado

- É a parte do sistema que mexe com dinheiro de verdade: cobrança em dobro ou cobrança que some.
  Por isso entra desligada, testada no ambiente de testes do Asaas, e é ligada primeiro em uma conta
  do próprio dono.
- Três entregas: (1) regras do valor e das datas, com testes; (2) juntar, pagar e separar na API e no
  aviso do Asaas; (3) a tela e a administração.
