-- Termo de consentimento (Fase 1d, E4): texto no modelo da ficha; o aceite guarda o texto, o
-- SHA-256 e a data e hora.

-- AlterTable
ALTER TABLE "ficha_cliente" ADD COLUMN     "termo_aceito_em" TIMESTAMPTZ(3),
ADD COLUMN     "termo_hash" TEXT,
ADD COLUMN     "termo_texto" TEXT;

-- AlterTable
ALTER TABLE "ficha_modelo" ADD COLUMN     "termo" TEXT;

