-- Agendar numa tela dentro do WhatsApp (WhatsApp Flows), opcional por unidade (ADR 0039).
ALTER TABLE "whatsapp_oficial"
  ADD COLUMN "tela_ligada" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tela_flow_id" TEXT,
  ADD COLUMN "tela_chave_cifrada" TEXT,
  ADD COLUMN "tela_problema" TEXT;

CREATE TABLE "tela_agendamento" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "telefone" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "mensagem_id" UUID,
    "agenda" JSONB NOT NULL,
    "confirmada_em" TIMESTAMPTZ(3),
    "vence_em" TIMESTAMPTZ(3) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tela_agendamento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tela_agendamento_codigo_key" ON "tela_agendamento"("codigo");
CREATE UNIQUE INDEX "tela_agendamento_mensagem_id_key" ON "tela_agendamento"("mensagem_id");
CREATE INDEX "tela_agendamento_conta_id_vence_em_idx" ON "tela_agendamento"("conta_id", "vence_em");
CREATE INDEX "tela_agendamento_unidade_id_telefone_idx" ON "tela_agendamento"("unidade_id", "telefone");

ALTER TABLE "tela_agendamento" ADD CONSTRAINT "tela_agendamento_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tela_agendamento" ADD CONSTRAINT "tela_agendamento_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tela_agendamento" ADD CONSTRAINT "tela_agendamento_mensagem_id_fkey" FOREIGN KEY ("mensagem_id") REFERENCES "mensagem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('tela_agendamento');
