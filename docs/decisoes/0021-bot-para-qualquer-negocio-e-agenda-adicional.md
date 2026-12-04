# 0021 · Bot de WhatsApp para qualquer negócio, com a Agenda como adicional

- **Status:** Aceita
- **Data:** 2026-11-30
- **Ajusta:** ADR 0015 (Licença Atendimento)

## Contexto

A Licença Atendimento (ADR 0015) era "o bot com a agenda simples": o plano Agenda por R$ 49,90
por número, sempre com a agenda. O dono pediu (30/11/2026) que o plano do bot seja **amplo**,
para qualquer negócio (loja, restaurante, serviço, clínica), e não só para marcar horário: "o
plano Agenda sim, mas só o bot não; agenda é adicional". Pediu também que Serviços e Equipe saiam
do menu de quem não vai usar, e fiquem opcionais. O site passa a vender os produtos (bot, sistema
de barbearia, sistema de beleza), não só o sistema de barbearia.

## Decisão

- **Bot de WhatsApp** (Licença Atendimento): R$ 49,90 por número (anual R$ 41,90), Automações
  incluídas. O menu de fábrica é geral: "Produtos e preços", "Fazer um pedido ou orçamento"
  (passa para a equipe), "Endereço e horário" e "Falar com um atendente" (`menuBotPadrao(v, false)`).
  A conta começa no segmento "outro" (palavras neutras).
- **Agenda adicional:** R$ 10,00 por mês (anual R$ 8,25), `PRECO_AGENDA_ATENDIMENTO`. O dono
  contrata ou cancela em Configurações → Assinatura (`PUT /conta/assinatura/agenda`); o valor da
  assinatura no Asaas muda na hora. Com ela: Agenda e Hoje no menu, "Agendar" e "Meus horários" no
  bot, link de agendamento. Sem ela, o bot nunca oferece marcar horário (`menuSemAgenda` sobre o
  menu publicado, sem link nem passo a passo) e o link público responde 404.
- **Quem já tinha** a Licença Atendimento ficou com a Agenda de **cortesia**
  (`conta.agenda_cortesia`): não paga a mais; se cancelar, a volta é cobrada.
- **Serviços e Equipe opcionais** no bot sem a Agenda: funções `catalogo` e `equipe`
  (`FUNCOES_SO_DO_BOT`) em Configurações → Funções; com a Agenda, as duas telas voltam sozinhas.
- Regra única: `temAgenda(licenca, agendaContratada)` (licenças completas sempre têm agenda) e
  `agendaCobrada(conta)` para o preço.

## Consequências

- `precoPorMes` e `valorDaCobranca` ganham o parâmetro `agenda` (só soma na Licença Atendimento).
- A sessão (`/auth/eu`) traz `agenda`, que o menu usa (`menuDaLicenca(menu, licenca, { agenda, funcoes })`).
- "Agendar" numa unidade sem link e sem agendamento pela conversa diz a condição real
  (`TEXTO_AGENDA_INDISPONIVEL`) em vez de passar para a equipe como "o cliente pediu atendente"
  (achado do relatório de produção de 30/11/2026).
