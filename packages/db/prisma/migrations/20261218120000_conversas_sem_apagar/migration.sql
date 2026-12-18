-- "Não apagar" (pedido do dono em 18/12/2026): a unidade guarda as conversas sem prazo.
-- 36500 dias = GUARDA_SEMPRE em packages/shared/src/privacidade-conversas.ts.
ALTER TABLE "unidade" DROP CONSTRAINT "unidade_conversas_dias";
ALTER TABLE "unidade" ADD CONSTRAINT "unidade_conversas_dias"
  CHECK ("conversas_dias" IN (36500, 90, 30, 7, 0));
