-- Fluxo do bot no Instagram (pedido do dono em 11/12/2026): o Direct usa o menu do WhatsApp
-- (padrão) ou um menu próprio, da conta toda. O menu ganha o canal.
ALTER TABLE "conta"
  ADD COLUMN "instagram_fluxo" TEXT NOT NULL DEFAULT 'whatsapp',
  ADD CONSTRAINT "conta_instagram_fluxo" CHECK ("instagram_fluxo" IN ('whatsapp', 'proprio'));

ALTER TABLE "bot_menu"
  ADD COLUMN "canal" TEXT NOT NULL DEFAULT 'whatsapp',
  ADD CONSTRAINT "bot_menu_canal" CHECK ("canal" IN ('whatsapp', 'instagram')),
  -- O fluxo do Instagram é um só para a conta (sem menu por unidade).
  ADD CONSTRAINT "bot_menu_instagram_da_conta" CHECK ("canal" = 'whatsapp' OR "unidade_id" IS NULL);

DROP INDEX "bot_menu_um_rascunho";
DROP INDEX "bot_menu_um_publicado";
CREATE UNIQUE INDEX "bot_menu_um_rascunho" ON "bot_menu"("conta_id", "canal", "unidade_id") NULLS NOT DISTINCT WHERE "status" = 'rascunho';
CREATE UNIQUE INDEX "bot_menu_um_publicado" ON "bot_menu"("conta_id", "canal", "unidade_id") NULLS NOT DISTINCT WHERE "status" = 'publicado';
