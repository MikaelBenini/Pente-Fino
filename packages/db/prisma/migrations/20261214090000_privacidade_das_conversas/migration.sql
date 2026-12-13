-- Privacidade das conversas (pedido do dono em 13/12/2026, ADR 0029), por unidade.
-- 'so' = o bot só responde a quem tem a etiqueta; 'exceto' = responde a todos, menos a ela.
ALTER TABLE "unidade" ADD COLUMN "bot_etiqueta_modo" TEXT NOT NULL DEFAULT 'so';
ALTER TABLE "unidade" ADD CONSTRAINT "unidade_bot_etiqueta_modo"
  CHECK ("bot_etiqueta_modo" IN ('so', 'exceto'));
-- Por quantos dias a conversa fica guardada; 0 = sai uma hora depois que termina.
ALTER TABLE "unidade" ADD COLUMN "conversas_dias" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "unidade" ADD CONSTRAINT "unidade_conversas_dias"
  CHECK ("conversas_dias" IN (0, 7, 30, 90));
-- Falso = quem escreve não vira cliente; só quem marca horário (ou pede algo que precise do cadastro).
ALTER TABLE "unidade" ADD COLUMN "bot_salvar_contatos" BOOLEAN NOT NULL DEFAULT true;
