# 0040 · Carteira de clientes: cada pessoa da equipe com as suas conversas

- **Status:** Aceita (pedido do dono em 16/12/2026)
- **Data:** 2026-12-16
- **Completa:** [ADR 0029](0029-privacidade-das-conversas.md) (o que aparece em Conversas)

## Contexto

O dono pediu um "WhatsApp profissional": várias pessoas (vendedores, atendentes, profissionais)
atendendo pelo mesmo número, cada uma com os seus clientes. Quando um cliente escreve, o sistema
sabe de quem ele é e avisa essa pessoa; o cliente novo escolhe com quem falar ou o dono distribui.
Cada um vê só as conversas dele; o dono vê todas e quem atendeu.

Hoje a tela Conversas é uma fila da unidade: dono, gestor e recepção veem tudo, e quem responde
fica gravado em cada mensagem (`mensagem.autor_id`).

## Decisão

1. **Desligada por padrão; o dono liga** em Conversas → "Dividir as conversas". Com ela desligada,
   nada muda.
2. **Responsável do cliente** (`cliente.responsavel_id`) e da conversa (`bot_sessao.responsavel_id`).
   A conversa nova de um cliente da carteira já nasce com o responsável dele. Passar a conversa
   para outra pessoa também passa o cliente.
3. **Quem atende** é escolhido pelo dono em Equipe (`usuario.atende_conversas`): entra na lista que o
   cliente vê, no rodízio e pode ter carteira, em qualquer papel (também o profissional).
4. **Cliente sem responsável que pede atendente**, como o dono escolher (`conta.carteira.novos`):
   - `cliente_escolhe`: o bot pergunta "Com quem você quer falar?" com os nomes numerados;
   - `distribuir`: fica em "Sem responsável" e o dono ou o gestor passa para alguém;
   - `rodizio`: o sistema escolhe, na vez de cada um (quem recebeu há mais tempo).
5. **Quem vê o quê, com a divisão ligada** (`podeVerConversa`): dono e gestor veem todas e filtram
   por pessoa; os demais que atendem veem só as suas. Sem responsável, só dono e gestor.
6. **Aviso para quem é o responsável:** quando o cliente da carteira pede atendente ou escreve com a
   conversa na equipe, só o responsável recebe o aviso no celular. Sem responsável, vale o aviso de
   sempre (dono e gestor).
7. **Histórico:** toda troca de responsável fica em `bot_sessao_responsavel` (de quem, para quem,
   quem fez e como: cliente escolheu, rodízio, painel ou carteira). Cada mensagem já diz quem
   respondeu.
8. **Um número só.** Todos respondem pelo número da unidade, pelo painel ou pelo app. Um número por
   pessoa seria uma unidade por pessoa (como já funciona hoje).

## Consequências

- Mensagem mandada pelo celular do dono não tem autor: aparece como "pelo celular".
- A conversa com o bot (sem atendimento) continua visível para dono e gestor; o responsável só vê
  as suas.
- Sem cobrança à parte: vem com o recurso de bot (as conversas já são dele).
