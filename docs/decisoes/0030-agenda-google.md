# 0030 · Agenda Google: os horários no celular e os compromissos que fecham a agenda

- **Status:** Aceita
- **Data:** 2026-12-13

## Contexto

O dono pediu a conexão com a Agenda Google, que já estava na lista das próximas versões. Quem
atende vive com o calendário do celular aberto: quer ver os clientes ali e não quer ser marcado na
hora do dentista. O sistema precisa continuar sendo a única fonte dos horários, porque é dele que
saem a comanda, o lembrete e a vaga do link.

## Decisão

**Cada pessoa conecta a própria conta**, em Perfil → Agenda Google. Aparece para quem está na agenda
de uma unidade, numa conta que tem a Agenda (`temAgenda`). Nem o dono vê ou muda a conexão de outra
pessoa. Sem preço e sem trava de plano.

**Daqui para o Google:** o sistema cria um calendário só dele, "Pente Fino · <negócio>", e mantém
nele os próximos 60 dias. O evento leva os serviços e o primeiro nome do cliente; telefone,
sobrenome, valor e observação nunca saem daqui. O que muda no Google não volta: remarcar e cancelar
é na agenda do sistema. O que já passou fica no calendário como histórico.

**Do Google para cá (desligado por padrão):** os períodos ocupados do calendário principal viram
bloqueio da agenda, com o motivo "Compromisso no Google". O sistema lê só início e fim, a cada 5
minutos. Esse bloqueio não sai pela tela, só apagando o compromisso no Google.

**Duas permissões:** `calendar.app.created` (mexer só nos calendários que o sistema criou) e
`calendar.events.freebusy` (períodos ocupados, sem título). A segunda pode ficar desmarcada: a
conexão funciona, sem a opção de fechar horário.

**Quem conversa com o Google** é só `packages/google-agenda` (conferido pelo `regras:conferir`). O
worker faz uma passada por minuto, uma pessoa de cada vez, sem chamar o Google quando nada mudou, e
sempre fora da transação do banco. O id do evento é o do agendamento, então repetir não duplica.

**Desconectar** apaga o calendário do Pente Fino no Google, o acesso guardado aqui e os bloqueios
futuros. O acesso não é revogado no Google: a revogação vale para o projeto inteiro e derrubaria o
outro negócio de quem usa a mesma conta Google nos dois. Quem quiser tirar tudo faz isso na própria
conta Google.

**Acesso encerrado pelo Google** (`invalid_grant`): a conexão fica "desconectado" e só aquela pessoa
recebe o aviso. Chave errada do aplicativo não desconecta ninguém.

## Consequências

- Precisa de um projeto no Google Cloud com as chaves no `.env` do servidor (passos em
  [producao.md](../producao.md)). Sem elas, a opção não aparece para ninguém.
- Enquanto o Google não verificar o aplicativo, quem conecta vê uma tela de aviso, e há um limite de
  100 pessoas. No modo de teste do Google, o acesso vence em 7 dias.
- Um compromisso criado no Google leva até uns 5 minutos para fechar a agenda: nesse intervalo, um
  cliente ainda consegue marcar em cima.
- Não testado com uma conta real até as chaves existirem. A conferir na primeira conexão: o Google
  responde 409 ao id repetido, e gravar por cima traz de volta um evento apagado.
