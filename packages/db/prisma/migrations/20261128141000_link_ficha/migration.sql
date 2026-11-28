-- Link da ficha (Fase 1d, E1): o cliente responde sozinho antes do atendimento; uso único.

-- CreateTable
CREATE TABLE "link_ficha" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "cliente_id" UUID NOT NULL,
    "modelo_id" UUID NOT NULL,
    "expira_em" TIMESTAMPTZ(3) NOT NULL,
    "usado_em" TIMESTAMPTZ(3),
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "link_ficha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "link_ficha_conta_id_idx" ON "link_ficha"("conta_id");

-- CreateIndex
CREATE INDEX "link_ficha_cliente_id_idx" ON "link_ficha"("cliente_id");

-- AddForeignKey
ALTER TABLE "link_ficha" ADD CONSTRAINT "link_ficha_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_ficha" ADD CONSTRAINT "link_ficha_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_ficha" ADD CONSTRAINT "link_ficha_modelo_id_fkey" FOREIGN KEY ("modelo_id") REFERENCES "ficha_modelo"("id") ON DELETE CASCADE ON UPDATE CASCADE;


SELECT habilitar_isolamento_conta('link_ficha');
