-- Vários números de WhatsApp na mesma unidade (ADR 0042). A conexão que a unidade já tinha vira a
-- principal (por onde saem as automáticas); as outras são adicionais, com nome. A conversa e a
-- mensagem ganham a linha: '' no principal e no Instagram, o id da conexão nos adicionais.
-- Reversível enquanto não houver adicional: DROP das colunas novas e volta dos índices únicos.

ALTER TABLE "bot_conexao" ADD COLUMN "nome" TEXT NOT NULL DEFAULT 'Principal';
-- O principal guarda a unidade de novo, numa coluna única: um principal por unidade, e a relação
-- "conexão da unidade" de sempre passa a ser a do principal.
ALTER TABLE "bot_conexao" ADD COLUMN "unidade_principal_id" UUID;
UPDATE "bot_conexao" SET "unidade_principal_id" = "unidade_id";
CREATE UNIQUE INDEX "bot_conexao_unidade_principal_id_key" ON "bot_conexao" ("unidade_principal_id");
ALTER TABLE "bot_conexao" ADD CONSTRAINT "bot_conexao_unidade_principal_id_fkey"
  FOREIGN KEY ("unidade_principal_id") REFERENCES "unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bot_conexao" ADD CONSTRAINT "bot_conexao_principal_da_propria_unidade"
  CHECK ("unidade_principal_id" IS NULL OR "unidade_principal_id" = "unidade_id");
DROP INDEX "bot_conexao_unidade_id_key";
CREATE INDEX "bot_conexao_unidade_id_idx" ON "bot_conexao" ("unidade_id");
ALTER TABLE "bot_conexao" ADD CONSTRAINT "bot_conexao_nome_check"
  CHECK (char_length(btrim("nome")) BETWEEN 1 AND 40);

-- A linha vem da transação (como conta_id vem de conta_atual()): a entrada de uma mensagem num
-- número adicional marca app.linha, e tudo o que o bot grava ali leva a linha certa. Sem marcar
-- (lembretes, automáticas, Instagram), é o principal.
CREATE FUNCTION linha_atual() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT COALESCE(current_setting('app.linha', true), '') $$;

ALTER TABLE "bot_sessao" ADD COLUMN "linha" TEXT NOT NULL DEFAULT linha_atual();
DROP INDEX "bot_sessao_unidade_id_telefone_key";
CREATE UNIQUE INDEX "bot_sessao_unidade_id_linha_telefone_key" ON "bot_sessao" ("unidade_id", "linha", "telefone");

ALTER TABLE "mensagem" ADD COLUMN "linha" TEXT NOT NULL DEFAULT linha_atual();

-- Número exclusivo: agora por conexão (dois números da mesma unidade também não repetem).
CREATE FUNCTION numero_conectado_em_outra_conexao(p_variantes text[], p_conexao uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM bot_conexao
      WHERE numero = ANY (p_variantes) AND status = 'conectado' AND id <> p_conexao
    )
  $$;
REVOKE ALL ON FUNCTION numero_conectado_em_outra_conexao(text[], uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION numero_conectado_em_outra_conexao(text[], uuid) TO pente_fino_aplicacao;

-- O primeiro número da unidade é o principal: quem cria a conexão sem dizer nada (o QR Code de
-- sempre, a API oficial, o seed) continua criando o principal. Adicional só quando já há principal.
CREATE FUNCTION bot_conexao_primeira_e_principal() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    IF NEW.unidade_principal_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM bot_conexao WHERE unidade_principal_id = NEW.unidade_id
    ) THEN
      NEW.unidade_principal_id := NEW.unidade_id;
    END IF;
    RETURN NEW;
  END
  $$;
CREATE TRIGGER bot_conexao_primeira_e_principal BEFORE INSERT ON bot_conexao
  FOR EACH ROW EXECUTE FUNCTION bot_conexao_primeira_e_principal();
