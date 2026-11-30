-- Fase 4 (ADR 0020): IA opcional do bot, com a chave própria cifrada, o uso medido e o extrato de créditos.
-- AlterTable
ALTER TABLE "conta" ADD COLUMN     "ia" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "ia_chave_cifrada" TEXT;
-- CreateTable
CREATE TABLE "uso_ia" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID,
    "modo" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "tokens_entrada" INTEGER NOT NULL,
    "tokens_saida" INTEGER NOT NULL,
    "tokens_cache_leitura" INTEGER NOT NULL DEFAULT 0,
    "tokens_cache_escrita" INTEGER NOT NULL DEFAULT 0,
    "custo_milesimos" INTEGER NOT NULL,
    "ferramentas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "uso_ia_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "credito_ia" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "tipo" TEXT NOT NULL,
    "valor_milesimos" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "uso_ia_id" UUID,
    "cobranca_id" TEXT,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "credito_ia_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "uso_ia_conta_id_criado_em_idx" ON "uso_ia"("conta_id", "criado_em");
-- CreateIndex
CREATE UNIQUE INDEX "credito_ia_uso_ia_id_key" ON "credito_ia"("uso_ia_id");
-- CreateIndex
CREATE UNIQUE INDEX "credito_ia_cobranca_id_key" ON "credito_ia"("cobranca_id");
-- CreateIndex
CREATE INDEX "credito_ia_conta_id_criado_em_idx" ON "credito_ia"("conta_id", "criado_em");
-- AddForeignKey
ALTER TABLE "uso_ia" ADD CONSTRAINT "uso_ia_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "credito_ia" ADD CONSTRAINT "credito_ia_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "uso_ia" ADD CONSTRAINT "uso_ia_modo_check" CHECK ("modo" IN ('chave_propria', 'creditos'));
ALTER TABLE "uso_ia" ADD CONSTRAINT "uso_ia_tokens_check" CHECK ("tokens_entrada" >= 0 AND "tokens_saida" >= 0 AND "custo_milesimos" >= 0);
ALTER TABLE "credito_ia" ADD CONSTRAINT "credito_ia_tipo_check" CHECK ("tipo" IN ('compra', 'consumo', 'ajuste'));
ALTER TABLE "credito_ia" ADD CONSTRAINT "credito_ia_sinal_check" CHECK (
  ("tipo" = 'compra' AND "valor_milesimos" > 0) OR ("tipo" = 'consumo' AND "valor_milesimos" <= 0) OR "tipo" = 'ajuste'
);

SELECT habilitar_isolamento_conta('uso_ia');
SELECT habilitar_isolamento_conta('credito_ia');
