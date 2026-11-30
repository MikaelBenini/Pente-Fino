-- Bot (01/12/2026): o cliente avisa pela conversa que vai atrasar.
-- AlterTable
ALTER TABLE "agendamento" ADD COLUMN     "atraso_avisado_em" TIMESTAMPTZ(3),
ADD COLUMN     "atraso_avisado_min" INTEGER;
