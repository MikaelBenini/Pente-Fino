-- Instagram adicional (ADR 0026), I4: postagens (rascunho, agora ou agendada) e as fotos delas.
CREATE TABLE "instagram_postagem" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "unidade_id" UUID NOT NULL,
    "legenda" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "agendada_para" TIMESTAMPTZ(3),
    "proxima_em" TIMESTAMPTZ(3),
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "midia_id" TEXT,
    "midia_em" TIMESTAMPTZ(3),
    "publicacao_id" TEXT,
    "link" TEXT,
    "erro" TEXT,
    "publicada_em" TIMESTAMPTZ(3),
    "criado_por_id" UUID,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "instagram_postagem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "instagram_postagem_status" CHECK ("status" IN ('rascunho', 'agendada', 'publicando', 'publicada', 'falhou')),
    CONSTRAINT "instagram_postagem_horario" CHECK ("status" NOT IN ('agendada', 'publicando') OR ("agendada_para" IS NOT NULL AND "proxima_em" IS NOT NULL))
);

CREATE INDEX "instagram_postagem_conta_id_unidade_id_status_idx" ON "instagram_postagem"("conta_id", "unidade_id", "status");
CREATE INDEX "instagram_postagem_status_proxima_em_idx" ON "instagram_postagem"("status", "proxima_em");

CREATE TABLE "instagram_foto" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "postagem_id" UUID,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "largura" INTEGER NOT NULL,
    "altura" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instagram_foto_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "instagram_foto_conta_id_idx" ON "instagram_foto"("conta_id");
CREATE INDEX "instagram_foto_postagem_id_idx" ON "instagram_foto"("postagem_id");

ALTER TABLE "instagram_postagem" ADD CONSTRAINT "instagram_postagem_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "instagram_postagem" ADD CONSTRAINT "instagram_postagem_unidade_id_fkey" FOREIGN KEY ("unidade_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "instagram_foto" ADD CONSTRAINT "instagram_foto_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "instagram_foto" ADD CONSTRAINT "instagram_foto_postagem_id_fkey" FOREIGN KEY ("postagem_id") REFERENCES "instagram_postagem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('instagram_postagem');
SELECT habilitar_isolamento_conta('instagram_foto');

-- O worker olha de minuto em minuto o que chegou na hora, em todas as contas: só a leitura do que
-- está na fila de publicar; o trabalho em si é dentro da conta (naConta).
CREATE POLICY rotina_postagens ON "instagram_postagem"
  FOR SELECT
  USING (
    current_setting('app.rotina', true) = 'instagram_postagens'
    AND "status" IN ('agendada', 'publicando')
  );
