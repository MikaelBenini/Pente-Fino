# 0041 — Nichos do Bot de WhatsApp: recepção e vendas

- Data: 18/12/2026
- Situação: aceita (pedido do dono em 18/12/2026; preço igual ao do Bot, aprovado no mesmo dia)

## Contexto

O dono quer o Bot de WhatsApp vendido também a quem gere atendimento com uma recepção (clínica,
consultório, escritório) e a quem atende vendas com vários vendedores (loja, concessionária,
imobiliária). Os dois usam o que já existe: Agenda, carteira de clientes (ADR 0040), bot e
vocabulário (ADR 0014).

## Decisão

- Os nichos são **tipos de negócio da Licença Atendimento** (`segmento` `consultorio` e `vendas`,
  `NICHOS_DO_ATENDIMENTO` em `packages/shared/src/licencas.ts`), e na tela cada um é um **Produto**
  (`recepcao`, `vendas`). Sem coluna nova: o produto continua saindo de licença + tipo
  (`produtoDaConta`).
- Preço: o do Bot de WhatsApp (mesma licença, mesma tabela).
- Ao entrar no nicho (conta nova, primeiro acesso ou troca de produto), `aplicarPadroesDoNicho`
  (`packages/db/src/vocabulario.ts`) aplica `PADROES_DO_NICHO`:
  - recepção: a Agenda ligada, **sem cobrança** (`agendaCobrada` olha `agendaInclusaNoNicho`);
  - vendas: a divisão das conversas em rodízio, se o dono ainda não escolheu.
  Ao sair do nicho nada é desligado (a administração ajusta os adicionais).
- Vocabulário: recepção fala em "consultório" e "consulta"; vendas, em "loja" e "vendedor". O bot
  de fábrica de vendas pede orçamento e chama um vendedor (`menuBotPadrao`).
- No primeiro acesso, o tipo do nicho fica fixo (`segmentosParaEscolher`); só a administração
  troca o produto.

## Consequências

- Todo `Record<Segmento, ...>` novo precisa dos dois tipos.
- Valor de enum não se remove no PostgreSQL: desfazer pede recriar o tipo `segmento`.
