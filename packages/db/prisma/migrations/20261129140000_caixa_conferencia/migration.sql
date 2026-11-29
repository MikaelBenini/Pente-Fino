-- Caixa conferido (Fase 2, I4): o total de Pix, débito e crédito informado no fechamento.

-- AlterTable
ALTER TABLE "caixa_dia" ADD COLUMN     "conferencia" JSONB;

