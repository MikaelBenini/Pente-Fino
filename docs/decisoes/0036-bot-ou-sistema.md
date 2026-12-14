# 0036 · O bot e o sistema separados por público; bot à parte no Básico a R$ 30

- **Status:** Aceita (aprovada pelo dono em 14/12/2026)
- **Data:** 2026-12-14
- **Completa:** ADR 0021 (bot para qualquer negócio) e ADR 0035 (tabela de preços)

## Contexto

O Bot de WhatsApp passou a R$ 79,99, quase o preço do Básico (R$ 79,90). Com as Automações a
R$ 10,00, o Básico com o bot saía por R$ 89,90: R$ 10 a mais que o bot sozinho, com o sistema inteiro
junto. Os dois apareciam lado a lado no site, embora sirvam a públicos diferentes: o bot para quem
quer atender no WhatsApp (loja, restaurante, oficina), o Básico para quem trabalha com comanda,
caixa e comissão. Entre 9 concorrentes comparados, 5 cobram mais de R$ 100 pelo bot.

## Decisão

1. **O site pergunta "O que você precisa?"** na página inicial e em Planos: "Responder no WhatsApp"
   mostra só o bot; "Controlar o negócio" mostra só os planos do sistema (`EscolhaPublico`).
2. **O bot à parte no Básico custa R$ 30,00** (anual R$ 24,90 por mês) a partir de 15/12/2026. O
   Básico com o bot fica em R$ 109,90, entre o bot sozinho e o Pro (R$ 149,90, com o bot incluído).
   Quem assinou antes continua em R$ 10,00, até trocar de plano.
3. Na tela, as Automações contratadas à parte se chamam **Bot que marca sozinho**
   (`NOME_ADICIONAL_BOT`). No código e na aba Bot → Automações, o nome não muda.
4. O bot sozinho fica em R$ 79,99. R$ 99,90 só se discute com clientes pagando.

## Consequências

- A diferença do Básico com bot para o Pro cai de R$ 60 para R$ 40.
- O evento `escolher_publico` conta no Google Analytics quantos escolhem cada lado.
- O outro lado continua no HTML, escondido: o Google lê os dois.
