# 0035 · Todos os preços numa tabela com vigência; bot a R$ 79,99

- **Status:** Aceita (pedido do dono em 14/12/2026)
- **Data:** 2026-12-14
- **Completa:** ADR 0015 (licenças), ADR 0021 (bot e Agenda adicional) e ADR 0026 (Instagram)

## Contexto

Só os planos da Barbearia e da Beleza tinham vigência e apareciam na administração. O bot, a
estética, a tatuagem, a Agenda adicional, o número extra e o Instagram eram constantes no código:
não dava para ver nem mudar na tela, e trocar a constante mudaria também o preço de quem já assinou.

## Decisão

1. **Tudo o que se vende fica em `TabelaPrecosPlanos`**, com a data em que começa a valer. A conta
   paga pela tabela do dia em que contratou (`conta.precos_desde`), inclusive os adicionais.
2. **Bot de WhatsApp a R$ 79,99** por número a partir de 15/12/2026 (`TABELA_ATUAL`). O anual fica em
   R$ 66,90 por mês, a mesma proporção dos outros planos. Quem assinou antes segue em R$ 49,90.
3. A tabela que vem com o sistema muda só o bot: um preço que a administração tenha mudado antes
   continua. Uma tabela cadastrada na mesma data vale no lugar dela.
4. A tela mostra um bloco por produto e edita no mesmo lugar. As outras tabelas aparecem só pelo que
   mudou.

## Consequências

- Mudar preço não pede mais código. As telas da conta, o cadastro e os cartões de planos seguem a
  tabela do dia.
- O site inteiro (frases, perguntas frequentes, comparativos, resumo e dados para o Google) lê a
  tabela do dia (`tabelaDoSite`) e muda junto com a administração, na hora ou em até um minuto
  (14/12/2026). O texto guarda um marcador (`{{bot.mensal}}`, `comPrecos`), nunca o valor. Frase que
  compara o nosso preço com o de outro sistema sai sozinha quando deixa de ser verdade (`enquanto`).
- O vídeo da página inicial é um arquivo pronto, com o preço gravado na imagem: mudou o preço do
  bot, é preciso exportar o vídeo de novo (`apps/video`).
