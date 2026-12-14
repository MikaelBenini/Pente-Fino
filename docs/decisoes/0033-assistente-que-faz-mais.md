# 0033 · Assistente do painel: cadastro, agenda, bot e botões que abrem a tela certa

- **Status:** Aceita
- **Data:** 2026-12-14
- **Completa:** ADR 0027 (assistente do painel)

## Contexto

O assistente respondia sobre os números e mudava cinco coisas (preço, despesa, folga, bloqueio e
meta). O dono pediu para criar serviços, convidar a equipe, montar as perguntas do bot e conectar a
Agenda Google pela conversa, "sempre mostrando e pedindo confirmação no chat". A IA entende o
pedido, mas só age pelo que o sistema dá a ela; cada ação precisa de uma ferramenta.

## Decisão

- **Mais mudanças, pelo mesmo caminho da 0027** (proposta com antes e depois, confirmação da mesma
  pessoa, rota da API com o login dela): serviços novos e alterados, produto, cliente, convite da
  equipe, horário (marcar, remarcar, cancelar), expediente, funcionamento da unidade, perguntas antes
  de marcar, mensagens do bot e o que o bot liga e desliga. Serviço, produto e bot só o dono propõe.
- **Escrever "sim" não confirma.** Só o botão do quadro grava. Mudança de dinheiro, serviço, produto,
  convite e mais de um item pede também "Conferi tudo".
- **O que não se desfaz avisa antes** (`SEM_DESFAZER`): cliente novo, convite e cancelar horário. A
  tela não mostra Desfazer e a API recusa.
- **Botões que levam à tela** (`mostrar_botao`, `TELAS_DO_ASSISTENTE`): lista fechada de endereços do
  sistema, filtrada pelo papel e pelo menu de quem perguntou; a IA nunca escreve endereço. A Agenda
  Google vai direto para o login do Google. O que exige senha, QR Code ou chave se resolve na tela.
- **O link do convite** aparece uma vez, para quem confirmou. Não vai para a IA nem fica gravado na
  proposta.
- **Falta de informação vira pergunta.** A IA não inventa preço, duração, e-mail nem comissão. Quando
  a API recusa, a ferramenta devolve o motivo e a IA corrige ou pergunta.
- **As ferramentas novas não são estritas** (limite de 20 por pedido da Anthropic). A entrada é
  conferida no zod, como nas consultas.
- **Apagar os dados de um cliente (LGPD)** apaga também as propostas que falam dele.

## Consequências

- Continuam de fora: fechar comanda, caixa, pagamento, tirar alguém da equipe, trocar de plano e
  senha. O assistente mostra o botão da tela.
- Pergunta sobre saúde antes de marcar vai para as Fichas (ADR 0017), e o assistente avisa isso.
- Ação nova segue a receita da 0027 e entra também em `DADOS_ALTERACAO` e no CHECK da tabela.
