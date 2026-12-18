# 0029 · Privacidade das conversas: contato pessoal, prazo de guarda e cadastro de quem escreve

- **Status:** Aceita
- **Data:** 2026-12-13

## Contexto

A ADR 0028 resolveu o WhatsApp pessoal limitando o bot a quem tem uma etiqueta. Só que aí o cliente
novo não é atendido até alguém marcá-lo. O dono pediu o contrário: responder a todos, menos a quem
for marcado como pessoal. Pediu também que o negócio possa não guardar as conversas, ou apagá-las
depois de um tempo, e não cadastrar sozinho quem escreve. Autorizou desligar os lembretes de quem
escolher não guardar.

Duas regras do sistema dependem da conversa guardada: o bot só manda mensagem a quem já escreveu
para a unidade, e o passo a passo de marcar horário vive na sessão. Não guardar nada, nem por um
minuto, deixaria o bot sem funcionar.

## Decisão

Três escolhas por unidade, em Bot → Conexão. Só o dono muda, e a mudança fica na auditoria.

### 1. Todos, menos quem tem a etiqueta

`unidade.bot_etiqueta_modo`: `so` (ADR 0028) ou `exceto`, com a mesma `bot_etiqueta_id`.

- Em `exceto`, o contato com a etiqueta não recebe resposta do bot, e nem o que ele manda nem o que
  o dono escreve pelo celular é guardado. Ele não aparece em Conversas.
- Em Conversas, "É contato pessoal" põe a etiqueta, cadastra quem ainda não está em Clientes e apaga
  a conversa guardada.
- Resposta a lembrete, oferta e pesquisa e SAIR/RECEBER continuam valendo (`atendeSemEtiqueta`).
- Quem escreve pela primeira vez ainda recebe o bot, porque o sistema não sabe quem é.

### 2. Prazo das conversas

`unidade.conversas_dias`: 90 (padrão), 30, 7 ou 0. Vale para o WhatsApp e o Direct da unidade.

Atualização de 18/12/2026, a pedido do dono: há também **"Não apagar"** (`GUARDA_SEMPRE`, 36.500
dias), para o negócio que quer o histórico inteiro. A limpeza geral dos 90 dias pula essa unidade
(`guardaAlemDoPadrao`). Para não acumular cópias, só o texto fica no banco; a cópia da Evolution
continua nos 90 dias (`horasDaCopia`); a conversa aberta mostra as 200 mensagens mais recentes; e
as métricas do atendimento vão sair de contagens por dia, sem ler as mensagens antigas. Apagar o
cliente continua apagando as conversas dele.

- A rotina que roda a cada 15 minutos apaga mensagens e sessões fora do prazo
  (`apagarConversasVencidas`).
- Com **0 (não guardar)**, a conversa sai uma hora depois da última mensagem. Se ficou com a equipe,
  sai em até 24 horas, para dar tempo de responder.
- Com 0, toda mensagem automática (lembrete, pesquisa, convite) fica desligada na unidade: sem a
  conversa, o sistema não sabe com quem já falou. Com 30 ou 7, o lembrete sai para quem escreveu
  dentro do prazo.
- A conversa da equipe com o assistente do negócio não é conversa de cliente e fica de fora.

### 3. Não cadastrar quem escreve

`unidade.bot_salvar_contatos` desligado: o cliente é criado dentro da transação para o bot
responder e sai no fim dela, a não ser que a mensagem tenha gerado algo que precisa do cadastro:
horário, lista de espera, vaga na turma, resposta de "Perguntar e guardar" ou escolha de avisos
(SAIR precisa ficar gravado para ser respeitado). Sem cadastro, a IA não marca horário: manda o
link.

### A cópia da Evolution e a fila

A Evolution API guarda uma cópia própria das mensagens, que usa para reenviar o que não chegou. Ela
não tinha prazo. O dono autorizou em 13/12/2026 que siga o prazo das conversas:

- 90 dias em todas as contas, na limpeza diária (`apagarCopiaAntiga`);
- 30 ou 7 dias onde a unidade escolheu (`apagarCopiaNoPrazo`, a cada 15 minutos);
- 24 horas em "não guardar" e no bot por etiqueta, que divide o número com conversa pessoal. Menos
  que isso, o reenvio falha para quem estava com o celular desligado.

O worker acessa esse banco por `EVOLUTION_DATABASE_URL`. O trabalho concluído na fila perde o texto
em todas as contas.

## Alternativas descartadas

- **Desligar a gravação na Evolution:** ela perde o reenvio, e o cliente vê "aguardando mensagem".
- **Guardar só o número para os lembretes:** mantém o registro que o negócio pediu para não ter.
- **Identificar família pela agenda do celular:** exigiria ler os contatos pessoais do dono.

## Consequências

- Apagar não tem volta. A tela pede confirmação quando o prazo diminui.
- As mensagens continuam no celular, e as cópias de segurança são substituídas em até 12 meses, como
  diz a política de privacidade.
- Conversa apagada leva junto a contagem de contatos vindos de anúncio daquela unidade.
- Contato pessoal entra em Clientes, porque é lá que a etiqueta fica.
