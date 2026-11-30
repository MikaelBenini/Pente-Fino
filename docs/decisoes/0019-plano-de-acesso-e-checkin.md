# 0019 · Plano de acesso e check-in: o clube dá entrada

- Situação: Aceita
- Data: 2026-11-30

## Contexto

A Fase 1c (academia e personal) precisa de mensalidade que dá acesso, com check-in na entrada e
frequência (`docs/plano-multissegmento.md`, A1 e A2). O clube já tem plano por unidade, adesão,
ciclo, mensalidade no balcão e online (Asaas com split) e o faturamento no dia do pagamento.

## Decisão

- O plano de acesso é **um tipo novo do clube** (`acesso`), não uma tabela à parte: reaproveita
  adesão, ciclo, mensalidade, cobrança online, avisos de vencimento e o relatório do clube. Não
  leva serviço; o limite de usos do plano vira o limite de entradas no ciclo. Só com a função
  "checkin" ligada, e não troca de natureza depois de criado.
- O check-in fica na tabela `check_in` (um por cliente, unidade e dia, com a origem: recepção ou o
  próprio aluno). Os usos do plano são contados dela, nunca de um contador.
- Fora da regra (sem plano, vencido, sem entrada), a API recusa com o motivo, e o **balcão pode
  liberar com motivo**: aula experimental e "vai pagar amanhã" são o dia a dia de academia. A
  liberação vai para a auditoria e não conta no limite. O bloqueio configurável por inadimplência,
  com aviso pelo WhatsApp, fica para o A5.
- O check-in pelo próprio aluno usa um **QR fixo por unidade** (token assinado com conta e
  unidade, `assinarQrCheckin`), decisão do dono em 30/11/2026: dá para imprimir e colar. Um QR que
  trocasse todo dia evitaria a foto do QR usada de casa, mas exigiria uma tela ligada na recepção;
  o risco fica visível porque cada entrada guarda o aluno e a origem. O aluno não libera nada.
- A entrada comum não passa pela auditoria (o próprio check-in guarda quem e quando): é o evento
  mais frequente do negócio.

- **Turmas** (A4): a vaga é lida das reservas do dia; o aluno reserva pelo link da unidade (o mesmo
  token do QR, em `/aulas`) só com o plano de acesso em dia, e o balcão reserva para qualquer um
  (aula experimental). A presença é marcada na lista ("Veio" ou "Faltou"); a reserva pelo bot vem
  depois (A4b).

- **Inadimplência** (A5): o bloqueio é configurável pela tolerância depois do vencimento
  (`conta.checkin_carencia_dias`, 0 a 15). Não há mensagem nova no WhatsApp: o aviso do clube antes
  do vencimento, com o Pix, já cobre o plano de acesso; depois de vencer, quem cobra é a recepção,
  com o aviso diário da central.

## Consequências

- Uma conta tem um plano ativo por cliente (regra do clube): o aluno não soma um plano de serviços
  e um de acesso ao mesmo tempo. Se o personal pedir as duas coisas, revemos.
- A frequência por turma e o aluno sumido no
  "clientes em risco" vêm nas próximas etapas da 1c.
