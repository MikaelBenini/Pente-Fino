# 0032 · Etiquetas do WhatsApp Business no sistema

- **Status:** Aceita
- **Data:** 2026-12-14
- **Completa:** [0028](0028-etiquetas-de-cliente.md) (que dizia que elas não eram lidas)

## Contexto

Muitos donos já separam os contatos por etiqueta no aplicativo WhatsApp Business. Para usar as
etiquetas do sistema, tinham de refazer tudo, contato por contato, ou esperar cada um falar com o
bot. O dono pediu para puxar as que já existem.

## Decisão

- **A leitura é do banco da Evolution**, que já guarda as etiquetas do número e quem tem cada uma
  (`Label` e `Chat.labels`). O worker lê de minuto em minuto, com o número conectado, e nunca grava
  lá. Não há evento novo no webhook nem é preciso reconectar o número.
- **O dono escolhe quais usar**, por unidade, em Bot → Conexão. Todas aparecem na lista com a
  quantidade de contatos; nenhuma entra sozinha, porque o WhatsApp Business cria várias de fábrica.
- **Ligada**, ela preenche a etiqueta do sistema de mesmo nome (ou cria uma). Quem não está em
  Clientes é cadastrado com o nome e o número, sem autorização para receber avisos.
- **Só a mudança feita no WhatsApp mexe no sistema.** Guardamos uma marca (hash) de cada contato já
  lido: quem a equipe tirou aqui, ou apagou a pedido do cliente, não volta sozinho. Quando a etiqueta
  sai lá, sai aqui apenas a que veio de lá (`cliente_etiqueta.do_whatsapp_id`).
- **Na dúvida, ninguém perde a etiqueta:** número desconectado, conversa que sumiu, etiqueta apagada
  no WhatsApp ou leitura desligada não tiram nada. Outro número na unidade começa do zero.
- **O sistema não escreve no WhatsApp:** a etiqueta posta aqui não aparece no aplicativo.

## Consequências

- O WhatsApp mostra alguns contatos só com um número escondido (`@lid`). O telefone sai do Redis da
  Evolution ou das mensagens; sem ele, a tela conta quantos faltam, e eles entram depois de uma
  mensagem.
- A Evolution guarda o nome sem acentos nem emojis ("Família" vira "Famlia"). A comparação ignora
  isso; a etiqueta criada a partir de um nome assim pode ser renomeada no sistema sem perder a ligação.
- Com "só quem tem a etiqueta" (ADR 0028), pôr a etiqueta no celular já libera o bot para a pessoa,
  em até um minuto.
- Uma atualização da Evolution pode mudar as tabelas: a rotina falha, aparece na Saúde do sistema e
  nada é alterado nos clientes.
