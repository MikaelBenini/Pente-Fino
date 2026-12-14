# 0028 · Etiquetas de cliente: a quem o bot responde e fluxo por etiqueta

- **Status:** Aceita
- **Data:** 2026-12-13
- **Completada por:** [0029](0029-privacidade-das-conversas.md) ("todos, menos quem tem a etiqueta")

## Contexto

Alguns donos conectam o WhatsApp pessoal ao bot. Sem limite, o bot responde família e amigos, cria
um cliente para cada contato e guarda conversas particulares no painel, onde a recepção lê. O dono
pediu que o bot responda só a quem tem uma etiqueta escolhida, e fluxos próprios por etiqueta.

## Decisão

- **Etiqueta é da conta** (`etiqueta`, `cliente_etiqueta`), até 30, com nome único sem diferenciar
  maiúsculas. Dono, gestor e recepção criam e põem nos clientes; renomear e apagar é da gestão.
- **A quem o bot responde é por unidade** (`unidade.bot_etiqueta_id`), porque cada unidade tem o seu
  número. Nulo, o padrão, é "todos". Só o dono muda. Vale no WhatsApp; o Direct não muda.
- **Com uma etiqueta escolhida:**
  - quem a tem é atendido como sempre;
  - cliente cadastrado sem ela: a mensagem fica em Conversas para a equipe, e o bot não responde;
  - quem não está em Clientes não vira cliente, e **nem a mensagem dele nem a que o dono manda pelo
    celular é guardada**. Conversas mostra só o nome e o número, com o botão que cadastra e põe a
    etiqueta;
  - a resposta a lembrete, oferta da lista de espera e pesquisa, a troca de horário que começou no
    lembrete e SAIR/RECEBER valem para qualquer cliente (`atendeSemEtiqueta`). Sem isso, "1 para
    confirmar" não teria efeito e ninguém conseguiria parar os avisos.
- **Fluxo por etiqueta** (`bot_menu.etiqueta_id`): um menu da conta toda, só no WhatsApp, que vem
  antes do menu da unidade. Começa como cópia do comum. Com mais de uma etiqueta com fluxo, vale a
  primeira em ordem alfabética. Mensagens prontas e horário são os de sempre.
- **Apagar etiqueta em uso é recusado** pela API e pelo banco. Se a escolha virasse nula sozinha, o
  bot passaria a responder aos contatos pessoais.

## Consequências

- Escolher uma etiqueta que ninguém tem cala o bot. A tela mostra quantos clientes a têm e oferece
  pôr em todos os já atendidos.
- Um cliente novo que escreve para o número pessoal não é atendido pelo bot até alguém pôr a
  etiqueta. É o preço de não responder a estranhos, e a tela diz isso.
- As etiquetas do próprio WhatsApp Business são outro cadastro. Desde a
  [0032](0032-etiquetas-do-whatsapp-business.md), o dono pode ligar as que quer repetir aqui.
