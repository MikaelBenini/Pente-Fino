-- Instagram adicional (ADR 0026), parte 1: a conta do Instagram de cada unidade.
CREATE TABLE "instagram_conexao" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "ig_usuario_id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "token_cifrado" TEXT NOT NULL,
    "token_expira_em" TIMESTAMPTZ(3),
    "status" TEXT NOT NULL DEFAULT 'conectado',
    "ultimo_webhook_em" TIMESTAMPTZ(3),
    "bot_modo" TEXT NOT NULL DEFAULT 'desligado',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "instagram_conexao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "instagram_conexao_status" CHECK ("status" IN ('conectado', 'desconectado')),
    CONSTRAINT "instagram_conexao_bot_modo" CHECK ("bot_modo" IN ('desligado', 'sempre', 'fora_do_horario'))
);

CREATE UNIQUE INDEX "instagram_conexao_unidade_id_key" ON "instagram_conexao"("unidade_id");
CREATE UNIQUE INDEX "instagram_conexao_ig_usuario_id_key" ON "instagram_conexao"("ig_usuario_id");
CREATE INDEX "instagram_conexao_conta_id_idx" ON "instagram_conexao"("conta_id");

ALTER TABLE "instagram_conexao" ADD CONSTRAINT "instagram_conexao_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "instagram_conexao" ADD CONSTRAINT "instagram_conexao_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('instagram_conexao');

-- Webhook da Meta: chega com o id da conta do Instagram (entry.id). A API declara o id na
-- transação (app.instagram_conta) e enxerga só aquela conexão, para descobrir a conta; depois
-- trabalha dentro dela (naConta), como no WhatsApp.
CREATE POLICY webhook_instagram ON "instagram_conexao"
  FOR SELECT
  USING ("ig_usuario_id" = nullif(current_setting('app.instagram_conta', true), ''));
