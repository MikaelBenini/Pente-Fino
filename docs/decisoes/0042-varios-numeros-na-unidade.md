# 0042 — Vários números de WhatsApp na mesma unidade

- Data: 19/12/2026
- Situação: aceita (pedido do dono em 18/12/2026; decisões de 19/12/2026)

## Contexto

Até aqui cada unidade tinha um número (`bot_conexao.unidade_id` único) e a conversa era única por
unidade e telefone. O dono quer dois ou mais números funcionando na mesma unidade (por exemplo,
"Vendas" e "Suporte"), com métricas por número, equipe e atendente.

## Decisão

- **Número principal** = a conexão que a unidade já tinha (`bot_conexao.unidade_principal_id`,
  único e igual a `unidade_id`; nulo nos adicionais). O primeiro número da unidade vira o principal
  sozinho (gatilho `bot_conexao_primeira_e_principal`), e `unidade.botConexao` continua sendo ele.
  As automáticas (lembrete, aniversário, retorno, pesquisa, espera) saem sempre por ele (decisão
  do dono). Para trocar o principal, reconecta-se o QR Code dele com outro celular.
- **Números adicionais**: outras linhas em `bot_conexao` da mesma unidade, com `nome` (1 a 40
  letras) e a instância `pf-n-<id>`; até 5 números por unidade contando o principal
  (`MAXIMO_NUMEROS_POR_UNIDADE`), só depois que o principal existe e sem cancelamento marcado
<<<<<<< HEAD
  (`bloqueioNovoNumero`). Pôr e tirar é do dono; conectar e renomear, da gestão (`/bot/numeros`). Cada número conecta pelo QR Code ou pela API
  oficial da Meta (decisão do dono em 19/12/2026; ligar pela Meta só o dono, como no principal).
=======
  (`bloqueioNovoNumero`). Pôr e tirar é do dono; conectar e renomear, da gestão (`/bot/numeros`). Na fase 1, só por QR Code; a API oficial (que hoje é uma por unidade em
  `whatsapp_oficial`) fica para os adicionais numa fase seguinte.
>>>>>>> origin/main
- **Conversas separadas por número** (decisão do dono): `bot_sessao.linha` e `mensagem.linha` são
  `''` no número principal e no Instagram, e o id da conexão nos adicionais. A conversa é única por
  (unidade, linha, telefone). O cadastro do cliente continua um só. A resposta sai sempre pela
  linha da conversa (`conexaoDaLinha`): a do bot, a da IA, a da equipe pelo painel, a do fim da
  espera pelo atendente e a de "Enviar pelo bot" (a linha da última mensagem do cliente).
- A linha entra sozinha: na entrada, `marcarLinha` grava `app.linha` na transação e o padrão das
  colunas é `linha_atual()`. Caminho novo que grava mensagem fora da entrada passa a linha.
<<<<<<< HEAD
- **API oficial em qualquer número** (19/12/2026): o acesso à Meta é da conexão
  (`whatsapp_oficial.conexao_id`, único; `unidade_id` deixou de ser único). A janela de 24 horas, o
  que espera resposta (`soltarAguardando`), o gasto do mês e o problema da Meta contam pela linha
  do número. Os modelos são da conta da Meta (WABA) e valem para todos os números dela
  (`gravarModelos` por WABA). Vários números podem estar na mesma WABA; o mesmo número da Meta não
  liga em duas conexões. A tela de agendamento (ADR 0039) fica só no principal.
- Etiquetas do WhatsApp Business e a contagem de proativas da tela ficam só no principal (linha
  `''`).
=======
- A API oficial, a janela de 24 horas, as etiquetas do WhatsApp Business e a contagem de proativas
  da tela ficam só no principal (linha `''`).
>>>>>>> origin/main
- Sem migrar conversa antiga: tudo o que existe é do principal (`linha = ''`).
- Preço do número adicional: na Licença Atendimento, o mesmo de hoje por número
  (`bot.numeroExtra`); nas outras, `numeroAdicional` na tabela de preços com vigência, de fábrica
  igual ao Instagram (R$ 10,00; anual R$ 8,25). Não vem incluso em plano nenhum, soma fora do cupom
  (`valorDosNumeros`, no `valorDaCobranca`) e a cobrança do Asaas muda na hora; se ela falhar, o
  número criado sai (aprovado em 18/12/2026).
- O aviso de queda de um adicional diz o nome do número.

## Fases

1. Base: conexões adicionais, a linha na conversa e na mensagem, entrada e saída pela linha certa,
   tela de números em Bot → Conexão, limite e cobrança.
2. Conversas: o número em cada conversa e filtro por número; menu e equipe por número.
3. Números: métricas por número, por atendente e por equipe.

## Consequências

- Toda busca de conversa por unidade e telefone leva a linha (`unidadeId_linha_telefone`).
- Proteção do número (aquecimento, proativas, repetidas, pausa por risco) conta pela linha de cada
  número; a pausa grava na conexão da linha.
- Tirar um número apaga a conexão; as conversas dele ficam no histórico, sem ter por onde
  responder.
