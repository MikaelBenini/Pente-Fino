-- Excluir serviço: some das telas e a linha fica para o histórico. O nome volta a ficar livre.
ALTER TABLE "servico" ADD COLUMN "excluido_em" TIMESTAMPTZ(3);
DROP INDEX "servico_conta_id_nome_key";
CREATE UNIQUE INDEX "servico_conta_id_nome_key" ON "servico"("conta_id", "nome") WHERE "excluido_em" IS NULL;
CREATE INDEX "servico_conta_id_idx" ON "servico"("conta_id");
