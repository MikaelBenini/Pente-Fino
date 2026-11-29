-- Despesa parcelada (Fase 2, I5): as parcelas do mesmo lançamento e a posição de cada uma.

-- AlterTable
ALTER TABLE "despesa" ADD COLUMN     "parcela" INTEGER,
ADD COLUMN     "parcelamento_id" UUID,
ADD COLUMN     "parcelas" INTEGER;

-- CreateIndex
CREATE INDEX "despesa_parcelamento_id_idx" ON "despesa"("parcelamento_id");


ALTER TABLE "despesa" ADD CONSTRAINT "despesa_parcela_valida"
  CHECK ((parcelamento_id IS NULL AND parcela IS NULL AND parcelas IS NULL)
    OR (parcelamento_id IS NOT NULL AND parcelas BETWEEN 2 AND 36 AND parcela BETWEEN 1 AND parcelas));
