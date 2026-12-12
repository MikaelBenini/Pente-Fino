-- Instagram adicional (ADR 0026), I5: pedido de exclusão de dados que chega da Meta. Não é de uma
-- conta (o pedido vem com o id da pessoa na Meta, que é apagado quando o pedido termina).
CREATE TABLE "pedido_exclusao_instagram" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "codigo" TEXT NOT NULL,
    "meta_id" TEXT,
    "encontrou" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluido_em" TIMESTAMPTZ(3),

    CONSTRAINT "pedido_exclusao_instagram_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pedido_exclusao_instagram_codigo_key" ON "pedido_exclusao_instagram"("codigo");
-- A Meta repete a chamada quando a resposta demora: um pedido aberto por pessoa.
CREATE UNIQUE INDEX "pedido_exclusao_instagram_meta_id_key" ON "pedido_exclusao_instagram"("meta_id");
