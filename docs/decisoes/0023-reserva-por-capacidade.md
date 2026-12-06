# 0023 · Reserva pela capacidade da unidade, com o responsável definido depois

- **Status:** Proposta (aguarda aprovação do dono; nada implementado)
- **Data:** 2026-12-06

## Contexto

Na auditoria do agendamento pela IA (06/12/2026), uma clínica pediu para escolher **como recebe
reservas**. Hoje há dois modos, e os dois exigem um profissional no agendamento
(`agendamento.profissional_id` obrigatório):

1. **O cliente escolhe o profissional.**
2. **"Sem preferência":** o sistema atribui quem estiver livre. Desde o PR #327, a regra é fixa:
   fica com quem tem menos horários marcados no dia (`ordemSemPreferencia`). Se esse profissional
   for ocupado antes da confirmação, o horário passa para outro livre na mesma hora.

Falta o terceiro modo: **reservar pela vaga da unidade** (cadeira, sala ou equipamento) e deixar a
recepção definir quem atende depois. Clínicas e estéticas trabalham assim quando a escala muda no
dia, ou quando o gargalo é a sala ou a máquina, não a pessoa.

## Proposta

- **Modo de reserva por unidade** (`unidade.modo_reserva`): `profissional` (padrão de hoje) ou
  `capacidade`. No modo `capacidade`, o bot, a IA e o link não perguntam o profissional.
- **Recursos** (tabela `recurso`, com `conta_id` e RLS): sala ou equipamento da unidade, com
  quantidade. Cada serviço diz de quais recursos precisa (`servico.recurso_ids`); sem recurso, vale
  a capacidade da unidade (`unidade.capacidade`, que já existe para a ocupação).
- **Vaga** = capacidade do recurso (ou da unidade) − agendamentos que se sobrepõem no horário, com
  regra pura em `packages/shared` e teste antes da tela. Os expedientes da equipe continuam
  limitando o dia: a unidade só oferece horários em que alguém trabalha.
- **Agendamento sem responsável:** `profissional_id` passa a aceitar nulo só no modo `capacidade`,
  com uma restrição no banco. A comanda prevista nasce sem profissional, e a comissão só é calculada
  quando alguém é atribuído.
- **Recepção define depois:** a Agenda ganha a coluna "A definir". Arrastar o horário para um
  profissional atribui e confere o choque de horário (`validarHorario`). O "Precisa de você agora"
  mostra os horários de hoje ainda sem responsável. Comanda sem responsável não pode ser iniciada.
- **Mensagens ao cliente:** a confirmação diz "com a nossa equipe". O lembrete leva o nome de quem
  vai atender, se já tiver sido definido.

## O que muda em regras existentes

- "Lançamento único": a comanda continua nascendo do agendamento, mas sem profissional até a
  atribuição. Faturamento, comissão e desempenho só contam a comanda fechada, que sempre terá
  responsável.
- Preço por profissional (`preco_do_profissional()`): sem responsável, vale o preço da unidade. Se a
  atribuição trouxer outro preço, o valor da comanda prevista se atualiza antes do atendimento.
- Lista de espera e "avisar se vagar antes" passam a olhar a vaga da unidade no modo `capacidade`.

## Etapas sugeridas

1. Regra pura da vaga por recurso ou unidade, com testes (shared).
2. Migração: `modo_reserva`, `recurso`, `servico.recurso_ids`, `profissional_id` anulável com a
   restrição, e RLS na tabela nova.
3. Horários livres pela capacidade em `calcularLivres` e criação do agendamento sem responsável
   (bot, IA, link).
4. Agenda com a coluna "A definir", atribuição pela recepção e o item no "Precisa de você agora".
5. Cadastro de recursos e escolha do modo em Configurações → Agenda.

## Riscos

- `profissional_id` nulo atinge consultas antigas (comissão, desempenho, agenda do profissional).
  Cada uma precisa de teste antes de liberar o modo.
- Duas fontes de limite (equipe e recurso) podem confundir o dono. A tela de configuração deve
  mostrar um exemplo do dia com as vagas resultantes.
