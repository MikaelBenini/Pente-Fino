-- API oficial em qualquer número da unidade (ADR 0042): a ligação com a Meta é de uma conexão
-- (bot_conexao), não mais da unidade. Cada número tem o seu id na Meta; a conta (WABA) pode ser a
-- mesma de outro número.
--
-- Pode rodar de novo (23/12/2026): na primeira vez, em produção, o preenchimento não enxergou as
-- linhas (RLS forçado, nem o dono vê sem app.conta_id) e a migração parou no SET NOT NULL, com a
-- coluna já criada. O FORCE sai só durante o preenchimento, que vale para todas as contas, e volta
-- no fim.
ALTER TABLE "bot_conexao" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_oficial" NO FORCE ROW LEVEL SECURITY;

-- Conserta o 20261219120000_varios_numeros, cujo UPDATE também não enxergou nada: até ele, cada
-- unidade tinha uma conexão só, e ela é a principal.
UPDATE "bot_conexao" c
   SET "unidade_principal_id" = c."unidade_id"
 WHERE c."unidade_principal_id" IS NULL
   AND NOT EXISTS (SELECT 1 FROM "bot_conexao" p WHERE p."unidade_principal_id" = c."unidade_id")
   AND c."id" = (SELECT min(x."id"::text)::uuid FROM "bot_conexao" x WHERE x."unidade_id" = c."unidade_id");

ALTER TABLE "whatsapp_oficial" ADD COLUMN IF NOT EXISTS "conexao_id" UUID;

UPDATE "whatsapp_oficial" o
   SET "conexao_id" = c."id"
  FROM "bot_conexao" c
 WHERE o."conexao_id" IS NULL
   AND c."unidade_principal_id" = o."unidade_id";

-- Sem conexão não há por onde sair: a ligação já não servia.
DELETE FROM "whatsapp_oficial" WHERE "conexao_id" IS NULL;

ALTER TABLE "bot_conexao" FORCE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_oficial" FORCE ROW LEVEL SECURITY;

ALTER TABLE "whatsapp_oficial" ALTER COLUMN "conexao_id" SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_oficial_conexao_id_key" ON "whatsapp_oficial"("conexao_id");
ALTER TABLE "whatsapp_oficial" DROP CONSTRAINT IF EXISTS "whatsapp_oficial_conexao_id_fkey";
ALTER TABLE "whatsapp_oficial" ADD CONSTRAINT "whatsapp_oficial_conexao_id_fkey" FOREIGN KEY ("conexao_id") REFERENCES "bot_conexao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP INDEX IF EXISTS "whatsapp_oficial_unidade_id_key";
CREATE INDEX IF NOT EXISTS "whatsapp_oficial_unidade_id_idx" ON "whatsapp_oficial"("unidade_id");
