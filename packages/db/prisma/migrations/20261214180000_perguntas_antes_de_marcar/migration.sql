-- Perguntas antes de marcar (ADR 0031): o dono monta as perguntas na conta; a resposta fica no
-- agendamento, com a pergunta como estava no dia. As duas tabelas já têm isolamento por conta.
ALTER TABLE "conta" ADD COLUMN "perguntas_agendamento" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "agendamento" ADD COLUMN "respostas" JSONB;
