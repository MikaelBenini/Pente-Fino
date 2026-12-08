-- Em quanto tempo a conversa parada volta ao bot (pedido do dono em 08/12/2026). O padrão segue
-- as 2 horas de antes; o dono escolhe 30 minutos, 1, 2 ou 4 horas em Bot → Mensagens.
ALTER TABLE conta ADD COLUMN bot_devolver_min INTEGER NOT NULL DEFAULT 120;
ALTER TABLE conta ADD CONSTRAINT conta_bot_devolver_min_valido
  CHECK (bot_devolver_min IN (30, 60, 120, 240));
