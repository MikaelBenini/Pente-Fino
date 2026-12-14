# Fluxos principais

O caminho de cada pessoa até o resultado. Quase todo fluxo termina numa **comanda fechada**, que
alimenta caixa, comissão e indicadores ([regras-de-negocio.md](regras-de-negocio.md)).

## Estados da comanda

```mermaid
stateDiagram-v2
  [*] --> prevista: agendamento criado
  [*] --> em_atendimento: recepção abre na hora
  prevista --> em_atendimento: barbeiro inicia
  prevista --> cancelada: cliente não veio (falta)
  em_atendimento --> confirmada: barbeiro confirma
  em_atendimento --> pendente: horário terminou sem confirmar
  pendente --> confirmada: barbeiro ou recepção confirma
  confirmada --> fechada: recepção recebe e fecha
  pendente --> fechada: recepção ou gestor fecha
  fechada --> reaberta: dono ou gestor, com motivo
  reaberta --> fechada: fecha de novo
  cancelada --> [*]
  fechada --> [*]
```

## Conta nova e configuração guiada

1. A pessoa se cadastra no site (`/cadastro`), com o produto vindo do link (`?licenca=`; sem ele,
   Barbearia), escolhe o plano e começa o teste de 14 dias, sem cartão. A origem do cadastro
   (campanha, indicação) fica gravada.
2. Licença com mais de um tipo de negócio (Beleza: salão ou unhas) pergunta "Qual é o seu
   negócio?" no primeiro acesso. A **configuração guiada** (`/configuracao-inicial`) pede: dados
   do negócio, unidade e horário de funcionamento, serviços com preço (com catálogo pronto do
   ramo) e profissionais.
3. O cartão "Primeiros passos" no Início marca sozinho o que já foi feito: convidar a equipe,
   conectar o WhatsApp, primeiro agendamento, primeira comanda fechada, meta do mês.
4. A assinatura do sistema é cobrada pelo Asaas (Configurações → Assinatura); a conta parada fica
   só para consulta, sem perder dados.

## Dia da recepção

1. Abre a Agenda do dia; cada horário já tem a comanda prevista.
2. Cliente sem horário: abre a comanda na hora ou faz um encaixe.
3. Cliente não veio: marca falta; a comanda é cancelada (e pode avisar o cliente pelo WhatsApp).
4. Pode receber sinal (adiantado) com o caixa do dia aberto.
5. Barbeiro confirmou: a comanda aparece pronta para receber. Recebe (várias formas) e fecha.
6. Comanda sem confirmação vira pendente e entra na central de avisos.
7. No fim do dia, confere o caixa do sistema com o físico e fecha o dia.

## Dia do barbeiro (PWA)

1. Abre "Hoje": próximos clientes, meta do mês e comissão do dia.
2. Começa o atendimento; lança extras e produtos; troca o serviço se o cliente mudou.
3. Confirma ao terminar. A comissão atualiza quando a recepção fecha.
4. Vê desempenho, comissões (previsto, a receber, pago) e os próprios preços no Perfil. Sem
   internet, os lançamentos ficam guardados e saem quando a conexão volta.

## Rotina do dono

1. Início: o dia (o que entrou, agenda, o que precisa de ação) e o resumo do mês contra o mesmo
   período do mês anterior.
2. Resultados do mês: visão geral, barbeiros, serviços e produtos, canais, agenda e avaliações;
   baixa PDF ou planilha.
3. Financeiro: resultado contábil, despesas, comissões a pagar e o arquivo do contador.
4. Ajusta preços com vigência, metas e regras de agendamento.

## Cliente agenda sozinho

- **Pelo link** (`/b/<slug>`): escolhe serviço, barbeiro e horário livre; o horário entra na agenda
  com a comanda prevista. Recebe o link `/horario?t=...` para ver, remarcar ou cancelar dentro do
  prazo da unidade. Pode entrar na lista de espera do dia.
- **Pelo WhatsApp** (menu e palavras-chave; IA opcional no lugar do "não entendi"):
  1. Manda qualquer mensagem; recebe as boas-vindas e o menu numerado.
  2. Agendar: escolhe serviços (pode somar), profissional, dia e horário livre; ou manda uma
     frase ("quero cortar amanhã às 15h") e o bot entende por regras.
  3. Confirma: o agendamento e a comanda prevista nascem na hora.
  4. Lembretes (24 h e 2 h antes, ajustáveis; nunca de madrugada) com confirmar, remarcar e
     cancelar.
  5. Palavra-chave em qualquer ponto ("preço", "endereço") leva à resposta pronta; ATENDENTE passa
     para a equipe (bot pausado; MENU volta enquanto ninguém assumiu).
  6. Depois do atendimento, a pesquisa de 1 a 5; nota baixa avisa dono e gestor.
- **Pelo site da barbearia** (`/s/<slug>` ou domínio próprio): página montada em blocos pela
  barbearia, com os botões levando ao link de agendamento ou ao WhatsApp.

## Bot de WhatsApp (qualquer negócio)

1. O cadastro vem de `/cadastro?licenca=atendimento&plano=agenda`: "Bot de WhatsApp", R$ 49,90
   por número, com a opção de somar a **Agenda** (mais R$ 10,00).
2. A conta começa no segmento "outro" e o menu enxuto: Início, Clientes, Bot, Conversas,
   Configurações e Ajuda. Os primeiros passos são conectar o WhatsApp e montar o menu.
3. Sem a Agenda, o menu de fábrica do bot é "Produtos e preços", "Fazer um pedido ou
   orçamento" (passa para a equipe), "Endereço e horário" e "Falar com um atendente"; o bot nunca
   oferece marcar horário e o link público não existe. Serviços e Equipe se ligam em
   Configurações → Funções.
4. O dono contrata a Agenda em Configurações → Assinatura: Agenda no menu, "Agendar" no bot e o
   link de agendamento, e a cobrança muda na hora.

## Conversas com a equipe

O cliente pede atendente (ou a trava contra loop dispara) → a conversa entra em "Aguardando
atendente · bot pausado" em Conversas → alguém assume ou responde ("Em atendimento humano") →
"Devolver ao bot". Responder pelo celular da barbearia também pausa o bot. Cada mudança fica no
histórico do estado, com horário, origem e quem fez.

## Bot no WhatsApp pessoal

Dois jeitos, em Bot → Conexão → "A quem o bot responde".

**Todos, menos quem tem a etiqueta** (o bot atende cliente novo na hora):

1. O dono escolhe "Todos, menos quem tem uma etiqueta" e cria "Pessoal".
2. Família e amigos ganham a etiqueta na ficha ou em Conversas → "É contato pessoal", que também
   apaga a conversa guardada.
3. Daí em diante, o bot não responde a eles e nada deles entra no sistema.

**Só quem tem a etiqueta** (ninguém de fora recebe o bot):

1. Em Bot → Conexão, o dono escolhe "Só quem tem a etiqueta Cliente" e toca em "Pôr em quem já foi
   atendido".
2. Quem tem a etiqueta é atendido pelo bot. Família e amigos não recebem nada, e a mensagem deles não
   é guardada.
3. Cliente novo aparece em Conversas com o nome e o número. "Cadastrar e pôr a etiqueta" libera o
   bot a partir da próxima mensagem.

## Não guardar as conversas

1. Em Bot → Conexão → "Conversas do WhatsApp e do Direct", o dono escolhe 30 dias, 7 dias ou não
   guardar, e confirma: as antigas saem em até 15 minutos e não voltam.
2. Em "não guardar", lembretes, pesquisa e convites automáticos param naquela unidade.
3. Se quiser, desmarca "Cadastrar em Clientes quem escrever para o bot". Quem marca horário continua
   entrando.

## Clube

1. O dono cria planos (assinatura, combo, convênio) por unidade.
2. A adesão é feita no balcão (baixa manual, com QR Pix da barbearia) ou pelo link do clube
   online (Asaas com split: o dinheiro vai direto para a subconta da barbearia).
3. Na comanda do assinante, o que o plano cobre entra com valor zero e conta no uso do ciclo.
4. A mensalidade entra no faturamento no dia em que é paga.

## Lista de espera

Horário que vaga (cancelamento ou remarcação) é oferecido pelo bot a quem pediu aquele dia, em
ordem; o primeiro que responder leva, e os outros recebem "já foi preenchido".

## Administração da plataforma (`/admin`)

Equipe do Pente Fino (papéis admin, vendedor e suporte): contas e funil, vendas manuais, cobrança
e notas fiscais, chat com clientes e visitantes, saúde do sistema (filas, WhatsApp, backup,
webhooks recusados), configurações (preços, textos, teste grátis) e acesso de suporte quando a
barbearia libera.

## Agenda Google

1. Em Perfil, quem atende toca em "Conectar a Agenda Google", entra na conta e libera as permissões.
2. O Google devolve para `/perfil/google`; a API confere que é a mesma pessoa e guarda o acesso
   cifrado.
3. O worker cria o calendário "Pente Fino" e, de minuto em minuto, leva o que mudou.
4. Se a pessoa ligou "Fechar meu horário aqui", os compromissos dela viram bloqueio na agenda.
5. Se o Google encerrar o acesso, só ela recebe o aviso para conectar de novo.
