-- Fotos de antes e depois (Fase 1d, E3; ADR 0017): o arquivo fica cifrado fora do banco.

-- CreateTable
CREATE TABLE "foto_cliente" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "cliente_id" UUID NOT NULL,
    "momento" TEXT NOT NULL,
    "legenda" TEXT,
    "largura" INTEGER NOT NULL,
    "altura" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "enviada_por_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "foto_cliente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "foto_cliente_conta_id_idx" ON "foto_cliente"("conta_id");

-- CreateIndex
CREATE INDEX "foto_cliente_cliente_id_criado_em_idx" ON "foto_cliente"("cliente_id", "criado_em");

-- AddForeignKey
ALTER TABLE "foto_cliente" ADD CONSTRAINT "foto_cliente_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "foto_cliente" ADD CONSTRAINT "foto_cliente_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "foto_cliente" ADD CONSTRAINT "foto_cliente_enviada_por_id_fkey" FOREIGN KEY ("enviada_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


SELECT habilitar_isolamento_conta('foto_cliente');
