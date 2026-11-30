-- Fase 1c (A5): tolerância depois do vencimento para o check-in (escolha do dono).
-- AlterTable
ALTER TABLE "conta" ADD COLUMN     "checkin_carencia_dias" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "conta" ADD CONSTRAINT "conta_checkin_carencia_dias_check" CHECK ("checkin_carencia_dias" BETWEEN 0 AND 15);
