-- Instagram adicional (ADR 0026), parte 2: quando o token foi colado ou renovado. A Meta só
-- renova token com 24 horas ou mais, e o atualizado_em muda a cada aviso do webhook.
ALTER TABLE "instagram_conexao"
  ADD COLUMN "token_desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
