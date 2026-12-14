-- Agenda Google (ADR 0030): a conexão de cada pessoa e o que já foi para o calendário dela.
CREATE TABLE "agenda_google" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "usuario_id" UUID NOT NULL,
    "token_cifrado" TEXT NOT NULL,
    "calendario_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'conectado',
    "ocupar" BOOLEAN NOT NULL DEFAULT false,
    "pode_ocupar" BOOLEAN NOT NULL DEFAULT false,
    "ocupado_lido_em" TIMESTAMPTZ(3),
    "sincronizada_em" TIMESTAMPTZ(3),
    "erro" TEXT,
    "conectada_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agenda_google_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agenda_google_status" CHECK ("status" IN ('conectado', 'desconectado'))
);
CREATE UNIQUE INDEX "agenda_google_usuario_id_key" ON "agenda_google"("usuario_id");
CREATE INDEX "agenda_google_conta_id_idx" ON "agenda_google"("conta_id");
ALTER TABLE "agenda_google" ADD CONSTRAINT "agenda_google_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_google" ADD CONSTRAINT "agenda_google_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
SELECT habilitar_isolamento_conta('agenda_google');

CREATE TABLE "agenda_google_evento" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "agenda_google_id" UUID NOT NULL,
    "evento_id" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "fim" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "agenda_google_evento_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "agenda_google_evento_agenda_google_id_evento_id_key" ON "agenda_google_evento"("agenda_google_id", "evento_id");
CREATE INDEX "agenda_google_evento_conta_id_idx" ON "agenda_google_evento"("conta_id");
ALTER TABLE "agenda_google_evento" ADD CONSTRAINT "agenda_google_evento_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agenda_google_evento" ADD CONSTRAINT "agenda_google_evento_agenda_google_id_fkey" FOREIGN KEY ("agenda_google_id") REFERENCES "agenda_google"("id") ON DELETE CASCADE ON UPDATE CASCADE;
SELECT habilitar_isolamento_conta('agenda_google_evento');

-- Bloqueio que veio do Google: a sincronização cria e tira; pela tela, não.
ALTER TABLE "bloqueio_agenda" ADD COLUMN "do_google" BOOLEAN NOT NULL DEFAULT false;
