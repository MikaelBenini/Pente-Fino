# 0042 — Vários números de WhatsApp na mesma unidade

- Data: 19/12/2026
- Situação: aceita (pedido do dono em 18/12/2026; decisões de 19/12/2026)

## Contexto

Até aqui cada unidade tinha um número (`bot_conexao.unidade_id` único) e a conversa era única por
unidade e telefone. O dono quer dois ou mais números funcionando na mesma unidade (por exemplo,
"Vendas" e "Suporte"), com métricas por número, equipe e atendente.

## Decisão

- **Número principal** = a conexão que a unidade já tinha (`bot_conexao.principal`, um por unidade).
  As automáticas (lembrete, aniversário, retorno, pesquisa, espera) saem sempre por ele (decisão
  do dono). Para trocar o principal, reconecta-se o QR Code dele com outro celular.
- **Números adicionais**: outras linhas em `bot_conexao` da mesma unidade, com `nome` e a instância
  `pf-n-<id>`. Na fase 1, só por QR Code; a API oficial (que hoje é uma por unidade em
  `whatsapp_oficial`) fica para os adicionais numa fase seguinte.
- **Conversas separadas por número** (decisão do dono): `bot_sessao.linha` e `mensagem.linha` são
  `''` no número principal e no Instagram, e o id da conexão nos adicionais. A conversa é única por
  (unidade, linha, telefone). O cadastro do cliente continua um só. A resposta sai sempre pela
  linha da conversa.
- Sem migrar conversa antiga: tudo o que existe é do principal (`linha = ''`).
- Preço do número adicional: na Licença Atendimento, o mesmo de hoje por número; nas outras, um
  adicional como o do Instagram, na tabela de preços (aprovado em 18/12/2026).

## Fases

1. Base: conexões adicionais, a linha na conversa e na mensagem, entrada e saída pela linha certa,
   tela de números em Bot → Conexão, limite e cobrança.
2. Conversas: o número em cada conversa e filtro por número; menu e equipe por número.
3. Números: métricas por número, por atendente e por equipe.

## Consequências

- Toda busca de conversa por unidade e telefone leva a linha (`unidadeId_linha_telefone`).
- Proteção do número (aquecimento, proativas, pausa) já é por instância: vale para cada número.
