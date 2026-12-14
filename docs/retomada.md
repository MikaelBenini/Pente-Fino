# Retomada do trabalho (atualizado em 14/12/2026)

Leia este arquivo primeiro ao abrir uma conversa nova. O que falta fazer, e onde parou, está em
[a-fazer.md](a-fazer.md): o primeiro item sem `[x]` é o próximo passo.

## Onde a conversa de 13 e 14/12/2026 parou

Resumo da conversa, para continuar em outro Codespace. O repositório é público: aqui não entram
prints, telefones, e-mails, senhas nem chaves.

**O que o dono pediu e já foi entregue**

| Pedido | PR | O que saber |
| --- | --- | --- |
| Agenda Google de quem atende | #377 | Chaves no servidor e conta conectada; marcar e ocupar conferidos pelo dono |
| Remarcar e cancelar bloqueados fora do Básico | #378 | Falta o dono retestar |
| Controle total do que o bot escreve, inclusive não enviar o aviso de IA | #379 | O dono declara que já avisa os clientes; perguntada, a IA sempre diz que é uma IA |
| Perguntas antes de marcar, na conversa ou no link | #380 | Respostas no horário, na comanda e na ficha do cliente |
| Etiquetas do WhatsApp Business sem passar pelo bot | #381 | Falta conferir com o número de verdade: o dono já criou a etiqueta "cliente" |
| "Personalizar a página de agendamento" sem acesso no Bot com a Agenda | #382 | O editor passou a abrir em Configurações → Link e regras |
| Assistente do painel que cadastra, marca, configura o bot e abre a tela certa | #383 | Testado só com a IA simulada; falta uso real com chave |

Situação do #382 e do #383: `gh pr list`. Se ainda estiverem abertos, falta só o CI.

**O que o dono disse sobre o assistente:** ele deve entender o pedido escrito do jeito da pessoa,
fazer o que o sistema permite e "sempre mostrar e pedir confirmação no chat"; e trazer botões que
levam à tela, "sem ter que ir atrás da configuração".

**Próximo trabalho:** a organização das telas, que está em [a-fazer.md](a-fazer.md), um PR por item.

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
