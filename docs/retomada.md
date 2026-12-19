# Retomada do trabalho (atualizado em 16/12/2026)

Leia este arquivo primeiro ao abrir uma conversa nova. O que falta fazer, e onde parou, está em
[a-fazer.md](a-fazer.md): o primeiro item sem `[x]` é o próximo passo.

## Onde a conversa de 15 e 16/12/2026 parou

Resumo da conversa, para continuar de outra conta ou outro Codespace. O repositório é público:
aqui não entram prints, telefones, e-mails, senhas nem chaves.

**O que o dono pediu e já foi entregue (no `main`)**

| Pedido | PR | O que saber |
| --- | --- | --- |
| API oficial do WhatsApp, tela de agendar no WhatsApp, agendamento online num lugar só | #397 a #409 | No servidor, falta `WHATSAPP_OFICIAL_LIBERADO=*` (se ainda não estiver) e a verificação da empresa na Meta |
| Caso de uma cliente (PDF): fora do horário, espera da equipe só no horário, "0" volta ao menu, folga por período, adicionais no admin | #410 | Mensagem nova "Passar para atendente fora do horário" em Bot → Mensagens |
| Aviso na aba Instagram até a Meta liberar | #411 | Some sozinho com `INSTAGRAM_LIBERADO` |
| Pessoa com vários papéis via Conversas no menu e levava "sem permissão" | #412 | A permissão relê os papéis do banco antes de negar |

| Carteira de clientes (cada um com as suas conversas) | #413 | Desligada por padrão; Equipe → Conversas |

**Esperando o CI (18/12/2026):** #414 ("Não apagar" as conversas) e #415 (agente de WhatsApp,
já atualizado com o `main`). O GitHub Actions parou de rodar: pagamento da conta ou limite de
gastos (Billing & plans). Os jobs falham em segundos, sem rodar nada; não é o código.

**Carteira de clientes (ADR 0040), já no `main` pelo #413**

O pedido do dono: no WhatsApp, cada pessoa da equipe (vendedor, atendente) com o seu login e os
seus clientes, como um WhatsApp de empresa. O cliente que volta cai com a mesma pessoa; o cliente
novo escolhe com quem falar, ou o dono/gestor distribui, ou o rodízio reparte. Cada um vê só as
suas conversas; dono e gestor veem todas e quem atendeu. "Sem quebrar o resto": desligado por
padrão, e desligado tudo fica como antes. Bot, agenda e central de atendimento continuam iguais.

- Feito: regras em `packages/shared/src/carteira.ts`, banco (`cliente.responsavel_id`,
  `bot_sessao.responsavel_id`, `usuario.atende_conversas`, histórico `bot_sessao_responsavel`),
  bot (`packages/db/src/carteira.ts` e `bot.ts`), API (Conversas: filtro por pessoa, passar,
  histórico; `conversas/carteira`), aviso `conversa_sua` para a pessoa, tela Conversas (quem
  atende, "Passar para", "Quem já respondeu") e Equipe → Conversas (ligar, modo do cliente novo,
  quem atende). Testes: `carteira.test.ts`, `carteira.db.test.ts`, `carteira.e2e-spec.ts`,
  `e2e/carteira.spec.ts`.
- Falta: CHANGELOG, regra no `docs/CLAUDE.md`, `pnpm docs:gerar`, trazer o `main` e abrir o PR.

**Plano aprovado pelo dono em 18/12/2026 (nesta ordem)**

1. Carteira de clientes (acima): terminar e publicar.
2. Agente de WhatsApp como produto próprio (pedido do dono em 18/12/2026: "o agente do WhatsApp,
   não o WhatsApp sem o resto do sistema"): Início próprio com as métricas do atendimento
   (conversas do dia, esperando resposta, tempo da primeira resposta, clientes novos, quem
   atendeu, o que o bot resolveu sozinho), primeiro acesso próprio e palavras próprias; nada que
   pareça tirado da barbearia.
   Também: Bot de WhatsApp mais leve: palavras neutras no primeiro acesso e nos serviços ("Adicionar
   barbeiro" está fixo em `configuracao-inicial.tsx`); começo focado em conectar, menu e quem
   atende.
3. (Em andamento em 18/12/2026, branch `feat/nichos-atendimento`, ADR 0041: produtos, tipos de negócio, padrões, bot de vendas e site feitos.) Dois nichos do Bot de WhatsApp, com o mesmo preço do Bot: "Atendimento com recepção" (negócio
   único, recepcionista, Agenda junto) e "Atendimento de vendas" (vendedores com carteira e
   rodízio, orçamento, sem agenda por padrão). São configurações do produto (vocabulário, menu,
   bot e carteira prontos), não sistemas novos.
4. Vários números de WhatsApp na mesma unidade, cada um com nome, menu e equipe, Conversas com
   filtro por número, e métricas por número, atendente e equipe (tempo da primeira resposta,
   sem resposta, clientes novos). Preço do número extra: adicional como o do Instagram, na
   tabela de preços; no Bot de WhatsApp já é por número.

**Pedidos ainda abertos**

- "O bot está muito segmentado em serviços e equipe": na Licença Atendimento (Bot de WhatsApp),
  o primeiro acesso e o cadastro de serviço ainda falam "adicionar barbeiro". Usar o vocabulário
  genérico nessa licença e deixar o começo mais leve em serviços e equipe.

**Dicas do ambiente**

- No Codespace, `sleep` pode estar bloqueado; para esperar, use `gh pr checks <n> --watch`.
- `pnpm docs:conferir` compara com o git: rode depois do commit.
- Testes de tela: `pnpm build` antes, e um Playwright por vez.
- O worker tem teste contra o banco: `npx vitest run --config vitest.config.db.ts` em `apps/worker`.

## Mapa da documentação

O mapa completo (produto, arquitetura, regras, fluxos, modelo de dados, decisões e o que é
gerado do código) está em [README.md](README.md). O que falta fazer: [a-fazer.md](a-fazer.md); o
plano em andamento: [plano-multissegmento.md](plano-multissegmento.md).

## Como trabalhar com o dono

- Responder sempre em português (pt-BR), inclusive nos avisos curtos entre etapas.
- Um PR por lote. Antes de abrir o PR, rodar tudo em sequência, nunca em paralelo:
  `pnpm lint`, `pnpm typecheck`, `pnpm test --concurrency=1`, `pnpm test:db`, `pnpm test:e2e`,
  `pnpm build`, `pnpm regras:conferir`, `pnpm docs:conferir` e, no navegador, **só os arquivos de teste ligados ao lote**:
  `E2E_PORTA_WEB=3100 E2E_PORTA_API=3101 pnpm --filter @pente-fino/web test:e2e e2e/x.spec.ts ...`.
  A suíte inteira de navegador fica com o CI, que roda num banco limpo; o PR só vai para o merge
  com o CI verde (decisão do dono em 12/11/2026, para encurtar o lote em ~15 min).
  Nunca rodar dois Playwright ao mesmo tempo. Se um teste for interrompido, matar os servidores
  que ficaram nas portas 3100 e 3101.
- O merge é sempre do dono. Não mergear sem uma autorização dele para aquele PR.
- Nunca fazer commit do `.env.example`: a mudança nele é do dono. Nunca mostrar segredos do `.env`.
- Não apagar o banco local de desenvolvimento.
- Toda entrega termina com no máximo 1 ou 2 sugestões (pedido do dono em 28/11/2026). Só implementar sugestão aprovada; a aprovada entra no
  [a-fazer.md](a-fazer.md).
- Item concluído vira documentação definitiva (CHANGELOG, linha de desenvolvimento e, se mudar
  regra, documentação do produto e CLAUDE.md) e é marcado como feito no [a-fazer.md](a-fazer.md).
