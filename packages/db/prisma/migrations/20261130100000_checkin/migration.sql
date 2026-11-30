-- Fase 1c (A1 e A2): plano de acesso no clube e check-in na entrada.
-- CreateEnum
CREATE TYPE "origem_checkin" AS ENUM ('recepcao', 'aluno');

-- AlterEnum
ALTER TYPE "tipo_item_clube" ADD VALUE 'acesso';

-- CreateTable
CREATE TABLE "check_in" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "adesao_id" UUID,
    "dia" DATE NOT NULL,
    "origem" "origem_checkin" NOT NULL,
    "liberado_motivo" TEXT,
    "criado_por_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "check_in_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "check_in_conta_id_idx" ON "check_in"("conta_id");

-- CreateIndex
CREATE INDEX "check_in_unidade_id_dia_idx" ON "check_in"("unidade_id", "dia");

-- CreateIndex
CREATE INDEX "check_in_adesao_id_dia_idx" ON "check_in"("adesao_id", "dia");

-- CreateIndex
CREATE UNIQUE INDEX "check_in_cliente_id_unidade_id_dia_key" ON "check_in"("cliente_id", "unidade_id", "dia");

-- AddForeignKey
ALTER TABLE "check_in" ADD CONSTRAINT "check_in_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in" ADD CONSTRAINT "check_in_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in" ADD CONSTRAINT "check_in_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in" ADD CONSTRAINT "check_in_adesao_id_fkey" FOREIGN KEY ("adesao_id") REFERENCES "adesao_clube"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_in" ADD CONSTRAINT "check_in_criado_por_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


SELECT habilitar_isolamento_conta('check_in');
