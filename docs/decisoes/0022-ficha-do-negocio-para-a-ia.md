# 0022 · Ficha do negócio antes de ligar o assistente com IA

- **Status:** Aceita
- **Data:** 2026-12-06
- **Ajusta:** ADR 0020 (IA opcional no bot)

## Contexto

No reteste de 06/12/2026, o assistente com IA respondia de forma vaga ("o que levar na
consultoria?" virava "vou chamar a equipe"). O prompt levava só o nome do negócio, o endereço, o
horário, o nome do cliente e um recado livre do dono. A IA não sabia o tipo de negócio, o que cada
serviço inclui, as regras da casa nem o que o dono já tinha escrito no menu do bot. Na licença Bot
de WhatsApp sem a Agenda, ela recebia mesmo assim as ferramentas de marcar horário. O dono pediu
"um pré-cadastro antes da ativação para o cliente não se frustrar com o resultado".

## Decisão

- **Ficha do negócio** (`fichaIaSchema`, dentro de `conta.ia`): o que o negócio faz (obrigatório,
  `SOBRE_FICHA_IA_MINIMO`), o jeito de falar (descontraído ou formal), até
  `PERGUNTAS_FICHA_IA_MAXIMO` perguntas frequentes com a resposta, as regras da casa e o que o
  assistente nunca deve prometer. O recado antigo vira "Observações".
- **Ligar exige a ficha:** `salvarConfigIaSchema` recusa um modo diferente de "desligada" sem o
  "o que o negócio faz" (`faltaNaFichaIa`). A configuração gravada antes continua valendo até o
  dono salvar de novo.
- **O que a IA já recebe sem o dono digitar:** o tipo de negócio (`vocabulario`), as respostas do
  menu publicado da unidade (`conhecimentoDoMenuIa`, até 3.000 letras) e a descrição de cada
  serviço (`servico.descricao`, opcional, no cadastro de serviços), pela ferramenta `servicos`.
- **Sem a Agenda** (`temAgenda`), só vão as ferramentas `servicos` e `chamar_equipe`, e o prompt diz
  que o negócio não marca horário pelo WhatsApp.
- A ficha e o menu ficam abaixo das regras fixas: nunca liberam dados de outros clientes nem
  mudar horário sem confirmar. O que não está na ficha nem nas ferramentas, a IA diz que vai
  confirmar com a equipe.
- A tela sugere 3 perguntas para testar como cliente (`perguntasDeTesteIa`), com o atalho para
  Bot → Testar.

## Consequências

- O prompt fica maior, mas é fixo por conta e entra no cache. O custo por resposta quase não muda.
- Quem já tinha a IA ligada precisa preencher a ficha na próxima vez que salvar o assistente.
