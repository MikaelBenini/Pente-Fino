-- Clube que não perde assinante: plano semanal ou quinzenal, e a cobrança online que não passou
-- (cartão recusado ou atrasada) com a página para pagar de novo.
ALTER TABLE "item_clube" ADD COLUMN "ciclo" TEXT NOT NULL DEFAULT 'mensal';
ALTER TABLE "item_clube" ADD CONSTRAINT "item_clube_ciclo_valido"
  CHECK ("ciclo" IN ('mensal', 'quinzenal', 'semanal'));

ALTER TABLE "assinatura_clube_online"
  ADD COLUMN "falha" TEXT,
  ADD COLUMN "falha_em" TIMESTAMPTZ(3),
  ADD COLUMN "falha_cobranca" TEXT,
  ADD COLUMN "link_cobranca" TEXT,
  ADD COLUMN "falha_avisada_em" TIMESTAMPTZ(3);

ALTER TYPE "tipo_modelo_mensagem" ADD VALUE 'cobranca_clube';
