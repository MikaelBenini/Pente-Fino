-- Etiquetas do WhatsApp Business (pedido do dono em 14/12/2026, ADR 0032): as que existem no número
-- de cada unidade e, quando o dono liga, a etiqueta do sistema que cada uma preenche.
CREATE TABLE "etiqueta_whatsapp" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "label_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "contatos" INTEGER NOT NULL DEFAULT 0,
    "sem_numero" INTEGER NOT NULL DEFAULT 0,
    "encontrada" BOOLEAN NOT NULL DEFAULT true,
    "etiqueta_id" UUID,
    "vistos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "etiqueta_whatsapp_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "etiqueta_whatsapp_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "etiqueta_whatsapp_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "etiqueta_whatsapp_etiqueta_id_fkey" FOREIGN KEY ("etiqueta_id") REFERENCES "etiqueta"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "etiqueta_whatsapp_unidade_id_label_id_key" ON "etiqueta_whatsapp"("unidade_id", "label_id");
CREATE INDEX "etiqueta_whatsapp_conta_id_idx" ON "etiqueta_whatsapp"("conta_id");
CREATE INDEX "etiqueta_whatsapp_etiqueta_id_idx" ON "etiqueta_whatsapp"("etiqueta_id");
SELECT habilitar_isolamento_conta('etiqueta_whatsapp');

-- De onde veio a etiqueta do cliente: só a que veio do WhatsApp sai quando sai de lá.
ALTER TABLE "cliente_etiqueta" ADD COLUMN "do_whatsapp_id" UUID;
ALTER TABLE "cliente_etiqueta" ADD CONSTRAINT "cliente_etiqueta_do_whatsapp_id_fkey"
  FOREIGN KEY ("do_whatsapp_id") REFERENCES "etiqueta_whatsapp"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "cliente_etiqueta_do_whatsapp_id_idx" ON "cliente_etiqueta"("do_whatsapp_id");
