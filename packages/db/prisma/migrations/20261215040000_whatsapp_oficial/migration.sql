-- WhatsApp pela API oficial da Meta, como opção por unidade (ADR 0038).
CREATE TABLE "whatsapp_oficial" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "telefone_id" TEXT NOT NULL,
    "waba_id" TEXT NOT NULL,
    "token_cifrado" TEXT NOT NULL,
    "modelos" JSONB NOT NULL DEFAULT '{}',
    "modelos_em" TIMESTAMPTZ(3),
    "problema" TEXT,
    "ultimo_webhook_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "whatsapp_oficial_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "whatsapp_oficial_modelos" CHECK (jsonb_typeof("modelos") = 'object')
);

CREATE UNIQUE INDEX "whatsapp_oficial_unidade_id_key" ON "whatsapp_oficial"("unidade_id");
CREATE UNIQUE INDEX "whatsapp_oficial_telefone_id_key" ON "whatsapp_oficial"("telefone_id");
CREATE INDEX "whatsapp_oficial_conta_id_idx" ON "whatsapp_oficial"("conta_id");
CREATE INDEX "whatsapp_oficial_waba_id_idx" ON "whatsapp_oficial"("waba_id");

ALTER TABLE "whatsapp_oficial" ADD CONSTRAINT "whatsapp_oficial_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "whatsapp_oficial" ADD CONSTRAINT "whatsapp_oficial_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('whatsapp_oficial');

-- Aviso da Meta sobre a conta do WhatsApp (modelo aprovado, acesso retirado): chega só com o id dela
-- (WABA). A API declara o id na transação (app.whatsapp_waba), enxerga só as conexões dela e depois
-- trabalha dentro de cada conta (naConta).
CREATE POLICY webhook_por_waba ON "whatsapp_oficial"
  FOR SELECT
  USING ("waba_id" = nullif(current_setting('app.whatsapp_waba', true), ''));

ALTER TABLE "mensagem"
  ADD COLUMN "de_ia" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "modelo" JSONB,
  ADD COLUMN "tarifa" TEXT,
  ADD CONSTRAINT "mensagem_tarifa" CHECK ("tarifa" IN ('resposta', 'aviso', 'marketing'));
