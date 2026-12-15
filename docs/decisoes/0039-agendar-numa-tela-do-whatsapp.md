# 0039 · Agendar numa tela dentro do WhatsApp, opcional por unidade

- **Status:** Aceita (pedido do dono em 14/12/2026)
- **Data:** 2026-12-14
- **Completa:** [ADR 0038](0038-whatsapp-api-oficial.md) (API oficial, sem a qual a tela não existe)

## Contexto

Na API oficial, a Meta permite abrir uma tela dentro da conversa (WhatsApp Flows). Marcar pela
conversa gasta várias respostas, e o cliente espera uma a uma. O dono pediu a tela como opção, sem
tirar o que já funciona. O Pix com botão foi avaliado e ficou de fora.

## Decisão

1. **Desligada por padrão; só o dono liga**, por unidade, em Bot → Conexão. Ao ligar, o sistema cria
   a tela e a chave na conta do WhatsApp do cliente.
2. **A tela só escolhe; quem marca é o bot.** O envio da tela entra no mesmo passo "confirmar" da
   conversa, com as mesmas regras (horário livre, perguntas, unidade). Não há uma segunda agenda.
3. **A conversa continua valendo.** A tela traz o caminho "agendar por aqui"; remarcar e o pedido em
   frase seguem na conversa. O mesmo vale quando o negócio não cabe na tela (mais de 60 serviços, 19
   profissionais ou 10 perguntas, ou pergunta que só se responde no link).
4. **Se a Meta recusar a tela, o cliente não fica sem resposta:** sai um botão para marcar pela
   conversa, e o motivo aparece para o dono em Bot → Conexão.
5. **Cada tela vale 24 horas e é presa ao telefone** de quem recebeu. Os dados vão cifrados entre a
   Meta e o sistema, com uma chave por unidade, guardada com `chaveDaConta`.

## Consequências

- Mudar o desenho da tela pede subir `VERSAO_TELA_AGENDAMENTO`; mudar serviço, preço ou horário não,
  porque eles são lidos na hora.
- A API precisa responder rápido: se demorar, a Meta mostra erro na tela do cliente.
- Nada foi testado contra a Meta de verdade até 14/12/2026. Falta confirmar, no piloto, se a tela
  abre num número que continua no celular (coexistência).
- **Onde fica e para quem (15/12/2026, pedido do dono):** a opção saiu de Bot → Conexão e foi para
  Atendimento → Agendamento online, junto com o link, a página pública e as regras. A Meta só
  publica a tela para empresa verificada ou número que passou do primeiro limite diário; o sistema
  lê isso da Meta (`SaudeDoNumero`) e, antes, mostra só uma linha com o caminho da verificação
  (`telaDisponivel`). Sem conseguir ler, oferece, e a Meta responde ao ligar.
