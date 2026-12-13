-- Etiquetas de cliente (pedido do dono em 13/12/2026, ADR 0028): o bot pode responder só a quem
-- tem a etiqueta escolhida na unidade, e cada etiqueta pode ter um fluxo próprio.
CREATE TABLE "etiqueta" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "nome" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etiqueta_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "etiqueta_nome" CHECK (char_length("nome") BETWEEN 1 AND 30),
    CONSTRAINT "etiqueta_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- "VIP" e "vip" são a mesma etiqueta.
CREATE UNIQUE INDEX "etiqueta_nome_unico" ON "etiqueta"("conta_id", lower("nome"));
SELECT habilitar_isolamento_conta('etiqueta');

CREATE TABLE "cliente_etiqueta" (
    "cliente_id" UUID NOT NULL,
    "etiqueta_id" UUID NOT NULL,
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_etiqueta_pkey" PRIMARY KEY ("cliente_id", "etiqueta_id"),
    CONSTRAINT "cliente_etiqueta_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "cliente_etiqueta_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "cliente_etiqueta_etiqueta_id_fkey" FOREIGN KEY ("etiqueta_id") REFERENCES "etiqueta"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "cliente_etiqueta_etiqueta_id_idx" ON "cliente_etiqueta"("etiqueta_id");
CREATE INDEX "cliente_etiqueta_conta_id_idx" ON "cliente_etiqueta"("conta_id");
SELECT habilitar_isolamento_conta('cliente_etiqueta');

-- Nulo = o bot responde a todos. Apagar uma etiqueta em uso é recusado: virar nulo sozinho faria
-- o bot responder aos contatos pessoais. NO ACTION (e não RESTRICT) deixa apagar a conta inteira.
ALTER TABLE "unidade" ADD COLUMN "bot_etiqueta_id" UUID;
ALTER TABLE "unidade" ADD CONSTRAINT "unidade_bot_etiqueta_id_fkey"
  FOREIGN KEY ("bot_etiqueta_id") REFERENCES "etiqueta"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- O fluxo da etiqueta é da conta toda e do WhatsApp.
ALTER TABLE "bot_menu" ADD COLUMN "etiqueta_id" UUID;
ALTER TABLE "bot_menu" ADD CONSTRAINT "bot_menu_etiqueta_id_fkey"
  FOREIGN KEY ("etiqueta_id") REFERENCES "etiqueta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bot_menu" ADD CONSTRAINT "bot_menu_etiqueta_da_conta"
  CHECK ("etiqueta_id" IS NULL OR ("canal" = 'whatsapp' AND "unidade_id" IS NULL));
DROP INDEX "bot_menu_um_rascunho";
DROP INDEX "bot_menu_um_publicado";
CREATE UNIQUE INDEX "bot_menu_um_rascunho" ON "bot_menu"("conta_id", "canal", "unidade_id", "etiqueta_id") NULLS NOT DISTINCT WHERE "status" = 'rascunho';
CREATE UNIQUE INDEX "bot_menu_um_publicado" ON "bot_menu"("conta_id", "canal", "unidade_id", "etiqueta_id") NULLS NOT DISTINCT WHERE "status" = 'publicado';
