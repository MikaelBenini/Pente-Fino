-- Assistente do painel (Fase 4, IA5; ADR 0027): de onde veio a mudança na auditoria e as alterações
-- propostas, que só acontecem com a confirmação de quem pediu.
ALTER TABLE "auditoria" ADD COLUMN "origem" TEXT NOT NULL DEFAULT 'usuario';
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_origem" CHECK ("origem" IN ('usuario', 'assistente'));
CREATE INDEX "auditoria_conta_id_criado_em_idx" ON "auditoria"("conta_id", "criado_em");

CREATE TABLE "assistente_alteracao" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conta_id" UUID NOT NULL DEFAULT conta_atual(),
    "usuario_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "resumo" TEXT NOT NULL,
    "linhas" JSONB NOT NULL,
    "dados" JSONB NOT NULL,
    "antes" JSONB,
    "resultado" JSONB,
    "reforcada" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'pendente',
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mudou_em" TIMESTAMPTZ(3),

    CONSTRAINT "assistente_alteracao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assistente_alteracao_tipo" CHECK ("tipo" IN ('preco', 'despesa', 'despesa_paga', 'bloqueio', 'dia', 'meta')),
    CONSTRAINT "assistente_alteracao_estado" CHECK ("estado" IN ('pendente', 'executando', 'feita', 'desfeita', 'recusada'))
);

CREATE INDEX "assistente_alteracao_conta_id_criado_em_idx" ON "assistente_alteracao"("conta_id", "criado_em");
ALTER TABLE "assistente_alteracao" ADD CONSTRAINT "assistente_alteracao_conta_id_fkey" FOREIGN KEY ("conta_id") REFERENCES "conta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assistente_alteracao" ADD CONSTRAINT "assistente_alteracao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

SELECT habilitar_isolamento_conta('assistente_alteracao');
