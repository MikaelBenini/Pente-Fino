# 0031 · Perguntas antes de marcar

- **Status:** Aceita
- **Data:** 2026-12-14

## Contexto

O dono quer fazer um questionário antes do agendamento, com quantas perguntas quiser, e ler as
respostas depois. Parte dos clientes não gosta de responder no WhatsApp. "Perguntar e guardar" (ADR
0025) grava uma anotação solta, e as Fichas (ADR 0017) são para dado de saúde, depois de marcar.

## Decisão

- **Uma lista por conta** (`conta.perguntas_agendamento`, `packages/shared/src/perguntas-agendamento.ts`),
  até 50 perguntas: escrita, sim ou não, uma opção, várias opções. Cada uma é obrigatória ou não e vale
  para todos os serviços ou só para alguns. Só o dono muda.
- **Onde responder:** na conversa e no link, ou só no link. No segundo, o bot manda o link com o
  serviço já escolhido. Sem link ligado na unidade, pergunta na conversa, para o cliente não ficar sem
  marcar.
- **Ordem:** serviço, perguntas, horário. Quem já chega com dia e hora na frase responde antes da
  confirmação. Remarcar, lista de espera e balcão não perguntam.
- **A resposta fica no agendamento** (`agendamento.respostas`), com a pergunta como estava no dia:
  mudar a lista não altera o passado. Aparece no horário, na comanda e na ficha do cliente.
- **A IA não marca sem as respostas:** a ferramenta `marcar` devolve as que faltam, ou o link.
- **LGPD:** as respostas saem no arquivo do titular, somem ao apagar os dados dele e não vão para o
  assistente do painel. Não são cifradas: a tela pede para deixar saúde nas Fichas.

## Consequências

- As respostas não seguem o prazo das conversas (ADR 0029): o dono pediu para guardá-las, como as
  anotações da ficha. As mensagens em que foram dadas seguem o prazo.
- O link exige as obrigatórias na API. Página aberta antes de o dono ligar as perguntas recebe o erro
  ao enviar e precisa ser recarregada.
