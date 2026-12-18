-- Carteira de clientes (ADR 0040): cada pessoa da equipe com as suas conversas.

-- Como a conta divide as conversas (desligada por padrão; packages/shared/src/carteira.ts).
ALTER TABLE "conta" ADD COLUMN "carteira" JSONB NOT NULL DEFAULT '{}';

-- Quem atende conversas: entra na escolha do cliente, no rodízio e pode ter carteira.
ALTER TABLE "usuario" ADD COLUMN "atende_conversas" BOOLEAN NOT NULL DEFAULT false;

-- Responsável do cliente e da conversa.
ALTER TABLE "cliente" ADD COLUMN "responsavel_id" UUID;
ALTER TABLE "cliente" ADD CONSTRAINT "cliente_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "cliente_responsavel_id_idx" ON "cliente"("responsavel_id");

ALTER TABLE "bot_sessao" ADD COLUMN "responsavel_id" UUID;
ALTER TABLE "bot_sessao" ADD CONSTRAINT "bot_sessao_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "bot_sessao_unidade_id_responsavel_id_idx" ON "bot_sessao"("unidade_id", "responsavel_id");

-- Histórico das trocas de responsável (de quem, para quem, quem fez e como).
CREATE TABLE "bot_sessao_responsavel" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "sessao_id" UUID NOT NULL,
    "de_id" UUID,
    "para_id" UUID,
    "autor_id" UUID,
    "origem" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bot_sessao_responsavel_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bot_sessao_responsavel_origem_check" CHECK ("origem" IN ('cliente_escolheu', 'rodizio', 'painel', 'carteira'))
);
CREATE INDEX "bot_sessao_responsavel_conta_id_idx" ON "bot_sessao_responsavel"("conta_id");
CREATE INDEX "bot_sessao_responsavel_sessao_id_criado_em_idx" ON "bot_sessao_responsavel"("sessao_id", "criado_em");
CREATE INDEX "bot_sessao_responsavel_para_id_criado_em_idx" ON "bot_sessao_responsavel"("para_id", "criado_em");
ALTER TABLE "bot_sessao_responsavel" ADD CONSTRAINT "bot_sessao_responsavel_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bot_sessao_responsavel" ADD CONSTRAINT "bot_sessao_responsavel_sessao_id_fkey" FOREIGN KEY ("sessao_id") REFERENCES "bot_sessao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bot_sessao_responsavel" ADD CONSTRAINT "bot_sessao_responsavel_de_id_fkey" FOREIGN KEY ("de_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bot_sessao_responsavel" ADD CONSTRAINT "bot_sessao_responsavel_para_id_fkey" FOREIGN KEY ("para_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bot_sessao_responsavel" ADD CONSTRAINT "bot_sessao_responsavel_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('bot_sessao_responsavel');
