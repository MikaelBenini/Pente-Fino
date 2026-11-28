-- Ficha e anamnese (Fase 1d, E1 e E5; ADR 0017): modelos, fichas com respostas cifradas, registro
-- de leitura e a permissão "ver ficha clínica" por usuário.


-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "ve_ficha_clinica" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ficha_modelo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "nome" TEXT NOT NULL,
    "perguntas" JSONB NOT NULL,
    "servico_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ficha_modelo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ficha_cliente" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "cliente_id" UUID NOT NULL,
    "modelo_id" UUID,
    "nome" TEXT NOT NULL,
    "perguntas" JSONB NOT NULL,
    "respostas" TEXT NOT NULL,
    "preenchida_por_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ficha_cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leitura_ficha" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "ficha_id" UUID,
    "cliente_id" UUID NOT NULL,
    "usuario_id" UUID,
    "acao" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leitura_ficha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ficha_modelo_conta_id_idx" ON "ficha_modelo"("conta_id");

-- CreateIndex
CREATE INDEX "ficha_cliente_conta_id_idx" ON "ficha_cliente"("conta_id");

-- CreateIndex
CREATE INDEX "ficha_cliente_cliente_id_criado_em_idx" ON "ficha_cliente"("cliente_id", "criado_em");

-- CreateIndex
CREATE INDEX "leitura_ficha_conta_id_criado_em_idx" ON "leitura_ficha"("conta_id", "criado_em");

-- CreateIndex
CREATE INDEX "leitura_ficha_cliente_id_idx" ON "leitura_ficha"("cliente_id");

-- AddForeignKey
ALTER TABLE "ficha_modelo" ADD CONSTRAINT "ficha_modelo_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_cliente" ADD CONSTRAINT "ficha_cliente_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_cliente" ADD CONSTRAINT "ficha_cliente_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_cliente" ADD CONSTRAINT "ficha_cliente_modelo_id_fkey" FOREIGN KEY ("modelo_id") REFERENCES "ficha_modelo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ficha_cliente" ADD CONSTRAINT "ficha_cliente_preenchida_por_id_fkey" FOREIGN KEY ("preenchida_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_ficha" ADD CONSTRAINT "leitura_ficha_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_ficha" ADD CONSTRAINT "leitura_ficha_ficha_id_fkey" FOREIGN KEY ("ficha_id") REFERENCES "ficha_cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leitura_ficha" ADD CONSTRAINT "leitura_ficha_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


SELECT habilitar_isolamento_conta('ficha_modelo');
SELECT habilitar_isolamento_conta('ficha_cliente');
SELECT habilitar_isolamento_conta('leitura_ficha');

-- O registro de leitura não muda: a aplicação lê e insere, não altera (a conta apagada
-- leva tudo em cascata).
REVOKE UPDATE ON "leitura_ficha" FROM pente_fino_aplicacao;
