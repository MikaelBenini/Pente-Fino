# 0020 · IA opcional no bot (substitui a 0007)

- **Status:** Aceita
- **Data:** 2026-12-01

## Contexto

O bot é uma árvore de menus e palavras-chave (ADR 0007), testada de ponta a ponta em 01/12/2026:
mesmo com o pedido em frase, sobram mensagens que nenhuma regra entende ("aceitam cartão?",
conversas soltas). O dono pediu (01/12/2026) a IA **quando o bot não entender**, se estiver
ligada, e o **atendimento pela IA quando o cliente quiser**. A Fase 4 do plano multissegmento já
previa a IA opcional, com o menu como caminho principal e sem pagarmos o consumo do cliente.

## Decisão

- **Desligada por padrão**; o dono liga na tela Bot → Respostas → Assistente com IA. O menu continua
  sendo o caminho principal. Só nos planos em que o bot já responde sozinho (recurso
  `automacoes`: Pro, Premium, Licença Atendimento e quem contratou as Automações).
- **Quando entra (escolha do dono, painel simples):** só no lugar do "não entendi", também quando o
  cliente responde ASSISTENTE (a sessão fica `comIa` até MENU, ATENDENTE ou vencer; o menu principal
  oferece o assistente) ou sempre, no lugar do menu. **Em que horário:** a qualquer hora, só fora ou
  só dentro do horário de funcionamento da unidade (`iaNoMomento`).
- **Quem paga (os dois modos desde o início, decisão do dono):** a **chave própria** da barbearia
  (guardada cifrada com `chaveDaConta(..., 'ia')`, nunca devolvida nem gravada na auditoria; ela
  paga direto ao provedor) ou os **créditos** comprados de nós (extrato em `credito_ia`; o saldo é a
  soma, nunca um contador). Em ambos, **limite rígido mensal** com avisos de 50, 80 e 100% e volta ao
  menu quando acaba.
- **Provedor:** um só no começo, a Anthropic, pela API de mensagens com o SDK oficial, no pacote
  `packages/ia` (único lugar com SDK de IA; `regras:conferir` confere). Modelo `claude-haiku-5-5`
  (barato e rápido para respostas curtas), esforço baixo, prompt da unidade em cache.
- **Recado do dono:** texto curto que orienta o tom e as ofertas; vai no prompt depois das regras fixas
  e como orientação que não as contraria (o limite continua nas ferramentas).
- **O limite está nas ferramentas, não no texto:** a IA só age por ferramentas conferidas no
  servidor e presas ao telefone de quem conversa (serviços, profissionais, horários livres, marcar,
  meus horários, remarcar, cancelar, chamar a equipe). Marcar e remarcar passam pelo mesmo passo de
  confirmação do bot (`passoDaAgenda`): mesmas regras, comanda prevista e link. Sem dados
  financeiros nem de outros clientes; entrada de cada ferramenta conferida com zod antes de rodar;
  no máximo 6 passos por resposta; recusa do modelo ou passos demais passam para a equipe.
- **Fora da transação da mensagem:** a resposta da IA roda numa fila própria (`whatsapp-ia`) e sai
  pela fila de saída de sempre (ritmo, "digitando...", proteção do número). Se o cliente mandar outra
  mensagem enquanto a IA pensa, a resposta velha é descartada e a nova responde com tudo.
- **LGPD:** na primeira resposta, o cliente vê que fala com uma IA e como voltar ao menu ou chamar
  a equipe; a tela avisa o dono que as mensagens que chegam ao assistente vão para a Anthropic.

## Consequências

- `docs/CLAUDE.md` troca "Nada de IA no produto" pelas regras desta ADR.
- O custo de cada resposta sai da tabela de preço do provedor gravada em `PRECO_IA_USD_POR_MTOK` e
  de uma cotação do dólar: revisar quando o provedor mudar o preço.
- O assistente do painel (IA5) está na [ADR 0027](0027-assistente-do-painel.md).

## Atualização de 14/12/2026: o dono escreve o aviso

O dono pediu controle total do que o bot escreve. O aviso da primeira resposta virou a mensagem
`aviso_ia` (Bot → Mensagens prontas): o texto é livre, mas não pode ficar vazio e precisa dizer que é
uma IA (`dizQueEhIa`: a palavra "IA", "inteligência artificial" ou `{assistente}`, que já traz essa
informação). Não é escolha nossa: a política de uso da Anthropic, conferida nesta data, exige que todo
chat com o público avise que é uma IA no começo da conversa ou na tela, e no WhatsApp só existe a
conversa. As demais mensagens da conversa podem ser desligadas (`MENSAGENS_DESLIGAVEIS`, texto vazio);
ficam de fora a resposta a SAIR e RECEBER e as que se desligam inteiras em outro lugar.

No mesmo dia o dono pediu para poder não enviar o aviso, porque há negócio que já avisa os clientes na
conversa. A política pede que o cliente saiba, não que a frase saia do bot: `configIaSchema.avisoPorConta`
(desligado por padrão, só o dono muda, fica na auditoria) é essa declaração, e com ela a primeira
resposta sai sem o aviso. O prompt manda a IA dizer sempre que é uma IA quando perguntarem.
