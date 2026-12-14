# Pente Fino — sistema de gestão para barbearias

> Nome provisório. Troque aqui se escolher outro.

SaaS multiempresa para barbearias: painel web, app do barbeiro (PWA) e bot de WhatsApp **sem IA** (respostas programadas pelo operador).
Proposta de valor: **"Saiba quanto sobra, não só quanto entrou."** Lucro real por serviço, por barbeiro e por unidade, a partir de uma comanda lançada uma vez só.

Mapa da documentação em `docs/README.md`: produto, arquitetura (diagrama), regras de negócio com exemplos, fluxos, papéis e permissões, glossário, decisões (`docs/decisoes/`) e o que é gerado do código (`docs/gerado/`: modelo de dados, rotas da API, telas, planos e menu). Leia antes de decisões de produto. O que está aberto: `docs/a-fazer.md`.

## Stack

- Monorepo pnpm + Turborepo, TypeScript `strict`
- `apps/web`: Next.js (App Router) + Tailwind, PWA — site, painel, app do barbeiro e link público de agendamento
- `apps/api`: NestJS — regras, permissões, auditoria
- `apps/worker`: NestJS sem HTTP — bot do WhatsApp e rotinas agendadas (BullMQ)
- `packages/db`: Prisma + PostgreSQL com Row Level Security
- `packages/shared`: tipos, esquemas zod e **regras de cálculo** (fonte única, usada por API e front)
- `packages/ui`: componentes e tema
- `infra/`: docker-compose (dev e prod), Caddyfile, backup, deploy
- WhatsApp: Evolution API self-hosted, conexão por QR Code (sem API oficial)
- Produção: uma VPS Ubuntu 24.04 com Docker Compose atrás do Caddy (HTTPS automático)

## Comandos

- `pnpm dev` — sobe tudo (precisa do Docker rodando: `infra/docker-compose.dev.yml`)
- `pnpm db:migrate` (cria/aplica migrações em dev) / `pnpm db:deploy` (só aplica) / `pnpm db:seed` (modelos + conta de demonstração)
- `pnpm test:db` — testes contra o PostgreSQL (isolamento por conta, restrições)
- `pnpm test:e2e` — API de ponta a ponta contra PostgreSQL e Redis (login, convite, senha)
- `pnpm --filter @pente-fino/web test:e2e` — telas no navegador (Playwright); ao lado do `pnpm dev`, use `E2E_PORTA_WEB=3100 E2E_PORTA_API=3101` após `pnpm build`
- Vídeo: antes de criar ou editar vídeo da marca, carregar a skill `video-pente-fino` (`.claude/skills`), que usa as skills `remotion-*`
- Telas: antes de criar ou mudar tela, carregar a skill de design; tokens de cor em `apps/web/src/app/globals.css`, componentes em `packages/ui`
- Usuários da demonstração: `dono@demo.pentefino.dev` (e os demais `@demo.pentefino.dev`), senha `pentefino123`; documentação da API em `http://localhost:3001/docs`
- `pnpm whatsapp:qr` — conecta o WhatsApp de teste à Evolution API local
- `pnpm admin:criar --email x --nome "Y"` — cria o primeiro admin (`/admin`, segundo fator no 1º acesso); `--redefinir` para senha e autenticador novos. Os próximos acessos (vendedor, admin) se dão em `/admin` → Equipe. Banco que já existia: rode `pnpm infra:plataforma` uma vez (cria o usuário de banco da administração)
- `pnpm test` / `pnpm lint` / `pnpm typecheck`
- `pnpm regras:conferir` — confere no código as regras desta página que dá para checar automaticamente (WhatsApp do cliente, telefone com variantes, RLS em tabela nova, IA, centavos, "barbeiro/barbearia" fixo em texto visível via `scripts/textos-fixos.mjs`); `pnpm docs:gerar` / `pnpm docs:conferir` — documentação gerada do código

## Regras de negócio que não podem quebrar

- **Multiempresa:** toda tabela de negócio tem `conta_id`; RLS no PostgreSQL via `app.conta_id`. Nunca confiar em `conta_id` vindo do cliente. Usuário do banco da aplicação não é superusuário. Consultas de negócio sempre dentro de `naConta()` (`@pente-fino/db`); o banco preenche `conta_id` sozinho. Tabela nova com `conta_id` chama `habilitar_isolamento_conta('tabela')` na migração.
- **Duas contas, um login** (ADR 0015): o e-mail é único dentro da conta (`usuario (conta_id, email)`), não no sistema todo. Cada negócio tem o seu usuário; login, troca de negócio (`POST /auth/trocar-conta`) e senha valem para todos os usuários do mesmo e-mail. Busca de usuário por e-mail dentro da conta com `findFirst`; entre contas, só pelas políticas `login_por_email` (usuario e conta, só leitura).
- **Dinheiro em centavos (inteiro)**, nunca float. Datas em UTC no banco, exibição em `America/Sao_Paulo`.
- **Lançamento único:** agendamento cria comanda prevista → barbeiro lança extras e confirma → recepção fecha. Só comanda **fechada** entra em faturamento, comissão e indicadores.
- Estados da comanda: prevista, em_atendimento, confirmada, pendente, fechada, cancelada, reaberta. Reabrir exige permissão (dono/gestor), motivo e auditoria.
- **Cliente** = comanda fechada com ao menos um serviço. Mesma regra todo mês.
- **Atendimentos** = soma do `peso_atendimento` dos serviços. Padrão: principal 1, extra 0, combo/convênio = soma dos inclusos.
- **Receita** tem tipo: serviço, produto ou não operacional (este fica fora do faturamento). A **mensalidade do clube** entra no faturamento no dia em que é paga (o que chega na conta: repasse no online), numa linha própria; o assinante conta como cliente e atendimento, mas o **ticket médio** = (serviços + produtos) ÷ clientes avulsos. O desempenho por barbeiro não leva a mensalidade.
- **Catálogo por unidade:** cada serviço e produto tem `unidade_ids` ("Disponível em"); comanda, agenda, bot, site e planos do clube só aceitam o que está na unidade (`exigirNaUnidade`, `fora_da_unidade`). Sem lista na API, vale para as unidades que existem no momento; unidade nova começa vazia e usa "Copiar catálogo de outra unidade". Gravar preço numa unidade põe o serviço nela.
- **Preço e regra de comissão têm vigência**; o item da comanda grava preço e comissão do momento. Mudar preço nunca altera o passado. Serviço com **preço livre** (desligado por padrão, faixa opcional): o valor é digitado na comanda (balcão; barbeiro só com a liberação do dono), a comissão sai dele e o valor fora da tabela vai para a auditoria; preço fixo não aceita outro valor (cobrar menos é desconto).
- **Preço por barbeiro:** o barbeiro muda o próprio preço de um serviço no Perfil (`preco_profissional`, com vigência; nulo = volta ao da unidade). Vale na comanda dele e quando marcam com ele (`preco_do_profissional()` no banco); sem preço próprio, vale o da unidade. A comissão do clube continua sobre o preço da unidade.
- **Sinal (receber adiantado):** pagamento com `sinal = true` na comanda aberta (só o balcão, com o caixa de hoje aberto, até o que falta receber). Entra no caixa do dia em que foi recebido (`criado_em`) e abate do total no fechamento (o caixa do dia do fechamento não conta de novo). Reabrir mantém o sinal. Devolvido (`devolvido_em`), sai do caixa no dia da devolução; sem devolver, fica retido. Regra em `packages/shared/src/sinal.ts`.
- **Pacotes de sessões** (ADR 0016, função `pacotes`): igual ao clube. O valor entra no faturamento no dia da venda (linha "Pacotes"); a sessão sai com valor zero na comanda (`partesDoServico`: clube primeiro, depois o pacote que vence primeiro), conta como cliente e atendimento, fica fora do ticket médio e paga comissão sobre a tabela. Saldo lido das comandas não canceladas (`usadasDoPacote`), nunca de um contador.
- **Plano de acesso e check-in** (ADR 0019, função `checkin`): plano do clube do tipo `acesso` (dá entrada, sem serviço); um check-in por cliente, unidade e dia (`check_in`), conferido por `conferirCheckin`; o limite do plano conta as entradas do ciclo (`checkinsDoCiclo`, nunca um contador). Fora da regra, só o balcão libera, com motivo e auditoria; o aluno entra pelo QR fixo da unidade (`/entrada`, `assinarQrCheckin`) e nunca libera. **Turmas** (função `turmas`): vaga = vagas − reservas não canceladas do dia (`conferirReserva`); pelo link `/aulas` (mesmo token) e pelo bot (`ver_aulas`, `passoDasAulas`) só com o plano em dia (`conferirPlanoDoAluno`), sempre por `reservarVagaNaTurma`; o balcão reserva para qualquer um. Inadimplência: tolerância do dono (`conta.checkin_carencia_dias`, `conferirCheckin(..., carenciaDias)`) e o aviso diário `mensalidade_vencida`.
- **Ficha clínica e fotos** (ADR 0017, funções `anamnese` e `fotos`): respostas e arquivos de foto sempre cifrados com `chaveDaConta` (nunca em claro no banco, no disco, na auditoria ou no log; foto nunca em endereço público); abrir exige "ver ficha clínica" (dono sempre) e grava `leitura_ficha`; anonimizar o cliente apaga fichas e fotos.
- **Renovação do clube** (`item_clube.ciclo`: mensal, quinzenal = 14 dias, semanal): vencimento, usos e check-ins sempre com o ciclo do plano (`cicloDaAdesao(venc, ciclo)`, `somarCiclos`, `vencimentoDepoisDaBaixa`); soma mensal por `valorPorMes`. Cobrança do link que falha fica em `assinatura_clube_online.falha` (`falhaDoEvento`) e sai no pagamento; o Pix do balcão nunca vai para quem assina pelo link.
- **Comissão do clube:** sobre o preço de tabela da unidade na data (dono pode trocar por valor fixo).
- **Despesas:** fixa, variável, manutenção, investimento, retirada do dono, cartão e resgates. Investimento, retirada e cartão ficam fora do % de despesas operacionais. "Repetir todo mês" e "Copiar fixas do mês anterior" lançam no mês seguinte uma cópia por despesa, no máximo (`despesa.origem_id` única). O salário (valor fixo em Equipe) de cada barbeiro entra sozinho como despesa fixa do mês (`garantirSalariosDoMes`): um por barbeiro e mês (`despesa.profissional_id` + competência, único).
- **Projeção** = faturamento até hoje ÷ dias trabalhados até hoje × dias de trabalho do mês (calendário da unidade).
- **Lucro do serviço** = receita − (custo de produto + comissão).
- Barbeiro vê só os próprios dados; telefone do cliente pode ser oculto para ele.
- **Um telefone, um cliente:** o banco guarda o celular sempre com o nono dígito (gatilho `cliente_telefone_canonico`, igual a `telefoneCanonico`) e a restrição (conta, telefone) é única. Buscar cliente por telefone sempre com `variantesTelefone`.
- **WhatsApp nos botões do cliente:** regra única `numeroWhatsappDaUnidade` (número conectado ao bot da unidade; sem ele, o telefone da unidade), via `whatsappDaUnidade`. Não montar `wa.me` com `unidade.telefone` direto.
- **Agenda Google** (ADR 0030, `packages/shared/src/agenda-google.ts`): cada pessoa que atende conecta a própria conta no Perfil (`agenda_google`, uma por usuário; só ela vê e muda). O evento leva só serviços e o primeiro nome do cliente (`eventoDoHorario`), num calendário criado pelo sistema; a mudança feita no Google não volta. "Ocupar" (desligado por padrão) traz só início e fim como `bloqueio_agenda.do_google`, que não sai pela tela. Google só em `packages/google-agenda`, chamado fora da transação; token cifrado com `chaveDaConta(..., 'google-agenda')` e nunca devolvido.
- **Etiquetas de cliente** (ADR 0028, `packages/shared/src/etiquetas.ts`): `unidade.bot_etiqueta_id` limita o bot do WhatsApp a quem tem a etiqueta (nulo = todos). Com ela, contato fora de Clientes não vira cliente e a mensagem nunca é guardada (nem a que o dono manda pelo celular), só o nome e o número na sessão; cliente sem a etiqueta vai para a equipe. Resposta a lembrete, oferta, pesquisa e SAIR valem para todos (`atendeSemEtiqueta`). Fluxo por etiqueta em `bot_menu.etiqueta_id`, antes do menu da unidade: `menuPublicado(tx, unidadeId, canal, clienteId)`, e toda consulta ao menu comum com `etiquetaId: null`. Etiqueta em uso não se apaga.
- **Privacidade das conversas** (ADR 0029, `packages/shared/src/privacidade-conversas.ts`), por unidade: `bot_etiqueta_modo` `exceto` = o bot responde a todos menos a quem tem a etiqueta (contato pessoal: nada é guardado nem aparece em Conversas); toda leitura de `bot_etiqueta_id` confere o modo (`lerModoEtiqueta`). `conversas_dias` (90, 30, 7 ou 0) apaga mensagens e sessões no prazo (`apagarConversasVencidas`, a cada 15 minutos); com 0, mensagem com `automacao` nunca sai (`automaticasDesligadas`, no `prepararEnvio`). `bot_salvar_contatos` falso: quem escreve só fica em Clientes se marcou, entrou na espera ou na turma, respondeu a "Perguntar e guardar" ou escolheu os avisos (`soltarContato`). Texto de conversa nunca fica em lugar novo sem prazo (fila, log, cópia da Evolution).
- **Estado da conversa** (bot, aguardando, atendimento): toda mudança fica em `bot_sessao_evento` pelo gatilho; antes de gravar a sessão por um caminho novo, chamar `origemDaConversa(tx, origem, autor)`.
- **Nada automático de madrugada:** mensagem automática que não responde a quem acabou de escrever não sai entre 22h e 7h (`emHorarioDeSilencio`, conferido no `prepararEnvio`).
- **Proteção dos números de WhatsApp** (`packages/shared/src/protecao-whatsapp.ts`): toda mensagem automática passa pelo `prepararEnvio` (proativa, aquecimento, repetida, pausa por risco) e sai pela fila de saída do worker (ritmo das proativas e "digitando..."). Envio novo de automática nunca chama o provedor direto.
- **Regras da Meta no Instagram** (ADR 0026, só o Instagram; o WhatsApp segue as dele): todo envio no Direct passa por `podeEnviarNoInstagram` (`packages/shared/src/regras-instagram.ts`), que dá a `AutorizacaoInstagram` exigida pelo método de envio do provedor: ninguém escreve primeiro, bot e equipe só até 24 horas depois da última mensagem do cliente, depois disso só uma pessoa até 7 dias com HUMAN_AGENT e a permissão liberada, nunca proativa nem promoção. Chamada à Meta só em `packages/instagram` (o `regras:conferir` recusa fora dele e o `enviar...` sem a autorização); limite de uso da Meta (`ErroInstagram.limite`) para e espera, nunca insiste; texto em partes de até 1.000 bytes (`partirTextoInstagram`).

## Papéis

dono, gestor, recepcao, profissional (até 27/11/2026, `barbeiro`; a API ainda aceita o nome antigo como sinônimo, `papelAtual`). Na tela, o profissional aparece com o nome do segmento (hoje, "Barbeiro"). Matriz em `docs/papeis-e-permissoes.md`.

## Licenças e planos (limites aplicados pela API)

- **Licença** (ADR 0015, `packages/shared/src/licencas.ts`): o produto contratado. `conta.licenca` (barbearia, beleza, estetica, tatuagem, fitness, atendimento) define preço, planos e recursos; `conta.segmento` define o vocabulário e precisa combinar com a licença (`segmentoNaLicenca`). Na tela é um campo só, **Produto** (`PRODUTOS`, `licencaDoProduto`, `produtoDaConta`): nunca mostrar licença e tipo de negócio como dois campos. Só a administração troca (`PUT /admin/contas/:id/produto`). Preço sempre com a licença: `precoPorMes(..., licenca)`, `valorDaCobranca(..., licenca)`, `limitesDaConta(plano, licenca, unidades)`. Tabela por licença em `docs/gerado/planos.md`.
- Licença Atendimento = **Bot de WhatsApp para qualquer negócio** (ADR 0021): R$ 49,90 por número de WhatsApp, Automações incluídas; menu de fábrica geral (produtos e preços, pedido ou orçamento, endereço, atendente). A **Agenda é adicional** (R$ 10,00/mês, `PRECO_AGENDA_ATENDIMENTO`, `conta.agenda_contratada`; quem já tinha ficou com cortesia): sem ela, o bot nunca oferece marcar horário (`menuSemAgenda`), o link público não existe e o menu não mostra Agenda e Hoje; Serviços e Equipe só com as funções `catalogo`/`equipe`. Regra única `temAgenda`/`agendaCobrada`. O menu nunca mostra comanda, caixa, resultados, financeiro, comissões, desempenho, produtos, clube nem site (`menuDaLicenca`). Fitness fora da venda até a Fase 1c.
- **Instagram adicional** (ADR 0026; plano em `docs/plano-instagram.md`): R$ 10,00/mês por conta do Instagram conectada (como o número do WhatsApp), incluído no Pro e no Premium; pagam Agenda, Básico e Licença Atendimento (`instagramIncluso`, `instagramCobrado`). Token do aplicativo do Pente Fino, cifrado com `chaveDaConta(..., 'instagram')` e nunca devolvido; aba Instagram no menu com o Direct (o mesmo painel de Conversas filtrado, `PainelConversas canal="instagram"`), a conta, o bot e as postagens; o dono escolhe se o Direct aparece também em Conversas (`conta.instagram_direct_em`, padrão sim); o mesmo bot, com o menu do WhatsApp ou um fluxo próprio da conta (`conta.instagram_fluxo`, `bot_menu.canal`; consulta a `bot_menu` sempre com o canal), desligado por padrão, só dentro da janela de 24 horas e nunca proativo. **Postagens** (dono e gestor, `packages/shared/src/postagem-instagram.ts`): quem publica é só o worker (`publicarPostagem`), com o contêiner guardado antes de publicar e conferido antes de repetir (nunca duas vezes); foto só em endereço assinado (`caminhoDaFotoInstagram`). Tudo da Meta só em `packages/instagram`.

Planos da Licença Barbearia (e Beleza):


- Agenda R$ 10,00/mês (anual R$ 8,25/mês): 1 unidade, até 2 profissionais; agenda, link, site e avisos no WhatsApp (revenda de entrada)
- Básico R$ 79,90/mês (anual R$ 66,90/mês): 1 unidade, até 3 profissionais
- Pro R$ 149,90/mês (anual R$ 124,90/mês): 1 unidade, até 10 profissionais
- Premium R$ 249,90/mês + R$ 99,90 por unidade extra (anual R$ 207,90 + R$ 82,90): profissionais ilimitados
- **Automações** (bot que marca pela conversa, retorno, aniversário, pesquisa, lista de espera): R$ 10,00/mês à parte no Básico (anual R$ 8,25); já vêm no Pro, no Premium e na Licença Atendimento. No Agenda deixaram de ser vendidas em 27/11/2026: só quem já tinha continua (`podeContratarAutomacoes`, `temRecurso` em `packages/shared/src/planos.ts`)

## Convenções

- **Vocabulário por segmento** (ADR 0014 e 0015): a conta tem um segmento (`conta.segmento`: barbearia, salão, estética, unhas, tatuagem, academia, personal, outro), que vem da licença, e o texto visível vem de `vocabulario()` (`packages/shared/src/vocabulario.ts`); no painel, `useVocabulario()` e `useNomePapel()` (`apps/web/src/lib/vocabulario.ts`). Texto novo não fixa "barbeiro" nem "barbearia". Funções por conta (pacotes, anamnese, check-in...) em `funcoesDaConta`.
- Código e nomes de domínio em português (`comanda`, `item_comanda`, `unidade`); textos da interface em pt-BR.
- Conventional Commits (`feat:`, `fix:`, `chore:`), uma branch por tarefa, PR com CI verde.
- **Documentação acompanha o código:** mudou schema, rota, tela, plano ou menu, rode `pnpm docs:gerar` e commite `docs/gerado/` (o CI confere com `pnpm docs:conferir`). Mudou regra de cálculo, atualize `docs/regras-de-negocio.md` e o exemplo em `packages/shared/src/exemplos-das-regras.test.ts`. Decisão nova de produto ou arquitetura vira um arquivo em `docs/decisoes/`.
- Toda mudança que quem usa ou opera percebe entra no `CHANGELOG.md` (seção "Não publicado"), e a etapa correspondente da linha de desenvolvimento é marcada com o que foi feito.
- Validação com zod compartilhado entre API e front.
- Toda regra de cálculo nova vai para `packages/shared` com teste unitário antes da tela.
- Nunca publicar porta de PostgreSQL, Redis ou Evolution API na VPS (o Docker ignora o UFW).
- **IA opcional no bot** (ADR 0020, substitui a 0007): desligada por padrão; o menu continua sendo o caminho principal (árvore de menus e palavras-chave; o pedido em frase e o preço direto são regras puras em `packages/shared/src/pedido-bot.ts`). A IA entra no lugar do "não entendi" e quando o cliente responde ASSISTENTE, só onde o bot já responde (recurso `automacoes`). SDK de IA só em `packages/ia` (`regras:conferir`); a IA só age por ferramentas presas ao telefone (`ferramentasDaIa`; marcar e remarcar pelo `passoDaAgenda`), roda na fila `whatsapp-ia` fora da transação e sai pela fila de saída. Ligar exige a ficha do negócio (ADR 0022, `faltaNaFichaIa`); a ficha, o tipo de negócio e o menu publicado vão no prompt, abaixo das regras fixas; sem a Agenda, só as ferramentas `servicos` e `chamar_equipe`. Chave própria cifrada com `chaveDaConta(..., 'ia')`, nunca devolvida; créditos no extrato `credito_ia` (saldo = soma); limite mensal com avisos de 50/80/100%. **Assistente do painel** (ADR 0027, `configIaSchema.painel`, desligado por padrão, só dono e gestor): as ferramentas chamam as rotas da API com o login de quem perguntou (`rota-interna.ts`, nunca o banco); mudança só como proposta (`assistente_alteracao`) confirmada pela mesma pessoa; nada de contato ou documento vai para a IA (`enxugarParaIa`); só as `propor_...` são estritas (`usoDoModoEstrito`). Menu e mensagens do bot: padrão da barbearia (`bot_menu.unidade_id` nulo) e, por cima, os da unidade que personalizou (`menuPublicado(tx, unidadeId)`, `mensagensDoBot(tx, unidadeId)`).
- Sem páginas repetidas: cada número ou função fica num lugar só (Início = o dia e o resumo do mês; Resultados do mês = o detalhe do mês; Financeiro = o contábil; Equipe = o cadastro). Antes de criar tela ou bloco, conferir se o dado já existe e estender a tela dona.
- Ao desenvolver, aprender com o código e com os concorrentes (BestBarbers, Cash Barber, Trinks, AppBarber, Avec) e sugerir melhorias e funções extras para sair na frente: toda entrega termina com no máximo 1 ou 2 sugestões, só as essenciais e ligadas ao que foi feito (pedido do dono em 28/11/2026: não arrastar o desenvolvimento nem confundir com o plano das fases). Só implementar sugestão aprovada; as aprovadas entram na linha de desenvolvimento.

## Ordem de construção

Seguir `docs/linha-de-desenvolvimento.md`, etapa por etapa, marcando os checkboxes.
