-- Fase 4: o valor cobrado do cliente em cada resposta (com a margem nos créditos).
-- AlterTable
ALTER TABLE "uso_ia" ADD COLUMN     "cobrado_milesimos" INTEGER NOT NULL DEFAULT 0;
UPDATE "uso_ia" SET "cobrado_milesimos" = "custo_milesimos";
