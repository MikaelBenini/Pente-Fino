# 0027 · Assistente do painel: pergunta sobre os números e mudança com confirmação

- **Status:** Aceita
- **Data:** 2026-12-12
- **Completa:** ADR 0020 (IA opcional no bot), etapa IA5 da Fase 4
- **Completada por:** ADR 0033 (cliente, equipe, agenda e bot entram; nem toda proposta é estrita)

## Contexto

O dono quer perguntar "como está o mês?" ou "por que a comissão subiu?" sem abrir cinco telas, e
pedir mudanças simples (preço, despesa, folga, meta) por escrito. Uma IA com acesso direto ao banco
criaria um segundo caminho para as regras de papel, unidade, plano e validação, e um erro dela
poderia mudar dinheiro sem ninguém ver.

## Decisão

- **Desligado por padrão.** O dono liga em Bot → Assistente com IA ("Usar também no painel, para a
  gestão?", `configIaSchema.painel`). Usa a mesma chave ou os mesmos créditos e o mesmo limite do mês.
- **Só dono e gestor.** O botão fica no topo do painel, ao lado do sino, e some quando está desligado.
  É separado do chat com o suporte.
- **As ferramentas são as rotas da própria API** (`rota-interna.ts`), chamadas com o login de quem
  perguntou. Papel, unidade, plano, RLS, validação e auditoria são os de sempre. Nunca SQL.
- **A IA só propõe.** Cada mudança vira uma linha em `assistente_alteracao` com o antes e o depois, e
  só é gravada quando a mesma pessoa aperta Confirmar. Mudança de dinheiro ou de mais de um item pede
  também "Conferi os valores" (`pedeConferencia`), e a API recusa sem isso. A proposta vence em 30
  minutos.
- **Não passa por cima de ninguém:** antes de gravar, desfazer ou refazer, compara o valor de agora
  com o que estava na proposta (`mesmoValor`). Se mudou por outro caminho, recusa.
- **Desfazer e refazer** usam as mesmas rotas. O que a auditoria registra por esse caminho leva
  `origem = assistente`, marcada por um segredo sorteado a cada subida da API.
- **O que vai para o provedor:** números, nomes de serviço, da equipe e de clientes quando a consulta
  os traz. Telefone, e-mail, documento, nascimento, endereço, anotação e foto saem antes
  (`enxugarParaIa`).
- **A conversa fica só na aba aberta.** O servidor guarda as propostas e o uso, não as perguntas.
- **Modo estrito só nas propostas.** A API da Anthropic aceita até 20 ferramentas estritas e 16 campos
  anuláveis por pedido, e as consultas juntas passariam disso. Todas as entradas continuam conferidas
  no zod, e um teste garante o limite (`usoDoModoEstrito`).

## Consequências

- Mudança nova exige um tipo em `TIPOS_ALTERACAO`, o executor com `ler`, `fazer` e `desfazer`, e a
  ferramenta `propor_...`. Consulta nova é só apontar para uma rota de leitura.
- Cada pergunta custa mais que uma resposta do bot, porque faz até 8 voltas de consulta. O limite
  mensal é o mesmo, então o dono que usa muito o painel pode precisar aumentá-lo.
- Ficam de fora: comanda, caixa, cliente e equipe (mudança), que têm tela própria e mais regra.
