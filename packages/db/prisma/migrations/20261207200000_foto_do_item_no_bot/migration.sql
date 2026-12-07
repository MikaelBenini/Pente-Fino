-- Foto do item no bot (pedido do dono em 07/12/2026): o item do catálogo pode ter uma foto, que o
-- bot manda quando o cliente pergunta dele; o dono liga e desliga na tela do Bot (ligado por
-- padrão). A mensagem que sai leva a foto (imagem com o texto na legenda).
ALTER TABLE "servico" ADD COLUMN "foto_id" UUID;
ALTER TABLE "conta" ADD COLUMN "bot_fotos" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "mensagem" ADD COLUMN "foto_id" UUID;
