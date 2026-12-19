-- API oficial em qualquer número da unidade (ADR 0042): a ligação com a Meta é de uma conexão
-- (bot_conexao), não mais da unidade. Cada número tem o seu id na Meta; a conta (WABA) pode ser a
-- mesma de outro número.
ALTER TABLE "whatsapp_oficial" ADD COLUMN "conexao_id" UUID;

UPDATE "whatsapp_oficial" o
   SET "conexao_id" = c."id"
  FROM "bot_conexao" c
 WHERE c."unidade_principal_id" = o."unidade_id";

-- Sem conexão não há por onde sair: a ligação já não servia.
DELETE FROM "whatsapp_oficial" WHERE "conexao_id" IS NULL;

ALTER TABLE "whatsapp_oficial" ALTER COLUMN "conexao_id" SET NOT NULL;
CREATE UNIQUE INDEX "whatsapp_oficial_conexao_id_key" ON "whatsapp_oficial"("conexao_id");
ALTER TABLE "whatsapp_oficial" ADD CONSTRAINT "whatsapp_oficial_conexao_id_fkey" FOREIGN KEY ("conexao_id") REFERENCES "bot_conexao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX "whatsapp_oficial_unidade_id_key";
CREATE INDEX "whatsapp_oficial_unidade_id_idx" ON "whatsapp_oficial"("unidade_id");
