-- Relatório de 16/12/2026: fora do horário, o aviso entra no lugar das boas-vindas (saíam duas
-- saudações seguidas) e o pedido de atendente tem texto próprio.
ALTER TYPE "tipo_modelo_mensagem" ADD VALUE 'transferencia_fora_horario';

-- Quem ainda usa o texto de fábrica recebe o novo (com a saudação, que agora não sai junto). O
-- texto que o dono escreveu fica como está.
UPDATE "modelo_mensagem"
SET "texto" = 'Olá, {cliente}! Aqui é a {negocio}. Agora estamos fechados. Funcionamos {horario}. Você pode agendar pelo menu a qualquer hora.'
WHERE "tipo" = 'fora_horario'
  AND "texto" = 'Agora estamos fechados. Funcionamos {horario}. Você pode agendar pelo menu a qualquer hora.';

-- "Mande 0" também volta ao menu enquanto ninguém da equipe assumiu.
UPDATE "modelo_mensagem"
SET "texto" = 'Enquanto isso, as respostas automáticas ficam pausadas. Para voltar ao menu antes de alguém responder, mande MENU ou 0.'
WHERE "tipo" = 'bot_pausado'
  AND "texto" = 'Enquanto isso, as respostas automáticas ficam pausadas. Para voltar ao menu antes de alguém responder, mande MENU.';
