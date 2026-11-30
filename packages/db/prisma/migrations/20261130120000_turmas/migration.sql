-- Fase 1c (A4): turmas com vagas e a reserva de cada aula, com a lista de presença.
-- CreateEnum
CREATE TYPE "status_reserva" AS ENUM ('reservada', 'presente', 'faltou', 'cancelada');

-- CreateEnum
CREATE TYPE "origem_reserva" AS ENUM ('recepcao', 'link', 'bot');

-- CreateTable
CREATE TABLE "turma" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "profissional_id" UUID,
    "dias_semana" INTEGER[],
    "hora_inicio" TEXT NOT NULL,
    "duracao_min" INTEGER NOT NULL,
    "vagas" INTEGER NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "turma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reserva_turma" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "turma_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "dia" DATE NOT NULL,
    "status" "status_reserva" NOT NULL DEFAULT 'reservada',
    "origem" "origem_reserva" NOT NULL,
    "criado_por_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reserva_turma_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "turma_conta_id_idx" ON "turma"("conta_id");

-- CreateIndex
CREATE INDEX "turma_unidade_id_idx" ON "turma"("unidade_id");

-- CreateIndex
CREATE INDEX "reserva_turma_conta_id_idx" ON "reserva_turma"("conta_id");

-- CreateIndex
CREATE INDEX "reserva_turma_turma_id_dia_idx" ON "reserva_turma"("turma_id", "dia");

-- CreateIndex
CREATE UNIQUE INDEX "reserva_turma_turma_id_cliente_id_dia_key" ON "reserva_turma"("turma_id", "cliente_id", "dia");

-- AddForeignKey
ALTER TABLE "turma" ADD CONSTRAINT "turma_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turma" ADD CONSTRAINT "turma_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turma" ADD CONSTRAINT "turma_profissional_id_fkey" FOREIGN KEY ("profissional_id") REFERENCES "profissional"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva_turma" ADD CONSTRAINT "reserva_turma_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva_turma" ADD CONSTRAINT "reserva_turma_turma_id_fkey" FOREIGN KEY ("turma_id") REFERENCES "turma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva_turma" ADD CONSTRAINT "reserva_turma_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reserva_turma" ADD CONSTRAINT "reserva_turma_criado_por_id_fkey" FOREIGN KEY ("criado_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


SELECT habilitar_isolamento_conta('turma');
SELECT habilitar_isolamento_conta('reserva_turma');
