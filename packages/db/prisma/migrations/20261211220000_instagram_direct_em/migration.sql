-- Onde as conversas do Direct aparecem (ADR 0026, aba Instagram): junto com o WhatsApp em
-- Conversas (padrão, como era) ou só na aba Instagram.
ALTER TABLE "conta"
  ADD COLUMN "instagram_direct_em" TEXT NOT NULL DEFAULT 'conversas',
  ADD CONSTRAINT "conta_instagram_direct_em" CHECK ("instagram_direct_em" IN ('conversas', 'instagram'));
