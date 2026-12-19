# Regras de negócio

As regras que fazem os números do Pente Fino baterem, com exemplos. Cada exemplo marcado com
**(E1)**, **(E2)**... roda de verdade em `packages/shared/src/exemplos-das-regras.test.ts`: se a
regra mudar no código, o teste quebra e este documento tem de mudar junto. Valores em reais; no
código, tudo é centavo (inteiro).

As regras que **não podem quebrar** estão resumidas em [CLAUDE.md](CLAUDE.md); aqui fica o
porquê e a conta.

## 1. Lançamento único

O atendimento é lançado uma vez: o **agendamento cria a comanda prevista**, o barbeiro lança
extras e confirma, a recepção recebe e fecha. Caixa, comissão e indicadores saem da comanda
fechada; ninguém digita de novo.

| Estado | Como entra | Quem age |
| --- | --- | --- |
| prevista | Agendamento criado | ninguém ainda |
| em_atendimento | Barbeiro inicia ou recepção abre na hora | barbeiro |
| confirmada | Barbeiro confirma | recepção |
| pendente | Horário terminou sem confirmação | recepção ou gestor |
| fechada | Recepção recebe e fecha | dono ou gestor, se precisar alterar |
| cancelada | Cliente não veio ou desistiu (conta como falta) | ninguém |
| reaberta | Alteração depois de fechar: só dono ou gestor, com motivo e auditoria | dono ou gestor |

**Só comanda fechada** entra em faturamento, comissão e indicadores. Funções:
`statusEfetivo`, `podeAgirNaComanda`, `totaisComanda` (`comanda.ts`).

## 2. Preço e comissão gravados no item

- **Vigência.** O preço vale a partir de uma data (`preco_servico.vigencia_inicio`); a comanda grava
  o preço do momento. Mudar o preço nunca altera o passado. O mesmo vale para a regra de comissão.
- **Comissão do item** = valor do item × percentual da regra vigente, ou valor fixo × quantidade
  (`comissaoItem`, `dinheiro.ts`). **(E1)** Corte de R$ 50,00 com regra de 40%: comissão de
  R$ 20,00. Regra fixa de R$ 15,00 em 2 unidades: R$ 30,00.
- **Preço por barbeiro.** O barbeiro pode ter o próprio preço de um serviço
  (`preco_profissional`, com vigência); vale na comanda dele e quando marcam com ele. Sem preço
  próprio, vale o da unidade.
- **Preço livre** (química e afins, desligado por padrão): o valor é digitado na comanda, dentro
  da faixa opcional; a comissão sai do valor digitado e o valor fora da tabela vai para a
  auditoria. Preço fixo não aceita outro valor: cobrar menos é desconto.
- **Desconto da comanda** é rateado entre os itens (`ratearDesconto`).

## 3. Indicadores do período

Tudo sai de comandas **fechadas** do período e da unidade filtrada (`calcularIndicadores`,
`indicadores.ts`).

**Porcentagem sobre o faturamento** (auditoria de 04/12/2026): só aparece com faturamento de pelo
menos R$ 500 e até 200% (`percentualMostravel`). Fora disso, a tela mostra os valores em reais.
Exemplo: R$ 35,00 de faturamento e R$ 6.014,00 de custos dariam 17.182,9%; a tela mostra
"Custos operacionais: R$ 6.014,00".

| Indicador | Conta |
| --- | --- |
| Faturamento | serviços + produtos − descontos + mensalidades do clube recebidas no período. Receita não operacional fica fora. |
| Clientes | comandas fechadas com ao menos um serviço (o assinante conta: ocupou a cadeira) |
| Clientes avulsos | clientes que pagaram algum serviço na hora |
| Ticket médio | (serviços + produtos) ÷ clientes avulsos: o assinante não puxa a média para baixo |
| Atendimentos | soma do peso de cada serviço (principal 1, extra 0, combo ou convênio = soma dos inclusos) |
| % de extras | quantidade de itens extra ÷ clientes |
| Despesas operacionais | fixas + variáveis + manutenção + comissões. Investimento, retirada do dono e cartão/resgates ficam de fora. |
| % de despesas | despesas operacionais ÷ faturamento |
| Lucro | faturamento − despesas operacionais |

**(E2)** Um período com três comandas e o clube:

| Comanda | Itens | Valor | Comissão | Peso |
| --- | --- | --- | --- | --- |
| Ana | Corte · Sobrancelha (extra) | R$ 50,00 · R$ 15,00 | R$ 20,00 · R$ 6,00 | 1 · 0 |
| Bruno | Combo corte + barba · Pomada (produto) | R$ 80,00 · R$ 40,00 | R$ 32,00 · R$ 4,00 | 2 · 0 |
| Caio (assinante) | Corte coberto pelo clube | R$ 0,00 | R$ 20,00 (sobre a tabela) | 1 |

Mensalidades recebidas: R$ 99,00. Despesas: fixas R$ 80,00, variáveis R$ 20,00, investimento
R$ 300,00.

- Serviços R$ 145,00 + produtos R$ 40,00 + clube R$ 99,00 = **faturamento R$ 284,00**.
- Clientes 3 (Ana, Bruno, Caio); avulsos 2. **Ticket médio** = R$ 185,00 ÷ 2 = **R$ 92,50**.
- Atendimentos = 1 + 0 + 2 + 1 = **4** (1 do clube; cada atendimento do clube vale R$ 99,00).
- Extras: 1 item, R$ 15,00; **% de extras** = 1 ÷ 3.
- Comissões = 20 + 6 + 32 + 4 + 20 = **R$ 82,00**.
- Despesas operacionais = 80 + 20 + 82 = **R$ 182,00** (o investimento de R$ 300,00 fica fora).
- **Lucro** = 284 − 182 = **R$ 102,00**; **% de despesas** = 182 ÷ 284 ≈ 64%.

O custo de produto dos itens (R$ 28,00 no exemplo) aparece na lucratividade por serviço e
produto, não no lucro do mês (que usa as despesas lançadas).

**Lucro do serviço** = receita − (custo de produto + comissão) (`lucratividadePorServico`).

## 4. Projeção e calendário

Projeção = faturamento até hoje ÷ dias trabalhados até hoje × dias de trabalho do mês, pelo
calendário da unidade (dias da semana + folgas e feriados) (`diasDeTrabalho`, `projetar`).

**(E3)** Novembro de 2026, segunda a sábado, feriado em 02/11: 24 dias de trabalho. Em 13/11,
com 10 dias trabalhados e R$ 12.000,00 faturados: projeção = 12.000 ÷ 10 × 24 = **R$ 28.800,00**.

## 5. Clube

- O que o plano cobre entra na comanda com valor zero e conta no uso do ciclo; o resto (ou acima
  do limite) entra com preço normal (`coberturaDoServico`, `restantesDoCiclo`).
- A **mensalidade entra no faturamento no dia em que é paga** (no online, o repasse que chega na
  conta), na linha "Clube (mensalidades)". O desempenho por barbeiro não leva a mensalidade.
- **Comissão do atendimento do clube** = regra do profissional sobre o **preço de tabela da
  unidade**, ou um valor fixo definido pelo dono (`comissaoDoClube`). **(E5)** Corte de tabela
  R$ 50,00, regra 40%: R$ 20,00. Com valor fixo de R$ 15,00: R$ 15,00.

- **De quanto em quanto tempo renova** (`item_clube.ciclo`): todo mês, a cada 2 semanas (14 dias) ou
  toda semana. O vencimento, os usos e os check-ins andam pelo ciclo (`cicloDaAdesao`,
  `somarCiclos`); o mensal mantém o dia do mês. Com assinante, o ciclo não muda. Nas somas por mês
  ("Clube por mês", Mentoria), vale o que o plano rende num mês médio: semanal × 52 ÷ 12, quinzenal
  × 26 ÷ 12 (`valorPorMes`). R$ 30,00 por semana = R$ 130,00 por mês.
- **Cobrança online que não passou:** cartão recusado ou cobrança vencida no Asaas marca o
  assinante (`falhaDoEvento`), avisa a equipe uma vez por cobrança e, com a automação do clube
  ligada, manda ao assinante a página para pagar ou trocar o cartão. Pagou, sai. O plano só deixa de
  cobrir no vencimento, como sempre.
- **Em risco** (`riscoDoAssinante`): cobrança que não passou, mensalidade vencida ou sem vir há 30
  dias (mensal), 28 (quinzenal) ou 21 (semanal), contados da última visita ou entrada, ou do início
  do plano para quem ainda não veio.
- **Previsão do mês** (`preverClube`) = mensalidades já recebidas + renovações de hoje até o fim do
  mês de quem está em dia, pelo valor cheio. O atrasado aparece à parte e não entra na soma.
- O aviso de renovação com o Pix do balcão não vai para quem assina pelo link (o Asaas já cobra).

## 5b. Pacotes de sessões (Fase 1d)

Decisão do dono em 28/11/2026: **igual ao clube** (ADR 0016). Função "Pacotes" da conta (padrão na
estética e em unhas; qualquer conta liga em Configurações → Funções).

- O pacote é de **um serviço**, com número de sessões, validade em dias e valor (`pacoteSchema`).
  A venda grava sessões, valor e serviço do momento: mudar o pacote depois não muda o que o
  cliente comprou.
- O **valor entra no faturamento no dia em que é pago**, na linha "Pacotes" (`receitaPacotes`).
  Cancelar depois não tira o que já entrou; devolução de dinheiro é despesa.
- Na comanda, o serviço do cliente usa primeiro o clube, depois o **pacote que vence primeiro**
  (`partesDoServico`): a sessão entra com **valor zero** e desconta do saldo. Saldo = sessões −
  itens nas comandas não canceladas (`saldoDoPacote`); cancelar a comanda devolve a sessão.
  Vencido, esgotado ou cancelado, o serviço volta ao preço normal (`situacaoDoPacote`).
- A sessão conta como **cliente e atendimento**, fica **fora do ticket médio** e paga **comissão
  sobre o preço de tabela da unidade** na data (`comissaoDoClube`, sem valor fixo).
  **(E9)** Pacote de 3 drenagens por R$ 240,00 vendido hoje; uma sessão usada (tabela R$ 100,00,
  regra 40%) e uma limpeza de pele avulsa de R$ 150,00: faturamento R$ 390,00 (R$ 240,00 de
  pacotes + R$ 150,00 de serviços), 1 cliente, 2 atendimentos, ticket médio R$ 150,00 e comissão
  da sessão R$ 40,00.

## 5c. Plano de acesso e check-in (Fase 1c)

ADR 0019. Função "Check-in" da conta (padrão na academia e no personal; qualquer conta liga em
Configurações → Funções).

- O **plano de acesso** é um plano do clube do tipo "Acesso (check-in)": a mensalidade dá
  **entrada**, não serviços na comanda (não leva serviço; `ehPlanoDeAcesso`). A mensalidade entra
  no faturamento como a do clube, no dia em que é paga. O plano não troca de natureza depois.
- O limite de usos do plano vira o limite de **entradas no ciclo** (o mesmo ciclo da
  mensalidade); vazio = livre.
- **Um check-in por dia e unidade** (`check_in (cliente, unidade, dia)` única); repetir no mesmo
  dia devolve o que já existe e não conta de novo.
- A entrada é conferida contra os planos de acesso do aluno **na unidade** (`conferirCheckin`):
  sem plano, mensalidade vencida (no dia do vencimento sem baixa) ou sem entrada sobrando, é
  recusada com o motivo. O **balcão pode liberar com motivo** (aula experimental, vai pagar
  amanhã): fica gravado no check-in e na auditoria, e não conta no limite.
  **(E15)** Plano de 3 entradas, 2 já usadas no ciclo: a terceira entra e avisa que não resta
  nenhuma; a quarta é recusada ("Já usou todas as entradas do plano neste mês").
- **Inadimplência** (A5): o dono escolhe a **tolerância depois do vencimento** (0 a 15 dias;
  padrão 0 = a entrada para no dia do vencimento). Na tolerância, o aluno entra e a resposta traz
  o dia em que venceu (`vencidaEm`): a recepção vê "cobre hoje" e o aluno, no QR, "acerte na
  recepção". As entradas da tolerância contam no ciclo seguinte, quando a mensalidade é paga. O
  aviso pelo WhatsApp é o do clube (antes de vencer, com o Pix), e a **central de avisos** traz uma
  vez por dia, no expediente, os alunos com a mensalidade vencida nos últimos 30 dias (recepção,
  gestor e dono).
- **Pelo próprio aluno:** um **QR fixo por unidade** (decisão do dono em 30/11/2026: para imprimir
  e colar no balcão) abre `/entrada`; o aluno digita o celular do cadastro (com ou sem o nono
  dígito) e entra com a mesma conferência. Ele **nunca libera** fora da regra: a resposta manda
  falar com a recepção. A resposta mostra só o primeiro nome; na lista do dia, a entrada aparece
  como "pelo próprio celular".
- **Frequência** (A3, `frequenciaDoAluno`): na ficha do aluno, entradas nos últimos 30 dias, média
  por semana nas últimas 4 semanas e as últimas 8 semanas em barras. O **check-in conta como
  visita** em "Para recuperar": o aluno que passou do intervalo de costume (mínimo de 14 dias) sem
  entrar aparece como "sumiu" e entra no "clientes em risco" da Saúde dos clientes.

## 5d. Turmas (Fase 1c, A4)

Função "Turmas" (padrão da academia). ADR 0019.

- A turma tem **dias da semana, hora de início, duração, vagas** e, se quiser, um instrutor da
  unidade (`turmaSchema`). A aula é a turma num dia; **vaga = vagas − reservas não canceladas do
  dia** (lidas das reservas, nunca de um contador).
- **Reserva** (`conferirReserva`): só em dia com aula, antes do início, uma por aluno e aula, até
  lotar. Pelo **link** (o mesmo QR fixo da unidade, em `/aulas`): até 7 dias à frente e só com o
  **plano de acesso em dia** (`conferirPlanoDoAluno`); sem ele, o aluno vê as aulas e o motivo. O
  **balcão** reserva para qualquer um e mais à frente (aula experimental). Cancelar devolve a vaga;
  o aluno cancela a própria reserva até a aula começar.
- **Pelo bot** (ação "Reservar vaga na turma", `passoDasAulas`): as regras do link, na conversa: dia,
  aula e pronto; escolher a aula em que já tem vaga oferece cancelar. Sem o plano em dia, o bot
  mostra a grade e o motivo. Dois alunos na última vaga: a turma fica travada durante a reserva
  (`reservarVagaNaTurma`), e só um fica com ela.
- **Lista de presença:** no dia da aula (ou depois), o balcão marca "Veio" ou "Faltou". Presença da
  turma = presentes ÷ (presentes + faltas) nos últimos 30 dias (`presencaDaTurma`).
  **(E16)** Turma de 2 vagas: a 1ª reserva deixa 1 vaga; com 2, está lotada; 2 presentes e 1 falta
  no mês dão 67% de presença.
- O plano de acesso fica fora da Mentoria (simulador do clube): ele não cobre serviço.

## 6. Sinal (receber adiantado)

Pagamento com `sinal = true` na comanda aberta (só o balcão, com o caixa de hoje aberto, até o que
falta receber). Entra no caixa do dia em que foi recebido e abate do total no fechamento
(`restanteAposSinal`, `entradasDoCaixa`). **(E4)** Comanda de R$ 80,00 com sinal de R$ 30,00:
faltam **R$ 50,00** no fechamento. Devolvido, sai do caixa no dia da devolução; sem devolver,
fica retido.

## 7. Despesas fixas e salários

"Repetir todo mês" e "Copiar fixas do mês anterior" lançam uma cópia por despesa no mês seguinte,
no máximo (`despesa.origem_id` única). O salário (valor fixo em Equipe) de cada barbeiro entra
sozinho como despesa fixa do mês: um por barbeiro e mês (`garantirSalariosDoMes`).

**Despesa parcelada (Fase 2, I5):** o valor lançado é o total, dividido em até 36 parcelas de
centavos exatos (a sobra da divisão vai na primeira, `dividirEmParcelas`); uma despesa por mês a
partir da competência, com a descrição "(i/n)" e o vencimento andando um mês (`parcelasDaDespesa`).
Só a primeira pode já nascer paga. Parcelada não repete todo mês, e "Copiar fixas" não oferece
parcela (o mês dela já está lançado). **(E13)** Cadeira de R$ 1.000,00 em 3 vezes a partir de
dezembro: R$ 333,34 em dezembro e R$ 333,33 em janeiro e fevereiro.

**Fluxo de caixa (Fase 2, I6):** os 3 meses a partir de hoje (`mesesDoFluxo`). Entradas: no mês
atual, a projeção do faturamento; nos seguintes, a média dos últimos 3 meses fechados com
movimento. Comissões: a proporção de hoje (comissões ÷ faturamento desses meses). Despesas: as já
lançadas no mês (todas as categorias, inclusive parcelas) e, nos meses seguintes, as fixas com
"repetir" do mês atual e os salários da equipe que ainda não entraram. Sobra do mês e acumulado
(`calcularFluxoDeCaixa`). Reserva sugerida: 1 mês de custo fixo (fixas e manutenção, média dos
meses com lançamento). **(E14)** Projeção de R$ 20.000 no mês, média de R$ 12.000, comissão 40%:
dezembro com R$ 8.000 de despesas sobra R$ 4.000; janeiro com R$ 8.000 (R$ 3.000 lançados e
R$ 5.000 previstos) fecha em −R$ 800.

## 8. Calculadoras do site

(`calculadoras.ts`) **(E6)**

- **Sobra do corte**: corte de R$ 50,00, comissão 40%, produto R$ 3,00 → comissão R$ 20,00,
  produto R$ 3,00, **sobra R$ 27,00**.
- **Preço mínimo** = (produto + custos fixos ÷ cortes do mês) ÷ (1 − comissão − margem). Custos
  fixos de R$ 6.000,00, 400 cortes no mês, comissão 40%, produto R$ 3,00, margem 20%: fixo por
  corte R$ 15,00 e **preço mínimo R$ 45,00** (comissão R$ 18,00, margem R$ 9,00).

## 9. Clientes e WhatsApp

- **Um telefone, um cliente.** O celular é guardado sempre com o nono dígito (gatilho
  `cliente_telefone_canonico` no banco, igual a `telefoneCanonico`); a restrição (conta, telefone)
  é única. **(E7)** "(44) 9976-4653" vira `5544999764653`.
- **Proteção do número.** O bot só manda mensagem para quem já escreveu para a unidade e não
  respondeu SAIR.
- **Nada automático de madrugada.** Mensagem automática que não responde a quem acabou de
  escrever não sai entre 22h e 7h (`emHorarioDeSilencio`); o lembrete que cairia nesse horário
  sai às 21h59 da véspera; a pesquisa da noite vai às 9h. **(E8)** Um aviso gerado às 23h30 sai
  às **7h** do dia seguinte.
- **Estado da conversa**: bot respondendo, aguardando atendente (bot pausado) ou em atendimento
  humano (bot pausado). Toda mudança fica em `bot_sessao_evento`, com a origem.
- **Trava contra loop**: muitas mensagens dos dois lados em 2 minutos, contando desde a última
  devolução, param o bot e passam a conversa para a equipe (`pareceLoop`).
- **"Sem preferência" de profissional** (bot, assistente com IA e link): com mais de um
  profissional livre no horário, fica com quem tem menos atendimentos marcados no dia; empate, a
  ordem fixa do id (`ordemSemPreferencia`). Ao gravar, se quem foi mostrado acabou de ser ocupado
  e outro está livre na mesma hora, o horário fica com o outro. **(E17)** Às 14h, Bia tem 3
  atendimentos no dia e Carla tem 1: o horário vai para **Carla**. Com uma pessoa só atendendo na unidade, o link e o bot não perguntam
  com quem.
- **Unidade do convite de retorno:** sai pelo WhatsApp da unidade que o cliente mais frequentou no
  último ano (`unidadeMaisFrequentada`); no empate, a da última visita.
- **Retorno por serviço:** se a última visita teve serviço com "convidar a voltar depois de"
  (`servico.retorno_dias`, 7 a 365), o convite de retorno e o "Para recuperar" usam o menor
  desses prazos; sem ele, o tempo de costume do cliente (`intervaloDeRetorno`). **(E18)** Manutenção
  de unhas com 21 dias, cliente que costuma voltar a cada 30: o convite sai no **22º dia**.
- **Vagas abertas** (Início): blocos de 30 min livres de hoje daqui em diante, sem sobrepor, somando
  os profissionais (`vagasNosInicios`).
- **Horários que a IA oferece:** a faixa pedida pelo cliente vale antes de limitar a lista
  (`horariosNaFaixaIa`, até 16 horários; sem faixa, espalhados pelo dia). O fim da faixa fica de
  fora, como na Agenda: "das 14h às 16h", de 15 em 15 min, são 8 horários (14h a 15h45). A IA só
  diz que não há vaga quando a consulta devolve total 0.

## 10. Planos

Limites e recursos por plano, conferidos pela API (`temRecurso`, `verificarLimite`): tabela
gerada do código em [gerado/planos.md](gerado/planos.md).

**Instagram adicional** (ADR 0026, `valorDoInstagram`, `instagramCobrado`): cada conta do
Instagram cadastrada na aba Instagram soma R$ 10,00 por mês (anual R$ 8,25) ao valor
da assinatura, fora do cupom; no Pro e no Premium vem incluído. A conta conta até o dono clicar em
Desconectar (mesmo a que a Meta recusou). Com a cobrança automática, conectar e desconectar mudam
o valor no Asaas na hora; se o Asaas falhar ao conectar, a conexão é desfeita.

> Exemplo: Básico mensal (R$ 79,90) com 1 conta do Instagram = R$ 89,90; desconectou, volta a
> R$ 79,90. No Pro, com 1 conta, continua R$ 149,90.

**Número de WhatsApp a mais na unidade** (ADR 0042, `valorDosNumeros`, `precoDoNumeroAdicional`):
cada número além do principal soma, fora do cupom, o `numeroAdicional` da tabela que a conta
contratou (de fábrica, R$ 10,00 por mês; anual R$ 8,25), em qualquer plano; no Bot de WhatsApp,
o `bot.numeroExtra`. Conta até o dono tirar o número, conectado ou não. As conversas são por
número (unidade, linha, telefone) e a resposta sai pelo número em que o cliente escreveu; as
mensagens automáticas saem só pelo principal.

> Exemplo: Pro mensal (R$ 149,90) com 2 números a mais = R$ 169,90 (não vem incluso). Com cupom
> de 50%, R$ 74,95 + R$ 20,00 = R$ 94,95.

**A quem o bot responde** (ADR 0028, `atendeSemEtiqueta`): por unidade, todos (padrão) ou só quem
tem a etiqueta escolhida. Sem a etiqueta, o cliente cadastrado fica para a equipe em Conversas, e
quem não está em Clientes aparece só com o nome e o número: a mensagem não é guardada. Responder a
lembrete, oferta de horário ou pesquisa e pedir SAIR valem para qualquer cliente. A etiqueta também
pode ter um fluxo próprio, que vem antes do menu da unidade; com mais de uma, vale a primeira em
ordem alfabética.

> **Exemplo:** o Centro responde só a "Cliente". A tia do dono escreve "vem almoçar?": o bot não
> responde e o texto não fica no sistema. Maria, sem a etiqueta, responde "1" ao lembrete: o horário
> é confirmado.

As etiquetas do **WhatsApp Business** podem preencher as do sistema (ADR 0032, `mudancasDaEtiqueta`):
o dono liga as que quer, e só a mudança feita no WhatsApp mexe aqui.

> Exemplo: no celular, "cliente" está em Ana e Bia. Ligada, as duas ganham "Cliente" no sistema, e
> Bia, que não estava em Clientes, é cadastrada. A recepção tira a etiqueta de Ana no sistema: ela
> não volta sozinha. O dono tira a de Bia no celular: em até um minuto, sai daqui também.

Também dá para fazer o contrário (ADR 0029): **todos, menos quem tem a etiqueta**. O contato com
ela é pessoal: o bot não responde, nada é guardado (nem o que o dono escreve pelo celular) e ele não
aparece em Conversas. As mesmas exceções valem.

> **Exemplo:** o Centro responde a todos, menos a "Pessoal". Cliente novo escreve e é atendido na
> hora. A tia escreve pela primeira vez e recebe o menu; o dono toca em "É contato pessoal", a
> conversa é apagada e as próximas mensagens dela ficam só no celular.

**Quanto tempo a conversa fica** (ADR 0029, `cortesDaGuarda`): por unidade, 90 dias (padrão), 30, 7
ou não guardar, no WhatsApp e no Direct. Sem guardar, a conversa sai uma hora depois da última
mensagem; se ficou com a equipe, em até 24 horas; lembrete, pesquisa e convite automático ficam
desligados (`automaticasDesligadas`). Com 30 ou 7 dias, o lembrete só sai para quem escreveu dentro
do prazo.

> **Exemplo:** unidade em "não guardar". O cliente marca às 10:00 e a última mensagem é às 10:05: a
> conversa sai na rotina seguinte às 11:05, e o horário continua na agenda. O lembrete da véspera não
> sai.

**Quem escreve entra em Clientes?** (ADR 0029, `bot_salvar_contatos`): sim, por padrão. Desligado,
só entra quem marca horário, entra na lista de espera ou numa turma, responde a uma pergunta de
"Perguntar e guardar" ou escolhe se quer avisos (RECEBER ou SAIR).

> **Exemplo:** João pergunta o preço e some: não entra em Clientes. Ana pergunta e marca um corte:
> entra.

**Direct do Instagram em Conversas** (ADR 0026, I2): a mensagem do Direct entra em Conversas
com o ícone do Instagram. Sem o bot ligado no Instagram, quem escreve fica "aguardando" a equipe
desde a primeira mensagem. A equipe responde pelo painel só até 24 horas depois da última
mensagem do cliente (`podeEnviarNoInstagram`), conferido ao enviar e de novo na hora em que a
mensagem sai; fora disso, a caixa de resposta fica travada com o motivo e a mensagem que ficou na
fila sai como "descartada". Ninguém escreve primeiro. Resposta feita pelo aplicativo do Instagram
aparece como "pelo celular". O contato do Direct não tem telefone: "Vincular a um cliente" põe a
conversa e as mensagens na ficha dele. Com o Instagram conectado, Conversas abre mesmo em plano
sem o bot (só o Direct; mandar no WhatsApp continua do bot).

**Aba Instagram e onde o Direct aparece** (ADR 0026, `directEmConversas`): a aba Instagram
mostra sempre o Direct. O dono escolhe se ele aparece também em Conversas (padrão) ou só na aba;
só na aba, a tela Conversas e a contagem de "esperando" ficam só com o WhatsApp, e sem o bot no
plano a tela Conversas sai do menu. A aba aparece para dono e gestor sempre (é onde se conecta) e
para a recepção só com uma conta conectada.

> Exemplo: estúdio que atende pelo WhatsApp no celular e só usa o painel para o Instagram escolhe
> "Só aqui na aba Instagram": a cliente que escreve no Direct conta 1 "esperando" na aba
> Instagram, e Conversas continua vazia.

**Bot no Instagram** (ADR 0026, I3, `botRespondeNoInstagram`): desligado por padrão; o dono
escolhe por conta conectada "Sim, sempre" ou "Só fora do horário" (fora do horário do bot; dentro
dele, a equipe responde). Usa o menu do WhatsApp ou o fluxo próprio (abaixo), só para quem escreveu e dentro das 24 horas,
sem o convite de avisos e sem marcar horário pela conversa: o bot manda o link de agendamento.
Foto e PDF do menu saem como link. O bot exige as Automações no plano, como no WhatsApp.

> Exemplo: "Só fora do horário" com a unidade aberta das 9h às 19h. Mensagem às 20h: o bot
> responde com o menu. Mensagem às 10h: fica "aguardando" a equipe em Conversas.

**Fluxo do bot no Instagram** (`conta.instagram_fluxo`, `menuPublicado(tx, unidade, canal)`): o
dono escolhe "Usar o do WhatsApp" (padrão) ou "Criar um diferente para o Instagram". O diferente
começa publicado como cópia do padrão do WhatsApp, é um só para a conta e se edita na tela Bot;
mudar um não muda o outro. Mensagens prontas, horário e IA são os mesmos. Sem fluxo próprio
publicado, vale o do WhatsApp. Voltar ao do WhatsApp guarda o fluxo do Instagram.

> Exemplo: a loja deixa no WhatsApp o menu completo e, no Instagram, só "Ver preços" e "Falar com
> atendente". Depois muda o texto do WhatsApp: o Direct continua com as duas opções.

> Exemplo: a cliente escreveu no Direct às 9h de segunda. Às 8h de terça a recepção responde e
> sai. Às 10h de terça a caixa fica travada: "A última mensagem do cliente tem mais de 24
> horas...". Quando ela escrever de novo, abre outra vez.

**Postagens no Instagram** (ADR 0026, I4, `postagem-instagram.ts`): dono e gestor, na unidade que
alcançam. De 1 a 10 fotos, legenda de até 2.200 letras, 30 hashtags e 20 menções; agendar pede de
10 minutos a 180 dias à frente. A foto fora de 4:5 a 1,91:1 é cortada no meio
(`corteParaInstagram`); no carrossel, todas saem na proporção da primeira. O worker publica: confere
a cota do dia na Meta, prepara, espera ficar pronta e publica. Limite cheio: tenta a cada 30 minutos
e desiste um dia depois do horário. Outra falha: mais uma tentativa; depois, "falhou" com o motivo e
o aviso a dono e gestor. Nunca publica duas vezes: o contêiner da Meta é guardado antes de publicar
e conferido antes de tentar de novo. Saindo ou publicada, não muda nem se apaga pelo painel.
Desconectar a conta transforma as agendadas em rascunho.

> Exemplo: foto do celular em pé, 900 × 1600: sai 900 × 1125 (4:5), cortada em cima e embaixo.
> Agendada para 10h com a cota cheia: tenta às 10h, 10h30, 11h... até 10h do dia seguinte.

**Token do Instagram** (`deveRenovarTokenInstagram`): o token dura 60 dias. A rotina diária
(5h15) renova o que tem 15 dias ou menos para vencer (só token com 24 horas ou mais). Se a Meta
recusar o token de vez, a conexão fica "desconectada" e o dono recebe o aviso "Instagram
desconectado" (central e celular), uma vez por token.

### Nichos do Bot de WhatsApp (ADR 0041)

Mesma licença e mesmo preço do Bot de WhatsApp. Ao entrar no nicho:

| Produto | Tipo de negócio | O que já vem |
| --- | --- | --- |
| Atendimento com recepção | `consultorio` | Agenda ligada, sem cobrança |
| Atendimento de vendas | `vendas` | Divisão das conversas em rodízio; bot de orçamento |

Exemplo: Bot a R$ 79,99. A clínica no "Atendimento com recepção" paga R$ 79,99 e tem a Agenda; o
mesmo bot no produto geral, com a Agenda, paga R$ 89,99.

## 11. Isolamento e privacidade

- Nenhuma conta vê dados de outra (RLS por `conta_id`).
- O barbeiro vê só os próprios dados; o telefone do cliente pode ficar oculto para ele.
- Alterações sensíveis (comanda fechada, preço, comissão, despesa) vão para a auditoria, com
  antes e depois.

## 11a. Assistente do painel (Fase 4, IA5)

Regras em `packages/shared/src/assistente-painel.ts`; decisão na
[ADR 0027](decisoes/0027-assistente-do-painel.md).

- Desligado por padrão. Só dono e gestor, com os dados que cada um já vê nas telas.
- A IA nunca grava. Ela propõe, e a mesma pessoa confirma com o antes e o depois na frente.
- Preço, despesa, serviço, produto, convite e qualquer proposta com mais de um item pedem também
  "Conferi tudo". Escrever "sim" na conversa não confirma.
- Cliente novo, convite e cancelar horário não se desfazem pelo assistente, e o quadro avisa antes
  ([ADR 0033](decisoes/0033-assistente-que-faz-mais.md)).
- Botão de tela só para o que o papel e o menu de quem perguntou já abrem (`telasDoAssistente`).
- A proposta vale por 30 minutos. Se o valor mudou por outro caminho, a API recusa.
- Exemplo: corte a R$ 50,00, pedido "aumente para R$ 55,00". O quadro mostra R$ 50,00 → R$ 55,00. Se
  outra pessoa puser R$ 52,00 na tela Serviços antes da confirmação, a proposta é recusada.

## 11b. Saúde dos clientes (Fase 2, I8)

Cartões em Resultados do mês, cada um com o que o número significa e, quando pede atenção, o que
fazer (cartão padrão, I7; `lerSaude`):

- **Clientes que voltam:** dos clientes com cadastro atendidos no período, os que voltaram no prazo
  de costume (`analisarClientes`, a mesma conta do desempenho por profissional, com um ano de
  histórico). Abaixo de 40%: ligar o lembrete de retorno.
- **Faltas:** faltas ÷ horários que chegaram ao dia (atendidos ou faltas; cancelados ficam fora,
  `taxaDeFaltas`). Acima de 8%: ligar a confirmação no WhatsApp.
- **Sumindo:** clientes que passaram do tempo de costume sem voltar e ainda dá para chamar (os
  "sumiu" de "Para recuperar", `clientesParaRecuperar`).
- **Clube por mês:** a soma das mensalidades dos assinantes ativos, com quantos entraram e saíram no
  período; mais saídas que entradas pede ver os motivos.

## 12. Mentoria financeira (Fase 3)

Estimativas com a conta aberta (`packages/shared/src/mentoria.ts`), sem IA.

- **Custo da hora** = média das despesas **fixas e de manutenção** dos últimos meses com lançamento
  (até 3; mês vazio não entra; o salário fixo da equipe já é despesa fixa; despesa da conta sem
  unidade é dividida igualmente entre as unidades ativas) ÷ **horas de trabalho do mês** (horário de
  cada profissional ativo nos dias em que a unidade abre). Confiança "boa" com 3 meses, "baixa" com
  menos; sem despesa ou sem horário, não há custo e a tela diz o que lançar (`custoDaHora`).
- **Comissão típica** = mediana das regras de serviço vigentes dos profissionais ativos (vale o tipo
  da maioria: percentual ou fixo) (`comissaoTipica`).
- **Custo real do serviço** = duração × custo da hora + comissão + produto. **Sobra** = preço −
  custo real. **Empata em** = (tempo + produto + comissão fixa) ÷ (1 − comissão %). **Para sobrar
  m%** = o mesmo ÷ (1 − comissão % − m). Situação: prejuízo (sobra < 0), abaixo da margem, saudável
  (`analisarServico`; contas em pontos-base inteiros).
  **(E10)** Despesas fixas de R$ 6.000 por mês ÷ 400 h = R$ 15,00 por hora. Corte de R$ 50,00, 40
  min, produto R$ 3,00, comissão 40%: tempo R$ 10,00, comissão R$ 20,00, sobra R$ 17,00 (34%);
  empata em R$ 21,67; para sobrar 20%, R$ 32,50.
- **Simulador do clube (F3):** custo por atendimento do plano = média do custo real (tempo +
  comissão do clube sobre a tabela, ou o fixo do plano, + produto) dos serviços cobertos, pesada
  pelo uso real dos últimos 3 meses (`custoPorAtendimentoDoPlano`). Entra = mensalidade ×
  assinantes; custo = uso médio × assinantes × custo por atendimento; **empata com** = mensalidade
  ÷ custo por atendimento. Risco: uso até 70% do equilíbrio é seguro, até 100% atenção, acima
  arriscado (`simularClube`). Uso de partida: o real (itens cobertos ÷ 3 meses ÷ assinantes).
  **(E11)** Plano de R$ 99,90, 20 assinantes, 2 usos por mês, atendimento a R$ 33,00: entra
  R$ 1.998,00, custa R$ 1.320,00, sobra R$ 678,00; empata com 3 usos; seguro.
- **Simulador "e se" (F4):** base = o último mês fechado (indicadores). A comissão acompanha a
  receita na proporção de hoje (comissões ÷ vendas); as outras despesas não mudam (`simularEse`).
  Aumentar o preço: serviços × (1 + aumento) × (1 − perda). Contratar: atendimentos novos × média
  por atendimento − comissão dele − salário (e quantos atendimentos empatam). Mudar a comissão:
  vendas × nova %. Desconto: − serviços × parte × desconto.
  **(E12)** Mês com R$ 20.000 em serviços, comissão 40%: preço +10% perdendo 5% dos atendimentos
  dá R$ 900 a mais em serviços, R$ 360 de comissão e R$ 540 a mais de lucro.
- **Alertas (F5)**, conferidos toda segunda às 9 h na rotina dos avisos (tipo `mentoria`, para dono
  e gestor; um de cada assunto por mês e unidade): serviço no prejuízo (margem alvo padrão), plano
  do clube arriscado com o uso real e os assinantes de hoje, e despesa fixa, variável ou de
  manutenção de uma categoria subindo 3 meses fechados seguidos (`despesaSubindo`,
  `avisosDaMentoria`). Só com a operação no plano e fora da Licença Atendimento.

## Proteção dos números de WhatsApp

Fonte: `packages/shared/src/protecao-whatsapp.ts` (regras puras, com teste), aplicadas em
`prepararEnvio` (`packages/db/src/bot.ts`) e no worker. A conexão é por QR Code, não pela API
oficial: o WhatsApp restringe o número que manda muita mensagem sem resposta, rápido demais,
repetida ou para quem não quer receber. Valem só para a mensagem **automática** (sem autor da
equipe); a mensagem digitada pela equipe sai como sempre.

- **Proativa** = automática para quem não escreveu nas últimas 24 horas (lembrete, retorno,
  aniversário, pesquisa, aviso). É gravada com `mensagem.proativa = true`.
- **Aquecimento:** limite de proativas por dia pelo tempo desde que o número atual foi conectado
  (`bot_conexao.conectado_em`): até o 3º dia, 20; até o 7º, 50; até o 14º, 100; depois, 200.
  Passou do limite: sai no dia seguinte às 9 h, ou é descartada se até lá passar de 12 horas.
- **Ritmo humano:** entre duas proativas do mesmo número, 25 s mais até 20 s ao acaso (vaga
  reservada no Redis, sem duas mensagens na mesma vaga). Toda automática mostra "digitando..."
  antes: 1 s mais 35 ms por letra, entre 1,2 s e 6 s.
- **Nada repetido:** o mesmo texto para o mesmo número em menos de 10 minutos é descartado.
- **Pausa por risco:** 5 falhas de envio em 30 minutos pausam as proativas por 6 horas; 5 ou mais
  SAIR em 24 horas (e pelo menos 3% das proativas do período) pausam por 24 horas. Dono e gestor
  recebem o aviso "Mensagens automáticas pausadas"; a resposta a quem escreve continua.
- **Prioridade no limite do dia:** retorno, aniversário, aviso do clube e pesquisa usam só 70% do
  limite (`limiteDaMensagem`); lembrete do horário, vaga da lista de espera e horário mudado usam o
  limite todo. Num número com limite 20, o 15º retorno do dia espera; o lembrete das 15 h sai.
- **Abertura variada:** na proativa, "Oi, Ana!" do começo sai como "Oi, Ana!", "Olá, Ana!" ou
  "Oi, Ana, tudo bem?" (`variarAbertura`, escolhida pelo id da mensagem); o histórico guarda o que
  saiu.
- **Retomar agora:** dono ou gestor encerram a pausa em Bot → Conexão, com o que foi resolvido
  (auditado); os sinais de risco passam a contar a partir daí (`bot_conexao.retomado_em`).
- **Semana do número por e-mail:** segunda às 9 h, para dono e gestor (desliga em Perfil → Notificações),
  com as automáticas, os SAIR e as pausas dos últimos 7 dias e um conselho.
- **Hora do cliente:** retorno, aniversário e aviso do clube saem na hora em que o cliente
  costuma escrever (a mais comum das últimas 30 mensagens dele, com pelo menos 3), entre a rotina
  das 10 h e as 20 h, com até 30 minutos ao acaso (`horaDoCliente`, `horarioDoEnvio`). Sem
  histórico, saem na rotina.
- Número novo conectado na unidade recomeça o aquecimento e sai da pausa do anterior.
- A administração vê em **Saúde do sistema → WhatsApp** os números pausados ou com 3 ou mais SAIR
  ou falhas em 24 horas (`plataforma_numeros_em_risco()`, só contagens).
- Já existiam: só para quem já escreveu para a unidade, nunca para número ligado ao sistema,
  nada automático de madrugada, no máximo 20 automações por dia e a trava contra loop.

Exemplo: número conectado ontem, 20 lembretes já saíram hoje. O 21º, criado às 12 h, ficaria para
amanhã às 9 h (21 horas depois): é descartado. A resposta "Escolha o serviço" para quem acabou de
escrever sai na hora.

## Agenda Google

Cada pessoa que atende conecta a própria conta no Perfil (ADR 0030,
`packages/shared/src/agenda-google.ts`).

- **Vai para o Google** (`eventoDoHorario`, `diferencaDaAgenda`): os horários dela dos próximos 60
  dias, com os serviços e o primeiro nome do cliente. Nunca telefone, sobrenome, valor nem
  observação. Cancelado e falta saem; o que já passou fica como histórico.
- **Volta do Google** (`diferencaDosOcupados`, desligado por padrão): os períodos ocupados do
  calendário principal viram bloqueio, relidos a cada 5 minutos. Saem só pelo Google.
- **Mudança feita no Google vale aqui** (`mudancaNoGoogle`, lida a cada 2 minutos): mover o evento
  remarca e apagar cancela, com as mesmas conferências da Agenda, auditoria em nome da pessoa, aviso
  ao cliente e a vaga para a lista de espera. Horário ocupado, fora do expediente, já passado, dia
  inteiro ou duração mudada: o evento volta e a pessoa recebe o motivo. Com sinal pago ou atendimento
  começado, cancelar é só pelo sistema. Apagou mais de 5 de uma vez: nada é cancelado. Mudou nos dois
  lados ao mesmo tempo, vale o sistema. Título e nota mudados lá ficam.

> Exemplo: Ana Souza marca corte e barba com o Rafael às 10 h. No Google dele aparece
> "Corte + Barba · Ana", das 10 h às 11 h. Ele marca dentista no Google das 15 h às 16 h: em até 5
> minutos esse horário some do link e do bot. Depois arrasta a Ana, no Google, das 10 h para as 11 h:
> se estiver livre, o horário muda aqui e ela é avisada.
