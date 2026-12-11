-- Instagram adicional (ADR 0026), I2: o Direct na tela Conversas. A conversa e as mensagens
-- ganham o canal; no Instagram, o "telefone" guarda "ig:" + o id do contato na Meta (IGSID),
-- então a chave (unidade, telefone) continua única sem misturar com o WhatsApp.
ALTER TABLE "bot_sessao"
  ADD COLUMN "canal" TEXT NOT NULL DEFAULT 'whatsapp',
  ADD COLUMN "contato_nome" TEXT,
  ADD CONSTRAINT "bot_sessao_canal" CHECK ("canal" IN ('whatsapp', 'instagram')),
  ADD CONSTRAINT "bot_sessao_contato_instagram"
    CHECK (("canal" = 'instagram') = ("telefone" LIKE 'ig:%'));

ALTER TABLE "mensagem"
  ADD COLUMN "canal" TEXT NOT NULL DEFAULT 'whatsapp',
  ADD CONSTRAINT "mensagem_canal" CHECK ("canal" IN ('whatsapp', 'instagram')),
  ADD CONSTRAINT "mensagem_contato_instagram"
    CHECK (("canal" = 'instagram') = ("telefone" LIKE 'ig:%'));
